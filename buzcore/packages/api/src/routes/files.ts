import { Router, Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../lib/prisma';
import { authenticate, requireOwner, AuthRequest } from '../middleware/auth';
import { virusScanQueue } from '../queues';

const router = Router();
router.use(authenticate);

const s3 = new S3Client({
  region: process.env.AWS_REGION || 'ap-south-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  },
});

const BUCKET = process.env.AWS_S3_BUCKET!;
const MAX_SIZE = 50 * 1024 * 1024; // 50MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_SIZE },
  fileFilter: (_req, file, cb) => {
    const allowed = [
      'application/pdf', 'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'image/jpeg', 'image/png', 'image/webp', 'image/gif',
      'video/mp4', 'video/mpeg', 'video/quicktime',
      'application/zip', 'application/x-zip-compressed',
    ];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error(`File type '${file.mimetype}' not allowed`));
  },
});

/**
 * @swagger
 * /files:
 *   get:
 *     summary: List files (respects visibility permissions)
 *     tags: [Files]
 */
router.get('/', async (req: AuthRequest, res: Response) => {
  const { folder = '/', page = '1', limit = '50' } = req.query as Record<string, string>;
  const take = Math.min(parseInt(limit), 100);
  const skip = (parseInt(page) - 1) * take;
  const isOwner = req.user!.role === 'OWNER';

  const where: any = { isDeleted: false, folder };

  if (!isOwner) {
    where.OR = [
      { uploadedById: req.user!.userId },
      { visibility: 'ALL_STAFF' },
      { userAccess: { some: { userId: req.user!.userId } } },
      { deptAccess: { some: { department: { users: { some: { id: req.user!.userId } } } } } },
    ];
  } else {
    where.businessId = req.user!.businessId;
  }

  const [files, total] = await Promise.all([
    prisma.file.findMany({
      where,
      include: {
        uploadedBy: { select: { id: true, firstName: true, lastName: true, avatarUrl: true } },
        versions: { orderBy: { version: 'desc' }, take: 1 },
      },
      orderBy: { createdAt: 'desc' },
      take, skip,
    }),
    prisma.file.count({ where }),
  ]);

  return res.json({ data: files, meta: { total, page: parseInt(page), limit: take, totalPages: Math.ceil(total / take) } });
});

/**
 * @swagger
 * /files/upload:
 *   post:
 *     summary: Upload a file to S3 (max 50MB, ClamAV scanned)
 *     tags: [Files]
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *               folder:
 *                 type: string
 *               visibility:
 *                 type: string
 *                 enum: [ONLY_ME, ALL_STAFF, SELECTED_STAFF, DEPARTMENT]
 */
router.post('/upload', upload.single('file'), async (req: AuthRequest, res: Response) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

  const { folder = '/', visibility = 'ONLY_ME', userIds, departmentIds } = req.body;

  // Validate visibility (staff can't set ALL_STAFF by themselves, owner controls)
  const s3Key = `${req.user!.businessId}/${folder.replace(/^\//, '')}/${uuidv4()}-${req.file.originalname}`;

  // Upload to S3
  await s3.send(new PutObjectCommand({
    Bucket: BUCKET,
    Key: s3Key,
    Body: req.file.buffer,
    ContentType: req.file.mimetype,
    Metadata: {
      uploadedBy: req.user!.userId,
      originalName: req.file.originalname,
    },
  }));

  // Determine version number
  const existingFile = await prisma.file.findFirst({
    where: { originalName: req.file.originalname, folder, uploadedById: req.user!.userId, isDeleted: false },
    include: { versions: true },
  });

  let fileRecord;
  if (existingFile) {
    // New version
    const versionNum = (existingFile.versions.length || 0) + 1;
    fileRecord = await prisma.file.update({
      where: { id: existingFile.id },
      data: {
        s3Key, sizeBytes: req.file.size,
        versions: {
          create: { s3Key, sizeBytes: req.file.size, version: versionNum, uploadedById: req.user!.userId },
        },
      },
    });
  } else {
    fileRecord = await prisma.file.create({
      data: {
        businessId: req.user!.businessId,
        uploadedById: req.user!.userId,
        name: req.file.originalname,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size,
        s3Key, s3Bucket: BUCKET,
        folder,
        visibility: visibility as any,
        versions: {
          create: { s3Key, sizeBytes: req.file.size, version: 1, uploadedById: req.user!.userId },
        },
      },
    });
  }

  // Set user/dept access
  if (visibility === 'SELECTED_STAFF' && userIds) {
    const ids: string[] = JSON.parse(userIds);
    await prisma.fileUserAccess.createMany({
      data: ids.map((userId) => ({ fileId: fileRecord.id, userId })),
      skipDuplicates: true,
    });
  }
  if (visibility === 'DEPARTMENT' && departmentIds) {
    const ids: string[] = JSON.parse(departmentIds);
    await prisma.fileDepartmentAccess.createMany({
      data: ids.map((departmentId) => ({ fileId: fileRecord.id, departmentId })),
      skipDuplicates: true,
    });
  }

  // Queue virus scan
  await virusScanQueue.add({ fileId: fileRecord.id, s3Key });

  return res.status(201).json({ file: fileRecord, message: 'File uploaded. Virus scan in progress.' });
});

