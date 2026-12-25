import { logger } from './logger';

/**
 * Validates required environment variables at startup without ever printing secret values.
 * In production, missing or weak JWT/database configuration fails fast before serving traffic.
 */
export function validateEnv(): void {
  const isProduction = process.env.NODE_ENV === 'production';
  const errors: string[] = [];
  const warnings: string[] = [];

  const required = ['DATABASE_URL', 'JWT_SECRET', 'JWT_REFRESH_SECRET'] as const;
  for (const key of required) {
    if (!process.env[key]?.trim()) {
      errors.push(`Missing required env var: ${key}`);
    }
  }

  const jwtSecret = process.env.JWT_SECRET?.trim() || '';
  const jwtRefreshSecret = process.env.JWT_REFRESH_SECRET?.trim() || '';

  if (jwtSecret && jwtSecret.length < 32) {
    const msg = 'JWT_SECRET should be at least 32 characters long';
    if (isProduction) errors.push(msg);
    else warnings.push(msg);
  }
  if (jwtRefreshSecret && jwtRefreshSecret.length < 32) {
    const msg = 'JWT_REFRESH_SECRET should be at least 32 characters long';
    if (isProduction) errors.push(msg);
    else warnings.push(msg);
  }
  if (jwtSecret && jwtRefreshSecret && jwtSecret === jwtRefreshSecret) {
    const msg = 'JWT_SECRET and JWT_REFRESH_SECRET must be different values';
    if (isProduction) errors.push(msg);
    else warnings.push(msg);
  }

  if (isProduction && !process.env.CORS_ORIGINS?.trim()) {
    warnings.push('CORS_ORIGINS is empty; only *.vercel.app and *.onrender.com origins will be accepted');
  }

  for (const w of warnings) logger.warn(`Env warning: ${w}`);

  if (errors.length > 0) {
    for (const e of errors) logger.error(`Env error: ${e}`);
    if (isProduction) {
      throw new Error(`Startup aborted due to invalid environment configuration (${errors.length} error(s))`);
    }
  }

  // Safe 1-line integration summary (boolean flags only — never logs keys)
  const flag = (name: string) => (process.env[name]?.trim() ? 'ON' : 'OFF');
  logger.info(
    `Integrations: DB=${flag('DATABASE_URL')} | Redis=${flag('REDIS_URL')} | Queues=${process.env.ENABLE_QUEUES === 'true' ? 'ON' : 'OFF'} | Gemini=${flag('GEMINI_API_KEY')} | Resend=${flag('RESEND_API_KEY')} | Sentry=${flag('SENTRY_DSN')} | UPI=${flag('UPI_VPA')}`,
  );
}
