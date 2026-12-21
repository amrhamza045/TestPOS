export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';

export const DEFAULT_LOW_STOCK_THRESHOLD = 10;

/**
 * Resolve stock status consistently across screens, filters, footers, and reports.
 * When a product/variant has an explicit reorder point configured:
 *  - `qty <= 0` => 'out_of_stock'
 *  - `reorderPoint > 0 && qty <= reorderPoint` => 'low_stock'
 *  - `reorderPoint === 0 && qty > 0` => 'in_stock'
 * When no reorder point is configured (`undefined` / `null`), falls back to `defaultThreshold`.
 */
export function resolveStockStatus(
  quantity: number,
  reorderPoint?: number | null,
  defaultThreshold: number = DEFAULT_LOW_STOCK_THRESHOLD
): StockStatus {
  if (quantity <= 0) return 'out_of_stock';
  const effectiveThreshold = reorderPoint !== undefined && reorderPoint !== null ? reorderPoint : defaultThreshold;
  if (effectiveThreshold > 0 && quantity <= effectiveThreshold) {
    return 'low_stock';
  }
  return 'in_stock';
}

/**
 * True when an item has a positive reorder point configured and current stock is at or below it.
 */
export function needsReorder(quantity: number, reorderPoint?: number | null): boolean {
  return reorderPoint !== undefined && reorderPoint !== null && reorderPoint > 0 && quantity <= reorderPoint;
}
