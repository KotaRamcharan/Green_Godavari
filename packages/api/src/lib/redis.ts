import Redis from 'ioredis';
import { logger } from './logger';

let redis: Redis;

export function getRedis(): Redis {
  return redis;
}

export async function connectRedis(): Promise<void> {
  redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    password: process.env.REDIS_PASSWORD || undefined,
    retryStrategy: (times) => Math.min(times * 100, 3000),
    maxRetriesPerRequest: 3,
    lazyConnect: true,
  });

  redis.on('connect', () => logger.info('✅ Redis connected'));
  redis.on('error', (err) => logger.error('Redis error', err));

  await redis.connect();
}

// ─── Cache Helpers ───────────────────────────────────────────

export async function cacheGet<T>(key: string): Promise<T | null> {
  try {
    const val = await redis.get(key);
    return val ? JSON.parse(val) : null;
  } catch {
    return null;
  }
}

export async function cacheSet(key: string, value: unknown, ttlSeconds = 300): Promise<void> {
  try {
    await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  } catch { /* silent */ }
}

export async function cacheDel(key: string): Promise<void> {
  try {
    await redis.del(key);
  } catch { /* silent */ }
}

export async function cacheDelPattern(pattern: string): Promise<void> {
  try {
    const keys = await redis.keys(pattern);
    if (keys.length) await redis.del(...keys);
  } catch { /* silent */ }
}
