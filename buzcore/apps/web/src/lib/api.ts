import axios from 'axios';
import { useAuthStore } from '@/stores/authStore';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api/v1',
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

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      const { refreshToken, setAccessToken, logout } = useAuthStore.getState();

      if (!refreshToken) { logout(); return Promise.reject(error); }

      if (!refreshPromise) {
        refreshPromise = axios
          .post(`${import.meta.env.VITE_API_URL}/auth/refresh`, { refreshToken })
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
  login: (email: string, password: string, totpCode?: string) =>
    api.post('/auth/login', { email, password, totpCode }),
  register: (data: object) => api.post('/auth/register', data),
  refresh: (refreshToken: string) => api.post('/auth/refresh', { refreshToken }),
  logout: (refreshToken: string) => api.post('/auth/logout', { refreshToken }),
  me: () => api.get('/auth/me'),
  setup2FA: () => api.post('/auth/2fa/setup'),
  verify2FA: (code: string) => api.post('/auth/2fa/verify', { code }),
};

export const dashboardApi = {
  overview: () => api.get('/dashboard/overview'),
  attendanceTrend: () => api.get('/dashboard/attendance-trend'),
  revenueTrend: () => api.get('/dashboard/revenue-trend'),
  fleetSummary: () => api.get('/dashboard/fleet-summary'),
};

export const attendanceApi = {
  list: (params?: object) => api.get('/attendance', { params }),
  heatmap: (staffId: string) => api.get(`/attendance/heatmap/${staffId}`),
  mark: (data: object) => api.post('/attendance/mark', data),
  faceVerify: (data: { staffId: string; imageBase64: string }) => api.post('/attendance/face-verify', data),
  summary: (staffId: string, month: number, year: number) =>
    api.get(`/attendance/summary/${staffId}`, { params: { month, year } }),
};

