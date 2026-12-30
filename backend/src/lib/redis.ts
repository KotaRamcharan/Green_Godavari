import Redis from 'ioredis';
import { logger } from './logger';

let redis: Redis;

export function getRedis(): Redis {
  return redis;
}

export async function connectRedis(): Promise<void> {
  try {
    const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
    redis = new Redis(redisUrl, {
      password: process.env.REDIS_PASSWORD || undefined,
      tls: redisUrl.startsWith('rediss://') ? {} : undefined,
      retryStrategy: (times) => {
        if (times > 3) return null; // stop reconnecting if Redis is unavailable
        return Math.min(times * 200, 1000);
      },
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      lazyConnect: true,
      connectTimeout: 2000,
    });

    redis.on('connect', () => logger.info('✅ Redis connected'));
    let loggedWarning = false;
    redis.on('error', (err) => {
      if (!loggedWarning) {
        logger.info('ℹ️ Redis is offline (' + (err.message || 'offline') + '). Operating in direct database mode.');
        loggedWarning = true;
      }
    });

    await redis.connect();
  } catch (err: any) {
    logger.info('ℹ️ Redis not available (' + (err?.message || 'offline') + '). Continuing in database-only mode.');
  }
}

// ─── High-Performance L1 In-Memory + L2 Redis Cache ───────────

interface MemoryCacheEntry {
  val: any;
  expiresAt: number;
}

const memoryCache = new Map<string, MemoryCacheEntry>();

// Evict expired entries every 30 seconds
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of memoryCache.entries()) {
    if (entry.expiresAt <= now) {
      memoryCache.delete(key);
    }
  }
}, 30000).unref();

export async function cacheGet<T>(key: string): Promise<T | null> {
  // 1. Ultra-fast L1 In-Memory hit (0.01ms)
  const entry = memoryCache.get(key);
  if (entry) {
    if (entry.expiresAt > Date.now()) {
      return entry.val as T;
    }
    memoryCache.delete(key);
  }

  // 2. L2 Redis hit (only when connected — skips dead socket instantly)
  try {
    if (!redis || redis.status !== 'ready') return null;
    const val = await redis.get(key);
    if (!val) return null;
    const parsed = JSON.parse(val) as T;
    // Store in L1 for 30s to avoid subsequent network round-trips
    memoryCache.set(key, { val: parsed, expiresAt: Date.now() + 30000 });
    return parsed;
  } catch {
    return null;
  }
}

export async function cacheSet(key: string, value: unknown, ttlSeconds = 300): Promise<void> {
  // Set L1 In-Memory
  const memTtl = Math.min(ttlSeconds, 60);
  memoryCache.set(key, { val: value, expiresAt: Date.now() + memTtl * 1000 });

  // Set L2 Redis (non-blocking)
  if (!redis || redis.status !== 'ready') return;
  redis.set(key, JSON.stringify(value), 'EX', ttlSeconds).catch(() => {});
}

export async function cacheDel(key: string): Promise<void> {
  memoryCache.delete(key);
  if (!redis || redis.status !== 'ready') return;
  redis.del(key).catch(() => {});
}

export async function cacheDelPattern(pattern: string): Promise<void> {
  // 1. Purge matching keys from L1 In-Memory instantly (0.01ms)
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  const regex = new RegExp(`^${escaped}$`);
  for (const key of memoryCache.keys()) {
    if (regex.test(key)) {
      memoryCache.delete(key);
    }
  }

  // 2. Purge from Redis using non-blocking scan
  if (!redis || redis.status !== 'ready') return;
  try {
    const stream = redis.scanStream({ match: pattern, count: 100 });
    stream.on('data', (keys: string[]) => {
      if (keys.length) {
        redis.del(...keys).catch(() => {});
      }
    });
  } catch { /* silent */ }
}
