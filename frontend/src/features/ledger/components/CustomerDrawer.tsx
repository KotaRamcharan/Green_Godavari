import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, Plus, TrendingUp, TrendingDown, Calendar, Hotel, ShoppingBag,
  Trash2, Edit3, Package, MapPin, Phone,
} from 'lucide-react';
import { DangerConfirmModal } from '@/components/ui';
import { LedgerEntry } from '@/types';
import { formatCurrency, formatDate, ledgerApi, toTelHref, useScrollLock } from '@/lib';
import { useAuthStore } from '@/stores';
import { EntryItemsModal, parseEntryItems } from './EntryItemsModal';
import { DeleteEntryModal, useLongPressReveal } from './EntryDeleteUI';
import PdfReport from './PdfReport';

export interface CustomerDrawerProps {
  customerId?: string;
  name: string;
  entries: LedgerEntry[];
  isOpen?: boolean;
  isOwner?: boolean;
  village?: string;
  phone?: string;
  routeSuggestions?: string[];
  onClose: () => void;
  onAddEntry: () => void;
  onCustomerDeleted?: (customerName: string) => void;
  onCustomerUpdated?: (oldName: string, newName: string) => void;
  onEntryDeleted?: () => void;
}

export const CustomerDrawer: React.FC<CustomerDrawerProps> = ({
  customerId,
  name,
  entries,
  isOpen = true,
  isOwner: isOwnerProp,
  village,
  phone,
  routeSuggestions = [],
  onClose,
  onAddEntry,
  onCustomerDeleted,
  onCustomerUpdated,
  onEntryDeleted,
}) => {
  useScrollLock(isOpen);
  const { user } = useAuthStore();
  // Role verification: Staff must NEVER have access to delete or edit customers.
  // Strictly OWNER or ADMIN only; staff is explicitly blocked.
  const isOwner = isOwnerProp !== undefined
    ? Boolean(isOwnerProp)
    : (user?.role === 'OWNER' || user?.role === 'ADMIN');

  const [activeName, setActiveName] = useState(name);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteCustomerError, setDeleteCustomerError] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<any | null>(null);
  const [entryToDelete, setEntryToDelete] = useState<any | null>(null);
  const [isDeletingEntry, setIsDeletingEntry] = useState(false);
  const [deleteEntryError, setDeleteEntryError] = useState('');
  const longPress = useLongPressReveal(isOwner);

  // Edit form state
  const currentCategory = entries[0]?.category || 'HOTELS';
  const initialVillage = village || entries.find((e: any) => e.customer?.address)?.customer?.address || '';
  const initialPhone = phone || entries.find((e: any) => e.customer?.phone)?.customer?.phone || '';
  const [editName, setEditName] = useState(name);
  const [editCategory, setEditCategory] = useState<'HOTELS' | 'SHOP'>(currentCategory);
  const [editVillage, setEditVillage] = useState(initialVillage);
  const [activeVillage, setActiveVillage] = useState(initialVillage);
  const [editPhone, setEditPhone] = useState(initialPhone);
  const [activePhone, setActivePhone] = useState(initialPhone);
  const [editError, setEditError] = useState('');

  // Keep active fields in sync if prop changes
  React.useEffect(() => {
    setActiveName(name);
    setEditName(name);
    setSelectedEntry(null);
    const resolvedV = village || entries.find((e: any) => e.customer?.address)?.customer?.address || '';
    const resolvedP = phone || entries.find((e: any) => e.customer?.phone)?.customer?.phone || '';
    setActiveVillage(resolvedV);
    setEditVillage(resolvedV);
    setActivePhone(resolvedP);
    setEditPhone(resolvedP);
    longPress.setArmedId(null);
    if (entries[0]?.category) setEditCategory(entries[0].category);
  }, [name, entries, village, phone]);

  if (!isOpen) return null;

  const totalCredit = entries.filter((e) => e.type === 'CREDIT').reduce((s, e) => s + e.amount, 0);
  const totalDebit = entries.filter((e) => e.type === 'DEBIT').reduce((s, e) => s + e.amount, 0);
  const balance = totalCredit - totalDebit;

  // Running balance in chronological order (tie-break same-day entries by createdAt)
  const sorted = [...entries].sort((a: any, b: any) => {
    const dt = new Date(a.date).getTime() - new Date(b.date).getTime();
    if (dt !== 0) return dt;
    return new Date(a.createdAt || a.date).getTime() - new Date(b.createdAt || b.date).getTime();
  });
  let running = 0;
  const withRunningBalance = sorted
    .map((e) => {
      running += e.type === 'CREDIT' ? e.amount : -e.amount;
      return { ...e, runningBalance: running };
    })
    .reverse();

  // Handle Delete Confirmation (Owner only)
  const handleDeleteCustomer = async () => {
    if (!isOwner) return;
    setIsDeleting(true);
    setDeleteCustomerError('');
    try {
      if (customerId) await ledgerApi.deleteCustomerById(customerId);
      else await ledgerApi.deleteCustomer(activeName);
      setShowDeleteModal(false);
      if (onCustomerDeleted) onCustomerDeleted(activeName);
      onClose();
    } catch (err: any) {
      setDeleteCustomerError(err.response?.data?.error || err.message || 'Failed to delete customer');
    } finally {
      setIsDeleting(false);
    }
  };

  // Handle Single Entry Delete (Owner only, triggered by long-press)
  const handleDeleteEntry = async () => {
    if (!isOwner || !entryToDelete?.id) return;
    setIsDeletingEntry(true);
    setDeleteEntryError('');
    try {
      await ledgerApi.deleteEntry(entryToDelete.id);
      setEntryToDelete(null);
      longPress.setArmedId(null);
      onEntryDeleted?.();
    } catch (err: any) {
      setDeleteEntryError(err.response?.data?.error || err.message || 'Failed to delete entry');
    } finally {
      setIsDeletingEntry(false);
    }
  };

  // Handle Update Confirmation (Owner only)
  const handleUpdateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    if (!editName.trim()) {
      setEditError('Customer name cannot be empty');
      return;
    }
    setIsUpdating(true);
    setEditError('');
    try {
      const trimmedNew = editName.trim();
      const trimmedVillage = editVillage.trim();
      const trimmedPhone = editPhone.trim();
      const payload = {
        newName: trimmedNew,
        category: editCategory,
        village: trimmedVillage,
        address: trimmedVillage,
        phone: trimmedPhone,
      };
      if (customerId) await ledgerApi.updateCustomerById(customerId, payload);
      else await ledgerApi.updateCustomer(activeName, payload);
      setActiveName(trimmedNew);
      setActiveVillage(trimmedVillage);
      setActivePhone(trimmedPhone);
      setShowEditModal(false);
      if (onCustomerUpdated) onCustomerUpdated(activeName, trimmedNew);
    } catch (err: any) {
      setEditError(err.response?.data?.error || err.message || 'Failed to update customer');
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <AnimatePresence>
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.45)',
          zIndex: 300,
          backdropFilter: 'blur(4px)',
        }}
      />

      {/* Drawer Panel */}
      <motion.aside
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 28, stiffness: 280 }}
        style={{
          position: 'fixed',
          top: 0,
          right: 0,
          bottom: 0,
          width: 'min(500px, 100vw)',
          height: '100dvh',
          zIndex: 301,
          overflowY: 'auto',
          overscrollBehavior: 'contain',
          WebkitOverflowScrolling: 'touch',
          background: 'var(--bg-raised)',
          borderLeft: '1px solid var(--border)',
          boxShadow: '-12px 0 36px rgba(0, 0, 0, 0.15)',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '1rem 1.25rem',
            borderBottom: '1px solid var(--border)',
            position: 'sticky',
            top: 0,
            background: 'var(--bg-raised)',
            zIndex: 10,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.625rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0, flex: 1 }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', minWidth: 0 }}>
                <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {activeName}
                </h3>
                <span
                  style={{
                    fontSize: '0.62rem',
                    fontWeight: 700,
                    padding: '2px 7px',
                    borderRadius: 99,
                    background: editCategory === 'SHOP' ? 'var(--gold-subtle)' : 'var(--accent-subtle)',
                    color: editCategory === 'SHOP' ? 'var(--gold-dark)' : 'var(--accent)',
                    textTransform: 'uppercase',
                    flexShrink: 0,
                  }}
                >
                  {editCategory === 'SHOP' ? 'Shop' : 'Hotel'}
                </span>
              </div>
              {activeVillage && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.74rem', color: 'var(--accent)', fontWeight: 600, marginTop: '2px' }}>
                  <MapPin size={12} style={{ flexShrink: 0 }} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{activeVillage}</span>
                </div>
              )}
              {toTelHref(activePhone) && (
                <a
                  href={toTelHref(activePhone)!}
                  title={`Call ${activePhone}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    fontSize: '0.73rem',
                    color: 'var(--accent-dark)',
                    fontWeight: 700,
                    marginTop: '4px',
                    padding: '2px 9px',
                    borderRadius: 99,
                    background: 'var(--accent-subtle)',
                    border: '1px solid var(--accent-glow)',
                    textDecoration: 'none',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <Phone size={11} style={{ flexShrink: 0 }} /> {activePhone}
                </a>
              )}
            </div>
          </div>

          {/* Header Action Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
            {isOwner && (
              <button
                onClick={() => setShowEditModal(true)}
                className="btn btn-ghost btn-sm"
                title="Edit Customer"
                style={{ minHeight: 34, height: 34, padding: '0 0.7rem', fontSize: '0.75rem', gap: '0.3rem', borderRadius: 99, color: 'var(--text-primary)' }}
              >
                <Edit3 size={14} /> Edit
              </button>
            )}

            <button
              onClick={onClose}
              className="gg-icon-btn"
              aria-label="Close drawer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem', flex: 1 }}>
          {/* Quick Balance Cards */}
          <div
            style={{
              padding: '1.1rem',
              borderRadius: '0.875rem',
              background: balance >= 0 ? 'var(--success-bg)' : 'var(--error-bg)',
              border: `1px solid ${balance >= 0 ? 'var(--success-border)' : 'var(--error-border)'}`,
              textAlign: 'center',
            }}
          >
            <span style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-secondary)' }}>
              NET BALANCE
            </span>
            <div
              style={{
                fontSize: '1.85rem',
                fontWeight: 800,
                color: balance >= 0 ? 'var(--success)' : 'var(--error)',
                marginTop: '0.25rem',
                letterSpacing: '-0.02em',
                fontFamily: 'var(--font-display)',
              }}
            >
              {balance >= 0 ? '+' : '−'} {formatCurrency(Math.abs(balance))}
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
              {balance >= 0 ? 'Surplus / Advance Received' : 'Outstanding / Due from Customer'}
            </div>
          </div>

          {/* Totals Breakdown */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div
              style={{
                padding: '0.875rem',
                borderRadius: '0.625rem',
                background: 'rgba(0, 0, 0, 0.02)',
                border: '1px solid var(--border)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--success)', fontSize: '0.75rem', fontWeight: 600 }}>
                <TrendingUp size={14} /> Total Credit
              </div>
              <div style={{ fontSize: '1.15rem', fontWeight: 700, marginTop: '0.35rem', color: 'var(--text-primary)', fontFamily: 'var(--font-display)' }}>
                {formatCurrency(totalCredit)}
              </div>
            </div>

            <div
              style={{
                padding: '0.875rem',
                borderRadius: '0.625rem',
                background: 'var(--bg-overlay)',
                border: '1px solid var(--border)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--error)', fontSize: '0.75rem', fontWeight: 600 }}>
                <TrendingDown size={14} /> Total Debit
              </div>
              <div style={{ fontSize: '1.15rem', fontWeight: 700, marginTop: '0.35rem', color: 'var(--text-primary)', fontFamily: 'var(--font-display)' }}>
                {formatCurrency(totalDebit)}
              </div>
            </div>
          </div>

          {/* PDF (left) & Compact Add Entry (right) */}
          <PdfReport
            customerId={
              customerId ||
              (entries.find((e: any) => e.customerId || e.customer?.id) as any)?.customerId ||
              (entries.find((e: any) => e.customer?.id) as any)?.customer?.id
            }
            rightSlot={
              <button
                type="button"
                onClick={onAddEntry}
                className="btn btn-primary-owner btn-sm"
                style={{
                  gap: '0.35rem',
                  padding: '0 0.95rem',
                  minHeight: 38,
                  borderRadius: 99,
                  fontWeight: 700,
                  fontSize: '0.8rem',
                  whiteSpace: 'nowrap',
                }}
              >
                <Plus size={15} /> Add Entry
              </button>
            }
          />

          {/* Transaction Timeline */}
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.5rem',
                marginBottom: '0.75rem',
              }}
            >
              <div
                style={{
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  color: 'var(--text-secondary)',
                }}
              >
                TRANSACTION TIMELINE ({withRunningBalance.length})
              </div>
              {isOwner && withRunningBalance.length > 0 && (
                <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                  Hold entry to delete
                </span>
              )}
            </div>

            {withRunningBalance.length === 0 ? (
              <div style={{ padding: '2rem 1rem', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                No transactions recorded yet.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {withRunningBalance.map((e: any, idx) => {
                  const rowKey = String(e.id || idx);
                  const isArmed = Boolean(e.id && longPress.armedId === e.id);
                  const parsedItems = parseEntryItems(e);
                  const totalPcs = parsedItems.reduce((s, it) => s + it.pieces, 0);
                  const rawNote = e.note || e.description || '';

                  return (
                    <div
                      key={rowKey}
                      {...longPress.bind(e.id)}
                      onClick={() => {
                        if (longPress.consumeLongPress()) return;
                        if (isArmed) {
                          longPress.setArmedId(null);
                          return;
                        }
                        if (longPress.armedId) {
                          longPress.setArmedId(null);
                          return;
                        }
                        setSelectedEntry(e);
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(ev) => {
                        if (ev.key === 'Enter' || ev.key === ' ') {
                          ev.preventDefault();
                          setSelectedEntry(e);
                        }
                      }}
                      style={{
                        width: '100%',
                        padding: '0.75rem',
                        borderRadius: '0.625rem',
                        border: isArmed ? '1.5px solid rgba(220, 38, 38, 0.55)' : '1px solid var(--border)',
                        background: isArmed ? 'rgba(220, 38, 38, 0.06)' : 'var(--bg-raised)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.75rem',
                        textAlign: 'left',
                        font: 'inherit',
                        userSelect: isOwner ? 'none' : undefined,
                        WebkitTouchCallout: isOwner ? 'none' : undefined,
                        transition: 'border-color 0.15s, background 0.15s',
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', fontWeight: 600, flexWrap: 'wrap', color: 'var(--text-primary)' }}>
                          <Calendar size={13} style={{ color: 'var(--text-secondary)' }} />
                          <span>{formatDate(e.date)}</span>
                          {totalPcs > 0 && (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.25rem',
                                fontSize: '0.68rem',
                                fontWeight: 700,
                                padding: '1px 6px',
                                borderRadius: 99,
                                background: 'var(--accent-subtle)',
                                color: 'var(--accent)',
                                border: '1px solid var(--accent-glow)',
                              }}
                            >
                              <Package size={11} /> {totalPcs} pcs
                            </span>
                          )}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.2rem', flexWrap: 'wrap' }}>
                          <span
                            style={{
                              fontSize: '0.68rem',
                              fontWeight: 600,
                              padding: '1px 6px',
                              borderRadius: 99,
                              background: e.type === 'CREDIT' ? 'var(--success-bg)' : (e.category === 'SHOP' ? 'var(--gold-subtle)' : 'var(--accent-subtle)'),
                              color: e.type === 'CREDIT' ? 'var(--success)' : (e.category === 'SHOP' ? 'var(--gold-dark)' : 'var(--accent)'),
                            }}
                          >
                            {e.type === 'CREDIT' ? 'Payment' : (e.category === 'SHOP' ? 'Shop Bill' : 'Hotel Bill')}
                          </span>
                          {rawNote && (
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 220 }}>
                              · {rawNote}
                            </span>
                          )}
                          {isOwner && e.addedByName && (
                            <span
                              style={{
                                fontSize: '0.66rem',
                                fontWeight: 700,
                                padding: '1px 6px',
                                borderRadius: 99,
                                background: 'var(--bg-overlay)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              by {e.addedByName}
                            </span>
                          )}
                        </div>
                      </div>

                      {isArmed ? (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.85, x: 8 }}
                          animate={{ opacity: 1, scale: 1, x: 0 }}
                          style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}
                          onClick={(ev) => ev.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteEntryError('');
                              setEntryToDelete(e);
                            }}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.3rem',
                              height: 34,
                              padding: '0 0.78rem',
                              borderRadius: 99,
                              border: 'none',
                              background: 'linear-gradient(135deg, #EF4444 0%, #B91C1C 100%)',
                              boxShadow: '0 4px 14px rgba(220, 38, 38, 0.35)',
                              color: '#FFFFFF',
                              fontSize: '0.75rem',
                              fontWeight: 800,
                              cursor: 'pointer',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            <Trash2 size={13} /> Delete
                          </button>
                          <button
                            type="button"
                            aria-label="Cancel"
                            onClick={() => longPress.setArmedId(null)}
                            style={{
                              width: 30,
                              height: 30,
                              borderRadius: '50%',
                              border: '1px solid var(--border)',
                              background: 'var(--bg-raised)',
                              color: 'var(--text-secondary)',
                              display: 'grid',
                              placeItems: 'center',
                              cursor: 'pointer',
                            }}
                          >
                            <X size={13} />
                          </button>
                        </motion.div>
                      ) : (
                        <div style={{ textAlign: 'right', flexShrink: 0 }}>
                          <div
                            style={{
                              fontWeight: 700,
                              fontSize: '0.95rem',
                              color: e.type === 'CREDIT' ? 'var(--success)' : 'var(--error)',
                              fontFamily: 'var(--font-display)',
                            }}
                          >
                            {e.type === 'CREDIT' ? '+' : '−'} {formatCurrency(e.amount)}
                          </div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>
                            bal: {formatCurrency(e.runningBalance)}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Account Administration Section */}
          {isOwner && (
            <div style={{ marginTop: 'auto', paddingTop: '1rem', borderTop: '1px solid var(--border)' }}>
              <button
                type="button"
                onClick={() => { setDeleteCustomerError(''); setShowDeleteModal(true); }}
                className="btn btn-sm"
                style={{
                  width: '100%',
                  justifyContent: 'center',
                  background: 'rgba(220, 38, 38, 0.08)',
                  color: '#dc2626',
                  border: '1px solid rgba(220, 38, 38, 0.22)',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  gap: '0.4rem',
                  borderRadius: 99,
                  minHeight: 42,
                }}
              >
                <Trash2 size={15} /> Delete Account
              </button>
            </div>
          )}
        </div>

        {/* ── DELETE CONFIRMATION MODAL (Owner only) ─────────────── */}
        {isOwner && (
          <DangerConfirmModal
            isOpen={showDeleteModal}
            eyebrow="Permanent Action"
            title="Delete Customer?"
            description={
              <>
                Are you sure you want to delete{' '}
                <strong style={{ color: '#FFFFFF' }}>{activeName}</strong>? All{' '}
                <strong style={{ color: '#FFFFFF' }}>{entries.length}</strong> associated ledger
                transaction records will be permanently removed.
              </>
            }
            confirmLabel="Delete Customer"
            loadingLabel="Deleting..."
            isLoading={isDeleting}
            error={deleteCustomerError}
            icon={Trash2}
            onCancel={() => {
              if (!isDeleting) {
                setShowDeleteModal(false);
                setDeleteCustomerError('');
              }
            }}
            onConfirm={handleDeleteCustomer}
          />
        )}

        {/* ── EDIT CUSTOMER MODAL (Owner only) ────────────────── */}
        <AnimatePresence>
          {showEditModal && (
            <div
              style={{
                position: 'fixed',
                inset: 0,
                zIndex: 400,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '1rem',
              }}
            >
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setShowEditModal(false)}
                style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(3px)' }}
              />
              <motion.div
                initial={{ scale: 0.95, opacity: 0, y: 12 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.95, opacity: 0, y: 12 }}
                onClick={(e) => e.stopPropagation()}
                style={{
                  position: 'relative',
                  zIndex: 1,
                  width: '100%',
                  maxWidth: 440,
                  background: '#FFFFFF',
                  borderRadius: 14,
                  boxShadow: '0 20px 40px rgba(0,0,0,0.25)',
                  padding: '1.5rem',
                  border: '1px solid var(--border)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <div style={{ width: 36, height: 36, borderRadius: 8, background: 'var(--accent-subtle)', color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Edit3 size={18} />
                    </div>
                    <div>
                      <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                        Modify Customer Details
                      </h3>
                      <p style={{ margin: 0, fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        Owner Rights Only
                      </p>
                    </div>
                  </div>
                  <button onClick={() => setShowEditModal(false)} className="btn btn-ghost btn-sm btn-icon">
                    <X size={16} />
                  </button>
                </div>

                <form onSubmit={handleUpdateCustomer} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  {editError && (
                    <div style={{ padding: '0.5rem 0.75rem', borderRadius: 6, background: 'var(--error-bg)', color: 'var(--error)', fontSize: '0.78rem' }}>
                      {editError}
                    </div>
                  )}

                  <div className="form-group">
                    <label className="input-label">Customer / Business Name *</label>
                    <input
                      className="input"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder="e.g. Hotel Taj Residency"
                      autoFocus
                    />
                  </div>

                  <div className="form-group">
                    <label className="input-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <Phone size={13} style={{ color: 'var(--accent)' }} /> Mobile Number
                    </label>
                    <input
                      className="input"
                      type="tel"
                      inputMode="tel"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      placeholder="e.g. 9848012345"
                    />
                  </div>

                  <div className="form-group">
                    <label className="input-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <MapPin size={13} style={{ color: 'var(--accent)' }} /> Route / Village / Area
                    </label>
                    <input
                      className="input"
                      list="gg-drawer-route-suggestions"
                      value={editVillage}
                      onChange={(e) => setEditVillage(e.target.value)}
                      placeholder="e.g. Morampudi, Danavaipeta, Kakinada Road"
                    />
                    {routeSuggestions.length > 0 && (
                      <datalist id="gg-drawer-route-suggestions">
                        {routeSuggestions.map((r) => <option key={r} value={r} />)}
                      </datalist>
                    )}
                  </div>

                  <div className="form-group">
                    <label className="input-label">Category</label>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                      <button
                        type="button"
                        onClick={() => setEditCategory('HOTELS')}
                        style={{
                          padding: '0.625rem',
                          borderRadius: 8,
                          border: `1.5px solid ${editCategory === 'HOTELS' ? 'var(--accent)' : 'var(--border)'}`,
                          background: editCategory === 'HOTELS' ? 'var(--accent-subtle)' : 'transparent',
                          color: editCategory === 'HOTELS' ? 'var(--accent)' : 'var(--text-secondary)',
                          fontWeight: 700,
                          fontSize: '0.85rem',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '0.4rem',
                          cursor: 'pointer',
                        }}
                      >
                        <Hotel size={16} /> Hotel
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditCategory('SHOP')}
                        style={{
                          padding: '0.625rem',
                          borderRadius: 8,
                          border: `1.5px solid ${editCategory === 'SHOP' ? 'var(--gold-dark)' : 'var(--border)'}`,
                          background: editCategory === 'SHOP' ? 'var(--gold-subtle)' : 'transparent',
                          color: editCategory === 'SHOP' ? 'var(--gold-dark)' : 'var(--text-secondary)',
                          fontWeight: 700,
                          fontSize: '0.85rem',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '0.4rem',
                          cursor: 'pointer',
                        }}
                      >
                        <ShoppingBag size={16} /> Shop
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                    <button
                      type="button"
                      onClick={() => setShowEditModal(false)}
                      className="btn btn-ghost btn-sm"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isUpdating}
                      className="btn btn-primary-owner btn-sm"
                    >
                      {isUpdating ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </motion.aside>
      <EntryItemsModal entry={selectedEntry} customerName={activeName} isOwner={isOwner} onClose={() => setSelectedEntry(null)} />
      <DeleteEntryModal
        entry={entryToDelete}
        customerName={activeName}
        isDeleting={isDeletingEntry}
        error={deleteEntryError}
        onCancel={() => {
          if (!isDeletingEntry) {
            setEntryToDelete(null);
            setDeleteEntryError('');
          }
        }}
        onConfirm={handleDeleteEntry}
      />
    </AnimatePresence>
  );
};
