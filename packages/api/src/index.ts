import 'dotenv/config';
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

// ─── Route Imports ──────────────────────────────────────────
import authRouter from './routes/auth';
import usersRouter from './routes/users';
import attendanceRouter from './routes/attendance';
import ledgerRouter from './routes/ledger';
import invoicesRouter from './routes/invoices';
import inventoryRouter from './routes/inventory';
// import customersRouter from './routes/customers';
// import suppliersRouter from './routes/suppliers';
import vehiclesRouter from './routes/vehicles';
// import tripsRouter from './routes/trips';
// import geofencesRouter from './routes/geofences';
// import fleetRouter from './routes/fleet';
import filesRouter from './routes/files';
// import messagesRouter from './routes/messages';
// import notificationsRouter from './routes/notifications';
import payrollRouter from './routes/payroll';
import tasksRouter from './routes/tasks';
// import expensesRouter from './routes/expenses';
// import reportsRouter from './routes/reports';
import dashboardRouter from './routes/dashboard';
// import businessRouter from './routes/business';
// import maintenanceRouter from './routes/maintenance';

const app = express();
const server = http.createServer(app);

// ─── Sentry ─────────────────────────────────────────────────
// Sentry.init({
//   dsn: process.env.SENTRY_DSN,
//   integrations: [new Sentry.Integrations.Http({ tracing: true })],
//   tracesSampleRate: 0.1,
// });

// ─── Core Middleware ─────────────────────────────────────────
// app.use(Sentry.Handlers.requestHandler());
app.use(helmet({
  crossOriginEmbedderPolicy: false,
  contentSecurityPolicy: false,
}));
app.use(compression());
app.use(cors({
  origin: process.env.CORS_ORIGINS?.split(',') || ['http://localhost:5173'],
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
  customSiteTitle: 'Buzcore API Docs',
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

// ─── API Routes ──────────────────────────────────────────────
const API = '/api/v1';
app.use(`${API}/auth`,          authRouter);
app.use(`${API}/users`,         usersRouter);
// app.use(`${API}/business`,      businessRouter);
app.use(`${API}/attendance`,    attendanceRouter);
app.use(`${API}/ledger`,        ledgerRouter);
app.use(`${API}/invoices`,      invoicesRouter);
app.use(`${API}/inventory`,     inventoryRouter);
// app.use(`${API}/customers`,     customersRouter);
// app.use(`${API}/suppliers`,     suppliersRouter);
app.use(`${API}/vehicles`,      vehiclesRouter);
// app.use(`${API}/trips`,         tripsRouter);
// app.use(`${API}/geofences`,     geofencesRouter);
// app.use(`${API}/fleet`,         fleetRouter);
app.use(`${API}/files`,         filesRouter);
// app.use(`${API}/messages`,      messagesRouter);
// app.use(`${API}/notifications`, notificationsRouter);
app.use(`${API}/payroll`,       payrollRouter);
app.use(`${API}/tasks`,         tasksRouter);
// app.use(`${API}/expenses`,      expensesRouter);
// app.use(`${API}/reports`,       reportsRouter);
app.use(`${API}/dashboard`,     dashboardRouter);
// app.use(`${API}/maintenance`,   maintenanceRouter);

// ─── 404 Handler ─────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// ─── Error Handler ───────────────────────────────────────────
// app.use(Sentry.Handlers.errorHandler());
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error(err.message, { stack: err.stack });
  res.status(500).json({ error: 'Internal server error' });
});

// ─── Bootstrap ───────────────────────────────────────────────
async function bootstrap() {
  await connectRedis();
  initSocket(server);

  const PORT = process.env.PORT || 4000;
  server.listen(PORT, () => {
    logger.info(`🚀 Buzcore API running on http://localhost:${PORT}`);
    logger.info(`📖 Swagger docs: http://localhost:${PORT}/api/docs`);
    logger.info(`❤️  Health check: http://localhost:${PORT}/health`);
  });
}

bootstrap().catch((err) => {
  logger.error('Failed to start server', err);
  process.exit(1);
});

export { app, server };
