import Redis from 'ioredis';
import { logger } from './logger';

let redis: Redis;

export function getRedis(): Redis {
  return redis;
}

export async function connectRedis(): Promise<void> {
  try {
    redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
      password: process.env.REDIS_PASSWORD || undefined,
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

// ─── Cache Helpers ───────────────────────────────────────────

export async function cacheGet<T>(key: string): Promise<T | null> {
  try {
    if (!redis) return null;
    const val = await redis.get(key);
    return val ? JSON.parse(val) : null;
  } catch {
    return null;
  }
}

export async function cacheSet(key: string, value: unknown, ttlSeconds = 300): Promise<void> {
  try {
    if (!redis) return;
    await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  } catch { /* silent */ }
}

export async function cacheDel(key: string): Promise<void> {
  try {
    if (!redis) return;
    await redis.del(key);
  } catch { /* silent */ }
}

export async function cacheDelPattern(pattern: string): Promise<void> {
  try {
    if (!redis) return;
    const keys = await redis.keys(pattern);
    if (keys.length) await redis.del(...keys);
  } catch { /* silent */ }
}
