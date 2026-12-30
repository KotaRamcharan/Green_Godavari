import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Package, X, Calendar } from 'lucide-react';
import { formatDate, formatRate, useScrollLock } from '@/lib';

export interface ParsedEntryItem {
  name: string;
  pieces: number;
  rate?: number;
}

const NON_ITEM_NAMES = /^(items?|payment|received|balance|opening|total\s*bill|adjustment|advance)/i;

export function parseEntryItems(entry: any): ParsedEntryItem[] {
  if (!entry) return [];

  if (Array.isArray(entry.items) && entry.items.length > 0) {
    return entry.items
      .map((it: any) => {
        const rawRate = it?.rate ?? it?.unitPrice ?? it?.price ?? it?.cost;
        const parsedRate = rawRate !== undefined && rawRate !== null && rawRate !== '' ? Number(rawRate) : undefined;
        return {
          name: String(it?.name || '').trim(),
          pieces: Number(it?.pieces) || 0,
          rate: parsedRate !== undefined && Number.isFinite(parsedRate) && parsedRate > 0 ? parsedRate : undefined,
        };
      })
      .filter((it: ParsedEntryItem) => it.name && it.pieces > 0 && !NON_ITEM_NAMES.test(it.name));
  }

  const raw = String(entry.description || entry.note || '');
  if (!raw) return [];

  const out: ParsedEntryItem[] = [];
  // Format 1: "Puri: 5 pcs (@ ₹35) · Parota: 5 pcs (@ ₹40)"
  const re1 = /([^·|,\n:]+):\s*(\d+(?:\.\d+)?)\s*(?:pcs|pieces|pc|nos|qty|kg|g|l|pack)?(?:\s*\(@\s*₹?\s*([\d.]+)\))?/gi;
  let m: RegExpExecArray | null;
  while ((m = re1.exec(raw)) !== null) {
    const itemName = m[1].trim();
    const pieces = Number(m[2]);
    if (itemName && pieces > 0 && !NON_ITEM_NAMES.test(itemName)) {
      out.push({ name: itemName, pieces, rate: m[3] ? Number(m[3]) : undefined });
    }
  }
  if (out.length > 0) return out;

  // Format 2: "100 Puri @ ₹5" or "50 parota"
  const re2 = /(\d+(?:\.\d+)?)\s+(?:pcs\s+)?([A-Za-z\u0C00-\u0C7F]+)(?:\s*@\s*₹?\s*([\d.]+))?/gi;
  while ((m = re2.exec(raw)) !== null) {
    const pieces = Number(m[1]);
    const itemName = m[2].trim();
    if (
      itemName &&
      pieces > 0 &&
      !/^(pcs|pieces|pc|rs|rupees|on|for|at|paid|from|to|pending|debt|bill)$/i.test(itemName) &&
      !NON_ITEM_NAMES.test(itemName)
    ) {
      out.push({ name: itemName, pieces, rate: m[3] ? Number(m[3]) : undefined });
    }
  }
  return out;
}

export interface EntryItemsModalProps {
  entry: any | null;
  customerName?: string;
  isOwner?: boolean;
  onClose: () => void;
}

