// Stub routes — customers, suppliers, geofences, trips, messages,
// notifications, expenses, reports, business, maintenance, fleet

import { Router, Response } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate, requireOwner, AuthRequest } from '../middleware/auth';

// ── CUSTOMERS ──────────────────────────────────────────────────
export const customersRouter = Router();
customersRouter.use(authenticate);
customersRouter.get('/', async (req: AuthRequest, res: Response) => {
  const customers = await prisma.customer.findMany({
    where: { businessId: req.user!.businessId, isActive: true },
    orderBy: { name: 'asc' },
  });
  return res.json(customers);
});
customersRouter.post('/', requireOwner, async (req: AuthRequest, res: Response) => {
  const { name, phone, email, address, gstin, pan, creditLimit } = req.body;
  if (!name) return res.status(400).json({ error: 'name required' });
  const c = await prisma.customer.create({
    data: { businessId: req.user!.businessId, name, phone, email, address, gstin, pan, creditLimit: creditLimit || 0 },
  });
  return res.status(201).json(c);
});
customersRouter.get('/:id', async (req: AuthRequest, res: Response) => {
  const c = await prisma.customer.findFirst({
    where: { id: req.params.id, businessId: req.user!.businessId },
    include: { ledgerEntries: { orderBy: { date: 'desc' }, take: 20 }, invoices: { take: 10 } },
  });
  if (!c) return res.status(404).json({ error: 'Not found' });
  return res.json(c);
});
customersRouter.patch('/:id', requireOwner, async (req: AuthRequest, res: Response) => {
  const c = await prisma.customer.update({ where: { id: req.params.id }, data: req.body });
  return res.json(c);
});

// ── SUPPLIERS ──────────────────────────────────────────────────
export const suppliersRouter = Router();
suppliersRouter.use(authenticate);
suppliersRouter.get('/', async (req: AuthRequest, res: Response) => {
  const s = await prisma.supplier.findMany({ where: { businessId: req.user!.businessId, isActive: true }, orderBy: { name: 'asc' } });
  return res.json(s);
});
suppliersRouter.post('/', requireOwner, async (req: AuthRequest, res: Response) => {
  const { name, phone, email, address, gstin } = req.body;
  if (!name) return res.status(400).json({ error: 'name required' });
  const s = await prisma.supplier.create({ data: { businessId: req.user!.businessId, name, phone, email, address, gstin } });
  return res.status(201).json(s);
});

// ── TRIPS ──────────────────────────────────────────────────────
export const tripsRouter = Router();
tripsRouter.use(authenticate);
tripsRouter.get('/', async (req: AuthRequest, res: Response) => {
  const { vehicleId, status, page = '1' } = req.query as Record<string, string>;
  const where: any = { vehicle: { businessId: req.user!.businessId } };
  if (vehicleId) where.vehicleId = vehicleId;
  if (status) where.status = status;
  const trips = await prisma.trip.findMany({ where, orderBy: { startedAt: 'desc' }, take: 20, skip: (parseInt(page) - 1) * 20, include: { driver: { select: { firstName: true, lastName: true } }, vehicle: { select: { plateNumber: true } } } });
  return res.json(trips);
});
tripsRouter.post('/start', requireOwner, async (req: AuthRequest, res: Response) => {
  const { vehicleId, driverId, startLat, startLng, startAddress, purpose } = req.body;
  const trip = await prisma.trip.create({ data: { vehicleId, driverId, startLat, startLng, startAddress, purpose, status: 'ONGOING' } });
  return res.status(201).json(trip);
});
tripsRouter.patch('/:id/end', requireOwner, async (req: AuthRequest, res: Response) => {
  const { endLat, endLng, endAddress, distanceKm, fuelUsed } = req.body;
  const trip = await prisma.trip.update({ where: { id: req.params.id }, data: { status: 'COMPLETED', endLat, endLng, endAddress, distanceKm, fuelUsed, endedAt: new Date() } });
  await prisma.driverScorecard.updateMany({ where: { driverId: trip.driverId || '' }, data: { totalTrips: { increment: 1 }, totalKm: { increment: distanceKm || 0 } } });
  return res.json(trip);
});

