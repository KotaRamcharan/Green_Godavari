export type DayScheduleType = 'WORKING' | 'WEEKLY_OFF' | 'HOLIDAY' | 'CUSTOM_WORKING' | 'MAINTENANCE';

export interface DayOverride {
  dateStr: string; // 'YYYY-MM-DD'
  type: DayScheduleType;
  label: string; // e.g. "Dussehra Holiday", "Emergency Overtime"
}

export interface MonthWorkingDaysConfig {
  year: number;
  month: number; // 1 - 12
  targetWorkingDays: number; // e.g. 26
  weeklyOffDays: number[]; // 0 = Sunday, 6 = Saturday (default [0])
  overrides: Record<string, { type: DayScheduleType; label: string }>;
  policyName: string; // e.g. "Standard 6-Day Retail/Hotel Policy"
  updatedAt: string;
}

const WORKING_DAYS_STORAGE_KEY = 'greengodavari_working_days_configs';

// In-memory cache for working day configurations (no localStorage)
let inMemoryConfigs: Record<string, MonthWorkingDaysConfig> = {};

// Clean up any legacy localStorage entry
try {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.removeItem('buzcore_working_days_configs');
    window.localStorage.removeItem(WORKING_DAYS_STORAGE_KEY);
  }
} catch {
  // ignore
}

export function getDefaultWorkingDaysConfig(year: number, month: number): MonthWorkingDaysConfig {
  const daysInMonth = new Date(year, month, 0).getDate();
  let defaultSundays = 0;
  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(year, month - 1, day);
    if (d.getDay() === 0) defaultSundays++;
  }

  // Default target working days = total days - sundays
  const defaultTarget = daysInMonth - defaultSundays;

  const overrides: Record<string, { type: DayScheduleType; label: string }> = {};

  return {
    year,
    month,
    targetWorkingDays: Math.max(1, defaultTarget - Object.keys(overrides).length),
    weeklyOffDays: [0], // Sundays off
    overrides,
    policyName: 'Standard 6-Day Business Schedule',
    updatedAt: new Date().toISOString(),
  };
}

export function getAllWorkingDaysConfigs(): Record<string, MonthWorkingDaysConfig> {
  return inMemoryConfigs;
}

export function getWorkingDaysConfig(year: number, month: number): MonthWorkingDaysConfig {
  const key = `${year}-${String(month).padStart(2, '0')}`;
  if (inMemoryConfigs[key]) {
    return inMemoryConfigs[key];
  }
  const def = getDefaultWorkingDaysConfig(year, month);
  inMemoryConfigs[key] = def;
  return def;
}

export function saveWorkingDaysConfig(config: MonthWorkingDaysConfig): void {
  const key = `${config.year}-${String(config.month).padStart(2, '0')}`;
  inMemoryConfigs[key] = {
    ...config,
    updatedAt: new Date().toISOString(),
  };
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('greengodavari-working-days-updated', { detail: config })
    );
  }
}

export function getDayStatus(
  dateStr: string,
  config?: MonthWorkingDaysConfig
): { type: DayScheduleType; label: string; isWorking: boolean } {
  const [y, m, d] = dateStr.split('-').map(Number);
  const cfg = config || getWorkingDaysConfig(y, m);

  // Check explicit overrides first
  if (cfg.overrides[dateStr]) {
    const ov = cfg.overrides[dateStr];
    return {
      type: ov.type,
      label: ov.label,
      isWorking: ov.type === 'WORKING' || ov.type === 'CUSTOM_WORKING',
    };
  }

  // Check weekly off day
  const dateObj = new Date(y, m - 1, d);
  const dayOfWeek = dateObj.getDay();
  if (cfg.weeklyOffDays.includes(dayOfWeek)) {
    return {
      type: 'WEEKLY_OFF',
      label: dayOfWeek === 0 ? 'Sunday Off' : 'Weekly Off',
      isWorking: false,
    };
  }

  return {
    type: 'WORKING',
    label: 'Official Working Day',
    isWorking: true,
  };
}

export function calculateWorkingDaysInMonth(year: number, month: number, config?: MonthWorkingDaysConfig): {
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
    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const status = getDayStatus(dateStr, cfg);
    if (status.isWorking) {
      workingDays++;
    } else if (status.type === 'WEEKLY_OFF') {
      weeklyOffs++;
    } else if (status.type === 'HOLIDAY') {
      holidays++;
    } else {
      maintenanceDays++;
    }
  }

  return {
    totalCalendarDays: daysInMonth,
    workingDays: cfg.targetWorkingDays || workingDays,
    weeklyOffs,
    holidays,
    maintenanceDays,
  };
}
