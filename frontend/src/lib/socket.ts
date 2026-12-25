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

export function getSocket(): Socket | null {
  return socket;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}


export function onNewMessage(callback: (msg: any) => void) {
  socket?.on('message:new', callback);
  return () => socket?.off('message:new', callback);
}

export function onAnnouncement(callback: (ann: any) => void) {
  socket?.on('announcement:new', callback);
  return () => socket?.off('announcement:new', callback);
}

export function onUserOnline(callback: (data: { userId: string }) => void) {
  socket?.on('user:online', callback);
  return () => socket?.off('user:online', callback);
}

export function onUserOffline(callback: (data: { userId: string }) => void) {
  socket?.on('user:offline', callback);
  return () => socket?.off('user:offline', callback);
}

export function sendMessage(receiverId: string, content: string) {
  socket?.emit('message:send', { receiverId, content });
}

export function broadcastAnnouncement(title: string, content: string) {
  socket?.emit('announcement:broadcast', { title, content });
}

export function sendTypingStart(receiverId: string) {
  socket?.emit('typing:start', { receiverId });
}

export function sendTypingStop(receiverId: string) {
  socket?.emit('typing:stop', { receiverId });
}