// ── GEOFENCES ──────────────────────────────────────────────────
export const geofencesRouter = Router();
geofencesRouter.use(authenticate, requireOwner);
geofencesRouter.get('/', async (req: AuthRequest, res: Response) => {
  const g = await prisma.geofence.findMany({ where: { businessId: req.user!.businessId, isActive: true } });
  return res.json(g);
});
geofencesRouter.post('/', async (req: AuthRequest, res: Response) => {
  const { name, type, coordinates, alertOnEntry, alertOnExit } = req.body;
  const g = await prisma.geofence.create({ data: { businessId: req.user!.businessId, name, type: type || 'POLYGON', coordinates, alertOnEntry: alertOnEntry !== false, alertOnExit: alertOnExit !== false } });
  return res.status(201).json(g);
});
geofencesRouter.delete('/:id', async (req: AuthRequest, res: Response) => {
  await prisma.geofence.update({ where: { id: req.params.id }, data: { isActive: false } });
  return res.json({ message: 'Geofence deleted' });
});

// ── MESSAGES ──────────────────────────────────────────────────
export const messagesRouter = Router();
messagesRouter.use(authenticate);
messagesRouter.get('/conversations', async (req: AuthRequest, res: Response) => {
  const messages = await prisma.message.findMany({
    where: { OR: [{ senderId: req.user!.userId }, { receiverId: req.user!.userId }], isDeleted: false },
    include: { sender: { select: { id: true, firstName: true, lastName: true, avatarUrl: true } }, receiver: { select: { id: true, firstName: true, lastName: true, avatarUrl: true } } },
    orderBy: { createdAt: 'desc' },
    distinct: ['senderId', 'receiverId'],
    take: 50,
  });
  return res.json(messages);
});
messagesRouter.get('/thread/:userId', async (req: AuthRequest, res: Response) => {
  const messages = await prisma.message.findMany({
    where: { isDeleted: false, OR: [{ senderId: req.user!.userId, receiverId: req.params.userId }, { senderId: req.params.userId, receiverId: req.user!.userId }] },
    orderBy: { createdAt: 'asc' },
    take: 100,
  });
  return res.json(messages);
});
messagesRouter.get('/unread-count', async (req: AuthRequest, res: Response) => {
  const count = await prisma.message.count({ where: { receiverId: req.user!.userId, isRead: false } });
  return res.json({ count });
});

// ── NOTIFICATIONS ──────────────────────────────────────────────
export const notificationsRouter = Router();
notificationsRouter.use(authenticate);
notificationsRouter.get('/', async (req: AuthRequest, res: Response) => {
  const { page = '1' } = req.query as Record<string, string>;
  const notifs = await prisma.notification.findMany({
    where: { userId: req.user!.userId },
    orderBy: { createdAt: 'desc' },
    take: 30, skip: (parseInt(page) - 1) * 30,
  });
  return res.json(notifs);
});
notificationsRouter.post('/mark-all-read', async (req: AuthRequest, res: Response) => {
  await prisma.notification.updateMany({ where: { userId: req.user!.userId, isRead: false }, data: { isRead: true, readAt: new Date() } });
  return res.json({ message: 'All notifications marked read' });
});
notificationsRouter.patch('/:id/read', async (req: AuthRequest, res: Response) => {
  await prisma.notification.update({ where: { id: req.params.id }, data: { isRead: true, readAt: new Date() } });
  return res.json({ message: 'Marked read' });
});

// ── EXPENSES ──────────────────────────────────────────────────
export const expensesRouter = Router();
expensesRouter.use(authenticate, requireOwner);
expensesRouter.get('/', async (req: AuthRequest, res: Response) => {
  const { category, from, to } = req.query as Record<string, string>;
  const where: any = { businessId: req.user!.businessId };
  if (category) where.category = category;
  if (from || to) { where.date = {}; if (from) where.date.gte = new Date(from); if (to) where.date.lte = new Date(to); }
  const [expenses, total] = await Promise.all([
    prisma.expense.findMany({ where, orderBy: { date: 'desc' }, take: 50 }),
    prisma.expense.aggregate({ where, _sum: { amount: true } }),
  ]);
  return res.json({ data: expenses, totalAmount: total._sum.amount || 0 });
});
expensesRouter.post('/', async (req: AuthRequest, res: Response) => {
  const { category, amount, description, receiptUrl, date } = req.body;
  const exp = await prisma.expense.create({ data: { businessId: req.user!.businessId, category, amount, description, receiptUrl, date: date ? new Date(date) : new Date(), addedById: req.user!.userId } });
  return res.status(201).json(exp);
});

