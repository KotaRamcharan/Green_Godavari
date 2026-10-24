// Cloud-only Ledger data types and stubs. LocalStorage is eradicated.
import { LedgerEntry } from '@/types';
export type { LedgerEntry };

// Wipe any legacy localStorage data on load
try {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.removeItem('buzcore_local_ledger_entries');
    window.localStorage.removeItem('greengodavari_local_ledger_entries');
  }
} catch {
  // ignore
}

export function generateDefaultLedgerEntries(): LedgerEntry[] {
  return [];
}

export function getStoredLedgerEntries(): LedgerEntry[] {
  return [];
}

export function addStoredLedgerEntry(entry: Omit<LedgerEntry, 'id' | 'createdAt'>): LedgerEntry {
  return {
    ...entry,
    id: 'cloud-' + Date.now(),
    createdAt: new Date().toISOString(),
  };
}

export function mergeLedgerEntries(apiEntries: any[] | undefined): LedgerEntry[] {
  return apiEntries || [];
}

export function deleteStoredCustomer(_customerName: string): boolean {
  return true;
}

export function updateStoredCustomer(
  _oldName: string,
  _newName: string,
  _newCategory?: 'HOTELS' | 'SHOP'
): boolean {
  return true;
}

export function addNewCustomer(
  name: string,
  category: 'HOTELS' | 'SHOP',
  initialBalance: number = 0,
  balanceType: 'CREDIT' | 'DEBIT' = 'CREDIT',
  note?: string
): LedgerEntry {
  return {
    id: 'cloud-' + Date.now(),
    customerName: name.trim(),
    category,
    amount: initialBalance,
    type: balanceType,
    date: new Date().toISOString().split('T')[0],
    note: note || '',
    createdAt: new Date().toISOString(),
  };
}
