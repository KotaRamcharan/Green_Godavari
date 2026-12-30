export type DayScheduleType = 'WORKING' | 'WEEKLY_OFF' | 'HOLIDAY' | 'CUSTOM_WORKING' | 'MAINTENANCE';

export interface MonthWorkingDaysConfig {
  year: number;
  month: number; // 1 - 12
  targetWorkingDays: number;
  weeklyOffDays: number[]; // 0 = Sunday, 6 = Saturday (default [0])
  overrides: Record<string, { type: DayScheduleType; label: string }>;
  policyName: string;
  updatedAt: string;
}

// In-memory cache for working day configurations (PostgreSQL is the source of truth)
const inMemoryConfigs: Record<string, MonthWorkingDaysConfig> = {};

export function formatDateKey(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function getDayOfWeekLocal(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
}

export function countScheduledWorkingDays(
  year: number,
  month: number,
  weeklyOffDays: number[],
  overrides: Record<string, { type: DayScheduleType; label: string }>,
): number {
  const daysInMonth = new Date(year, month, 0).getDate();
  let count = 0;
  for (let day = 1; day <= daysInMonth; day++) {
    const key = formatDateKey(year, month, day);
    const ov = overrides[key];
    if (ov) {
      if (ov.type === 'WORKING' || ov.type === 'CUSTOM_WORKING') count++;
    } else if (!weeklyOffDays.includes(new Date(year, month - 1, day).getDay())) {
      count++;
    }
  }
  return Math.max(1, count);
}

function getDefaultWorkingDaysConfig(year: number, month: number): MonthWorkingDaysConfig {
  const weeklyOffDays = [0];
  const overrides: Record<string, { type: DayScheduleType; label: string }> = {};
  return {
    year,
    month,
    targetWorkingDays: countScheduledWorkingDays(year, month, weeklyOffDays, overrides),
    weeklyOffDays,
    overrides,
    policyName: 'Mon–Sat Schedule',
    updatedAt: new Date().toISOString(),
  };
}

export function clearWorkingDaysCache(): void {
  Object.keys(inMemoryConfigs).forEach((k) => delete inMemoryConfigs[k]);
}

export function getWorkingDaysConfig(year: number, month: number): MonthWorkingDaysConfig {
  const key = `${year}-${String(month).padStart(2, '0')}`;
  if (inMemoryConfigs[key]) return inMemoryConfigs[key];
  const def = getDefaultWorkingDaysConfig(year, month);
  inMemoryConfigs[key] = def;
  return def;
}

export function saveWorkingDaysConfig(config: MonthWorkingDaysConfig): void {
  const key = `${config.year}-${String(config.month).padStart(2, '0')}`;
  inMemoryConfigs[key] = { ...config, updatedAt: new Date().toISOString() };
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('greengodavari-working-days-updated', { detail: config }));
  }
}

export function getDayStatus(
  dateStr: string,
  config?: MonthWorkingDaysConfig,
): { type: DayScheduleType; label: string; isWorking: boolean } {
  const [y, m, d] = dateStr.split('-').map(Number);
  const cfg = config || getWorkingDaysConfig(y, m);

  if (cfg.overrides[dateStr]) {
    const ov = cfg.overrides[dateStr];
    return {
      type: ov.type,
      label: ov.label,
      isWorking: ov.type === 'WORKING' || ov.type === 'CUSTOM_WORKING',
    };
  }

  const dayOfWeek = new Date(y, m - 1, d).getDay();
  if (cfg.weeklyOffDays.includes(dayOfWeek)) {
    return {
      type: 'WEEKLY_OFF',
      label: dayOfWeek === 0 ? 'Sunday Off' : 'Weekly Off',
      isWorking: false,
    };
  }

  return {
    type: 'WORKING',
    label: 'Working',
    isWorking: true,
  };
}

export function calculateWorkingDaysInMonth(
  year: number,
  month: number,
  config?: MonthWorkingDaysConfig,
): {
  totalCalendarDays: number;
  workingDays: number;
  weeklyOffs: number;
  holidays: number;
  maintenanceDays: number;
} {
  const cfg = config || getWorkingDaysConfig(year, month);
  const daysInMonth = new Date(year, month, 0).getDate();

  let workingDays = 0;
  let weeklyOffs = 0;
  let holidays = 0;
  let maintenanceDays = 0;

  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = formatDateKey(year, month, day);
    const status = getDayStatus(dateStr, cfg);
    if (status.isWorking) workingDays++;
    else if (status.type === 'WEEKLY_OFF') weeklyOffs++;
    else if (status.type === 'HOLIDAY') holidays++;
    else maintenanceDays++;
  }

  return {
    totalCalendarDays: daysInMonth,
    workingDays: cfg.targetWorkingDays || workingDays,
    weeklyOffs,
    holidays,
    maintenanceDays,
  };
}
