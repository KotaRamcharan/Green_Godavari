import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireOwner, AuthRequest } from '../middleware/auth';
import { emitToBusiness } from '../socket';

const router = Router();
router.use(authenticate);

/**
 * @swagger
 * /vehicles:
 *   get:
 *     summary: List all vehicles with current location
 *     tags: [Fleet]
 */
router.get('/', async (req: AuthRequest, res: Response) => {
  const vehicles = await prisma.vehicle.findMany({
    where: { businessId: req.user!.businessId },
    include: {
      assignedDriver: { select: { id: true, firstName: true, lastName: true, avatarUrl: true, phone: true } },
      _count: { select: { trips: true, maintenanceRecords: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  return res.json(vehicles);
});

const vehicleSchema = z.object({
  plateNumber: z.string().min(1),
  make: z.string().optional(),
  model: z.string().optional(),
  year: z.number().int().optional(),
  color: z.string().optional(),
  fuelType: z.enum(['PETROL', 'DIESEL', 'CNG', 'EV', 'HYBRID']).default('PETROL'),
  assignedStaffId: z.string().optional(),
  deviceId: z.string().optional(),
  simNumber: z.string().optional(),
  insuranceExpiry: z.string().datetime().optional(),
  pucExpiry: z.string().datetime().optional(),
  rcExpiry: z.string().datetime().optional(),
  imageUrl: z.string().url().optional(),
});

/**
 * @swagger
 * /vehicles:
 *   post:
 *     summary: Register a new vehicle
 *     tags: [Fleet]
 */
router.post('/', requireOwner, async (req: AuthRequest, res: Response) => {
  const result = vehicleSchema.safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: 'Validation failed', details: result.error.issues });

  const vehicle = await prisma.vehicle.create({
    data: {
      ...result.data,
      businessId: req.user!.businessId,
      insuranceExpiry: result.data.insuranceExpiry ? new Date(result.data.insuranceExpiry) : undefined,
      pucExpiry: result.data.pucExpiry ? new Date(result.data.pucExpiry) : undefined,
      rcExpiry: result.data.rcExpiry ? new Date(result.data.rcExpiry) : undefined,
    },
  });

  // Also create driver scorecard if driver assigned
  if (vehicle.assignedStaffId) {
    await prisma.driverScorecard.upsert({
      where: { driverId: vehicle.assignedStaffId },
      create: { driverId: vehicle.assignedStaffId },
      update: {},
    });
  }

  return res.status(201).json(vehicle);
});

/**
 * @swagger
 * /vehicles/{id}:
 *   get:
 *     summary: Get vehicle details with trip history
 *     tags: [Fleet]
 */
router.get('/:id', async (req: AuthRequest, res: Response) => {
  const vehicle = await prisma.vehicle.findFirst({
    where: { id: req.params.id, businessId: req.user!.businessId },
    include: {
      assignedDriver: { select: { id: true, firstName: true, lastName: true, avatarUrl: true, driverScorecard: true } },
      trips: { orderBy: { startedAt: 'desc' }, take: 10 },
      maintenanceRecords: { orderBy: { completedAt: 'desc' }, take: 5 },
      fuelLogs: { orderBy: { filledAt: 'desc' }, take: 5 },
      dashcamAlerts: { where: { isReviewed: false }, orderBy: { timestamp: 'desc' }, take: 5 },
    },
  });
  if (!vehicle) return res.status(404).json({ error: 'Vehicle not found' });
  return res.json(vehicle);
});

/**
 * @swagger
 * /vehicles/{id}/location:
 *   put:
 *     summary: Update vehicle live location (called by GPS device/app)
 *     tags: [Fleet]
 */
router.put('/:id/location', async (req: AuthRequest, res: Response) => {
  const { lat, lng, speed, heading, altitude, accuracy } = req.body;
  if (lat === undefined || lng === undefined) return res.status(400).json({ error: 'lat and lng required' });

  await prisma.vehicle.update({
    where: { id: req.params.id },
    data: { currentLat: lat, currentLng: lng, currentSpeed: speed || 0, heading, lastLocationAt: new Date() },
  });

  await prisma.locationHistory.create({
    data: { vehicleId: req.params.id, lat, lng, speed: speed || 0, heading, altitude, accuracy },
  });

  // Broadcast to business room via Socket.io
  emitToBusiness(req.user!.businessId, 'vehicle:updated', {
    vehicleId: req.params.id, lat, lng, speed, heading, timestamp: new Date(),
  });

  return res.json({ success: true });
});

/**
 * @swagger
 * /vehicles/{id}/location-history:
 *   get:
 *     summary: Get location history for trip playback
 *     tags: [Fleet]
 */
router.get('/:id/location-history', async (req: AuthRequest, res: Response) => {
  const { from, to } = req.query as Record<string, string>;
  const where: any = { vehicleId: req.params.id };
  if (from) where.timestamp = { gte: new Date(from) };
  if (to) where.timestamp = { ...(where.timestamp || {}), lte: new Date(to) };

  const history = await prisma.locationHistory.findMany({
    where,
    orderBy: { timestamp: 'asc' },
    take: 10000, // Cap to avoid huge payloads
  });

  return res.json(history);
});

/**
 * @swagger
 * /vehicles/{id}/scorecard:
 *   get:
 *     summary: Get driver scorecard for a vehicle
 *     tags: [Fleet]
 */
router.get('/:id/scorecard', async (req: AuthRequest, res: Response) => {
  const vehicle = await prisma.vehicle.findUnique({
    where: { id: req.params.id },
    select: { assignedStaffId: true, assignedDriver: { select: { firstName: true, lastName: true, driverScorecard: true } } },
  });
  if (!vehicle) return res.status(404).json({ error: 'Vehicle not found' });
  return res.json(vehicle.assignedDriver);
});

/**
 * @swagger
 * /vehicles/{id}/driver-event:
 *   post:
 *     summary: Record a driver behavior event (harsh braking, speeding, etc.)
 *     tags: [Fleet]
 */
router.post('/:id/driver-event', async (req: AuthRequest, res: Response) => {
  const { event, severity } = req.body; // event: HARSH_BRAKE | HARSH_ACCEL | SPEEDING | IDLE
  const vehicle = await prisma.vehicle.findUnique({
    where: { id: req.params.id },
    select: { assignedStaffId: true },
  });
  if (!vehicle?.assignedStaffId) return res.status(404).json({ error: 'No driver assigned' });

  const scorecard = await prisma.driverScorecard.findUnique({ where: { driverId: vehicle.assignedStaffId } });
  if (!scorecard) return res.status(404).json({ error: 'Scorecard not found' });

  const DEDUCTIONS: Record<string, number> = { HARSH_BRAKE: 2, HARSH_ACCEL: 1, SPEEDING: 3, IDLE: 0.5 };
  const deduction = DEDUCTIONS[event] || 1;
  const newScore = Math.max(0, scorecard.overallScore - deduction);

  await prisma.driverScorecard.update({
    where: { driverId: vehicle.assignedStaffId },
    data: {
      overallScore: newScore,
      harshBraking: event === 'HARSH_BRAKE' ? { increment: 1 } : undefined,
      harshAccel: event === 'HARSH_ACCEL' ? { increment: 1 } : undefined,
      speedingEvents: event === 'SPEEDING' ? { increment: 1 } : undefined,
      idleEvents: event === 'IDLE' ? { increment: 1 } : undefined,
    },
  });

  return res.json({ event, newScore, deduction });
});

/**
 * @swagger
 * /vehicles/{id}/dashcam-alert:
 *   post:
 *     summary: Record AI dashcam alert (collision, drowsiness, etc.)
 *     tags: [Fleet]
 */
router.post('/:id/dashcam-alert', async (req: AuthRequest, res: Response) => {
  const { type, severity, imageUrl, videoUrl, lat, lng } = req.body;
  const alert = await prisma.dashcamAlert.create({
    data: { vehicleId: req.params.id, type, severity: severity || 'MEDIUM', imageUrl, videoUrl, lat, lng },
  });

  emitToBusiness(req.user!.businessId, 'dashcam:alert', { ...alert, vehicleId: req.params.id });
  return res.status(201).json(alert);
});

export default router;
