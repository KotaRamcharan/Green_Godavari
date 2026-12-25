import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  CalendarDays, ChevronLeft, ChevronRight, CheckCircle2,
  Sparkles, Sliders, Info, ShieldCheck,
} from 'lucide-react';
import {
  getWorkingDaysConfig, saveWorkingDaysConfig, calculateWorkingDaysInMonth,
  getDayStatus, MonthWorkingDaysConfig, DayScheduleType, MONTH_NAMES,
  businessApi,
} from '@/lib';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export interface WorkingDaysPortalProps {
  initialYear?: number;
  initialMonth?: number;
  onSaved?: (config: MonthWorkingDaysConfig) => void;
  isModal?: boolean;
  onClose?: () => void;
}

export const WorkingDaysPortal: React.FC<WorkingDaysPortalProps> = ({
  initialYear = new Date().getFullYear(),
  initialMonth = new Date().getMonth() + 1,
  onSaved,
  isModal = false,
  onClose,
}) => {
  const [year, setYear] = useState(initialYear);
  const [month, setMonth] = useState(initialMonth);
  const [config, setConfig] = useState<MonthWorkingDaysConfig>(() =>
    getWorkingDaysConfig(initialYear, initialMonth)
  );
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  // Load persisted config from PostgreSQL when year or month changes
  useEffect(() => {
    let active = true;
    const localDefault = getWorkingDaysConfig(year, month);
    setConfig(localDefault);
    setSaveError('');
    businessApi
      .getWorkingDays(year, month)
      .then((res) => {
        if (!active || !res.data?.data) return;
        const remote = res.data.data;
        const merged: MonthWorkingDaysConfig = {
          year: remote.year,
          month: remote.month,
          targetWorkingDays: remote.targetWorkingDays,
          weeklyOffDays: Array.isArray(remote.weeklyOffDays) ? remote.weeklyOffDays : [0],
          overrides: (remote.overrides && typeof remote.overrides === 'object') ? remote.overrides : {},
          policyName: remote.policyName || localDefault.policyName,
          updatedAt: remote.updatedAt || new Date().toISOString(),
        };
        saveWorkingDaysConfig(merged);
        setConfig(merged);
      })
      .catch(() => {
        // Keep default local config if offline
      });
    return () => { active = false; };
  }, [year, month]);

  // Derived calendar info
  const daysInMonth = new Date(year, month, 0).getDate();
  const firstDayOfWeek = new Date(year, month - 1, 1).getDay(); // 0 = Sun

  const stats = useMemo(() => {
    return calculateWorkingDaysInMonth(year, month, config);
  }, [year, month, config]);

  // Preset Handlers
  const applyPreset = (presetDays: number, policyName: string) => {
    const updated: MonthWorkingDaysConfig = {
      ...config,
      targetWorkingDays: presetDays,
      policyName,
      updatedAt: new Date().toISOString(),
    };
    setConfig(updated);
  };

  // Toggle Day Status
  const handleToggleDay = (dateStr: string) => {
    const current = getDayStatus(dateStr, config);
    let nextType: DayScheduleType = 'WORKING';
    let nextLabel = 'Working Day';

    if (current.type === 'WORKING') {
      nextType = 'WEEKLY_OFF';
      nextLabel = 'Scheduled Off';
    } else if (current.type === 'WEEKLY_OFF') {
      nextType = 'HOLIDAY';
      nextLabel = 'Paid Holiday / Festival';
    } else if (current.type === 'HOLIDAY') {
      nextType = 'CUSTOM_WORKING';
      nextLabel = 'Special Shift (Working)';
    } else {
      nextType = 'WORKING';
      nextLabel = 'Working Day';
    }

    const updatedOverrides = { ...config.overrides };
    if (nextType === 'WORKING' && new Date(dateStr).getDay() !== 0) {
      delete updatedOverrides[dateStr];
    } else {
      updatedOverrides[dateStr] = { type: nextType, label: nextLabel };
    }

    // Auto-calculate new target working days based on actual working days in month
    let countWorking = 0;
    for (let day = 1; day <= daysInMonth; day++) {
      const dStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const ov = dStr === dateStr ? { type: nextType } : (updatedOverrides[dStr] || null);
      if (ov) {
        if (ov.type === 'WORKING' || ov.type === 'CUSTOM_WORKING') countWorking++;
      } else {
        const dObj = new Date(year, month - 1, day);
        if (!config.weeklyOffDays.includes(dObj.getDay())) countWorking++;
      }
    }

    const updated: MonthWorkingDaysConfig = {
      ...config,
      overrides: updatedOverrides,
      targetWorkingDays: countWorking,
      updatedAt: new Date().toISOString(),
    };
    setConfig(updated);
  };

  // Handle Save (persist to PostgreSQL)
  const handleSave = async () => {
    setSaving(true);
    setSaveError('');
    try {
      const res = await businessApi.saveWorkingDays({
        year: config.year,
        month: config.month,
        targetWorkingDays: config.targetWorkingDays,
        weeklyOffDays: config.weeklyOffDays,
        overrides: config.overrides,
        policyName: config.policyName,
      });
      const saved = res.data?.data;
      const finalCfg: MonthWorkingDaysConfig = saved
        ? {
            ...config,
            targetWorkingDays: saved.targetWorkingDays,
            weeklyOffDays: saved.weeklyOffDays,
            overrides: saved.overrides || {},
            policyName: saved.policyName,
            updatedAt: saved.updatedAt || new Date().toISOString(),
          }
        : config;
      saveWorkingDaysConfig(finalCfg);
      setConfig(finalCfg);
      setSavedSuccess(true);
      if (onSaved) onSaved(finalCfg);
      setTimeout(() => setSavedSuccess(false), 3500);
    } catch (err: any) {
      setSaveError(err.response?.data?.error || 'Could not save working days. Please retry.');
    } finally {
      setSaving(false);
    }
  };

  // Stepper for target working days
  const adjustTargetDays = (delta: number) => {
    const newTarget = Math.max(1, Math.min(daysInMonth, (config.targetWorkingDays || 26) + delta));
    setConfig({ ...config, targetWorkingDays: newTarget });
  };

  const handlePrevMonth = () => {
    if (month === 1) {
      setYear(year - 1);
      setMonth(12);
    } else {
      setMonth(month - 1);
    }
  };

  const handleNextMonth = () => {
    if (month === 12) {
      setYear(year + 1);
      setMonth(1);
    } else {
      setMonth(month + 1);
    }
  };

  const content = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', width: '100%', maxWidth: '100%', minWidth: 0, boxSizing: 'border-box' }}>
      {/* ── Header & Context Banner ─────────────────────── */}
      <div
        style={{
          padding: '1.25rem 1.5rem',
          borderRadius: 14,
          background: 'linear-gradient(135deg, var(--accent-subtle) 0%, rgba(29, 122, 58, 0.04) 100%)',
          border: '1px solid var(--accent-glow)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.875rem' }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              background: 'var(--accent)',
              color: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 12px var(--accent-glow)',
              flexShrink: 0,
            }}
          >
            <CalendarDays size={22} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <h2 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                Owner Working Days Portal
              </h2>
              <span
                style={{
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: 99,
                  background: 'var(--accent-subtle)',
                  color: 'var(--accent)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.25rem',
                }}
              >
                <ShieldCheck size={12} /> Owner Controlled
              </span>
            </div>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              Set official monthly working days, weekly offs, and festival holidays to drive Attendance and Payroll calculations.
            </p>
          </div>
        </div>

        {/* Month Navigation */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: '#FFFFFF', padding: '0.3rem 0.5rem', borderRadius: 10, border: '1px solid var(--border)', boxShadow: 'var(--shadow-xs)' }}>
          <button
            onClick={handlePrevMonth}
            className="btn btn-ghost btn-sm btn-icon"
            style={{ padding: '0.3rem', borderRadius: 6 }}
            title="Previous Month"
          >
            <ChevronLeft size={16} />
          </button>
          <div style={{ fontWeight: 800, fontSize: '0.9rem', color: 'var(--accent)', padding: '0 0.5rem', minWidth: 140, textAlign: 'center', fontFamily: 'var(--font-display)' }}>
            {MONTH_NAMES[month - 1]} {year}
          </div>
          <button
            onClick={handleNextMonth}
            className="btn btn-ghost btn-sm btn-icon"
            style={{ padding: '0.3rem', borderRadius: 6 }}
            title="Next Month"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* ── Key Metrics Overview ────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 160px), 1fr))', gap: '0.875rem', width: '100%', maxWidth: '100%', minWidth: 0 }}>
        {/* Metric 1: Configured Working Days */}
        <div
          style={{
            padding: '1.1rem',
            borderRadius: 12,
            background: '#FFFFFF',
            border: '2px solid var(--accent-glow)',
            boxShadow: 'var(--shadow-xs)',
            position: 'relative',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <span style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--accent)' }}>
                OFFICIAL WORKING DAYS
              </span>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.4rem', marginTop: '0.35rem' }}>
                <span style={{ fontSize: '2rem', fontWeight: 900, color: 'var(--accent)', fontFamily: 'var(--font-display)' }}>
                  {config.targetWorkingDays}
                </span>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  / {stats.totalCalendarDays} days
                </span>
              </div>
            </div>

            {/* Stepper controls */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <button
                onClick={() => adjustTargetDays(1)}
                style={{
                  width: 26, height: 26, borderRadius: 6, border: '1px solid var(--border)',
                  background: 'var(--bg-overlay)', cursor: 'pointer', fontWeight: 800, fontSize: '0.9rem',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}
                title="Increase Working Days"
              >
                +
              </button>
              <button
                onClick={() => adjustTargetDays(-1)}
                style={{
                  width: 26, height: 26, borderRadius: 6, border: '1px solid var(--border)',
                  background: 'var(--bg-overlay)', cursor: 'pointer', fontWeight: 800, fontSize: '0.9rem',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}
                title="Decrease Working Days"
              >
                −
              </button>
            </div>
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
            Active policy for daily wage & salary
          </div>
        </div>

        {/* Metric 2: Weekly Offs */}
        <div style={{ padding: '1.1rem', borderRadius: 12, background: '#FFFFFF', border: '1px solid var(--border)', boxShadow: 'var(--shadow-xs)' }}>
          <span style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--warning)' }}>
            SCHEDULED WEEKLY OFFS
          </span>
          <div style={{ fontSize: '2rem', fontWeight: 900, color: 'var(--warning)', fontFamily: 'var(--font-display)', marginTop: '0.35rem' }}>
            {stats.weeklyOffs}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
            Sundays / Assigned rest shifts
          </div>
        </div>

        {/* Metric 3: Paid Holidays */}
        <div style={{ padding: '1.1rem', borderRadius: 12, background: '#FFFFFF', border: '1px solid var(--border)', boxShadow: 'var(--shadow-xs)' }}>
          <span style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--info)' }}>
            PAID FESTIVAL HOLIDAYS
          </span>
          <div style={{ fontSize: '2rem', fontWeight: 900, color: 'var(--info)', fontFamily: 'var(--font-display)', marginTop: '0.35rem' }}>
            {stats.holidays}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
            Official business & state holidays
          </div>
        </div>
      </div>

      {/* ── Policy Presets Row ──────────────────────────── */}
      <div
        style={{
          padding: '0.875rem 1rem',
          borderRadius: 10,
          background: '#FFFFFF',
          border: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)' }}>
          <Sliders size={15} style={{ color: 'var(--accent)' }} />
          <span>Quick Owner Presets:</span>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {[
            { days: 26, label: '26 Days (Mon–Sat Standard)' },
            { days: 24, label: '24 Days (Alt Sat + Sun Off)' },
            { days: 22, label: '22 Days (Mon–Fri Corporate)' },
            { days: 28, label: '28 Days (Continuous Shift)' },
          ].map(({ days, label }) => {
            const isCurrent = config.targetWorkingDays === days;
            return (
              <button
                key={days}
                type="button"
                onClick={() => applyPreset(days, label)}
                style={{
                  padding: '0.35rem 0.75rem',
                  borderRadius: 7,
                  border: `1.5px solid ${isCurrent ? 'var(--accent)' : 'var(--border)'}`,
                  background: isCurrent ? 'var(--accent-subtle)' : 'var(--bg-overlay)',
                  color: isCurrent ? 'var(--accent)' : 'var(--text-secondary)',
                  fontSize: '0.78rem',
                  fontWeight: isCurrent ? 800 : 600,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Interactive Monthly Calendar Matrix ─────────── */}
      <div
        style={{
          background: '#FFFFFF',
          border: '1px solid var(--border)',
          borderRadius: 14,
          padding: '1.25rem',
          boxShadow: 'var(--shadow-xs)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div>
            <h3 style={{ fontSize: '0.95rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
              Calendar Day-by-Day Schedule
            </h3>
            <p style={{ margin: '0.15rem 0 0', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              💡 Click on any day to toggle between 🟢 Working Day, 🟡 Weekly Off, or 🔵 Festival Holiday.
            </p>
          </div>

          {/* Legend */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', fontSize: '0.72rem' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
              <span style={{ width: 10, height: 10, borderRadius: 3, background: 'var(--success-bg)', border: '1px solid var(--success)' }} />
              Working
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
              <span style={{ width: 10, height: 10, borderRadius: 3, background: 'var(--warning-bg)', border: '1px solid var(--warning)' }} />
              Weekly Off
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
              <span style={{ width: 10, height: 10, borderRadius: 3, background: 'var(--info-bg)', border: '1px solid var(--info)' }} />
              Festival Holiday
            </span>
          </div>
        </div>

        {/* Day Names Header */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '6px', textAlign: 'center', marginBottom: '6px' }}>
          {DAY_NAMES.map((d, idx) => (
            <div
              key={d}
              style={{
                fontSize: '0.72rem',
                fontWeight: 700,
                color: idx === 0 ? 'var(--error)' : 'var(--text-muted)',
                padding: '0.35rem 0',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
              }}
            >
              {d}
            </div>
          ))}
        </div>

        {/* Calendar Grid Cells */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '6px' }}>
          {/* Empty cells before month starts */}
          {Array.from({ length: firstDayOfWeek }).map((_, i) => (
            <div key={`empty-${i}`} style={{ height: 68, opacity: 0.15, background: 'rgba(0,0,0,0.02)', borderRadius: 8 }} />
          ))}

          {/* Days of the month */}
          {Array.from({ length: daysInMonth }).map((_, i) => {
            const dayNum = i + 1;
            const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
            const status = getDayStatus(dateStr, config);

            let bg = 'var(--success-bg)';
            let borderColor = 'var(--success-border)';
            let textColor = 'var(--success)';

            if (status.type === 'WEEKLY_OFF') {
              bg = 'var(--warning-bg)';
              borderColor = 'var(--warning-border)';
              textColor = 'var(--warning)';
            } else if (status.type === 'HOLIDAY') {
              bg = 'var(--info-bg)';
              borderColor = 'var(--info-border)';
              textColor = 'var(--info)';
            } else if (status.type === 'CUSTOM_WORKING') {
              bg = 'var(--accent-subtle)';
              borderColor = 'var(--accent)';
              textColor = 'var(--accent-dark)';
            }

            return (
              <motion.div
                key={dateStr}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => handleToggleDay(dateStr)}
                style={{
                  height: 68,
                  padding: '0.45rem',
                  borderRadius: 8,
                  background: bg,
                  border: `1px solid ${borderColor}`,
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  transition: 'background 0.2s',
                  userSelect: 'none',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontWeight: 800, fontSize: '0.85rem', color: textColor }}>
                    {dayNum}
                  </span>
                  <span style={{ fontSize: '0.62rem', fontWeight: 700, color: textColor, textTransform: 'uppercase' }}>
                    {status.type === 'WORKING' || status.type === 'CUSTOM_WORKING' ? 'Work' : status.type === 'WEEKLY_OFF' ? 'Off' : 'Holiday'}
                  </span>
                </div>

                <div
                  style={{
                    fontSize: '0.62rem',
                    color: textColor,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    fontWeight: 600,
                  }}
                  title={status.label}
                >
                  {status.label}
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* ── Financial & Attendance Impact Card ──────────── */}
      <div
        style={{
          padding: '1rem 1.25rem',
          borderRadius: 12,
          background: 'var(--info-bg)',
          border: '1px solid var(--info-border)',
          display: 'flex',
          alignItems: 'flex-start',
          gap: '0.75rem',
        }}
      >
        <Info size={18} style={{ color: 'var(--info)', flexShrink: 0, marginTop: '2px' }} />
        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
          <strong>Automated Payroll Calculation:</strong> Staff daily wage deductions and monthly salary pro-rating for{' '}
          <strong>{MONTH_NAMES[month - 1]} {year}</strong> are automatically calculated based on{' '}
          <strong style={{ color: 'var(--info)' }}>{config.targetWorkingDays} working days</strong>.
          Sundays and official festival holidays will not be counted as absent days.
        </div>
      </div>

      {/* ── Save / Apply Button ─────────────────────────── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
        {saveError && (
          <div style={{ color: 'var(--error)', fontWeight: 600, fontSize: '0.82rem' }}>
            {saveError}
          </div>
        )}
        {savedSuccess && (
          <motion.div
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#16a34a', fontWeight: 700, fontSize: '0.85rem' }}
          >
            <CheckCircle2 size={16} /> Saved to Cloud &amp; Applied!
          </motion.div>
        )}

        {isModal && onClose && (
          <button onClick={onClose} className="btn btn-ghost btn-sm" disabled={saving}>
            Close
          </button>
        )}

        <button
          onClick={handleSave}
          disabled={saving}
          className="btn btn-primary-owner"
          style={{ gap: '0.5rem', padding: '0.625rem 1.5rem', fontWeight: 700, fontSize: '0.875rem' }}
        >
          <Sparkles size={16} /> {saving ? 'Saving...' : 'Save & Apply Working Days'}
        </button>
      </div>
    </div>
  );

  if (isModal) {
    return (
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 500,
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
          onClick={onClose}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }}
        />
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ type: 'spring', damping: 26, stiffness: 320 }}
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'relative',
            zIndex: 1,
            width: '100%',
            maxWidth: 820,
            maxHeight: '90vh',
            overflowY: 'auto',
            background: '#FFFFFF',
            borderRadius: 16,
            boxShadow: '0 24px 48px rgba(0,0,0,0.25)',
            border: '1px solid var(--border)',
            padding: '1.75rem',
          }}
        >
          {content}
        </motion.div>
      </div>
    );
  }

  return content;
};
