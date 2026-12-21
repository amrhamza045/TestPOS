/**
 * Pure utility extracted from useInventoryScanner.
 * Kept separate so it can be unit-tested without React or RN dependencies.
 */

export interface InventoryItem {
  productId: string;
  variantId?: string;
  name: string;
  sku?: string;
  barcode?: string;
  quantity: number;
}

export interface ScanMatch {
  itemKey: string;
  itemName: string;
  quantity: number;
}

/**
 * Build a stable composite key identifying a product or product+variant row.
 */
export function buildInventoryItemKey(productId: string, variantId?: string): string {
  return `${productId}-${variantId || ''}`;
}

/**
 * Find the inventory item that matches a scanned barcode.
 * Strictly prioritizes barcode, then SKU, then productId.
 * Returns null when no match is found.
 */
export function findInventoryScanMatch(barcode: string, items: InventoryItem[]): ScanMatch | null {
  const code = barcode.trim();
  if (!code) return null;

  const match =
    items.find(item => item.barcode !== undefined && item.barcode === code) ??
    items.find(item => item.sku !== undefined && item.sku === code) ??
    items.find(item => item.productId === code);

  if (!match) return null;
  return {
    itemKey: buildInventoryItemKey(match.productId, match.variantId),
    itemName: match.name,
    quantity: match.quantity,
  };
}
