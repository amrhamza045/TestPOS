/**
 * Swap the size/colour of a cart line. The line keeps its quantity and id.
 * If the basket already has a line for the target variant of the same product,
 * the two lines merge into one so the same variant never appears twice.
 */

export interface SwappableLine {
  id: string;
  productId: string;
  variantId?: string;
  sku?: string;
  price: number;
  quantity: number;
  optionSummary?: string;
  properties?: Record<string, string>;
}

export interface SwapTarget {
  variantId: string;
  sku?: string;
  price: number;
  optionSummary?: string;
  properties?: Record<string, string>;
}

export function swapLineVariant<T extends SwappableLine>(items: T[], itemId: string, target: SwapTarget): T[] {
  const line = items.find(i => i.id === itemId);
  if (!line) throw new Error('Cart line not found');
  if (line.variantId === target.variantId) return items;

  const sameVariant = items.find(i => i !== line && i.productId === line.productId && i.variantId === target.variantId);
  if (sameVariant) {
    return items.filter(i => i !== line).map(i => (i === sameVariant ? { ...i, quantity: i.quantity + line.quantity } : i));
  }

  return items.map(i =>
    i === line
      ? {
          ...i,
          variantId: target.variantId,
          sku: target.sku,
          price: target.price,
          optionSummary: target.optionSummary,
          properties: { ...line.properties, ...target.properties },
        }
      : i
  );
}
