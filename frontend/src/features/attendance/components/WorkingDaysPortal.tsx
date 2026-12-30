import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  CalendarDays, CheckCircle2, ChevronLeft, ChevronRight,
  Info, Loader2, RotateCcw, Sliders, X,
} from 'lucide-react';
import {
  MONTH_NAMES,
  businessApi,
  calculateWorkingDaysInMonth,
  countScheduledWorkingDays,
  formatDateKey,
  getDayOfWeekLocal,
  getDayStatus,
  getWorkingDaysConfig,
  saveWorkingDaysConfig,
  type DayScheduleType,
  type MonthWorkingDaysConfig,
  useScrollLock,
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
  useScrollLock(Boolean(isModal));
  const [year, setYear] = useState(initialYear);
  const [month, setMonth] = useState(initialMonth);
  const [config, setConfig] = useState<MonthWorkingDaysConfig>(() =>
    getWorkingDaysConfig(initialYear, initialMonth),
  );
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    setYear(initialYear);
    setMonth(initialMonth);
  }, [initialYear, initialMonth]);

  // Always load latest persisted configuration from PostgreSQL
  useEffect(() => {
    let active = true;
    const localDefault = getWorkingDaysConfig(year, month);
    setConfig(localDefault);
    setSaveError('');
    setSavedSuccess(false);
    setLoading(true);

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
          overrides: remote.overrides && typeof remote.overrides === 'object' ? remote.overrides : {},
          policyName: remote.policyName || localDefault.policyName,
          updatedAt: remote.updatedAt || new Date().toISOString(),
        };
        saveWorkingDaysConfig(merged);
        setConfig(merged);
      })
      .catch(() => {
        // Keep local fallback when offline
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [year, month]);

  const daysInMonth = new Date(year, month, 0).getDate();
  const firstDayOfWeek = new Date(year, month - 1, 1).getDay();

  const stats = useMemo(
    () => calculateWorkingDaysInMonth(year, month, config),
    [year, month, config],
  );

  // Real schedule presets that update BOTH weekly off days / overrides AND targetWorkingDays
  const applySchedulePreset = (preset: 'SUN_OFF' | 'ALT_SAT' | 'SAT_SUN_OFF' | 'NO_OFF') => {
    let weeklyOffDays: number[] = [0];
    const overrides: Record<string, { type: DayScheduleType; label: string }> = {};
    let policyName = 'Mon–Sat Schedule';

    if (preset === 'ALT_SAT') {
      weeklyOffDays = [0];
      policyName = 'Alt Sat + Sun Off';
      let satCount = 0;
      for (let d = 1; d <= daysInMonth; d++) {
        if (new Date(year, month - 1, d).getDay() === 6) {
          satCount++;
          if (satCount === 2 || satCount === 4) {
            overrides[formatDateKey(year, month, d)] = { type: 'WEEKLY_OFF', label: `${satCount === 2 ? '2nd' : '4th'} Sat Off` };
          }
        }
      }
    } else if (preset === 'SAT_SUN_OFF') {
      weeklyOffDays = [0, 6];
      policyName = 'Mon–Fri Schedule';
    } else if (preset === 'NO_OFF') {
      weeklyOffDays = [];
      policyName = 'All Days Open';
    }

    setSavedSuccess(false);
    setConfig({
      ...config,
      weeklyOffDays,
      overrides,
      policyName,
      targetWorkingDays: countScheduledWorkingDays(year, month, weeklyOffDays, overrides),
      updatedAt: new Date().toISOString(),
    });
  };

  // Toggle a recurring weekday header (e.g. Sun, Sat)
  const toggleWeeklyOffDay = (dayIdx: number) => {
    const exists = config.weeklyOffDays.includes(dayIdx);
    const nextWeeklyOff = exists
      ? config.weeklyOffDays.filter((d) => d !== dayIdx)
      : [...config.weeklyOffDays, dayIdx].sort((a, b) => a - b);

    setSavedSuccess(false);
    setConfig({
      ...config,
      weeklyOffDays: nextWeeklyOff,
      targetWorkingDays: countScheduledWorkingDays(year, month, nextWeeklyOff, config.overrides),
      updatedAt: new Date().toISOString(),
    });
  };

  // Toggle individual day cleanly: Working → Off → Holiday → Working (local timezone safe)
  const handleToggleDay = (dateStr: string) => {
    const current = getDayStatus(dateStr, config);
    const dayOfWeek = getDayOfWeekLocal(dateStr);
    const isDefaultOff = config.weeklyOffDays.includes(dayOfWeek);

    let nextType: DayScheduleType;
    let nextLabel: string;

    if (current.type === 'WORKING' || current.type === 'CUSTOM_WORKING') {
      nextType = 'WEEKLY_OFF';
      nextLabel = dayOfWeek === 0 ? 'Sunday Off' : 'Off';
    } else if (current.type === 'WEEKLY_OFF') {
      nextType = 'HOLIDAY';
      nextLabel = 'Holiday';
    } else {
      nextType = isDefaultOff ? 'CUSTOM_WORKING' : 'WORKING';
      nextLabel = isDefaultOff ? 'Special Work' : 'Working';
    }

    const updatedOverrides = { ...config.overrides };
    const matchesDefault =
      (isDefaultOff && nextType === 'WEEKLY_OFF') ||
      (!isDefaultOff && nextType === 'WORKING');

    if (matchesDefault) delete updatedOverrides[dateStr];
    else updatedOverrides[dateStr] = { type: nextType, label: nextLabel };

    setSavedSuccess(false);
    setConfig({
      ...config,
      overrides: updatedOverrides,
      targetWorkingDays: countScheduledWorkingDays(year, month, config.weeklyOffDays, updatedOverrides),
      updatedAt: new Date().toISOString(),
    });
  };

  const adjustTargetDays = (delta: number) => {
    setSavedSuccess(false);
    setConfig({
      ...config,
      targetWorkingDays: Math.max(1, Math.min(daysInMonth, config.targetWorkingDays + delta)),
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveError('');
    setSavedSuccess(false);
    try {
      const res = await businessApi.saveWorkingDays({
        year,
        month,
        targetWorkingDays: config.targetWorkingDays,
        weeklyOffDays: config.weeklyOffDays,
        overrides: config.overrides,
        policyName: config.policyName,
      });
      const saved = res.data?.data;
      const finalCfg: MonthWorkingDaysConfig = saved
        ? {
            year: saved.year,
            month: saved.month,
            targetWorkingDays: saved.targetWorkingDays,
            weeklyOffDays: Array.isArray(saved.weeklyOffDays) ? saved.weeklyOffDays : config.weeklyOffDays,
            overrides: saved.overrides && typeof saved.overrides === 'object' ? saved.overrides : {},
            policyName: saved.policyName || config.policyName,
            updatedAt: saved.updatedAt || new Date().toISOString(),
          }
        : config;
      saveWorkingDaysConfig(finalCfg);
      setConfig(finalCfg);
      setSavedSuccess(true);
      onSaved?.(finalCfg);
      setTimeout(() => setSavedSuccess(false), 3000);
    } catch (err: any) {
      setSaveError(err.response?.data?.error || 'Could not save working days. Please retry.');
    } finally {
      setSaving(false);
    }
  };

  const prevMonth = () => {
    if (month === 1) { setYear((y) => y - 1); setMonth(12); }
    else setMonth((m) => m - 1);
  };
  const nextMonth = () => {
    if (month === 12) { setYear((y) => y + 1); setMonth(1); }
    else setMonth((m) => m + 1);
  };

  const body = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', width: '100%', minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
          <div style={{ width: 40, height: 40, borderRadius: 12, background: 'var(--accent)', color: '#fff', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
            <CalendarDays size={20} />
          </div>
          <div style={{ minWidth: 0 }}>
            <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              Working Days
            </h2>
            <p style={{ margin: '1px 0 0', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
              Sets monthly days for Attendance &amp; Payroll
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem', background: 'var(--bg-overlay)', border: '1px solid var(--border)', borderRadius: 10, padding: '0.2rem 0.35rem' }}>
            <button type="button" onClick={prevMonth} className="btn btn-ghost btn-icon btn-sm" style={{ width: 28, height: 28 }} aria-label="Previous month">
              <ChevronLeft size={15} />
            </button>
            <span style={{ fontWeight: 700, fontSize: '0.84rem', minWidth: 112, textAlign: 'center', color: 'var(--text-primary)' }}>
              {MONTH_NAMES[month - 1]} {year}
            </span>
            <button type="button" onClick={nextMonth} className="btn btn-ghost btn-icon btn-sm" style={{ width: 28, height: 28 }} aria-label="Next month">
              <ChevronRight size={15} />
            </button>
          </div>
          {isModal && onClose && (
            <button type="button" className="gg-icon-btn" onClick={onClose} aria-label="Close">
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Summary Row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr 1fr', gap: '0.6rem' }}>
        <div style={{ padding: '0.8rem', borderRadius: 12, background: 'var(--accent-subtle)', border: '1.5px solid var(--accent-glow)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
          <div>
            <div style={{ fontSize: '0.64rem', fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase' }}>Working Days</div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.25rem', marginTop: 2 }}>
              <span style={{ fontSize: '1.65rem', fontWeight: 900, color: 'var(--accent)', fontFamily: 'var(--font-display)', lineHeight: 1 }}>
                {loading ? '…' : config.targetWorkingDays}
              </span>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>/{stats.totalCalendarDays}</span>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <button type="button" onClick={() => adjustTargetDays(1)} aria-label="Increase working days" style={{ width: 26, height: 24, borderRadius: 6, border: '1px solid var(--border-strong)', background: '#fff', cursor: 'pointer', fontWeight: 800, lineHeight: 1 }}>+</button>
            <button type="button" onClick={() => adjustTargetDays(-1)} aria-label="Decrease working days" style={{ width: 26, height: 24, borderRadius: 6, border: '1px solid var(--border-strong)', background: '#fff', cursor: 'pointer', fontWeight: 800, lineHeight: 1 }}>−</button>
          </div>
        </div>

        <div style={{ padding: '0.8rem', borderRadius: 12, background: 'var(--warning-bg)', border: '1px solid var(--warning-border)' }}>
          <div style={{ fontSize: '0.64rem', fontWeight: 700, color: 'var(--warning)', textTransform: 'uppercase' }}>Off Days</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 900, color: 'var(--warning)', fontFamily: 'var(--font-display)', lineHeight: 1, marginTop: 2 }}>
            {stats.weeklyOffs}
          </div>
        </div>

        <div style={{ padding: '0.8rem', borderRadius: 12, background: 'var(--info-bg)', border: '1px solid var(--info-border)' }}>
          <div style={{ fontSize: '0.64rem', fontWeight: 700, color: 'var(--info)', textTransform: 'uppercase' }}>Holidays</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 900, color: 'var(--info)', fontFamily: 'var(--font-display)', lineHeight: 1, marginTop: 2 }}>
            {stats.holidays}
          </div>
        </div>
      </div>

      {/* Presets */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', marginRight: '0.2rem' }}>
          <Sliders size={13} style={{ color: 'var(--accent)' }} /> Presets:
        </span>
        {([
          ['SUN_OFF', 'Sun Off'],
          ['ALT_SAT', 'Alt Sat + Sun'],
          ['SAT_SUN_OFF', 'Sat & Sun Off'],
          ['NO_OFF', 'All Days'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => applySchedulePreset(key)}
            style={{
              padding: '0.3rem 0.68rem',
              borderRadius: 99,
              border: '1px solid var(--border)',
              background: 'var(--bg-base)',
              color: 'var(--text-secondary)',
              fontSize: '0.74rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => applySchedulePreset('SUN_OFF')}
          style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: '0.25rem', background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer' }}
        >
          <RotateCcw size={12} /> Reset
        </button>
      </div>

      {/* Calendar */}
      <div style={{ background: 'var(--bg-raised)', border: '1px solid var(--border)', borderRadius: 14, padding: '0.75rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.55rem', flexWrap: 'wrap', gap: '0.35rem', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
          <span>Tap a day to cycle <strong>Work → Off → Holiday</strong>, or tap a weekday header.</span>
          <div style={{ display: 'flex', gap: '0.6rem' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <i style={{ width: 8, height: 8, borderRadius: 2, background: 'var(--success)' }} /> Work
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <i style={{ width: 8, height: 8, borderRadius: 2, background: 'var(--warning)' }} /> Off
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <i style={{ width: 8, height: 8, borderRadius: 2, background: 'var(--info)' }} /> Holiday
            </span>
          </div>
        </div>

        {/* Clickable weekday headers to toggle weekly off days */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px', marginBottom: '4px' }}>
          {DAY_NAMES.map((d, idx) => {
            const isOff = config.weeklyOffDays.includes(idx);
            return (
              <button
                key={d}
                type="button"
                onClick={() => toggleWeeklyOffDay(idx)}
                title={`Toggle ${d} as weekly off`}
                style={{
                  border: 'none',
                  borderRadius: 6,
                  padding: '0.3rem 0',
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  cursor: 'pointer',
                  background: isOff ? 'var(--warning-bg)' : 'transparent',
                  color: isOff ? 'var(--warning)' : 'var(--text-muted)',
                }}
              >
                {d}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px' }}>
          {Array.from({ length: firstDayOfWeek }).map((_, i) => (
            <div key={`b-${i}`} style={{ minHeight: 46 }} />
          ))}

          {Array.from({ length: daysInMonth }).map((_, i) => {
            const dayNum = i + 1;
            const dateStr = formatDateKey(year, month, dayNum);
            const status = getDayStatus(dateStr, config);

            const palette =
              status.type === 'WEEKLY_OFF'
                ? { bg: 'var(--warning-bg)', border: 'var(--warning-border)', color: 'var(--warning)', short: 'Off' }
                : status.type === 'HOLIDAY'
                  ? { bg: 'var(--info-bg)', border: 'var(--info-border)', color: 'var(--info)', short: 'Hol' }
                  : status.type === 'CUSTOM_WORKING'
                    ? { bg: 'var(--accent-subtle)', border: 'var(--accent)', color: 'var(--accent-dark)', short: 'Work*' }
                    : { bg: 'var(--success-bg)', border: 'var(--success-border)', color: 'var(--success)', short: 'Work' };

            return (
              <motion.button
                key={dateStr}
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => handleToggleDay(dateStr)}
                style={{
                  minHeight: 46,
                  padding: '0.25rem 0.15rem',
                  borderRadius: 8,
                  background: palette.bg,
                  border: `1px solid ${palette.border}`,
                  color: palette.color,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 2,
                  cursor: 'pointer',
                  font: 'inherit',
                }}
                title={`${dateStr}: ${status.label}`}
              >
                <span style={{ fontWeight: 800, fontSize: '0.84rem', lineHeight: 1 }}>{dayNum}</span>
                <span style={{ fontSize: '0.58rem', fontWeight: 700, textTransform: 'uppercase', lineHeight: 1 }}>
                  {palette.short}
                </span>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Info strip */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.65rem 0.85rem', borderRadius: 10, background: 'var(--info-bg)', border: '1px solid var(--info-border)', fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
        <Info size={15} style={{ color: 'var(--info)', flexShrink: 0 }} />
        <span>
          <strong>{MONTH_NAMES[month - 1]} {year}:</strong> Payroll calculates daily deductions using <strong>{config.targetWorkingDays} working days</strong>.
        </span>
      </div>

      {/* Footer Actions */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.6rem', flexWrap: 'wrap' }}>
        {saveError && <span style={{ color: 'var(--error)', fontSize: '0.78rem', fontWeight: 600 }}>{saveError}</span>}
        {savedSuccess && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: 'var(--success)', fontSize: '0.8rem', fontWeight: 700 }}>
            <CheckCircle2 size={15} /> Saved!
          </span>
        )}
        {isModal && onClose && (
          <button type="button" className="btn btn-ghost btn-sm" disabled={saving} onClick={onClose}>
            Close
          </button>
        )}
        <button type="button" className="btn btn-primary-owner btn-sm" disabled={saving} onClick={handleSave} style={{ minHeight: 38, padding: '0 1.15rem', gap: '0.4rem', fontWeight: 700 }}>
          {saving ? <><Loader2 size={14} className="animate-spin" /> Saving...</> : 'Save Working Days'}
        </button>
      </div>
    </div>
  );

  if (isModal) {
    return (
      <div style={{ position: 'fixed', inset: 0, zIndex: 500, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0.75rem' }}>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)' }}
        />
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'relative',
            zIndex: 1,
            width: '100%',
            maxWidth: 640,
            maxHeight: '90dvh',
            overflowY: 'auto',
            overscrollBehavior: 'contain',
            WebkitOverflowScrolling: 'touch',
            background: '#FFFFFF',
            borderRadius: 18,
            boxShadow: '0 24px 48px rgba(0,0,0,0.22)',
            border: '1px solid var(--border)',
            padding: '1.15rem',
          }}
        >
          {body}
        </motion.div>
      </div>
    );
  }

  return body;
};
