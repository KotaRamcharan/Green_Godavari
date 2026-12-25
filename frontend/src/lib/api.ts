import axios from 'axios';
import { useAuthStore } from '@/stores';
import { disconnectSocket } from './socket';

const BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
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

    if (error.response?.status === 401 && error.response?.data?.code === 'ACCOUNT_REVOKED') {
      useAuthStore.getState().logout();
      disconnectSocket();
      if (window.location.pathname !== '/login') {
        window.location.href = '/login?reason=removed';
      }
      return Promise.reject(error);
    }

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      const { refreshToken, setAccessToken, logout } = useAuthStore.getState();

      if (!refreshToken) { logout(); disconnectSocket(); return Promise.reject(error); }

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
        logout();
        disconnectSocket();
        window.location.href = '/login';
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
  refresh: (refreshToken: string) => api.post('/auth/refresh', { refreshToken }),
  logout: (refreshToken: string) => api.post('/auth/logout', { refreshToken }),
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
  revenueTrend: () => api.get('/dashboard/revenue-trend'),
};

export const attendanceApi = {
  list: (params?: object) => api.get('/attendance', { params }),
  heatmap: (staffId: string) => api.get(`/attendance/heatmap/${staffId}`),
  mark: (data: object) => api.post('/attendance/mark', data),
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
  getCustomers: () => api.get('/ledger/customers'),
  createCustomer: (data: { name: string; phone?: string; address?: string; village?: string; city?: string; creditLimit?: number; category?: string }) =>
    api.post('/ledger/customers', data),
  balance: (entityId: string) => api.get(`/ledger/balance/${entityId}`),
  statement: (entityId: string, params?: object) => api.get(`/ledger/statement/${entityId}`, { params }),
  sendReminder: (entityId: string) => api.post(`/ledger/send-reminder/${entityId}`),
  deleteCustomer: (customerName: string) =>
    api.delete(`/ledger/customer/${encodeURIComponent(customerName)}`),
  updateCustomer: (customerName: string, data: object) =>
    api.patch(`/ledger/customer/${encodeURIComponent(customerName)}`, data),
};

export const invoicesApi = {
  list: (params?: object) => api.get('/invoices', { params }),
  create: (data: object) => api.post('/invoices', data),
  get: (id: string) => api.get(`/invoices/${id}`),
  updateStatus: (id: string, status: string) => api.patch(`/invoices/${id}/status`, { status }),
  recordPayment: (id: string, data: object) => api.post(`/invoices/${id}/payment`, data),
  getUpiLink: (id: string) => api.get(`/invoices/${id}/upi-link`),
};

export const inventoryApi = {
  list: (params?: object) => api.get('/inventory', { params }),
  lowStock: () => api.get('/inventory/low-stock'),
  create: (data: object) => api.post('/inventory', data),
  updateStock: (id: string, data: object) => api.put(`/inventory/${id}/stock`, data),
};




export const usersApi = {
  list: (params?: object) => api.get('/users', { params }),
  create: (data: object) => api.post('/users', data),
  get: (id: string) => api.get(`/users/${id}`),
  update: (id: string, data: object) => api.patch(`/users/${id}`, data),
  resetPassword: (id: string) => api.post(`/users/${id}/reset-password`),
  deactivate: (id: string) => api.post(`/users/${id}/deactivate`),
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
  myPayments: (month: number, year: number) =>
    api.get('/payroll/my-payments', { params: { month, year } }),
  list: (params?: object) => api.get('/payroll', { params }),
  myLatest: () => api.get('/payroll/my-latest'),
  calculate: (staffId: string, month: number, year: number) =>
    api.post(`/payroll/calculate/${staffId}`, { month, year }),
  bulkCalculate: (month: number, year: number) => api.post('/payroll/bulk-calculate', { month, year }),
  generatePayslip: (id: string) => api.post(`/payroll/${id}/generate-payslip`),
  downloadPayslip: (id: string) => api.get(`/payroll/${id}/payslip-url`),
};



// ─── Business / Settings ────────────────────────────────────
export const businessApi = {
  get: () => api.get('/business/settings'),
  update: (data: object) => api.patch('/business/settings', data),
  branches: () => api.get('/business/branches'),
  createBranch: (data: object) => api.post('/business/branches', data),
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
  bulkSet: (data: object) => api.put('/permissions/bulk', data),
};

