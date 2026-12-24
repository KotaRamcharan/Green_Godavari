import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, Plus, TrendingUp, TrendingDown, Calendar, Hotel, ShoppingBag,
  Trash2, Edit3, ShieldAlert, AlertTriangle, Check, Lock, Package, MapPin,
} from 'lucide-react';
import { LedgerEntry } from '@/types';
import { formatCurrency, formatDate, ledgerApi } from '@/lib';
import { useAuthStore, useNotificationStore } from '@/stores';

export interface CustomerDrawerProps {
  name: string;
  entries: LedgerEntry[];
  isOpen?: boolean;
  isOwner?: boolean;
  village?: string;
  onClose: () => void;
  onAddEntry: () => void;
  onCustomerDeleted?: (customerName: string) => void;
  onCustomerUpdated?: (oldName: string, newName: string) => void;
}

export const CustomerDrawer: React.FC<CustomerDrawerProps> = ({
  name,
  entries,
  isOpen = true,
  isOwner: isOwnerProp,
  village,
  onClose,
  onAddEntry,
  onCustomerDeleted,
  onCustomerUpdated,
}) => {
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
  const [isUpdating, setIsUpdating] = useState(false);

  // Edit form state
  const currentCategory = entries[0]?.category || 'HOTELS';
  const initialVillage = village || entries.find((e: any) => e.customer?.address)?.customer?.address || '';
  const [editName, setEditName] = useState(name);
  const [editCategory, setEditCategory] = useState<'HOTELS' | 'SHOP'>(currentCategory);
  const [editVillage, setEditVillage] = useState(initialVillage);
  const [activeVillage, setActiveVillage] = useState(initialVillage);
  const [editError, setEditError] = useState('');

  // Keep active name in sync if prop changes
  React.useEffect(() => {
    setActiveName(name);
    setEditName(name);
    const resolvedV = village || entries.find((e: any) => e.customer?.address)?.customer?.address || '';
    setActiveVillage(resolvedV);
    setEditVillage(resolvedV);
    if (entries[0]?.category) setEditCategory(entries[0].category);
  }, [name, entries, village]);

  if (!isOpen) return null;

  const totalCredit = entries.filter((e) => e.type === 'CREDIT').reduce((s, e) => s + e.amount, 0);
  const totalDebit = entries.filter((e) => e.type === 'DEBIT').reduce((s, e) => s + e.amount, 0);
  const balance = totalCredit - totalDebit;

  // Running balance in chronological order
  const sorted = [...entries].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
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
    try {
      await ledgerApi.deleteCustomer(activeName);
      useNotificationStore.getState().triggerScreenPopup({
        title: 'Customer Account Removed',
        message: `${activeName} and their ledger records were permanently deleted.`,
        type: 'info',
      });
      setShowDeleteModal(false);
      if (onCustomerDeleted) onCustomerDeleted(activeName);
      onClose();
    } catch (err: any) {
      console.error('Failed to delete customer:', err);
    } finally {
      setIsDeleting(false);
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
      await ledgerApi.updateCustomer(activeName, {
        newName: trimmedNew,
        category: editCategory,
        village: trimmedVillage,
        address: trimmedVillage,
      });
      useNotificationStore.getState().triggerScreenPopup({
        title: 'Customer Profile Updated',
        message: `Account details for ${trimmedNew} updated successfully.`,
        type: 'success',
      });
      setActiveName(trimmedNew);
      setActiveVillage(trimmedVillage);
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
          zIndex: 301,
          overflowY: 'auto',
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
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid var(--border)',
            position: 'sticky',
            top: 0,
            background: 'var(--bg-raised)',
            zIndex: 10,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.875rem', minWidth: 0 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: '0.75rem',
                background: editCategory === 'SHOP'
                  ? 'linear-gradient(135deg, var(--gold) 0%, var(--gold-dark) 100%)'
                  : 'linear-gradient(135deg, var(--accent) 0%, var(--accent-dark) 100%)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.1rem',
                fontWeight: 700,
                flexShrink: 0,
              }}
            >
              {activeName ? activeName[0].toUpperCase() : 'C'}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {activeName}
                </h3>
                <span
                  style={{
                    fontSize: '0.65rem',
                    fontWeight: 700,
                    padding: '2px 7px',
                    borderRadius: 99,
                    background: editCategory === 'SHOP' ? 'var(--gold-subtle)' : 'var(--accent-subtle)',
                    color: editCategory === 'SHOP' ? 'var(--gold-dark)' : 'var(--accent)',
                    textTransform: 'uppercase',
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
              <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                {entries.length} recorded {entries.length === 1 ? 'transaction' : 'transactions'}
              </span>
            </div>
          </div>

          {/* Header Action Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
            {isOwner ? (
              <>
                <button
                  onClick={() => setShowEditModal(true)}
                  className="btn btn-ghost btn-sm"
                  title="Edit Customer"
                  style={{ padding: '0.4rem 0.6rem', fontSize: '0.75rem', gap: '0.3rem', borderRadius: 6, color: 'var(--text-primary)' }}
                >
                  <Edit3 size={14} /> Edit
                </button>
                <button
                  onClick={() => setShowDeleteModal(true)}
                  className="btn btn-ghost btn-sm"
                  title="Delete Customer"
                  style={{ padding: '0.4rem 0.6rem', fontSize: '0.75rem', gap: '0.3rem', borderRadius: 6, color: 'var(--error)' }}
                >
                  <Trash2 size={14} /> Delete
                </button>
              </>
            ) : (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                  fontSize: '0.7rem',
                  padding: '3px 8px',
                  borderRadius: 6,
                  background: 'rgba(0,0,0,0.04)',
                  color: 'var(--text-muted)',
                }}
                title="Only Business Owner has permissions to edit or delete customer accounts"
              >
                <Lock size={11} /> Staff Mode
              </span>
            )}

            <button
              onClick={onClose}
              className="btn btn-ghost btn-sm"
              style={{ borderRadius: '50%', padding: '0.4rem', lineHeight: 0 }}
              aria-label="Close drawer"
            >
              <X size={18} />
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

          {/* Record Transaction Button (Available to both Staff and Owner) */}
          <button
            onClick={onAddEntry}
            className="btn btn-primary-owner"
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              padding: '0.75rem',
              fontWeight: 600,
              fontSize: '0.875rem',
            }}
          >
            <Plus size={16} /> Record Transaction for {activeName}
          </button>

          {/* Transaction Timeline */}
          <div>
            <div
              style={{
                fontSize: '0.78rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: 'var(--text-secondary)',
                marginBottom: '0.75rem',
              }}
            >
              TRANSACTION TIMELINE ({withRunningBalance.length})
            </div>

            {withRunningBalance.length === 0 ? (
              <div style={{ padding: '2rem 1rem', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                No transactions recorded yet.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {withRunningBalance.map((e, idx) => (
                  <div
                    key={e.id || idx}
                    style={{
                      padding: '0.75rem',
                      borderRadius: '0.5rem',
                      border: '1px solid var(--border)',
                      background: 'rgba(0, 0, 0, 0.01)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.75rem',
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', fontWeight: 600, flexWrap: 'wrap' }}>
                        <Calendar size={13} style={{ color: 'var(--text-secondary)' }} />
                        <span>{formatDate(e.date)}</span>
                        {e.totalPieces ? (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem',
                              fontSize: '0.68rem',
                              fontWeight: 700,
                              padding: '1px 6px',
                              borderRadius: 4,
                              background: 'var(--accent-subtle)',
                              color: 'var(--accent)',
                              border: '1px solid var(--accent-glow)',
                            }}
                          >
                            <Package size={11} /> {e.totalPieces} pcs
                          </span>
                        ) : null}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.2rem', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontSize: '0.7rem',
                            fontWeight: 600,
                            padding: '1px 6px',
                            borderRadius: '4px',
                            background: e.category === 'SHOP' ? 'var(--gold-subtle)' : 'var(--accent-subtle)',
                            color: e.category === 'SHOP' ? 'var(--gold-dark)' : 'var(--accent)',
                          }}
                        >
                          {e.category === 'SHOP' ? 'Shop' : 'Hotels'}
                        </span>
                        {e.note && (
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                            · {e.note}
                          </span>
                        )}
                      </div>

                      {/* Item piece counts breakdown chips */}
                      {e.items && e.items.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', marginTop: '0.4rem' }}>
                          {e.items.map((it: any, i: number) => (
                            <span
                              key={i}
                              style={{
                                fontSize: '0.68rem',
                                fontWeight: 600,
                                padding: '2px 7px',
                                borderRadius: 4,
                                background: '#FFFFFF',
                                border: '1px solid var(--border)',
                                color: 'var(--text-primary)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.25rem',
                              }}
                            >
                              <span>{it.name === 'Puri' ? '🥟' : it.name === 'Parota' ? '🫓' : it.name === 'Chapathi' ? '🥞' : '📦'}</span>
                              <span>{it.name}:</span>
                              <strong style={{ color: 'var(--accent)' }}>{it.pieces} pcs</strong>
                              {it.rate ? <span style={{ color: 'var(--text-muted)' }}>@ ₹{it.rate}</span> : null}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div style={{ textAlign: 'right' }}>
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
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                        bal: {formatCurrency(e.runningBalance)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Account Administration Section */}
          <div style={{ marginTop: 'auto', paddingTop: '1rem', borderTop: '1px solid var(--border)' }}>
            {isOwner ? (
              <div
                style={{
                  padding: '0.875rem',
                  borderRadius: 10,
                  background: 'rgba(239, 68, 68, 0.04)',
                  border: '1px solid rgba(239, 68, 68, 0.2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#dc2626' }}>
                    Delete Customer Account
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    Owner action: removes account and all transactions
                  </div>
                </div>
                <button
                  onClick={() => setShowDeleteModal(true)}
                  className="btn btn-sm"
                  style={{
                    background: '#dc2626',
                    color: '#fff',
                    border: 'none',
                    fontWeight: 600,
                    fontSize: '0.75rem',
                    gap: '0.35rem',
                    borderRadius: 6,
                    padding: '0.4rem 0.75rem',
                  }}
                >
                  <Trash2 size={13} /> Delete Account
                </button>
              </div>
            ) : (
              <div
                style={{
                  padding: '0.75rem 1rem',
                  borderRadius: 8,
                  background: 'var(--bg-overlay)',
                  border: '1px solid var(--border)',
                  fontSize: '0.75rem',
                  color: 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                }}
              >
                <Lock size={14} style={{ color: 'var(--text-secondary)', flexShrink: 0 }} />
                <span>
                  Customer account deletion and modifying account details are restricted to <strong>Business Owner</strong>.
                </span>
              </div>
            )}
          </div>
        </div>

        {/* ── DELETE CONFIRMATION MODAL (Owner only) ─────────────── */}
        <AnimatePresence>
          {showDeleteModal && isOwner && (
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
                onClick={() => setShowDeleteModal(false)}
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
                  maxWidth: 420,
                  background: '#FFFFFF',
                  borderRadius: 14,
                  boxShadow: '0 20px 40px rgba(0,0,0,0.25)',
                  padding: '1.5rem',
                  border: '1px solid var(--border)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
                  <div
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: '50%',
                      background: 'rgba(239, 68, 68, 0.12)',
                      color: '#dc2626',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <AlertTriangle size={22} />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#111827' }}>
                      Delete Customer?
                    </h3>
                    <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      Owner Authorization Required
                    </p>
                  </div>
                </div>

                <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: '1.25rem' }}>
                  Are you sure you want to delete <strong style={{ color: '#111827' }}>{activeName}</strong>?
                  All <strong>{entries.length}</strong> associated ledger transaction records will be permanently removed.
                </p>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                  <button
                    onClick={() => setShowDeleteModal(false)}
                    className="btn btn-ghost btn-sm"
                    disabled={isDeleting}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleDeleteCustomer}
                    className="btn btn-sm"
                    disabled={isDeleting}
                    style={{
                      background: '#dc2626',
                      color: '#fff',
                      border: 'none',
                      fontWeight: 700,
                      gap: '0.35rem',
                      padding: '0.5rem 1rem',
                      borderRadius: 6,
                    }}
                  >
                    {isDeleting ? 'Deleting...' : 'Yes, Delete Customer'}
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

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
                      <MapPin size={13} style={{ color: 'var(--accent)' }} /> Village / City
                    </label>
                    <input
                      className="input"
                      value={editVillage}
                      onChange={(e) => setEditVillage(e.target.value)}
                      placeholder="e.g. Morampudi, Rajahmundry"
                    />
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
    </AnimatePresence>
  );
};