export const ledgerApi = {
  list: (params?: object) => api.get('/ledger', { params }),
  create: (data: object) => api.post('/ledger', data),
  balance: (entityId: string) => api.get(`/ledger/balance/${entityId}`),
  statement: (entityId: string, params?: object) => api.get(`/ledger/statement/${entityId}`, { params }),
  sendReminder: (entityId: string) => api.post(`/ledger/send-reminder/${entityId}`),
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

export const customersApi = {
  list: () => api.get('/customers'),
  create: (data: object) => api.post('/customers', data),
  get: (id: string) => api.get(`/customers/${id}`),
  update: (id: string, data: object) => api.patch(`/customers/${id}`, data),
};

export const vehiclesApi = {
  list: (params?: object) => api.get('/vehicles', { params }),
  create: (data: object) => api.post('/vehicles', data),
  get: (id: string) => api.get(`/vehicles/${id}`),
  update: (id: string, data: object) => api.patch(`/vehicles/${id}`, data),
  updateLocation: (id: string, data: object) => api.put(`/vehicles/${id}/location`, data),
  locationHistory: (id: string, params?: object) => api.get(`/vehicles/${id}/location-history`, { params }),
  trips: (vehicleId: string, params?: object) => api.get(`/vehicles/${vehicleId}/trips`, { params }),
  scorecard: (id: string) => api.get(`/vehicles/${id}/scorecard`),
  scorecards: (params?: object) => api.get('/vehicles/scorecards', { params }),
  driverEvent: (id: string, data: object) => api.post(`/vehicles/${id}/driver-event`, data),
  dashcamAlerts: (id?: string) => api.get('/vehicles/dashcam-alerts', { params: id ? { vehicleId: id } : {} }),
  fuelLogs: (vehicleId: string, params?: object) => api.get(`/vehicles/${vehicleId}/fuel-logs`, { params }),
  addFuelLog: (vehicleId: string, data: object) => api.post(`/vehicles/${vehicleId}/fuel-logs`, data),
  maintenance: (params?: object) => api.get('/vehicles/maintenance', { params }),
  addMaintenance: (vehicleId: string, data: object) => api.post(`/vehicles/${vehicleId}/maintenance`, data),
  geofences: (params?: object) => api.get('/geofences', { params }),
  createGeofence: (data: object) => api.post('/geofences', data),
};

export const filesApi = {
  list: (params?: object) => api.get('/files', { params }),
  upload: (formData: FormData) =>
    api.post('/files/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 120000 }),
  downloadUrl: (id: string) => api.get(`/files/${id}/download-url`),
  updateVisibility: (id: string, data: object) => api.patch(`/files/${id}/visibility`, data),
  delete: (id: string) => api.delete(`/files/${id}`),
  restore: (id: string) => api.post(`/files/${id}/restore`),
  versions: (id: string) => api.get(`/files/${id}/versions`),
  auditLog: (params?: object) => api.get('/files/audit-log', { params }),
  createFolder: (data: object) => api.post('/files/folder', data),
  share: (id: string, data: object) => api.post(`/files/${id}/share`, data),
};

export const usersApi = {
  list: (params?: object) => api.get('/users', { params }),
  create: (data: object) => api.post('/users', data),
  get: (id: string) => api.get(`/users/${id}`),
  update: (id: string, data: object) => api.patch(`/users/${id}`, data),
  resetPassword: (id: string) => api.post(`/users/${id}/reset-password`),
  deactivate: (id: string) => api.post(`/users/${id}/deactivate`),
};

export const payrollApi = {
  list: (params?: object) => api.get('/payroll', { params }),
  myLatest: () => api.get('/payroll/my-latest'),
  calculate: (staffId: string, month: number, year: number) =>
    api.post(`/payroll/calculate/${staffId}`, { month, year }),
  bulkCalculate: (month: number, year: number) => api.post('/payroll/bulk-calculate', { month, year }),
  generatePayslip: (id: string) => api.post(`/payroll/${id}/generate-payslip`),
  downloadPayslip: (id: string) => api.get(`/payroll/${id}/payslip-url`),
};

export const taskApi = {
  list: (params?: object) => api.get('/tasks', { params }),
  create: (data: object) => api.post('/tasks', data),
  updateStatus: (id: string, status: string) => api.patch(`/tasks/${id}/status`, { status }),
};

export const messagesApi = {
  conversations: () => api.get('/messages/conversations'),
  thread: (userId: string) => api.get(`/messages/thread/${userId}`),
  unreadCount: () => api.get('/messages/unread-count'),
};

export const notificationsApi = {
  list: (params?: object) => api.get('/notifications', { params }),
  markAllRead: () => api.post('/notifications/mark-all-read'),
  markRead: (id: string) => api.patch(`/notifications/${id}/read`),
};

// ─── Business / Settings ────────────────────────────────────
export const businessApi = {
  get: () => api.get('/business/settings'),
  update: (data: object) => api.patch('/business/settings', data),
  departments: () => api.get('/business/departments'),
  createDepartment: (data: object) => api.post('/business/departments', data),
  branches: () => api.get('/business/branches'),
  createBranch: (data: object) => api.post('/business/branches', data),
  uploadLogo: (fd: FormData) => api.post('/business/logo', fd, { headers: { 'Content-Type': 'multipart/form-data' } }),
};

// ─── Permission Engine ───────────────────────────────────────
export const permissionsApi = {
  getStaffPermissions: (userId: string) => api.get(`/permissions/${userId}`),
  setStaffPermissions: (userId: string, data: object) => api.put(`/permissions/${userId}`, data),
  bulkSet: (data: object) => api.put('/permissions/bulk', data),
};

// ─── Reports ────────────────────────────────────────────────
export const reportsApi = {
  list: (params?: object) => api.get('/reports', { params }),
  generate: (type: string, params: object) => api.post('/reports/generate', { type, ...params }),
  download: (id: string) => api.get(`/reports/${id}/download`),
  schedule: (data: object) => api.post('/reports/schedule', data),
};

// ─── Suppliers ───────────────────────────────────────────────
export const suppliersApi = {
  list: (params?: object) => api.get('/suppliers', { params }),
  create: (data: object) => api.post('/suppliers', data),
  get: (id: string) => api.get(`/suppliers/${id}`),
  update: (id: string, data: object) => api.patch(`/suppliers/${id}`, data),
};

// ─── Announcements ───────────────────────────────────────────
export const announcementsApi = {
  list: (params?: object) => api.get('/announcements', { params }),
  create: (data: object) => api.post('/announcements', data),
};
