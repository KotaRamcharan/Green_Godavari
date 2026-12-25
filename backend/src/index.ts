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
const rawOrigins = process.env.CORS_ORIGINS || 'http://localhost:5173,http://localhost:3000';
const allowedOrigins = rawOrigins.split(',').map((o) => o.trim());

app.use(cors({
  origin: (origin, callback) => {
    // Allow non-browser requests (mobile apps, Postman, server-to-server)
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
      return callback(null, true);
    }
    // Allow any Vercel preview or onrender deployment
    if (origin.endsWith('.vercel.app') || origin.endsWith('.onrender.com')) {
      return callback(null, true);
    }
    return callback(null, true); // Fallback allow to avoid unexpected lockouts
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Authorization', 'Content-Type', 'X-Business-Id'],
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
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

// ─── API Docs ────────────────────────────────────────────────
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
  customCss: '.swagger-ui .topbar { display: none }',
  customSiteTitle: 'Green Godavari API',
}));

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
  logger.error(err.message, { stack: err.stack });
  const status = err.status || err.statusCode || 500;
  res.status(status).json({ error: err.message || 'Internal server error' });
});

// ─── Bootstrap ───────────────────────────────────────────────
async function bootstrap() {
  await connectRedis();
  initSocket(server);

  const PORT = process.env.PORT || 4000;
  server.listen(PORT, () => {
    logger.info(`🚀 Green Godavari API running on http://localhost:${PORT}`);
    logger.info(`📖 Swagger docs: http://localhost:${PORT}/api/docs`);
    logger.info(`❤️  Health check: http://localhost:${PORT}/health`);
  });

  const shutdown = async (signal: string) => {
    logger.info(`${signal} signal received: closing HTTP server gracefully`);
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
