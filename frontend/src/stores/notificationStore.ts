import { create } from 'zustand';

export type NotificationType = 'success' | 'info' | 'warning' | 'error';

export interface ScreenPopup {
  id: string;
  title: string;
  message: string;
  type: NotificationType;
  timestamp: string;
  duration?: number;
}

export interface ScreenNotification {
  id: string;
  title: string;
  message: string;
  type: NotificationType;
  timestamp: string;
  isRead: boolean;
}

export interface NotificationPreferences {
  screenPopups: boolean;
  soundEnabled: boolean;
  bellCenter: boolean;
  ledgerAlerts: boolean;
  attendanceAlerts: boolean;
  invoiceAlerts: boolean;
  stockAlerts: boolean;
}

interface NotificationState {
  popups: ScreenPopup[];
  notifications: ScreenNotification[];
  preferences: NotificationPreferences;
  isBellOpen: boolean;

  // Actions
  triggerScreenPopup: (params: {
    title: string;
    message: string;
    type?: NotificationType;
    duration?: number;
  }) => void;
  dismissPopup: (id: string) => void;
  toggleBell: (open?: boolean) => void;
  markAllAsRead: () => void;
  markAsRead: (id: string) => void;
  clearAll: () => void;
  updatePreferences: (prefs: Partial<NotificationPreferences>) => void;
}

// Gentle in-browser synthesized audio chime
function playChime() {
  try {
    const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12); // A5

    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  } catch {
    // ignore audio autoplay policy blocks
  }
}

export const useNotificationStore = create<NotificationState>((set, get) => ({
  popups: [],
  notifications: [
    {
      id: 'init-1',
      title: 'Cloud Storage Active',
      message: 'All business data is operating strictly against Supabase Cloud.',
      type: 'success',
      timestamp: 'Just now',
      isRead: false,
    },
    {
      id: 'init-2',
      title: 'Screen Pop-ups Enabled',
      message: 'Twilio SMS/WhatsApp removed. Alerts now pop directly to screen.',
      type: 'info',
      timestamp: 'Just now',
      isRead: false,
    },
  ],
  preferences: {
    screenPopups: true,
    soundEnabled: true,
    bellCenter: true,
    ledgerAlerts: true,
    attendanceAlerts: true,
    invoiceAlerts: true,
    stockAlerts: true,
  },
  isBellOpen: false,

  triggerScreenPopup: ({ title, message, type = 'info', duration = 4000 }) => {
    const id = 'popup-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6);
    const newPopup: ScreenPopup = {
      id,
      title,
      message,
      type,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      duration,
    };

    const newNotification: ScreenNotification = {
      id: 'notif-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      title,
      message,
      type,
      timestamp: 'Just now',
      isRead: false,
    };

    const { preferences } = get();

    if (preferences.soundEnabled) {
      playChime();
    }

    set((state) => ({
      popups: preferences.screenPopups ? [newPopup, ...state.popups].slice(0, 4) : state.popups,
      notifications: [newNotification, ...state.notifications].slice(0, 30),
    }));

    if (duration > 0 && preferences.screenPopups) {
      setTimeout(() => {
        get().dismissPopup(id);
      }, duration);
    }
  },

  dismissPopup: (id) => {
    set((state) => ({
      popups: state.popups.filter((p) => p.id !== id),
    }));
  },

  toggleBell: (open) => {
    set((state) => ({
      isBellOpen: open !== undefined ? open : !state.isBellOpen,
    }));
  },

  markAllAsRead: () => {
    set((state) => ({
      notifications: state.notifications.map((n) => ({ ...n, isRead: true })),
    }));
  },

  markAsRead: (id) => {
    set((state) => ({
      notifications: state.notifications.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
    }));
  },

  clearAll: () => {
    set({ notifications: [], popups: [] });
  },

  updatePreferences: (prefs) => {
    set((state) => ({
      preferences: { ...state.preferences, ...prefs },
    }));
  },
}));
