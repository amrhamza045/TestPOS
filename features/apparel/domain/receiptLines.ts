/**
 * Detail lines printed under an item on receipts and order history: size/colour
 * and SKU. Gift receipts keep these (they carry no prices, not no details).
 */
export interface ReceiptDetailSource {
  optionSummary?: string | null;
  sku?: string | null;
  properties?: Record<string, string> | null;
}

export function receiptDetailLines(item: ReceiptDetailSource): string[] {
  const lines: string[] = [];
  const summary =
    item.optionSummary ??
    [item.properties?.size && `Size: ${item.properties.size}`, item.properties?.color && `Color: ${item.properties.color}`]
      .filter(Boolean)
      .join(' / ');
  if (summary) lines.push(summary);
  if (item.sku) lines.push(`SKU: ${item.sku}`);
  return lines;
}
