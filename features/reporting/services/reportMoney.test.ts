import {
  divideMinorUnits,
  formatCsvMoney,
  fromMinorUnits,
  percentDelta,
  roundCurrencyMoney,
  safePercent,
  toMinorUnits,
} from './reportMoney';

describe('reportMoney', () => {
  it('handles 0-decimal (JPY), 2-decimal (GBP), and 3-decimal (KWD) currencies accurately', () => {
    expect(toMinorUnits(1200, 'JPY')).toBe(1200);
    expect(fromMinorUnits(1200, 'JPY')).toBe(1200);
    expect(formatCsvMoney(1200.4, 'JPY')).toBe('1200');

    expect(toMinorUnits(19.99, 'GBP')).toBe(1999);
    expect(fromMinorUnits(1999, 'GBP')).toBe(19.99);
    expect(formatCsvMoney(19.9, 'GBP')).toBe('19.90');

    expect(toMinorUnits(1.525, 'KWD')).toBe(1525);
    expect(fromMinorUnits(1525, 'KWD')).toBe(1.525);
    expect(formatCsvMoney(1.5, 'KWD')).toBe('1.500');
    expect(roundCurrencyMoney(1.5254, 'KWD')).toBe(1.525);
  });

  it('computes safe minor-unit division, percentages, and deltas without Infinity/NaN', () => {
    expect(divideMinorUnits(1000, 3, 'GBP')).toBe(3.33);
    expect(divideMinorUnits(1000, 0, 'GBP')).toBe(0);

    expect(safePercent(25, 100)).toBe(25);
    expect(safePercent(10, 0)).toBe(0);

    expect(percentDelta(120, 100)).toBe(20);
    expect(percentDelta(80, 100)).toBe(-20);
    expect(percentDelta(50, 0)).toBeNull();
  });
});