// ── REPORTS ──────────────────────────────────────────────────
export const reportsRouter = Router();
reportsRouter.use(authenticate, requireOwner);
reportsRouter.post('/schedule', async (req: AuthRequest, res: Response) => {
  const { type, frequency, format, recipients } = req.body;
  const schedule = await prisma.reportSchedule.create({
    data: { businessId: req.user!.businessId, type, frequency, format: format || 'PDF', recipients: recipients || [], isActive: true, nextRunAt: new Date() },
  });
  return res.status(201).json(schedule);
});
reportsRouter.get('/schedules', async (req: AuthRequest, res: Response) => {
  const s = await prisma.reportSchedule.findMany({ where: { businessId: req.user!.businessId } });
  return res.json(s);
});

// ── BUSINESS ──────────────────────────────────────────────────
export const businessRouter = Router();
businessRouter.use(authenticate, requireOwner);
businessRouter.get('/', async (req: AuthRequest, res: Response) => {
  const biz = await prisma.business.findUnique({ where: { id: req.user!.businessId }, include: { branches: true, departments: true } });
  return res.json(biz);
});
businessRouter.patch('/', async (req: AuthRequest, res: Response) => {
  const allowed = ['name', 'legalName', 'gstin', 'pan', 'address', 'city', 'state', 'pincode', 'phone', 'email', 'logoUrl', 'currency', 'timezone', 'language'];
  const data: Record<string, unknown> = {};
  for (const f of allowed) if (req.body[f] !== undefined) data[f] = req.body[f];
  const biz = await prisma.business.update({ where: { id: req.user!.businessId }, data });
  return res.json(biz);
});
businessRouter.post('/branches', async (req: AuthRequest, res: Response) => {
  const { name, address, phone } = req.body;
  const branch = await prisma.branch.create({ data: { businessId: req.user!.businessId, name, address, phone } });
  return res.status(201).json(branch);
});
businessRouter.post('/departments', async (req: AuthRequest, res: Response) => {
  const { name, description } = req.body;
  const dept = await prisma.department.create({ data: { businessId: req.user!.businessId, name, description } });
  return res.status(201).json(dept);
});

// ── MAINTENANCE ──────────────────────────────────────────────
export const maintenanceRouter = Router();
maintenanceRouter.use(authenticate, requireOwner);
maintenanceRouter.get('/', async (req: AuthRequest, res: Response) => {
  const { vehicleId } = req.query as Record<string, string>;
  const where: any = { vehicle: { businessId: req.user!.businessId } };
  if (vehicleId) where.vehicleId = vehicleId;
  const records = await prisma.maintenanceRecord.findMany({ where, orderBy: { completedAt: 'desc' }, take: 50, include: { vehicle: { select: { plateNumber: true } } } });
  return res.json(records);
});
maintenanceRouter.post('/', async (req: AuthRequest, res: Response) => {
  const { vehicleId, type, description, cost, odometerKm, nextDueKm, nextDueDate, garageInfo, receiptUrl } = req.body;
  const rec = await prisma.maintenanceRecord.create({ data: { vehicleId, type, description, cost: cost || 0, odometerKm, nextDueKm, nextDueDate: nextDueDate ? new Date(nextDueDate) : undefined, garageInfo, receiptUrl } });
  return res.status(201).json(rec);
});

// ── FLEET (fuel + scorecards) ─────────────────────────────────
export const fleetRouter = Router();
fleetRouter.use(authenticate);
fleetRouter.get('/fuel-logs', requireOwner, async (req: AuthRequest, res: Response) => {
  const { vehicleId } = req.query as Record<string, string>;
  const logs = await prisma.fuelLog.findMany({
    where: vehicleId ? { vehicleId } : { vehicle: { businessId: req.user!.businessId } },
    orderBy: { filledAt: 'desc' },
    take: 50,
    include: { vehicle: { select: { plateNumber: true } } },
  });
  return res.json(logs);
});
fleetRouter.post('/fuel-logs', requireOwner, async (req: AuthRequest, res: Response) => {
  const { vehicleId, liters, costPerLtr, odometerKm, station, receiptUrl } = req.body;
  const log = await prisma.fuelLog.create({ data: { vehicleId, liters, costPerLtr, totalCost: liters * costPerLtr, odometerKm, station, receiptUrl } });
  return res.status(201).json(log);
});
fleetRouter.get('/scorecards', requireOwner, async (req: AuthRequest, res: Response) => {
  const cards = await prisma.driverScorecard.findMany({
    include: { driver: { select: { id: true, firstName: true, lastName: true, avatarUrl: true, assignedVehicle: { select: { plateNumber: true } } } } },
    orderBy: { overallScore: 'asc' },
  });
  return res.json(cards);
});

// ── TASKS ──────────────────────────────────────────────────────
import { tasksRouter as _tasksRouter } from './tasks';
export { _tasksRouter as tasksRouter };
