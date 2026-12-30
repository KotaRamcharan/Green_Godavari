import { io, Socket } from 'socket.io-client';
import { useAuthStore } from '@/stores';
import { clearWorkingDaysCache } from './workingDays';

let socket: Socket | null = null;
let activeToken: string | null = null;

function handleForcedSignOut() {
  clearWorkingDaysCache();
  if (typeof caches !== 'undefined') {
    caches.delete('greengodavari-api-cache').catch(() => {});
  }
  useAuthStore.getState().logout();
  disconnectSocket();
  if (window.location.pathname !== '/login') {
    window.location.href = '/login?reason=removed';
  }
}

export function initSocket(token: string): Socket {
  if (socket && activeToken === token) return socket;
  if (socket) disconnectSocket();

  activeToken = token;
  socket = io(import.meta.env.VITE_SOCKET_URL || '', {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnectionAttempts: 5,
    reconnectionDelay: 2000,
  });

  socket.on('connect', () => {
    if (import.meta.env.DEV) console.log('⚡ Socket connected:', socket?.id);
  });
  socket.on('disconnect', (reason) => {
    if (import.meta.env.DEV) console.log('Socket disconnected:', reason);
  });
  socket.on('connect_error', (err) => {
    if (import.meta.env.DEV) console.error('Socket error:', err.message);
    if (/removed|deactivated/i.test(err.message)) {
      handleForcedSignOut();
    }
  });
  socket.on('auth:revoked', () => {
    handleForcedSignOut();
  });

  return socket;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
  activeToken = null;
}
