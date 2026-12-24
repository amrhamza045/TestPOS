/**
 * Adapter: the picker's variant/option shape → the matrix source. Lets the
 * size×colour grid run on the same data the variant picker already has.
 */
import type { MatrixSource } from './variantMatrix';
import type { UnifiedProductOption, UnifiedProductVariant } from '../../catalogue/services/product/types';
import type { ProductImage } from '../../catalogue/services/product/ProductServiceInterface';

export function toMatrixSource(
  variants: UnifiedProductVariant[],
  options: UnifiedProductOption[],
  images: ProductImage[] = []
): MatrixSource {
  return {
    options: options.map(o => ({ id: o.id, name: o.name, values: o.values })),
    images,
    variants: variants.map(v => ({
      id: v.id,
      title: v.title,
      sku: v.sku,
      barcode: v.barcode,
      price: v.price,
      inventoryQuantity: v.inventoryQuantity,
      trackInventory: v.trackInventory,
      isAvailable: v.isAvailable,
      options: v.optionValues,
      imageId: v.imageId,
    })),
  };
}
