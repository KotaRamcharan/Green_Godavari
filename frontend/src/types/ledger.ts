export type LedgerType = 'CREDIT' | 'DEBIT';
export type LedgerCategory = 'HOTELS' | 'SHOP';

export interface LedgerItemPiece {
  name: string; // 'Puri' | 'Parota' | 'Chapathi' | string
  pieces: number; // number of pieces
  rate?: number; // price per piece (₹)
  total?: number; // calculated total (₹)
}

export interface LedgerEntry {
  id: string;
  type: LedgerType;
  customerName: string;
  amount: number;
  date: string;
  category: LedgerCategory;
  createdAt?: string;
  note?: string;
  description?: string;
  items?: LedgerItemPiece[];
  totalPieces?: number;
}

export interface CustomerSummary {
  name: string;
  category: LedgerCategory;
  totalCredit: number;
  totalDebit: number;
  balance: number;
  entriesCount: number;
  lastDate?: string;
}

export interface CreateLedgerEntryDTO {
  type: LedgerType;
  customerName: string;
  amount: number;
  date: string;
  category: LedgerCategory;
  note?: string;
  description?: string;
  items?: LedgerItemPiece[];
  totalPieces?: number;
}
