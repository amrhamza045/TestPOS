import { resolveStockStatus, needsReorder, DEFAULT_LOW_STOCK_THRESHOLD } from './stockStatus';

describe('stockStatus', () => {
  it('classifies zero and negative quantities as out_of_stock regardless of reorder point', () => {
    expect(resolveStockStatus(0, undefined)).toBe('out_of_stock');
    expect(resolveStockStatus(-3, 5)).toBe('out_of_stock');
    expect(resolveStockStatus(0, 0)).toBe('out_of_stock');
  });

  it('prefers explicit reorderPoint over defaultThreshold', () => {
    expect(resolveStockStatus(8, 5)).toBe('in_stock');
    expect(resolveStockStatus(5, 5)).toBe('low_stock');
    expect(resolveStockStatus(15, 20)).toBe('low_stock');
    expect(resolveStockStatus(1, 0)).toBe('in_stock');
  });

  it('falls back to defaultThreshold when reorderPoint is absent', () => {
    expect(resolveStockStatus(DEFAULT_LOW_STOCK_THRESHOLD, undefined)).toBe('low_stock');
    expect(resolveStockStatus(DEFAULT_LOW_STOCK_THRESHOLD + 1, null)).toBe('in_stock');
    expect(resolveStockStatus(3, undefined, 5)).toBe('low_stock');
  });

  it('needsReorder requires positive reorderPoint and quantity <= reorderPoint', () => {
    expect(needsReorder(5, 5)).toBe(true);
    expect(needsReorder(0, 5)).toBe(true);
    expect(needsReorder(6, 5)).toBe(false);
    expect(needsReorder(0, 0)).toBe(false);
    expect(needsReorder(0, undefined)).toBe(false);
  });
});
