import type { Product, ProductVariant } from '../../catalogue/services/product/ProductServiceInterface';
import { buildVariantMatrix, cellKey, lineForVariant, variantAttributes } from './variantMatrix';

const v = (id: string, size: string, color: string, stock: number, extra: Partial<ProductVariant> = {}): ProductVariant => ({
  id,
  title: `${size} / ${color}`,
  sku: `TEE-${size}-${color}`.toUpperCase(),
  price: 25,
  inventoryQuantity: stock,
  options: [size, color],
  ...extra,
});

const tee = (variants: ProductVariant[], extra: Partial<Product> = {}): Product => ({
  id: 'tee',
  title: 'Linen tee',
  options: [
    { id: 'o1', name: 'Size', values: ['S', 'M', 'L'] },
    { id: 'o2', name: 'Color', values: ['Red', 'Blue'] },
  ],
  variants,
  ...extra,
});

describe('buildVariantMatrix', () => {
  it('orders sizes by standard size order and colours by first appearance', () => {
    const m = buildVariantMatrix(tee([v('a', 'L', 'Red', 1), v('b', 'S', 'Blue', 1), v('c', 'M', 'Red', 1), v('d', 'S', 'Red', 1)]));
    expect(m.sizes).toEqual(['S', 'M', 'L']);
    expect(m.colors).toEqual(['Red', 'Blue']);
  });

  it('holds stock per size × colour cell', () => {
    const m = buildVariantMatrix(tee([v('a', 'M', 'Red', 3), v('b', 'M', 'Blue', 0)]));
    expect(m.cells[cellKey('M', 'Red')].stock).toBe(3);
    expect(m.cells[cellKey('M', 'Red')].available).toBe(true);
    expect(m.cells[cellKey('M', 'Blue')].stock).toBe(0);
    expect(m.cells[cellKey('M', 'Blue')].available).toBe(false);
  });

  it('leaves out combinations that do not exist', () => {
    const m = buildVariantMatrix(tee([v('a', 'M', 'Red', 1), v('b', 'L', 'Blue', 1)]));
    expect(m.cells[cellKey('M', 'Blue')]).toBeUndefined();
  });

  it('uses isAvailable for untracked variants', () => {
    const m = buildVariantMatrix(tee([v('a', 'M', 'Red', 0, { trackInventory: false, isAvailable: true })]));
    expect(m.cells[cellKey('M', 'Red')].available).toBe(true);
  });

  it('takes one image per colour from the variant that carries it', () => {
    const product = tee(
      [v('a', 'S', 'Red', 1), v('b', 'M', 'Red', 1, { imageId: 'img-red' }), v('c', 'S', 'Blue', 1, { imageId: 'img-blue' })],
      {
        images: [
          { id: 'img-red', url: 'https://cdn/red.jpg' },
          { id: 'img-blue', url: 'https://cdn/blue.jpg' },
        ],
      }
    );
    const m = buildVariantMatrix(product);
    expect(m.colorImages).toEqual({ Red: 'https://cdn/red.jpg', Blue: 'https://cdn/blue.jpg' });
  });

  it('handles a product with only a colour axis', () => {
    const product: Product = {
      id: 'mug',
      title: 'Mug',
      options: [{ id: 'o', name: 'Color', values: ['Red'] }],
      variants: [{ id: 'm1', price: 5, inventoryQuantity: 2, options: ['Red'] }],
    };
    const m = buildVariantMatrix(product);
    expect(m.sizes).toEqual([]);
    expect(m.colors).toEqual(['Red']);
    expect(m.cells[cellKey('', 'Red')].stock).toBe(2);
  });
});

describe('lineForVariant', () => {
  it('sets variant, sku, price, option summary and size/colour properties', () => {
    const product = tee([v('a', 'M', 'Red', 3)]);
    const line = lineForVariant(product, product.variants[0]);
    expect(line).toEqual({
      variantId: 'a',
      sku: 'TEE-M-RED',
      price: 25,
      optionSummary: 'Size: M / Color: Red',
      properties: { size: 'M', color: 'Red' },
    });
  });

  it('swaps size or colour but keeps unrelated line properties such as the note', () => {
    const product = tee([v('a', 'M', 'Red', 3), v('b', 'L', 'Blue', 3)]);
    const line = lineForVariant(product, product.variants[1], { note: 'gift wrap', size: 'M', color: 'Red' });
    expect(line.variantId).toBe('b');
    expect(line.properties).toEqual({ note: 'gift wrap', size: 'L', color: 'Blue' });
  });

  it('reads attributes by option name, not position', () => {
    const product: Product = {
      id: 'x',
      title: 'x',
      options: [
        { id: 'o1', name: 'Color', values: ['Red'] },
        { id: 'o2', name: 'Size', values: ['M'] },
      ],
      variants: [{ id: 'z', price: 1, inventoryQuantity: 1, options: ['Red', 'M'] }],
    };
    expect(variantAttributes(product, product.variants[0])).toEqual({ size: 'M', color: 'Red' });
  });
});
