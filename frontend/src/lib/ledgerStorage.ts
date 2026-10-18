// Helper utility for managing Ledger entries with offline/dev resilience and realistic day-to-day seeding

export interface LedgerEntry {
  id: string;
  type: 'CREDIT' | 'DEBIT';
  customerName: string;
  amount: number;
  date: string;
  category: 'HOTELS' | 'SHOP';
  createdAt?: string;
  note?: string;
}

const STORAGE_KEY = 'buzcore_local_ledger_entries';

// Helper to format a date offset relative to today (YYYY-MM-DD)
function getDateOffset(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().split('T')[0];
}

export function generateDefaultLedgerEntries(): LedgerEntry[] {
  return [
    // Today
    { id: 'seed-1', type: 'CREDIT', customerName: 'Sri Krishna Grand', amount: 18500, date: getDateOffset(0), category: 'HOTELS' },
    { id: 'seed-2', type: 'DEBIT', customerName: 'Godavari Super Bazaar', amount: 6200, date: getDateOffset(0), category: 'SHOP' },
    { id: 'seed-3', type: 'CREDIT', customerName: 'Annapurna Hotel', amount: 12000, date: getDateOffset(0), category: 'HOTELS' },

    // 1 day ago
    { id: 'seed-4', type: 'CREDIT', customerName: 'Udupi Bhavan', amount: 15400, date: getDateOffset(1), category: 'HOTELS' },
    { id: 'seed-5', type: 'DEBIT', customerName: 'Sai Balaji Traders', amount: 8900, date: getDateOffset(1), category: 'SHOP' },

    // 2 days ago
    { id: 'seed-6', type: 'CREDIT', customerName: 'Deluxe Residency', amount: 22000, date: getDateOffset(2), category: 'HOTELS' },
    { id: 'seed-7', type: 'DEBIT', customerName: 'Sri Krishna Grand', amount: 9500, date: getDateOffset(2), category: 'HOTELS' },
    { id: 'seed-8', type: 'CREDIT', customerName: 'City Mart Retail', amount: 7800, date: getDateOffset(2), category: 'SHOP' },

    // 3 days ago
    { id: 'seed-9', type: 'CREDIT', customerName: 'River View Grand', amount: 31000, date: getDateOffset(3), category: 'HOTELS' },
    { id: 'seed-10', type: 'DEBIT', customerName: 'Venkateswara Provision', amount: 14200, date: getDateOffset(3), category: 'SHOP' },

    // 4 days ago
    { id: 'seed-11', type: 'CREDIT', customerName: 'Hotel Mayuri', amount: 16800, date: getDateOffset(4), category: 'HOTELS' },
    { id: 'seed-12', type: 'DEBIT', customerName: 'Godavari Super Bazaar', amount: 5500, date: getDateOffset(4), category: 'SHOP' },

    // 5 days ago
    { id: 'seed-13', type: 'CREDIT', customerName: 'Sri Krishna Grand', amount: 24500, date: getDateOffset(5), category: 'HOTELS' },
    { id: 'seed-14', type: 'DEBIT', customerName: 'Udupi Bhavan', amount: 11000, date: getDateOffset(5), category: 'HOTELS' },

    // 6 days ago
    { id: 'seed-15', type: 'CREDIT', customerName: 'Annapurna Hotel', amount: 19800, date: getDateOffset(6), category: 'HOTELS' },
    { id: 'seed-16', type: 'DEBIT', customerName: 'Sai Balaji Traders', amount: 7400, date: getDateOffset(6), category: 'SHOP' },

    // 7 days ago
    { id: 'seed-17', type: 'CREDIT', customerName: 'Kalyan Super Store', amount: 13500, date: getDateOffset(7), category: 'SHOP' },
    { id: 'seed-18', type: 'DEBIT', customerName: 'Deluxe Residency', amount: 8000, date: getDateOffset(7), category: 'HOTELS' },

    // 8 days ago
    { id: 'seed-19', type: 'CREDIT', customerName: 'River View Grand', amount: 27500, date: getDateOffset(8), category: 'HOTELS' },
    { id: 'seed-20', type: 'DEBIT', customerName: 'City Mart Retail', amount: 6800, date: getDateOffset(8), category: 'SHOP' },

    // 9 days ago
    { id: 'seed-21', type: 'CREDIT', customerName: 'Hotel Mayuri', amount: 14200, date: getDateOffset(9), category: 'HOTELS' },
    { id: 'seed-22', type: 'DEBIT', customerName: 'Annapurna Hotel', amount: 5900, date: getDateOffset(9), category: 'HOTELS' },

    // 10 days ago
    { id: 'seed-23', type: 'CREDIT', customerName: 'Udupi Bhavan', amount: 21000, date: getDateOffset(10), category: 'HOTELS' },
    { id: 'seed-24', type: 'DEBIT', customerName: 'Venkateswara Provision', amount: 12500, date: getDateOffset(10), category: 'SHOP' },

    // 11 days ago
    { id: 'seed-25', type: 'CREDIT', customerName: 'Godavari Super Bazaar', amount: 16500, date: getDateOffset(11), category: 'SHOP' },
    { id: 'seed-26', type: 'DEBIT', customerName: 'Sri Krishna Grand', amount: 7200, date: getDateOffset(11), category: 'HOTELS' },

    // 12 days ago
    { id: 'seed-27', type: 'CREDIT', customerName: 'Deluxe Residency', amount: 18900, date: getDateOffset(12), category: 'HOTELS' },
    { id: 'seed-28', type: 'DEBIT', customerName: 'Sai Balaji Traders', amount: 4800, date: getDateOffset(12), category: 'SHOP' },

    // 13 days ago
    { id: 'seed-29', type: 'CREDIT', customerName: 'Sri Krishna Grand', amount: 26000, date: getDateOffset(13), category: 'HOTELS' },
    { id: 'seed-30', type: 'DEBIT', customerName: 'River View Grand', amount: 9000, date: getDateOffset(13), category: 'HOTELS' },
  ];
}

export function getStoredLedgerEntries(): LedgerEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const defaults = generateDefaultLedgerEntries();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(defaults));
      return defaults;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      const defaults = generateDefaultLedgerEntries();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(defaults));
      return defaults;
    }
    return parsed;
  } catch {
    return generateDefaultLedgerEntries();
  }
}

export function addStoredLedgerEntry(entry: Omit<LedgerEntry, 'id' | 'createdAt'>): LedgerEntry {
  const current = getStoredLedgerEntries();
  const newEntry: LedgerEntry = {
    ...entry,
    id: 'local-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
    createdAt: new Date().toISOString(),
  };

  const updated = [newEntry, ...current];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('buzcore-ledger-updated', { detail: newEntry }));
  } catch (err) {
    console.error('Failed to store ledger entry in localStorage:', err);
  }

  return newEntry;
}

export function mergeLedgerEntries(apiEntries: any[] | undefined): LedgerEntry[] {
  const stored = getStoredLedgerEntries();
  if (!apiEntries || apiEntries.length === 0) {
    return stored;
  }

  // If API has entries, merge any newly created local-only entries that might not be on the server yet
  const apiIds = new Set(apiEntries.map((e: any) => e.id));
  const localOnly = stored.filter((e) => e.id.startsWith('local-') && !apiIds.has(e.id));
  return [...localOnly, ...apiEntries];
}
