import { Router, Response } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate, requireOwner, AuthRequest } from '../middleware/auth';

export const tasksRouter = Router();
tasksRouter.use(authenticate);

tasksRouter.get('/', async (req: AuthRequest, res: Response) => {
  const { status, page = '1' } = req.query as Record<string, string>;
  const isOwner = req.user!.role === 'OWNER';
  const where: any = {};
  if (status) where.status = status;
  if (!isOwner) where.assignments = { some: { userId: req.user!.userId } };
  const tasks = await prisma.task.findMany({
    where, orderBy: { createdAt: 'desc' }, take: 30, skip: (parseInt(page) - 1) * 30,
    include: { assignments: { include: { user: { select: { id: true, firstName: true, lastName: true, avatarUrl: true } } } } },
  });
  return res.json(tasks);
});

tasksRouter.post('/', requireOwner, async (req: AuthRequest, res: Response) => {
  const { title, description, priority, status, dueDate, assigneeIds } = req.body;
  if (!title) return res.status(400).json({ error: 'title required' });
  const task = await prisma.task.create({
    data: {
      businessId: req.user!.businessId, title, description,
      priority: priority || 'MEDIUM', status: status || 'TODO',
      dueDate: dueDate ? new Date(dueDate) : undefined,
      createdById: req.user!.userId,
      assignments: assigneeIds?.length ? { create: (assigneeIds as string[]).map((userId: string) => ({ userId })) } : undefined,
    },
    include: { assignments: { include: { user: { select: { id: true, firstName: true, lastName: true } } } } },
  });
  return res.status(201).json(task);
});

tasksRouter.patch('/:id/status', async (req: AuthRequest, res: Response) => {
  const { status } = req.body;
  const task = await prisma.task.update({ where: { id: req.params.id }, data: { status } });
  return res.json(task);
});

tasksRouter.delete('/:id', requireOwner, async (req: AuthRequest, res: Response) => {
  await prisma.task.update({ where: { id: req.params.id }, data: { status: 'CANCELLED' } });
  return res.json({ message: 'Task cancelled' });
});

export default tasksRouter;
