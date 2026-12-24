/**
 * Size × colour view of a product's variants (apparel).
 *
 * Pure functions: no I/O. A variant is located by its option values — the
 * product's `options` name which axis is size and which is colour. Products
 * without those axes still produce a matrix with one column or row.
 */
import type { Product, ProductVariant } from '../../catalogue/services/product/ProductServiceInterface';

const SIZE_OPTION_NAMES = ['size'];
const COLOR_OPTION_NAMES = ['color', 'colour'];
const STANDARD_SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', '3XL', '4XL'];

export interface MatrixCell {
  variant: ProductVariant;
  size: string;
  color: string;
  stock: number;
  /** Tracked variants are available when stock > 0; untracked ones use isAvailable. */
  available: boolean;
  price: number;
}

export interface VariantMatrix {
  sizes: string[];
  colors: string[];
  /** Keyed by cellKey(size, color). Missing key = no such variant (grey it out). */
  cells: Record<string, MatrixCell>;
  /** Image URL for each colour, taken from its first variant that has an image. */
  colorImages: Record<string, string | undefined>;
}

export interface ApparelLine {
  variantId: string;
  sku?: string;
  price: number;
  optionSummary?: string;
  /** Line properties this module owns: size and color. Other keys are preserved by callers. */
  properties: Record<string, string>;
}

/** The part of a product the matrix reads. */
export type MatrixSource = Pick<Product, 'options' | 'variants' | 'images'>;

export const cellKey = (size: string, color: string): string => `${size}\u0001${color}`;

/** Index of the option whose name matches one of `names` (case-insensitive), or -1. */
export function optionIndex(product: Pick<Product, 'options'>, names: string[]): number {
  return (product.options ?? []).findIndex(o => names.includes(o.name.trim().toLowerCase()));
}

function axisValue(variant: ProductVariant, index: number): string {
  if (index < 0) return '';
  return (variant.options?.[index] ?? '').trim();
}

function isAvailable(variant: ProductVariant): boolean {
  return (variant.trackInventory ?? true) ? variant.inventoryQuantity > 0 : (variant.isAvailable ?? true);
}

/** Known sizes in standard order; unknown sizes keep first-seen order after them. */
function sortSizes(sizes: string[]): string[] {
  const rank = (s: string) => {
    const i = STANDARD_SIZE_ORDER.indexOf(s.toUpperCase());
    return i === -1 ? Number.MAX_SAFE_INTEGER : i;
  };
  return [...sizes].sort((a, b) => rank(a) - rank(b));
}

export function buildVariantMatrix(product: MatrixSource): VariantMatrix {
  const sizeIdx = optionIndex(product, SIZE_OPTION_NAMES);
  const colorIdx = optionIndex(product, COLOR_OPTION_NAMES);
  const sizeSeen: string[] = [];
  const colorSeen: string[] = [];
  const cells: Record<string, MatrixCell> = {};
  const colorImages: Record<string, string | undefined> = {};
  const imageUrl = new Map((product.images ?? []).map(img => [img.id, img.url]));

  for (const variant of product.variants) {
    const size = axisValue(variant, sizeIdx);
    const color = axisValue(variant, colorIdx);
    if (size && !sizeSeen.includes(size)) sizeSeen.push(size);
    if (color && !colorSeen.includes(color)) colorSeen.push(color);

    const key = cellKey(size, color);
    if (!cells[key]) {
      cells[key] = {
        variant,
        size,
        color,
        stock: variant.inventoryQuantity,
        available: isAvailable(variant),
        price: variant.price,
      };
    }

    if (color && colorImages[color] === undefined && variant.imageId) {
      colorImages[color] = imageUrl.get(variant.imageId);
    }
  }

  return { sizes: sortSizes(sizeSeen), colors: colorSeen, cells, colorImages };
}

/** Size and colour of a variant, as strings ('' when the product has no such axis). */
export function variantAttributes(product: Pick<Product, 'options'>, variant: ProductVariant): { size: string; color: string } {
  return {
    size: axisValue(variant, optionIndex(product, SIZE_OPTION_NAMES)),
    color: axisValue(variant, optionIndex(product, COLOR_OPTION_NAMES)),
  };
}

/**
 * Basket-line fields for a chosen variant. Size and colour go into `properties`
 * so they travel with the line into the order, the receipt and order history.
 * `existingProperties` keeps unrelated keys such as the line note.
 */
export function lineForVariant(
  product: Pick<Product, 'options'>,
  variant: ProductVariant,
  existingProperties: Record<string, string> = {}
): ApparelLine {
  const { size, color } = variantAttributes(product, variant);
  const properties: Record<string, string> = { ...existingProperties };
  delete properties.size;
  delete properties.color;
  if (size) properties.size = size;
  if (color) properties.color = color;

  const parts = [size && `Size: ${size}`, color && `Color: ${color}`].filter(Boolean) as string[];
  return {
    variantId: variant.id,
    sku: variant.sku || undefined,
    price: variant.price,
    optionSummary: parts.length > 0 ? parts.join(' / ') : undefined,
    properties,
  };
}

/** True when the options include both a size and a colour axis — the grid applies. */
export function hasSizeAndColour(options: Pick<Product, 'options'>['options']): boolean {
  const names = (options ?? []).map(o => o.name.trim().toLowerCase());
  return SIZE_OPTION_NAMES.some(n => names.includes(n)) && COLOR_OPTION_NAMES.some(n => names.includes(n));
}
