import axios from 'axios';
import type { QueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/stores';
import { disconnectSocket } from './socket';
import { clearWorkingDaysCache } from './workingDays';

const BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

const AUTH_NO_REFRESH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/change-password',
];

export function clearLocalSessionCaches(queryClient?: QueryClient): void {
  clearWorkingDaysCache();
  queryClient?.clear();
  if (typeof caches !== 'undefined') {
    caches.delete('greengodavari-api-cache').catch(() => {});
  }
}

export function performLogout(queryClient?: QueryClient): void {
  const { refreshToken, accessToken, logout } = useAuthStore.getState();
  // Best-effort server-side refresh token revocation before clearing local credentials
  if (accessToken && refreshToken) {
    axios
      .post(
        `${BASE_URL}/auth/logout`,
        { refreshToken },
        { headers: { Authorization: `Bearer ${accessToken}` }, timeout: 5000 },
      )
      .catch(() => {});
  }
  disconnectSocket();
  clearLocalSessionCaches(queryClient);
  logout();
}

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 45000, // Accommodates Render free-tier cold starts (~25–40s)
  headers: { 'Content-Type': 'application/json' },
});

// ─── Request Interceptor — attach token + business id ────────
api.interceptors.request.use((config) => {
  const { accessToken, user } = useAuthStore.getState();
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  if (user?.businessId) config.headers['X-Business-Id'] = user.businessId;
  return config;
});

// ─── Response Interceptor — auto refresh on 401 ──────────────
let refreshPromise: Promise<string> | null = null;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (!originalRequest) return Promise.reject(error);

    if (error.response?.status === 401 && error.response?.data?.code === 'ACCOUNT_REVOKED') {
      disconnectSocket();
      clearLocalSessionCaches();
      useAuthStore.getState().logout();
      if (window.location.pathname !== '/login') {
        window.location.href = '/login?reason=removed';
      }
      return Promise.reject(error);
    }

    const reqUrl = String(originalRequest.url || '');
    const skipRefresh = AUTH_NO_REFRESH_PATHS.some((p) => reqUrl.includes(p));

    if (error.response?.status === 401 && !skipRefresh && !originalRequest._retry) {
      originalRequest._retry = true;
      const { refreshToken, setAccessToken, logout } = useAuthStore.getState();

      if (!refreshToken) {
        disconnectSocket();
        clearLocalSessionCaches();
        logout();
        return Promise.reject(error);
      }

      if (!refreshPromise) {
        refreshPromise = axios
          .post(`${BASE_URL}/auth/refresh`, { refreshToken })
          .then((res) => res.data.accessToken)
          .finally(() => { refreshPromise = null; });
      }

      try {
        const newToken = await refreshPromise;
        setAccessToken(newToken);
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return api(originalRequest);
      } catch {
        disconnectSocket();
        clearLocalSessionCaches();
        logout();
        if (window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
        return Promise.reject(error);
      }
    }

    return Promise.reject(error);
  },
);

export default api;

// ─── Typed API Helpers ────────────────────────────────────────

export const authApi = {
  login: (email: string, password: string) =>
    api.post('/auth/login', { email, password }),
  register: (data: object) => api.post('/auth/register', data),
  logout: (refreshToken?: string | null) => api.post('/auth/logout', { refreshToken }),
  me: () => api.get('/auth/me'),
  changePassword: (currentPassword: string, newPassword: string) =>
    api.post('/auth/change-password', { currentPassword, newPassword }),
  forgotPassword: (email: string) =>
    api.post('/auth/forgot-password', { email }),
  resetPassword: (email: string, otp: string, newPassword: string) =>
    api.post('/auth/reset-password', { email, otp, newPassword }),
};

export const dashboardApi = {
  overview: () => api.get('/dashboard/overview'),
};