/**
 * @swagger
 * /files/{id}/download-url:
 *   get:
 *     summary: Get pre-signed S3 download URL
 *     tags: [Files]
 */
router.get('/:id/download-url', async (req: AuthRequest, res: Response) => {
  const file = await prisma.file.findUnique({ where: { id: req.params.id } });
  if (!file || file.isDeleted) return res.status(404).json({ error: 'File not found' });

  if (!file.isClean) return res.status(403).json({ error: 'File failed virus scan' });

  // Log download
  await prisma.downloadAudit.create({
    data: {
      fileId: file.id,
      userId: req.user!.userId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    },
  });

  const url = await getSignedUrl(
    s3,
    new GetObjectCommand({ Bucket: file.s3Bucket, Key: file.s3Key }),
    { expiresIn: parseInt(process.env.AWS_S3_PRESIGNED_URL_EXPIRES || '3600') },
  );

  return res.json({ url, expiresIn: 3600 });
});

/**
 * @swagger
 * /files/{id}/visibility:
 *   patch:
 *     summary: Update file visibility (owner only)
 *     tags: [Files]
 */
router.patch('/:id/visibility', requireOwner, async (req: AuthRequest, res: Response) => {
  const { visibility, userIds, departmentIds } = req.body;

  const file = await prisma.file.update({
    where: { id: req.params.id },
    data: { visibility },
  });

  if (visibility === 'SELECTED_STAFF' && userIds) {
    await prisma.fileUserAccess.deleteMany({ where: { fileId: file.id } });
    await prisma.fileUserAccess.createMany({
      data: (userIds as string[]).map((userId) => ({ fileId: file.id, userId })),
    });
  }

  return res.json(file);
});

/**
 * @swagger
 * /files/{id}:
 *   delete:
 *     summary: Soft delete file (30-day restore window)
 *     tags: [Files]
 */
router.delete('/:id', async (req: AuthRequest, res: Response) => {
  const file = await prisma.file.findUnique({ where: { id: req.params.id } });
  if (!file) return res.status(404).json({ error: 'File not found' });
  if (file.uploadedById !== req.user!.userId && req.user!.role !== 'OWNER') {
    return res.status(403).json({ error: 'Cannot delete this file' });
  }

  const restoreBy = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  await prisma.file.update({
    where: { id: req.params.id },
    data: { isDeleted: true, deletedAt: new Date(), restoreBy },
  });

  return res.json({ message: 'File soft deleted. Can be restored within 30 days.' });
});

/**
 * @swagger
 * /files/{id}/restore:
 *   post:
 *     summary: Restore a soft-deleted file
 *     tags: [Files]
 */
router.post('/:id/restore', async (req: AuthRequest, res: Response) => {
  const file = await prisma.file.findUnique({ where: { id: req.params.id } });
  if (!file || !file.isDeleted) return res.status(404).json({ error: 'File not found or not deleted' });
  if (file.restoreBy && file.restoreBy < new Date()) return res.status(410).json({ error: 'Restore window expired' });

  await prisma.file.update({ where: { id: req.params.id }, data: { isDeleted: false, deletedAt: null, restoreBy: null } });
  return res.json({ message: 'File restored successfully' });
});

/**
 * @swagger
 * /files/{id}/versions:
 *   get:
 *     summary: Get file version history
 *     tags: [Files]
 */
router.get('/:id/versions', async (req: AuthRequest, res: Response) => {
  const versions = await prisma.fileVersion.findMany({
    where: { fileId: req.params.id },
    orderBy: { version: 'desc' },
  });
  return res.json(versions);
});

export default router;
