import {
  DEFAULT_RETURN_WINDOW_DAYS,
  daysSinceSale,
  describePolicyBlocks,
  evaluateReturnPolicy,
  isWithinReturnWindow,
  resolveReturnWindowDays,
} from './returnPolicy';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 24, 12);

describe('resolveReturnWindowDays', () => {
  it('uses the default when nothing valid is configured', () => {
    expect(resolveReturnWindowDays(undefined)).toBe(DEFAULT_RETURN_WINDOW_DAYS);
    expect(resolveReturnWindowDays(null)).toBe(DEFAULT_RETURN_WINDOW_DAYS);
    expect(resolveReturnWindowDays(Number.NaN)).toBe(DEFAULT_RETURN_WINDOW_DAYS);
  });

  it('keeps 0 (no limit) and floors fractions, never going negative', () => {
    expect(resolveReturnWindowDays(0)).toBe(0);
    expect(resolveReturnWindowDays(14.9)).toBe(14);
    expect(resolveReturnWindowDays(-5)).toBe(0);
  });
});

describe('isWithinReturnWindow', () => {
  it('allows a return on the last day of the window and blocks the day after', () => {
    const paid = NOW - 30 * DAY;
    expect(isWithinReturnWindow(paid, NOW, 30)).toBe(true);
    expect(isWithinReturnWindow(NOW - 31 * DAY, NOW, 30)).toBe(false);
  });

  it('treats 0 as no time limit, even for very old sales', () => {
    expect(isWithinReturnWindow(NOW - 900 * DAY, NOW, 0)).toBe(true);
  });

  it('blocks a sale with no paid time when a window applies', () => {
    expect(isWithinReturnWindow(null, NOW, 30)).toBe(false);
  });

  it('counts whole days since the sale', () => {
    expect(daysSinceSale(NOW - 2.5 * DAY, NOW)).toBe(2);
    expect(daysSinceSale(NOW + DAY, NOW)).toBe(0);
  });
});

describe('evaluateReturnPolicy', () => {
  const lines = [
    { orderItemId: 'a', productId: 'p-normal' },
    { orderItemId: 'b', productId: 'p-final' },
  ];

  it('blocks only the final-sale line within the window', () => {
    const blocked = evaluateReturnPolicy(lines, {
      nonReturnableProductIds: new Set(['p-final']),
      paidAt: NOW - DAY,
      now: NOW,
      windowDays: 30,
    });
    expect(blocked).toEqual([{ orderItemId: 'b', productId: 'p-final', blocks: ['final_sale'] }]);
  });

  it('blocks every line once the window has passed', () => {
    const blocked = evaluateReturnPolicy(lines, {
      nonReturnableProductIds: new Set(),
      paidAt: NOW - 60 * DAY,
      now: NOW,
      windowDays: 30,
    });
    expect(blocked.map(b => b.orderItemId)).toEqual(['a', 'b']);
    expect(blocked[0].blocks).toEqual(['window_expired']);
  });

  it('reports both reasons on a final-sale line from an old sale', () => {
    const blocked = evaluateReturnPolicy(lines, {
      nonReturnableProductIds: new Set(['p-final']),
      paidAt: NOW - 60 * DAY,
      now: NOW,
      windowDays: 30,
    });
    expect(blocked.find(b => b.orderItemId === 'b')?.blocks).toEqual(['final_sale', 'window_expired']);
  });

  it('blocks nothing for a normal line inside the window', () => {
    expect(evaluateReturnPolicy(lines, { nonReturnableProductIds: new Set(), paidAt: NOW, now: NOW, windowDays: 30 })).toEqual([]);
  });
});

describe('describePolicyBlocks', () => {
  it('lists each reason once, in a stable order', () => {
    expect(
      describePolicyBlocks([
        { orderItemId: 'a', productId: 'p', blocks: ['window_expired', 'final_sale'] },
        { orderItemId: 'b', productId: 'q', blocks: ['final_sale'] },
      ])
    ).toBe('final_sale, window_expired');
  });
});
