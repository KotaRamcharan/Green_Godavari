import type { CSSProperties } from 'react';

export const ATTENDANCE_TILE_META: Record<string, { label: string; tag: string; color: string; bg: string }> = {
  PRESENT:  { label: 'Present',  tag: 'P',  color: 'var(--success)', bg: 'var(--success-bg)' },
  LATE:     { label: 'Late',     tag: 'LT', color: 'var(--warning)', bg: 'var(--warning-bg)' },
  HALF_DAY: { label: 'Half Day', tag: '½',  color: 'var(--info)',    bg: 'var(--info-bg)' },
  LEAVE:    { label: 'Leave',    tag: 'LV', color: 'var(--plum)',    bg: 'var(--plum-subtle)' },
  ABSENT:   { label: 'Absent',   tag: 'A',  color: 'var(--error)',   bg: 'var(--error-bg)' },
};

export const ATTENDANCE_LEGEND: { label: string; swatch: CSSProperties }[] = [
  { label: 'Full',   swatch: { background: 'var(--success)', border: '1.5px solid var(--success)' } },
  { label: 'Half ½', swatch: { background: 'linear-gradient(to top, var(--info) 50%, #FFFFFF 50%)', border: '1.5px solid var(--info)' } },
  { label: 'Leave',  swatch: { background: 'repeating-linear-gradient(-45deg, var(--plum-subtle), var(--plum-subtle) 3px, #FFFFFF 3px, #FFFFFF 6px)', border: '1.5px dashed var(--plum)' } },
  { label: 'Late',   swatch: { background: 'var(--warning-bg)', border: '1.5px solid var(--warning)', borderBottom: '3px solid var(--warning)' } },
  { label: 'Absent', swatch: { background: 'var(--error)', border: '1.5px solid var(--error)' } },
];

export function getAttendanceDayTileStyle(
  status: string | undefined,
  isToday: boolean,
  isFuture: boolean,
  isSelected: boolean
): CSSProperties {
  const base: CSSProperties = {
    height: 38,
    borderRadius: 9,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
    padding: 0,
    cursor: 'pointer',
    position: 'relative',
    overflow: 'hidden',
    lineHeight: 1,
    transition: 'transform 0.1s ease, opacity 0.15s ease',
  };

  if (status === 'PRESENT') {
    return {
      ...base,
      background: 'var(--success)',
      color: '#FFFFFF',
      border: isSelected ? '2px solid var(--text-primary)' : isToday ? '2px solid var(--accent-dark)' : '1.5px solid var(--success)',
      boxShadow: isSelected ? '0 0 0 1px #FFFFFF inset' : undefined,
      fontWeight: 800,
    };
  }
  if (status === 'HALF_DAY') {
    return {
      ...base,
      background: 'linear-gradient(to top, var(--info) 44%, #FFFFFF 44%)',
      color: 'var(--info)',
      border: isSelected ? '2px solid var(--text-primary)' : '1.5px solid var(--info)',
      boxShadow: isToday && !isSelected ? '0 0 0 1.5px var(--accent)' : undefined,
      fontWeight: 800,
    };
  }
  if (status === 'LEAVE') {
    return {
      ...base,
      background: 'repeating-linear-gradient(-45deg, var(--plum-subtle), var(--plum-subtle) 4px, #FFFFFF 4px, #FFFFFF 8px)',
      color: 'var(--plum)',
      border: isSelected ? '2px solid var(--text-primary)' : '1.5px dashed var(--plum)',
      boxShadow: isToday && !isSelected ? '0 0 0 1.5px var(--accent)' : undefined,
      fontWeight: 800,
    };
  }
  if (status === 'LATE') {
    return {
      ...base,
      background: 'var(--warning-bg)',
      color: 'var(--warning)',
      border: isSelected ? '2px solid var(--text-primary)' : '1.5px solid var(--warning)',
      borderBottom: '4px solid var(--warning)',
      boxShadow: isToday && !isSelected ? '0 0 0 1.5px var(--accent)' : undefined,
      fontWeight: 800,
    };
  }
  if (status === 'ABSENT') {
    return {
      ...base,
      background: 'var(--error)',
      color: '#FFFFFF',
      border: isSelected ? '2px solid var(--text-primary)' : '1.5px solid var(--error)',
      boxShadow: isSelected ? '0 0 0 1px #FFFFFF inset' : isToday ? '0 0 0 1.5px var(--accent)' : undefined,
      fontWeight: 800,
    };
  }
  return {
    ...base,
    background: 'var(--bg-overlay)',
    color: isFuture ? 'var(--text-disabled)' : 'var(--text-secondary)',
    border: isSelected ? '2px solid var(--text-primary)' : isToday ? '2px solid var(--accent)' : '1px solid transparent',
    opacity: isFuture ? 0.55 : 1,
    fontWeight: isToday ? 800 : 600,
  };
}
