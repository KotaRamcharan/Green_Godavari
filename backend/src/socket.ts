import { Server as HttpServer } from 'http';
import { Server as SocketServer, Socket } from 'socket.io';
import { verifyAccessToken } from './lib/jwt';
import { prisma } from './lib/prisma';
import { logger } from './lib/logger';
import { isOriginAllowed } from './lib/cors';

export let io: SocketServer;

// Track online users: userId → Set<socketId>
const onlineUsers = new Map<string, Set<string>>();

export function initSocket(server: HttpServer) {
  io = new SocketServer(server, {
    cors: {
      origin: (origin, callback) => {
        if (isOriginAllowed(origin)) return callback(null, true);
        return callback(new Error('Not allowed by CORS'));
      },
      credentials: true,
    },
    pingTimeout: 30000,
    pingInterval: 10000,
  });

  // ─── Auth Middleware ───────────────────────────────────────
  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.slice(7);
    if (!token) return next(new Error('Authentication required'));
    try {
      const payload = verifyAccessToken(token);
      const user = await prisma.user.findUnique({
        where: { id: payload.userId },
        select: { isActive: true },
      });
      if (!user || !user.isActive) {
        return next(new Error('Account removed or deactivated'));
      }
      (socket as any).user = payload;
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const user = (socket as any).user;
    logger.info(`Socket connected: ${user.userId} (${user.role})`);

    // Track online status
    if (!onlineUsers.has(user.userId)) onlineUsers.set(user.userId, new Set());
    onlineUsers.get(user.userId)!.add(socket.id);

    // Join business room
    socket.join(`business:${user.businessId}`);
    socket.join(`user:${user.userId}`);

    // Broadcast online presence
    io.to(`business:${user.businessId}`).emit('user:online', { userId: user.userId });

    // ─── 1-to-1 Message ─────────────────────────────────────
    socket.on('message:send', async (data: { receiverId: string; content: string; type?: string }) => {
      try {
        const message = await prisma.message.create({
          data: {
            businessId: user.businessId,
            senderId: user.userId,
            receiverId: data.receiverId,
            content: data.content,
            type: (data.type as any) || 'TEXT',
          },
          include: { sender: { select: { firstName: true, lastName: true, avatarUrl: true } } },
        });
        io.to(`user:${data.receiverId}`).emit('message:new', message);
        socket.emit('message:sent', message);
      } catch (err) {
        socket.emit('error', { message: 'Failed to send message' });
      }
    });

    // ─── Mark Message Read ───────────────────────────────────
    socket.on('message:read', async (data: { messageId: string }) => {
      await prisma.message.update({
        where: { id: data.messageId },
        data: { isRead: true, readAt: new Date() },
      });
      socket.broadcast.emit('message:read', { messageId: data.messageId });
    });

    // ─── Broadcast Announcement ──────────────────────────────
    socket.on('announcement:broadcast', async (data: { title: string; content: string }) => {
      if (user.role !== 'OWNER' && user.role !== 'ADMIN') return;
      const ann = await prisma.announcement.create({
        data: { businessId: user.businessId, title: data.title, content: data.content, postedById: user.userId },
      });
      io.to(`business:${user.businessId}`).emit('announcement:new', ann);
    });

    // ─── Typing Indicator ────────────────────────────────────
    socket.on('typing:start', (data: { receiverId: string }) => {
      io.to(`user:${data.receiverId}`).emit('typing:start', { senderId: user.userId });
    });
    socket.on('typing:stop', (data: { receiverId: string }) => {
      io.to(`user:${data.receiverId}`).emit('typing:stop', { senderId: user.userId });
    });

    // ─── Disconnect ──────────────────────────────────────────
    socket.on('disconnect', () => {
      const sockets = onlineUsers.get(user.userId);
      sockets?.delete(socket.id);
      if (!sockets?.size) {
        onlineUsers.delete(user.userId);
        io.to(`business:${user.businessId}`).emit('user:offline', { userId: user.userId });
        prisma.user.update({ where: { id: user.userId }, data: { lastSeenAt: new Date() } }).catch(() => {});
      }
      logger.info(`Socket disconnected: ${user.userId}`);
    });
  });

  logger.info('⚡ Socket.io initialized');
  return io;
}

export function getOnlineUsers(_businessId: string): string[] {
  // Returns array of online userIds (simplified — in prod use Redis pub/sub)
  return Array.from(onlineUsers.keys());
}

export function emitToUser(userId: string, event: string, data: unknown) {
  io?.to(`user:${userId}`).emit(event, data);
}

export function emitToBusiness(businessId: string, event: string, data: unknown) {
  io?.to(`business:${businessId}`).emit(event, data);
}

/** Immediately notify and disconnect all active sockets for a removed/deactivated user. */
export function disconnectUser(userId: string) {
  if (!io) return;
  io.to(`user:${userId}`).emit('auth:revoked', {
    reason: 'Your access has been removed by the owner.',
  });
  io.in(`user:${userId}`).disconnectSockets(true);
  onlineUsers.delete(userId);
}
