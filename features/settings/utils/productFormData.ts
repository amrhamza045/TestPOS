import type { ProductOption, ProductVariant } from '../../catalogue/services/product/ProductServiceInterface';

export interface ProductFormData {
  title: string;
  description: string;
  price: string;
  sku: string;
  barcode: string;
  stock: string;
  categoryId: string;
  imageUrl: string;
  sizes?: string[];
  colors?: string[];
}

export const CLOTHING_SIZE_PRESETS = ['XS', 'S', 'M', 'L', 'XL', 'XXL'] as const;
export const CLOTHING_COLOR_PRESETS = ['Black', 'White', 'Navy', 'Grey', 'Beige'] as const;

export const EMPTY_PRODUCT_FORM: ProductFormData = {
  title: '',
  description: '',
  price: '',
  sku: '',
  barcode: '',
  stock: '',
  categoryId: '',
  imageUrl: '',
};

/** Build ProductOption list from selected clothing sizes and colors. */
export function buildProductOptions(formData: ProductFormData): ProductOption[] {
  const options: ProductOption[] = [];
  if (formData.sizes?.length) options.push({ name: 'Size', values: formData.sizes });
  if (formData.colors?.length) options.push({ name: 'Color', values: formData.colors });
  return options;
}

/** Generate single default variant or Size x Color Cartesian variants. */
export function buildProductVariants(formData: ProductFormData, existingVariants?: ProductVariant[]): ProductVariant[] {
  const price = parseFloat(formData.price) || 0;
  const stock = parseInt(formData.stock, 10) || 0;
  const baseSku = formData.sku.trim();
  const baseBarcode = formData.barcode.trim() || undefined;
  const sizes = formData.sizes?.filter(Boolean) ?? [];
  const colors = formData.colors?.filter(Boolean) ?? [];

  if (sizes.length === 0 && colors.length === 0) {
    return [
      {
        id: existingVariants?.[0]?.id || `var-${Date.now()}`,
        title: 'Default',
        sku: baseSku || undefined,
        barcode: baseBarcode,
        price,
        inventoryQuantity: stock,
      },
    ];
  }

  const sizeList = sizes.length > 0 ? sizes : [undefined];
  const colorList = colors.length > 0 ? colors : [undefined];
  const existingByTitle = new Map((existingVariants ?? []).map(v => [v.title, v]));
  const variants: ProductVariant[] = [];
  const stamp = Date.now();

  for (const size of sizeList) {
    for (const color of colorList) {
      const parts = [size, color].filter((x): x is string => Boolean(x));
      const title = parts.join(' / ');
      const existing = existingByTitle.get(title);
      const skuSuffix = parts.map(p => p.toUpperCase().replace(/\s+/g, '')).join('-');
      variants.push({
        id: existing?.id || `var-${stamp}-${variants.length}`,
        title,
        sku: existing?.sku || (baseSku ? `${baseSku}-${skuSuffix}` : undefined),
        barcode: existing?.barcode || (variants.length === 0 ? baseBarcode : undefined),
        price,
        inventoryQuantity: existing ? existing.inventoryQuantity : stock,
        options: parts,
      });
    }
  }

  return variants;
}
