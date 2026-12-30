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
    const rawHeader = socket.handshake.headers?.authorization;
    const token =
      socket.handshake.auth?.token ||
      (typeof rawHeader === 'string' && rawHeader.startsWith('Bearer ') ? rawHeader.slice(7) : undefined);
    if (!token || typeof token !== 'string') return next(new Error('Authentication required'));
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

/** Immediately notify and disconnect all active sockets for a removed/deactivated user. */
export function disconnectUser(userId: string) {
  if (!io) return;
  io.to(`user:${userId}`).emit('auth:revoked', {
    reason: 'Your access has been removed by the owner.',
  });
  io.in(`user:${userId}`).disconnectSockets(true);
  onlineUsers.delete(userId);
}
