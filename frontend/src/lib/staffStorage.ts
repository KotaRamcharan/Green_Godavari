// Cloud-only Staff data types and helpers. LocalStorage is eradicated.
export interface StoredStaff {
  id: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  assignedVehicle?: string;
  designation?: string;
  salaryType: 'DAILY' | 'MONTHLY';
  dailyWage?: number;
  baseSalary: number;
  role: 'STAFF' | 'OWNER';
  isActive: boolean;
  joiningDate?: string;
  department?: { id: string; name: string };
  departmentName?: string;
  createdAt?: string;
}

export const STANDARD_DEPARTMENTS = [
  'Delivery & Logistics',
  'Kitchen & Food Prep',
  'Sales & Billing',
  'Production & Milling',
  'Packaging & Dispatch',
  'Warehouse & Inventory',
  'Office & Accounts',
  'General Staff',
];

// Purge any legacy localStorage data on load
try {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.removeItem('buzcore_local_staff_members');
    window.localStorage.removeItem('greengodavari_local_staff_members');
  }
} catch {
  // ignore
}

export function getDefaultStaff(): StoredStaff[] {
  return [];
}

export function normalizeStaff(s: any): StoredStaff {
  const deptName = s.departmentName || s.department?.name || 'General Staff';
  const salaryType: 'DAILY' | 'MONTHLY' = s.salaryType || (s.dailyWage && s.dailyWage > 0 ? 'DAILY' : 'MONTHLY');
  const dailyWage = s.dailyWage !== undefined && s.dailyWage !== null ? Number(s.dailyWage) : (salaryType === 'DAILY' ? Math.round(s.baseSalary / 26) : 0);
  const baseSalary = Number(s.baseSalary) || (dailyWage ? dailyWage * 26 : 0);

  return {
    ...s,
    salaryType,
    dailyWage,
    baseSalary,
    departmentName: deptName,
    department: s.department || { id: `dep-${deptName.toLowerCase().replace(/\s+/g, '-')}`, name: deptName },
  };
}

export function getStoredStaff(): StoredStaff[] {
  return [];
}

export function addStoredStaff(staff: Omit<StoredStaff, 'id'> & { id?: string }): StoredStaff {
  return normalizeStaff({
    ...staff,
    id: staff.id || ('cloud-' + Date.now()),
    createdAt: staff.createdAt || new Date().toISOString(),
  });
}

export function updateStoredStaff(_staffId: string, _updates: Partial<StoredStaff>): StoredStaff | null {
  return null;
}

export function deleteStoredStaff(_staffId: string): boolean {
  return true;
}

export function getAllDepartments(): string[] {
  return [...STANDARD_DEPARTMENTS];
}

export function mergeStaffList(apiStaff: any[] | undefined): StoredStaff[] {
  if (!apiStaff || apiStaff.length === 0) return [];
  return apiStaff.map(normalizeStaff);
}