export const EntryItemsModal: React.FC<EntryItemsModalProps> = ({ entry, customerName, isOwner = false, onClose }) => {
  useScrollLock(Boolean(entry));
  const items = parseEntryItems(entry);
  const totalPieces = items.reduce((sum, it) => sum + it.pieces, 0);
  const hasAnyRate = items.some((it) => it.rate !== undefined && it.rate > 0);
  const allHaveRates = items.length > 0 && items.every((it) => it.rate !== undefined && it.rate > 0);
  const totalCost = items.reduce((sum, it) => sum + (it.rate ? it.pieces * it.rate : 0), 0);
  const resolvedName = customerName || entry?.customerName || entry?.customer?.name || 'Customer';
  const isPayment = entry?.type === 'CREDIT';

  return (
    <AnimatePresence>
      {entry && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 560,
            display: 'grid',
            placeItems: 'center',
            padding: '1rem',
          }}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(20, 32, 14, 0.45)',
              backdropFilter: 'blur(4px)',
            }}
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'relative',
              zIndex: 1,
              width: '100%',
              maxWidth: 380,
              maxHeight: '90dvh',
              overflowY: 'auto',
              overscrollBehavior: 'contain',
              WebkitOverflowScrolling: 'touch',
              background: 'var(--bg-raised)',
              border: '1px solid var(--border-strong)',
              borderRadius: 20,
              boxShadow: 'var(--shadow-xl)',
            }}
          >
            {/* Header */}
            <div
              style={{
                padding: '1rem 1.15rem',
                borderBottom: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {resolvedName}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginTop: 2, fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                  <Calendar size={12} />
                  <span>{formatDate(entry.date)}</span>
                  <span
                    style={{
                      fontSize: '0.66rem',
                      fontWeight: 700,
                      padding: '1px 7px',
                      borderRadius: 99,
                      background: isPayment ? 'var(--success-bg)' : 'var(--accent-subtle)',
                      color: isPayment ? 'var(--success)' : 'var(--accent)',
                    }}
                  >
                    {isPayment ? 'Payment' : 'Items Taken'}
                  </span>
                </div>
                {isOwner && entry.addedByName && (
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: 3, fontWeight: 600 }}>
                    Added by {entry.addedByName}
                  </div>
                )}
              </div>

              <button type="button" className="gg-icon-btn" onClick={onClose} aria-label="Close">
                <X size={16} />
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: '1rem 1.15rem', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
              {items.length > 0 ? (
                <>
                  {items.map((it, idx) => {
                    const lineTotal = it.rate ? it.pieces * it.rate : undefined;
                    return (
                      <div
                        key={idx}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.75rem',
                          padding: '0.68rem 0.85rem',
                          borderRadius: 12,
                          background: 'var(--bg-base)',
                          border: '1px solid var(--border)',
                        }}
                      >
                        <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                          <span style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                            {it.name}
                          </span>
                          <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                            {it.rate ? `${formatRate(it.rate)} / pc` : 'Cost per piece not recorded'}
                          </span>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 3, flexShrink: 0 }}>
                          <span
                            style={{
                              fontFamily: 'var(--font-display)',
                              fontWeight: 800,
                              fontSize: '0.9rem',
                              color: 'var(--accent)',
                              background: 'var(--accent-subtle)',
                              padding: '0.18rem 0.62rem',
                              borderRadius: 99,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {it.pieces} pcs
                          </span>
                          {lineTotal !== undefined && (
                            <span
                              style={{
                                fontFamily: 'var(--font-display)',
                                fontWeight: 700,
                                fontSize: '0.78rem',
                                color: 'var(--text-secondary)',
                                fontVariantNumeric: 'tabular-nums',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {formatRate(lineTotal)}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  <div
                    style={{
                      marginTop: '0.25rem',
                      padding: '0.68rem 0.85rem',
                      borderRadius: 12,
                      background: 'var(--accent)',
                      color: '#fff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                      fontSize: '0.84rem',
                      fontWeight: 700,
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                      <Package size={15} /> Total ({items.length} {items.length === 1 ? 'item' : 'items'})
                    </span>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.55rem', whiteSpace: 'nowrap' }}>
                      <span style={{ fontFamily: 'var(--font-display)', fontSize: '0.95rem' }}>
                        {totalPieces} pcs
                      </span>
                      {(allHaveRates || (hasAnyRate && totalCost > 0)) && (
                        <span
                          style={{
                            fontFamily: 'var(--font-display)',
                            fontSize: '0.92rem',
                            background: 'rgba(255,255,255,0.18)',
                            padding: '0.12rem 0.5rem',
                            borderRadius: 99,
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {formatRate(totalCost)}
                        </span>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <div
                  style={{
                    padding: '1.25rem 0.75rem',
                    textAlign: 'center',
                    color: 'var(--text-muted)',
                    fontSize: '0.86rem',
                    lineHeight: 1.5,
                  }}
                >
                  {isPayment
                    ? 'Payment received — no items taken for this entry.'
                    : 'No specific item names were recorded for this entry.'}
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
