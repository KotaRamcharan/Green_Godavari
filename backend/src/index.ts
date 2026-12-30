import 'dotenv/config';
import 'express-async-errors';
import express from 'express';
import http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import * as Sentry from '@sentry/node';
import swaggerUi from 'swagger-ui-express';

import { initSocket } from './socket';
import { connectRedis } from './lib/redis';
import { logger } from './lib/logger';
import { swaggerSpec } from './lib/swagger';
import { prisma } from './lib/prisma';
import { validateEnv } from './lib/env';
import { isOriginAllowed } from './lib/cors';
import { purgeExpiredRefreshTokens } from './lib/jwt';

// ─── Active Business Routes ──────────────────────────────────
import authRouter from './routes/auth';
import usersRouter from './routes/users';
import attendanceRouter from './routes/attendance';
import ledgerRouter from './routes/ledger';
import agentRouter from './routes/agent';
import invoicesRouter from './routes/invoices';
import inventoryRouter from './routes/inventory';
import payrollRouter from './routes/payroll';
import dashboardRouter from './routes/dashboard';
import businessRouter from './routes/business';
import permissionsRouter from './routes/permissions';

const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);

// ─── Sentry ─────────────────────────────────────────────────
if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    tracesSampleRate: 0.1,
  });
}

// ─── Core Middleware ─────────────────────────────────────────
app.use(helmet({
  crossOriginEmbedderPolicy: false,
  contentSecurityPolicy: false,
}));
app.use(compression());
const isProduction = process.env.NODE_ENV === 'production';

app.use(cors({
  origin: (origin, callback) => {
    if (isOriginAllowed(origin)) return callback(null, true);
    logger.warn(`Blocked CORS origin: ${origin}`);
    const err = new Error('Not allowed by CORS') as Error & { status?: number };
    err.status = 403;
    return callback(err);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Authorization', 'Content-Type', 'X-Business-Id'],
}));
// Scope large 10mb body limit only to voice audio uploads on /api/v1/agent
app.use('/api/v1/agent', express.json({ limit: '10mb' }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(morgan('combined', { stream: { write: (msg) => logger.info(msg.trim()) } }));

// ─── Rate Limiting ───────────────────────────────────────────
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000'),
  max: parseInt(process.env.RATE_LIMIT_MAX || '100'),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later.' },
  skip: (req) => req.path === '/health',
});
app.use('/api', limiter);

// ─── API Docs (disabled in production unless ENABLE_DOCS=true) ──
if (!isProduction || process.env.ENABLE_DOCS === 'true') {
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
    customCss: '.swagger-ui .topbar { display: none }',
    customSiteTitle: 'Green Godavari API',
  }));
}

// ─── Health Check ─────────────────────────────────────────────
app.get('/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      version: '1.0.0',
      database: 'connected',
      uptime: process.uptime(),
    });
  } catch {
    res.status(503).json({ status: 'error', database: 'disconnected' });
  }
});

// ─── Active API Endpoints ────────────────────────────────────
const API = '/api/v1';

// Strict brute-force & OTP-spam protection on sensitive auth routes
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again in 15 minutes.' },
});
const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many token refresh attempts. Please sign in again.' },
});
app.use(`${API}/auth/login`, authLimiter);
app.use(`${API}/auth/register`, authLimiter);
app.use(`${API}/auth/forgot-password`, authLimiter);
app.use(`${API}/auth/reset-password`, authLimiter);
app.use(`${API}/auth/change-password`, authLimiter);
app.use(`${API}/auth/refresh`, refreshLimiter);

app.use(`${API}/auth`,       authRouter);
app.use(`${API}/users`,      usersRouter);
app.use(`${API}/attendance`, attendanceRouter);
app.use(`${API}/agent`,      agentRouter);
app.use(`${API}/ledger`,     ledgerRouter);
app.use(`${API}/invoices`,   invoicesRouter);
app.use(`${API}/inventory`,  inventoryRouter);
app.use(`${API}/payroll`,    payrollRouter);
app.use(`${API}/dashboard`,  dashboardRouter);
app.use(`${API}/business`,   businessRouter);
app.use(`${API}/permissions`,permissionsRouter);

// ─── 404 Handler ─────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// ─── Error Handler ───────────────────────────────────────────
if (typeof Sentry.setupExpressErrorHandler === 'function') {
  Sentry.setupExpressErrorHandler(app);
}
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error(err.message, { code: err.code, meta: err.meta, stack: err.stack });
  const status = err.status || err.statusCode || 500;
  const message = status >= 500 && isProduction ? 'Internal server error' : (err.message || 'Internal server error');
  res.status(status).json({ error: message });
});

// ─── Crash Resilience Handlers ──────────────────────────────
process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled Promise Rejection:', reason);
  if (process.env.SENTRY_DSN) {
    Sentry.captureException(reason instanceof Error ? reason : new Error(String(reason)));
  }
});

let isShuttingDown = false;
process.on('uncaughtException', async (err) => {
  logger.error('Uncaught Exception — shutting down safely:', { message: err.message, stack: err.stack });
  if (isShuttingDown) return;
  isShuttingDown = true;

  if (process.env.SENTRY_DSN) {
    Sentry.captureException(err);
    await Sentry.flush(2000).catch(() => {});
  }

  const forceExit = setTimeout(() => process.exit(1), 5000);
  forceExit.unref();

  if (server.listening) {
    server.close(async () => {
      await prisma.$disconnect().catch(() => {});
      process.exit(1);
    });
  } else {
    await prisma.$disconnect().catch(() => {});
    process.exit(1);
  }
});

// ─── Bootstrap ───────────────────────────────────────────────
async function bootstrap() {
  validateEnv();
  await connectRedis();
  initSocket(server);

  // Keep refresh_tokens table small forever without blocking startup
  const runTokenCleanup = () => {
    purgeExpiredRefreshTokens()
      .then((count) => { if (count > 0) logger.info(`Purged ${count} expired refresh token(s)`); })
      .catch(() => {});
  };
  runTokenCleanup();
  const cleanupTimer = setInterval(runTokenCleanup, 24 * 60 * 60 * 1000);
  cleanupTimer.unref();

  const PORT = process.env.PORT || 4000;
  server.listen(PORT, () => {
    logger.info(`🚀 Green Godavari API running on http://localhost:${PORT}`);
    logger.info(`📖 Swagger docs: http://localhost:${PORT}/api/docs`);
    logger.info(`❤️  Health check: http://localhost:${PORT}/health`);
  });

  const shutdown = async (signal: string) => {
    logger.info(`${signal} signal received: closing HTTP server gracefully`);
    clearInterval(cleanupTimer);
    server.close(async () => {
      await prisma.$disconnect().catch(() => {});
      logger.info('Database disconnected and server closed.');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

bootstrap().catch((err) => {
  logger.error('Failed to start server', err);
  process.exit(1);
});

export { app, server };
