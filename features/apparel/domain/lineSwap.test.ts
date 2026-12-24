import { swapLineVariant, SwappableLine } from './lineSwap';

const base = (over: Partial<SwappableLine> = {}): SwappableLine => ({
  id: 'l1',
  productId: 'tee',
  variantId: 'tee-s-red',
  sku: 'TEE-S-RED',
  price: 25,
  quantity: 2,
  optionSummary: 'Size: S / Color: Red',
  properties: { size: 'S', color: 'Red', note: 'gift' },
  ...over,
});

describe('swapLineVariant', () => {
  it('replaces size and colour on the line, keeping id, quantity and other properties', () => {
    const items = [base()];
    const [swapped] = swapLineVariant(items, 'l1', {
      variantId: 'tee-m-blue',
      sku: 'TEE-M-BLUE',
      price: 27,
      optionSummary: 'Size: M / Color: Blue',
      properties: { size: 'M', color: 'Blue' },
    });

    expect(swapped).toMatchObject({
      id: 'l1',
      quantity: 2,
      variantId: 'tee-m-blue',
      sku: 'TEE-M-BLUE',
      price: 27,
      optionSummary: 'Size: M / Color: Blue',
      properties: { size: 'M', color: 'Blue', note: 'gift' },
    });
  });

  it('merges into an existing line of the same product and target variant', () => {
    const items = [base(), base({ id: 'l2', variantId: 'tee-m-blue', quantity: 1 })];
    const result = swapLineVariant(items, 'l1', { variantId: 'tee-m-blue', price: 27 });

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ id: 'l2', quantity: 3 });
  });

  it('does not merge with a different product that has the same variant id', () => {
    const items = [base(), base({ id: 'l2', productId: 'skirt', variantId: 'tee-m-blue', quantity: 1 })];
    const result = swapLineVariant(items, 'l1', { variantId: 'tee-m-blue', price: 27 });
    expect(result).toHaveLength(2);
  });

  it('is a no-op when the target is the same variant', () => {
    const items = [base()];
    expect(swapLineVariant(items, 'l1', { variantId: 'tee-s-red', price: 25 })).toBe(items);
  });

  it('throws for an unknown line', () => {
    expect(() => swapLineVariant([base()], 'nope', { variantId: 'x', price: 1 })).toThrow('not found');
  });
});
