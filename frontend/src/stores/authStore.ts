import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { User } from '@/types';

export interface AuthState {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  isLoading: boolean;
  setAuth: (user: User, accessToken: string, refreshToken: string) => void;
  updateUser: (partial: Partial<User>) => void;
  setAccessToken: (token: string) => void;
  logout: () => void;
  hasPermission: (permission: string) => boolean;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      isLoading: false,

      setAuth: (user, accessToken, refreshToken) =>
        set({ user, accessToken, refreshToken }),

      updateUser: (partial) =>
        set((state) => ({ user: state.user ? { ...state.user, ...partial } : null })),

      setAccessToken: (token) => set({ accessToken: token }),

      logout: () => set({ user: null, accessToken: null, refreshToken: null }),

      hasPermission: (permission) => {
        const { user } = get();
        if (!user) return false;
        if (user.role === 'OWNER' || user.role === 'ADMIN') return true;
        return user.permissions.includes(permission);
      },
    }),
    {
      name: 'greengodavari-auth',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        user: state.user,
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
      }),
      onRehydrateStorage: () => (state) => {
        // Automatically clear any legacy demo/mock credentials from localStorage
        if (
          state?.user?.id?.startsWith('mock-') ||
          state?.user?.email?.includes('buzcore.com') ||
          state?.accessToken?.startsWith('dev-mock')
        ) {
          state.logout();
        }
        // Eradicate all local business data from localStorage so app operates strictly on Supabase Cloud
        try {
          localStorage.removeItem('buzcore_local_ledger_entries');
          localStorage.removeItem('buzcore_local_staff_members');
          localStorage.removeItem('buzcore_working_days_configs');
          localStorage.removeItem('greengodavari_local_ledger_entries');
          localStorage.removeItem('greengodavari_local_staff_members');
          localStorage.removeItem('greengodavari_working_days_configs');
        } catch { /* ignore */ }
      },
    },
  ),
);
