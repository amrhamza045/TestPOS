import { toMatrixSource } from './fromCatalogueVariants';
import { buildVariantMatrix, hasSizeAndColour } from './variantMatrix';
import { receiptDetailLines } from './receiptLines';

const uv = (id: string, size: string, color: string, stock: number, imageId?: string) =>
  ({
    id,
    title: `${size} / ${color}`,
    sku: `TEE-${size}-${color}`,
    price: 25,
    inventoryQuantity: stock,
    trackInventory: true,
    allowBackorder: false,
    weightUnit: 'g',
    requiresShipping: true,
    taxable: true,
    optionValues: [size, color],
    imageId,
    isAvailable: stock > 0,
    position: 0,
  }) as never;

describe('toMatrixSource', () => {
  it('builds a matrix with per-cell stock and colour images from picker data', () => {
    const source = toMatrixSource(
      [uv('a', 'S', 'Red', 3, 'img-red'), uv('b', 'M', 'Red', 0), uv('c', 'M', 'Blue', 5)],
      [
        { id: 'o1', name: 'Size', values: ['S', 'M'], position: 0 },
        { id: 'o2', name: 'Color', values: ['Red', 'Blue'], position: 1 },
      ],
      [{ id: 'img-red', url: 'https://cdn/red.jpg' }]
    );
    const m = buildVariantMatrix(source);

    expect(m.sizes).toEqual(['S', 'M']);
    expect(m.cells['S\u0001Red'].stock).toBe(3);
    expect(m.cells['M\u0001Red'].available).toBe(false);
    expect(m.colorImages.Red).toBe('https://cdn/red.jpg');
  });
});

describe('hasSizeAndColour', () => {
  it('needs both a size and a colour axis', () => {
    expect(
      hasSizeAndColour([
        { name: 'Size', values: [] },
        { name: 'Colour', values: [] },
      ])
    ).toBe(true);
    expect(hasSizeAndColour([{ name: 'Size', values: [] }])).toBe(false);
    expect(hasSizeAndColour(undefined)).toBe(false);
  });
});

describe('receiptDetailLines', () => {
  it('prints the option summary then the SKU', () => {
    expect(receiptDetailLines({ optionSummary: 'Size: M / Color: Red', sku: 'TEE-M-RED' })).toEqual([
      'Size: M / Color: Red',
      'SKU: TEE-M-RED',
    ]);
  });

  it('falls back to size and colour in line properties', () => {
    expect(receiptDetailLines({ properties: { size: 'L', color: 'Blue', note: 'gift' } })).toEqual(['Size: L / Color: Blue']);
  });

  it('is empty for a plain item', () => {
    expect(receiptDetailLines({})).toEqual([]);
  });
});
