/** Returns today's date string (`YYYY-MM-DD`) in India Standard Time (Asia/Kolkata). */
export function getTodayIstStr(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

/** Returns UTC midnight bounds for today in IST (`[start, end)`). */
export function getIstDayBoundsUtc(dateStr = getTodayIstStr()) {
  const start = new Date(`${dateStr}T00:00:00.000Z`);
  const end = new Date(start.getTime() + 86_400_000);
  return { dateStr, start, end };
}

/** Returns UTC exclusive month bounds (`[start, end)`) for the current IST month. */
export function getIstMonthBoundsUtc(dateStr = getTodayIstStr()) {
  const [y, m] = dateStr.split('-').map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0));
  const end = new Date(Date.UTC(y, m, 1, 0, 0, 0));
  return { start, end };
}
