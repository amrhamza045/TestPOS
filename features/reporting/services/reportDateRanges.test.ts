import {
  buildCustomDateRange,
  buildReportFilename,
  getPresetDateRange,
  getPreviousPeriodRange,
  isSingleDayRange,
  listDaysInRange,
  localDayKey,
} from './reportDateRanges';

describe('reportDateRanges', () => {
  const fixedNow = new Date(2026, 11, 21, 14, 30, 0); // 2026-12-21 14:30 local

  it('returns exact 1, 7, and 30 calendar day ranges (no 8/31-day off-by-one)', () => {
    const today = getPresetDateRange('today', fixedNow);
    expect(listDaysInRange(today.from, today.to)).toHaveLength(1);
    expect(localDayKey(today.from)).toBe('2026-12-21');
    expect(isSingleDayRange(today.from, today.to)).toBe(true);

    const week = getPresetDateRange('7d', fixedNow);
    expect(listDaysInRange(week.from, week.to)).toHaveLength(7);
    expect(week.startDate).toBe('2026-12-15');
    expect(week.endDate).toBe('2026-12-21');
    expect(isSingleDayRange(week.from, week.to)).toBe(false);

    const month = getPresetDateRange('30d', fixedNow);
    expect(listDaysInRange(month.from, month.to)).toHaveLength(30);
    expect(month.startDate).toBe('2026-11-22');
    expect(month.endDate).toBe('2026-12-21');
  });

  it('returns exact yesterday, thisMonth, and lastMonth ranges', () => {
    const yest = getPresetDateRange('yesterday', fixedNow);
    expect(listDaysInRange(yest.from, yest.to)).toEqual(['2026-12-20']);

    const thisMonth = getPresetDateRange('thisMonth', fixedNow);
    expect(thisMonth.startDate).toBe('2026-12-01');
    expect(thisMonth.endDate).toBe('2026-12-21');

    const lastMonth = getPresetDateRange('lastMonth', fixedNow);
    expect(lastMonth.startDate).toBe('2026-11-01');
    expect(lastMonth.endDate).toBe('2026-11-30');
    expect(listDaysInRange(lastMonth.from, lastMonth.to)).toHaveLength(30);
  });

  it('validates custom YYYY-MM-DD ranges and rejects invalid or reversed dates', () => {
    expect(buildCustomDateRange('2026-02-30', '2026-03-01')).toBeNull();
    expect(buildCustomDateRange('2026-12-21', '2026-12-20')).toBeNull();
    expect(buildCustomDateRange('bad', '2026-12-20')).toBeNull();

    const range = buildCustomDateRange('2026-12-01', '2026-12-03');
    expect(range).not.toBeNull();
    expect(listDaysInRange(range!.from, range!.to)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
  });

  it('computes previous calendar period and safe CSV filenames', () => {
    const week = getPresetDateRange('7d', fixedNow);
    const prev = getPreviousPeriodRange(week.from, week.to);
    expect(listDaysInRange(prev.from, prev.to)).toHaveLength(7);
    expect(prev.to).toBe(week.from);

    expect(buildReportFilename('sales', week.from, week.to)).toBe('retailpos-sales-2026-12-15_to_2026-12-21.csv');
    const today = getPresetDateRange('today', fixedNow);
    expect(buildReportFilename('Finance Ops!', today.from, today.to)).toBe('retailpos-financeops-2026-12-21.csv');
  });
});
