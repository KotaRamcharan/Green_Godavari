import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus, Search, Phone, ChevronRight, Truck, Wallet, Hotel, ShoppingBag, X,
} from 'lucide-react';
import { usersApi } from '@/lib';
import { StaffDrawer, AddStaffModal } from '@/features/staff';

// ── Main Page ─────────────────────────────────────────────────
export default function StaffPage() {
  const [search, setSearch]             = useState('');
  const [salaryFilter, setSalaryFilter] = useState<'ALL' | 'DAILY' | 'MONTHLY'>('ALL');
  const [selectedStaff, setSelected]    = useState<any>(null);
  const [showAdd, setShowAdd]           = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['users', 'list'],
    queryFn: () => usersApi.list({ limit: 200 }).then((r) => r.data),
  });

  // NEVER include OWNER in the staff directory
  const allStaff: any[] = (data?.data || [])
    .filter((s: any) => s.role !== 'OWNER')
    .map((s: any) => ({
      ...s,
      salaryType: s.salaryType || (s.dailyWage && s.dailyWage > 0 ? 'DAILY' : 'MONTHLY'),
    }));

  const filteredStaff = allStaff.filter((u: any) => {
    const matchesSearch = !search || `${u.firstName} ${u.lastName} ${u.phone || ''} ${u.designation || ''} ${u.assignedVehicle || ''}`.toLowerCase().includes(search.toLowerCase());
    const matchesSalary = salaryFilter === 'ALL' || (u.salaryType || 'DAILY') === salaryFilter;
    return matchesSearch && matchesSalary;
  });

  return (
    <div style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'clip' }}>
      <div className="page-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', width: '100%', maxWidth: '100%', minWidth: 0 }}>

        {isError && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
              padding: '0.75rem 1rem',
              borderRadius: 12,
              background: 'var(--error-bg)',
              border: '1px solid var(--error-border)',
              color: 'var(--error)',
              fontSize: '0.82rem',
              fontWeight: 600,
            }}
          >
            <span>Couldn’t load staff members from the server.</span>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => refetch()}>
              Retry
            </button>
          </div>
        )}

        {/* Controls Bar: Search & Add button */}
        <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <div className="gg-search" style={{ flex: '1 1 170px', maxWidth: 240 }}>
            <Search size={13} className="gg-search-icon" />
            <input
              className="gg-search-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search staff..."
            />
            {search && (
              <button type="button" className="gg-search-clear" onClick={() => setSearch('')} aria-label="Clear search">
                <X size={13} />
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            {/* Salary Type quick toggle */}
            <div style={{ display: 'flex', background: 'var(--bg-overlay)', border: '1px solid var(--border)', borderRadius: 99, padding: '2px' }}>
              {(['ALL', 'DAILY', 'MONTHLY'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setSalaryFilter(st)}
                  style={{
                    padding: '0.25rem 0.55rem', borderRadius: 99, fontSize: '0.7rem', fontWeight: 600,
                    border: 'none', cursor: 'pointer',
                    background: salaryFilter === st ? 'var(--accent)' : 'transparent',
                    color: salaryFilter === st ? '#ffffff' : 'var(--text-muted)',
                  }}
                >
                  {st === 'ALL' ? 'All' : st === 'DAILY' ? 'Daily' : 'Monthly'}
                </button>
              ))}
            </div>

            <button className="btn btn-primary-owner" onClick={() => setShowAdd(true)} style={{ height: 34, minHeight: 34, padding: '0 0.85rem', fontSize: '0.78rem', gap: '0.3rem', whiteSpace: 'nowrap' }}>
              <Plus size={14} /> Add Staff
            </button>
          </div>
        </div>

        {/* Staff Grid */}
        {isLoading ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '0.625rem' }}>
            {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 110, borderRadius: 10 }} />)}
          </div>
        ) : filteredStaff.length === 0 ? (
          <div className="glass" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', borderRadius: 10 }}>
            No staff members match the selected filter.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '0.625rem' }}>
            {filteredStaff.map((u: any) => {
              const isDaily = (u.salaryType || 'DAILY') === 'DAILY';

              return (
                <motion.div
                  key={u.id}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.99 }}
                  onClick={() => setSelected(u)}
                  className="glass"
                  style={{
                    padding: '0.875rem',
                    cursor: 'pointer',
                    transition: 'border-color 0.15s',
                    position: 'relative',
                    borderRadius: 10,
                  }}
                >
                  {/* Status Indicator */}
                  <div style={{
                    position: 'absolute', top: 10, right: 10,
                    width: 7, height: 7, borderRadius: '50%',
                    background: u.isActive ? 'var(--success)' : 'var(--error)',
                    boxShadow: `0 0 0 2px ${u.isActive ? 'var(--success-bg)' : 'var(--error-bg)'}`,
                  }} />

                  {/* Header: Avatar, Name & Designation */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', marginBottom: '0.625rem' }}>
                    <div style={{
                      width: 38, height: 38, borderRadius: 10,
                      background: 'linear-gradient(135deg, var(--accent) 0%, var(--accent-dark) 100%)', flexShrink: 0,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontWeight: 800, fontSize: '0.85rem', color: '#fff',
                    }}>
                      {u.firstName?.[0]}{u.lastName?.[0]}
                    </div>
                    <div style={{ minWidth: 0, flex: 1, paddingRight: '0.8rem' }}>
                      <div style={{ fontWeight: 700, fontSize: '0.875rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {u.firstName} {u.lastName}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {u.designation || 'Staff'}
                      </div>
                    </div>
                  </div>

                  {/* Badges: Vehicle & Phone */}
                  {(u.assignedVehicle || u.phone) && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', marginBottom: '0.625rem' }}>
                      {u.assignedVehicle && (
                        <span style={{
                          display: 'inline-flex', alignItems: 'center', gap: '0.25rem',
                          padding: '0.15rem 0.45rem', borderRadius: 6,
                          background: 'var(--gold-subtle)', color: 'var(--gold-dark)',
                          fontSize: '0.68rem', fontWeight: 600,
                        }}>
                          <Truck size={10} /> {u.assignedVehicle}
                        </span>
                      )}

                      {u.phone && (
                        <span style={{
                          display: 'inline-flex', alignItems: 'center', gap: '0.25rem',
                          padding: '0.15rem 0.45rem', borderRadius: 6,
                          background: 'var(--bg-overlay)', color: 'var(--text-muted)',
                          fontSize: '0.68rem',
                        }}>
                          <Phone size={9} /> {u.phone}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Assigned Modules Pills */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', marginBottom: '0.5rem' }}>
                    {Array.isArray(u.permissions) && u.permissions.includes('hotels') && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem', padding: '0.12rem 0.48rem', borderRadius: 99, background: 'var(--accent-subtle)', color: 'var(--accent)', fontSize: '0.66rem', fontWeight: 700 }}>
                        <Hotel size={10} /> Hotels
                      </span>
                    )}
                    {Array.isArray(u.permissions) && u.permissions.includes('shops') && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem', padding: '0.12rem 0.48rem', borderRadius: 99, background: 'var(--gold-subtle)', color: 'var(--gold-dark)', fontSize: '0.66rem', fontWeight: 700 }}>
                        <ShoppingBag size={10} /> Shops
                      </span>
                    )}
                    {(!Array.isArray(u.permissions) || (!u.permissions.includes('hotels') && !u.permissions.includes('shops'))) && (
                      <span style={{ padding: '0.12rem 0.48rem', borderRadius: 99, background: 'var(--bg-overlay)', color: 'var(--text-muted)', fontSize: '0.65rem', fontWeight: 600 }}>
                        No module
                      </span>
                    )}
                  </div>

                  {/* Salary Summary Pill */}
                  <div style={{
                    padding: '0.4rem 0.55rem',
                    background: 'var(--bg-overlay)',
                    borderRadius: 6,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: '0.72rem',
                  }}>
                    <span style={{ color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                      <Wallet size={11} /> {isDaily ? 'Daily Wage' : 'Monthly Salary'}
                    </span>
                    <span style={{ fontWeight: 700, color: 'var(--accent)', fontFamily: 'var(--font-display)' }}>
                      {isDaily
                        ? `₹${(u.dailyWage || 0).toLocaleString('en-IN')}/day`
                        : `₹${(u.baseSalary || 0).toLocaleString('en-IN')}/mo`}
                    </span>
                  </div>

                  {/* View Details hint */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.2rem', marginTop: '0.45rem', fontSize: '0.68rem', color: 'var(--accent)', opacity: 0.85 }}>
                    Details <ChevronRight size={11} />
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {/* Staff Detail Drawer */}
      <AnimatePresence>
        {selectedStaff && (
          <StaffDrawer
            staff={selectedStaff}
            onClose={() => setSelected(null)}
            onStaffDeleted={() => setSelected(null)}
          />
        )}
      </AnimatePresence>

      {/* Add Staff Modal */}
      <AnimatePresence>
        {showAdd && <AddStaffModal onClose={() => setShowAdd(false)} />}
      </AnimatePresence>
    </div>
  );
}
