import crypto from 'crypto';
import { getRedis } from './redis';

const OTP_TTL_SECONDS = 10 * 60; // 10 minutes
const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
const OTP_MAX_ATTEMPTS = 5;
const KEY_PREFIX = 'otp:reset:';

interface StoredOtpRecord {
  hash: string;
  attempts: number;
  expiresAt: number;
  sentAt: number;
}

// In-memory fallback with full 10-minute TTL so OTP reset works even when Redis is offline
const memoryStore = new Map<string, StoredOtpRecord>();

setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of memoryStore.entries()) {
    if (entry.expiresAt <= now) memoryStore.delete(key);
  }
}, 60_000).unref();

function getOtpSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) {
    throw new Error('JWT_SECRET must be set to sign OTP codes');
  }
  return secret;
}

function hashOtp(userId: string, otp: string): string {
  return crypto
    .createHmac('sha256', getOtpSecret())
    .update(`${userId}:${otp}`)
    .digest('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function readRecord(userId: string): Promise<StoredOtpRecord | null> {
  const redis = getRedis();
  const key = `${KEY_PREFIX}${userId}`;

  if (redis) {
    try {
      const raw = await redis.get(key);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredOtpRecord;
        if (parsed.expiresAt > Date.now()) return parsed;
        redis.del(key).catch(() => {});
        return null;
      }
    } catch {
      // Fall through to in-memory store
    }
  }

  const mem = memoryStore.get(key);
  if (!mem) return null;
  if (mem.expiresAt <= Date.now()) {
    memoryStore.delete(key);
    return null;
  }
  return mem;
}

async function writeRecord(userId: string, record: StoredOtpRecord): Promise<void> {
  const key = `${KEY_PREFIX}${userId}`;
  const remainingSec = Math.max(1, Math.ceil((record.expiresAt - Date.now()) / 1000));
  memoryStore.set(key, record);

  const redis = getRedis();
  if (redis) {
    redis.set(key, JSON.stringify(record), 'EX', remainingSec).catch(() => {});
  }
}

export async function clearResetOtp(userId: string): Promise<void> {
  const key = `${KEY_PREFIX}${userId}`;
  memoryStore.delete(key);
  const redis = getRedis();
  if (redis) {
    redis.del(key).catch(() => {});
  }
}

export async function createResetOtp(userId: string): Promise<
  | { ok: true; otp: string; expiresMinutes: number }
  | { ok: false; retryAfterSeconds: number }
> {
  const existing = await readRecord(userId);
  if (existing) {
    const elapsed = Date.now() - existing.sentAt;
    if (elapsed < OTP_RESEND_COOLDOWN_MS) {
      return {
        ok: false,
        retryAfterSeconds: Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000),
      };
    }
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const now = Date.now();
  await writeRecord(userId, {
    hash: hashOtp(userId, otp),
    attempts: 0,
    expiresAt: now + OTP_TTL_SECONDS * 1000,
    sentAt: now,
  });

  return { ok: true, otp, expiresMinutes: Math.round(OTP_TTL_SECONDS / 60) };
}

export async function verifyResetOtp(userId: string, otp: string): Promise<
  | { ok: true }
  | { ok: false; status: number; error: string }
> {
  const record = await readRecord(userId);
  if (!record) {
    return { ok: false, status: 400, error: 'Verification code is invalid or has expired.' };
  }

  if (record.attempts >= OTP_MAX_ATTEMPTS) {
    await clearResetOtp(userId);
    return { ok: false, status: 429, error: 'Too many wrong attempts. Please request a new code.' };
  }

  const candidateHash = hashOtp(userId, otp.trim());
  if (!safeEqualHex(record.hash, candidateHash)) {
    const nextAttempts = record.attempts + 1;
    if (nextAttempts >= OTP_MAX_ATTEMPTS) {
      await clearResetOtp(userId);
      return { ok: false, status: 429, error: 'Too many wrong attempts. Please request a new code.' };
    }
    await writeRecord(userId, { ...record, attempts: nextAttempts });
    const left = OTP_MAX_ATTEMPTS - nextAttempts;
    return {
      ok: false,
      status: 400,
      error: `Invalid verification code. ${left} attempt${left === 1 ? '' : 's'} remaining.`,
    };
  }

  await clearResetOtp(userId);
  return { ok: true };
}
