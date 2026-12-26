import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { AttendanceStatus } from '@/types';
export type { AttendanceStatus };

/**
 * Combines tailwind classes safely with clsx and twMerge.
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/**
 * Shared month labels across Payroll, Attendance, and Working Days screens.
 */
export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

export const MONTH_NAMES_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

export const ATTENDANCE_STATUS_COLOR: Record<string, string> = {
  PRESENT: 'var(--success)',
  ABSENT: 'var(--error)',
  LEAVE: 'var(--plum)',
  HALF_DAY: 'var(--info)',
  LATE: 'var(--warning)',
};

export const ATTENDANCE_STATUS_BG: Record<string, string> = {
  PRESENT: 'var(--success-bg)',
  ABSENT: 'var(--error-bg)',
  LEAVE: 'var(--plum-subtle)',
  HALF_DAY: 'var(--info-bg)',
  LATE: 'var(--warning-bg)',
};

export const ATTENDANCE_STATUS_ICON: Record<string, string> = {
  PRESENT: '✅',
  ABSENT: '❌',
  LEAVE: '🏖',
  HALF_DAY: '🌓',
  LATE: '⏱',
};

/**
 * Formats numbers into Indian Rupee currency standard (₹).
 */
export function formatCurrency(amount: number, decimals = 0): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(amount);
}

/**
 * Formats a unit rate or price: whole numbers as ₹35, decimals as ₹5.50.
 */
export function formatRate(amount: number): string {
  const isWhole = Math.abs(amount - Math.round(amount)) < 0.001;
  return formatCurrency(amount, isWhole ? 0 : 2);
}

/**
 * Formats a date string or timestamp into human-readable format.
 */
export function formatDate(dateString: string | Date | undefined): string {
  if (!dateString) return '—';
  const date = typeof dateString === 'string' ? new Date(dateString) : dateString;
  if (isNaN(date.getTime())) return String(dateString);
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Formats a Date as local YYYY-MM-DD (avoids UTC midnight date-shift in IST).
 */
export function toLocalDateStr(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Converts a raw phone number into a dialer-safe `tel:` URL (preserving leading `+`).
 */
export function toTelHref(phone?: string | null): string | null {
  if (!phone) return null;
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return null;
  return `tel:${trimmed.startsWith('+') ? '+' : ''}${digits}`;
}

export const UNASSIGNED_ROUTE = 'No Route';

/**
 * Derives a short route label from a customer's village/address field
 * (e.g. "Morampudi, Rajahmundry" -> "Morampudi").
 */
export function getRouteLabel(address?: string | null): string {
  const cleaned = (address || '').trim();
  if (!cleaned) return UNASSIGNED_ROUTE;
  return cleaned.split(',')[0].trim() || cleaned;
}

/**
 * Matches a search query against customer name, full route/address, and category ("hotel" / "shop").
 */
export function matchesCustomerSearch(
  query: string,
  customer: { name?: string | null; address?: string | null; category?: string | null; notes?: string | null }
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const isShop = (customer.category || customer.notes || '').toUpperCase() === 'SHOP';
  const catKeywords = isShop ? 'shop shops' : 'hotel hotels';
  return (
    (customer.name || '').toLowerCase().includes(q) ||
    (customer.address || '').toLowerCase().includes(q) ||
    catKeywords.includes(q)
  );
}

/**
 * Groups items by route label, sorting named routes alphabetically with "No Route" last.
 */
export function groupByRoute<T>(
  items: T[],
  getAddress: (item: T) => string | null | undefined
): Array<{ route: string; items: T[] }> {
  const map = new Map<string, T[]>();
  items.forEach((item) => {
    const key = getRouteLabel(getAddress(item));
    const list = map.get(key);
    if (list) list.push(item);
    else map.set(key, [item]);
  });
  return Array.from(map.entries())
    .sort(([a], [b]) => {
      if (a === UNASSIGNED_ROUTE) return 1;
      if (b === UNASSIGNED_ROUTE) return -1;
      return a.localeCompare(b);
    })
    .map(([route, list]) => ({ route, items: list }));
}
