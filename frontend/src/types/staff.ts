import { UserRole } from './auth';

export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LEAVE' | 'HALF_DAY';
export type AttendanceMode = 'MANUAL';

export interface AttendanceRecord {
  id: string;
  staffId: string;
  date: string;
  checkIn?: string;
  checkOut?: string;
  status: AttendanceStatus;
  mode?: AttendanceMode;
  notes?: string;
}

export interface AttendanceSummary {
  present: number;
  absent: number;
  leave: number;
  halfDay: number;
  totalDays: number;
  attendanceRate: number;
}

export type SalaryType = 'DAILY' | 'MONTHLY';

export interface StaffMember {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  assignedVehicle?: string;
  role: UserRole;
  department?: string | { id: string; name: string };
  departmentName?: string;
  salaryType?: SalaryType;
  dailyWage?: number;
  baseSalary?: number;
  salary?: number;
  status?: 'ACTIVE' | 'INACTIVE';
  avatarUrl?: string;
  createdAt?: string;
}

export interface PayrollRecord {
  id: string;
  staffId: string;
  month: number;
  year: number;
  baseSalary: number;
  deductions: number;
  bonuses: number;
  netPay: number;
  status: 'PENDING' | 'PROCESSED' | 'PAID';
  paidAt?: string;
}
