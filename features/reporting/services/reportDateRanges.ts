import type { DateRangePreset, ReportDateRange } from './reportTypes';

const MAX_DAILY_BUCKETS = 366;

/** Local calendar midnight (DST-safe — never assumes 86,400,000ms days). */
function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addLocalDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Format a timestamp as local YYYY-MM-DD. */
export function localDayKey(timestamp: number): string {
  const d = new Date(timestamp);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Parse a strict YYYY-MM-DD string into local midnight, or null if invalid. */
export function parseLocalDateInput(input: string): Date | null {
  const trimmed = input.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day);
  if (date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) {
    return null;
  }
  return date;
}

/** Build an exact [from, to) local-calendar range for a preset. */
export function getPresetDateRange(preset: Exclude<DateRangePreset, 'custom'>, now: Date = new Date()): ReportDateRange {
  const today = startOfLocalDay(now);
  const tomorrow = addLocalDays(today, 1);

  switch (preset) {
    case 'today':
      return {
        preset,
        from: today.getTime(),
        to: tomorrow.getTime(),
        startDate: localDayKey(today.getTime()),
        endDate: localDayKey(today.getTime()),
      };
    case 'yesterday': {
      const yesterday = addLocalDays(today, -1);
      return {
        preset,
        from: yesterday.getTime(),
        to: today.getTime(),
        startDate: localDayKey(yesterday.getTime()),
        endDate: localDayKey(yesterday.getTime()),
      };
    }
    case '7d': {
      const start = addLocalDays(today, -6);
      return {
        preset,
        from: start.getTime(),
        to: tomorrow.getTime(),
        startDate: localDayKey(start.getTime()),
        endDate: localDayKey(today.getTime()),
      };
    }
    case '30d': {
      const start = addLocalDays(today, -29);
      return {
        preset,
        from: start.getTime(),
        to: tomorrow.getTime(),
        startDate: localDayKey(start.getTime()),
        endDate: localDayKey(today.getTime()),
      };
    }
    case 'thisMonth': {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      return {
        preset,
        from: start.getTime(),
        to: tomorrow.getTime(),
        startDate: localDayKey(start.getTime()),
        endDate: localDayKey(today.getTime()),
      };
    }
    case 'lastMonth': {
      const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const end = new Date(today.getFullYear(), today.getMonth(), 1);
      const lastIncluded = addLocalDays(end, -1);
      return {
        preset,
        from: start.getTime(),
        to: end.getTime(),
        startDate: localDayKey(start.getTime()),
        endDate: localDayKey(lastIncluded.getTime()),
      };
    }
  }
}

/** Build a validated custom [from, to) range from YYYY-MM-DD strings. */
export function buildCustomDateRange(startDate: string, endDate: string): ReportDateRange | null {
  const start = parseLocalDateInput(startDate);
  const end = parseLocalDateInput(endDate);
  if (!start || !end || end.getTime() < start.getTime()) {
    return null;
  }
  const exclusiveEnd = addLocalDays(end, 1);
  return {
    preset: 'custom',
    from: start.getTime(),
    to: exclusiveEnd.getTime(),
    startDate: localDayKey(start.getTime()),
    endDate: localDayKey(end.getTime()),
  };
}

/** Previous calendar period immediately preceding [from, to). */
export function getPreviousPeriodRange(from: number, to: number): { from: number; to: number } {
  const startDay = startOfLocalDay(new Date(from));
  const endDay = startOfLocalDay(new Date(to));
  const spanDays = Math.max(1, Math.round((endDay.getTime() - startDay.getTime()) / 86_400_000));
  const prevStart = addLocalDays(startDay, -spanDays);
  return { from: prevStart.getTime(), to: startDay.getTime() };
}

/** True when [from, to) covers a single local calendar day or less. */
export function isSingleDayRange(from: number, to: number): boolean {
  const start = startOfLocalDay(new Date(from));
  const nextDay = addLocalDays(start, 1);
  return to <= nextDay.getTime() + 60_000;
}

/** Enumerate all local YYYY-MM-DD keys inside [from, to), capped for safety. */
export function listDaysInRange(from: number, to: number): string[] {
  if (to <= from) return [];
  const days: string[] = [];
  let cursor = startOfLocalDay(new Date(from));
  let guard = 0;
  while (cursor.getTime() < to && guard < MAX_DAILY_BUCKETS) {
    days.push(localDayKey(cursor.getTime()));
    cursor = addLocalDays(cursor, 1);
    guard++;
  }
  return days;
}

/** Safe lowercase filename slug for CSV exports. */
export function buildReportFilename(tab: string, from: number, to: number): string {
  const startKey = localDayKey(from);
  const inclusiveEnd = Math.max(from, to - 1);
  const endKey = localDayKey(inclusiveEnd);
  const safeTab = tab.replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'report';
  return startKey === endKey ? `retailpos-${safeTab}-${startKey}.csv` : `retailpos-${safeTab}-${startKey}_to_${endKey}.csv`;
}