export const attendanceApi = {
  list: (params?: object) => api.get('/attendance', { params }),
  summary: (staffId: string, month: number, year: number) =>
    api.get(`/attendance/summary/${staffId}`, { params: { month, year } }),
  updateStatus: (id: string, data: { status: string; notes?: string; checkIn?: string; checkOut?: string }) =>
    api.patch(`/attendance/${id}`, data),
  override: (data: { staffId: string; date?: string; status: string; notes?: string; checkIn?: string; checkOut?: string }) =>
    api.post('/attendance/override', data),
  bulkMark: (data: { date?: string; records: Array<{ staffId: string; status: string; notes?: string; checkIn?: string; checkOut?: string }> }) =>
    api.post('/attendance/bulk-mark', data),
  delete: (id: string) => api.delete(`/attendance/${id}`),
};

export const ledgerApi = {
  list: (params?: object) => api.get('/ledger', { params }),
  create: (data: object) => api.post('/ledger', data),
  deleteEntry: (id: string) => api.delete(`/ledger/${encodeURIComponent(id)}`),
  getCustomers: () => api.get('/ledger/customers'),
  createCustomer: (data: { name: string; phone?: string; address?: string; village?: string; city?: string; creditLimit?: number; category?: string }) =>
    api.post('/ledger/customers', data),
  statement: (entityId: string, params?: object) => api.get(`/ledger/statement/${entityId}`, { params }),
  deleteCustomer: (customerName: string) =>
    api.delete(`/ledger/customer/${encodeURIComponent(customerName)}`),
  deleteCustomerById: (id: string) =>
    api.delete(`/ledger/customer-by-id/${encodeURIComponent(id)}`),
  updateCustomer: (customerName: string, data: object) =>
    api.patch(`/ledger/customer/${encodeURIComponent(customerName)}`, data),
  updateCustomerById: (id: string, data: object) =>
    api.patch(`/ledger/customer-by-id/${encodeURIComponent(id)}`, data),
};

export const inventoryApi = {
  list: (params?: object) => api.get('/inventory', { params }),
  lowStock: () => api.get('/inventory/low-stock'),
  history: (params?: { itemId?: string; type?: string; limit?: number }) =>
    api.get('/inventory/history', { params }),
  create: (data: object) => api.post('/inventory', data),
  updateStock: (id: string, data: object) => api.put(`/inventory/${id}/stock`, data),
  delete: (id: string) => api.delete(`/inventory/${encodeURIComponent(id)}`),
};

export const usersApi = {
  list: (params?: object) => api.get('/users', { params }),
  create: (data: object) => api.post('/users', data),
  delete: (id: string) => api.delete(`/users/${id}`),
};

export const payrollApi = {
  summary: (month: number, year: number) =>
    api.get('/payroll/summary', { params: { month, year } }),
  payments: (params?: { staffId?: string; month?: number; year?: number; allTime?: boolean; limit?: number }) =>
    api.get('/payroll/payments', { params }),
  recordPayment: (data: { staffId: string; amount: number; paidAt?: string; method: 'CASH' | 'UPI' | 'BANK'; note?: string }) =>
    api.post('/payroll/payments', data),
  deletePayment: (id: string) => api.delete(`/payroll/payments/${id}`),
};

// ─── Business / Settings ────────────────────────────────────
export const businessApi = {
  get: () => api.get('/business/settings'),
  update: (data: object) => api.patch('/business/settings', data),
  getWorkingDays: (year: number, month: number) =>
    api.get('/business/working-days', { params: { year, month } }),
  saveWorkingDays: (config: {
    year: number;
    month: number;
    targetWorkingDays: number;
    weeklyOffDays: number[];
    overrides: Record<string, { type: string; label: string }>;
    policyName: string;
  }) => api.put('/business/working-days', config),
};

// ─── Permission Engine ───────────────────────────────────────
export const permissionsApi = {
  getStaffPermissions: (userId: string) => api.get(`/permissions/${userId}`),
  setStaffPermissions: (userId: string, data: object) => api.put(`/permissions/${userId}`, data),
};

