import { io, Socket } from 'socket.io-client';
import { useAuthStore } from '@/stores';

let socket: Socket | null = null;

export function initSocket(token: string): Socket {
  if (socket?.connected) return socket;

  socket = io(import.meta.env.VITE_SOCKET_URL || '', {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnectionAttempts: 5,
    reconnectionDelay: 2000,
  });

  socket.on('connect', () => console.log('⚡ Socket connected:', socket?.id));
  socket.on('disconnect', (reason) => console.log('Socket disconnected:', reason));
  socket.on('connect_error', (err) => {
    console.error('Socket error:', err.message);
    if (/removed|deactivated/i.test(err.message)) {
      useAuthStore.getState().logout();
      disconnectSocket();
      window.location.href = '/login?reason=removed';
    }
  });
  socket.on('auth:revoked', () => {
    useAuthStore.getState().logout();
    disconnectSocket();
    window.location.href = '/login?reason=removed';
  });

  return socket;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}
