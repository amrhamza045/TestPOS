import React from 'react';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import { LineSwapModal } from './LineSwapModal';

const product = {
  id: 'tee',
  title: 'Linen tee',
  options: [
    { id: 'o1', name: 'Size', values: ['S', 'M'] },
    { id: 'o2', name: 'Color', values: ['Red'] },
  ],
  variants: [
    { id: 'tee-s-red', title: 'S / Red', sku: 'TEE-S-RED', price: 25, inventoryQuantity: 3, options: ['S', 'Red'] },
    { id: 'tee-m-red', title: 'M / Red', sku: 'TEE-M-RED', price: 27, inventoryQuantity: 4, options: ['M', 'Red'] },
  ],
  images: [],
} as never;

const item = { id: 'line-1', productId: 'tee', variantId: 'tee-s-red', properties: { size: 'S', color: 'Red', note: 'gift' } } as never;

describe('LineSwapModal', () => {
  it('swaps the line to the chosen variant, keeping its other properties', async () => {
    const onSwap = jest.fn(async () => undefined);
    const onClose = jest.fn();
    const tree = await renderUi(<LineSwapModal visible onClose={onClose} item={item} onSwap={onSwap} loadProduct={async () => product} />);
    await pressByText(tree, 'M');

    expect(onSwap).toHaveBeenCalledWith(
      'line-1',
      expect.objectContaining({
        variantId: 'tee-m-red',
        sku: 'TEE-M-RED',
        price: 27,
        optionSummary: 'Size: M / Color: Red',
        properties: expect.objectContaining({ size: 'M', color: 'Red', note: 'gift' }),
      })
    );
    expect(onClose).toHaveBeenCalled();
  });

  it('says so when the product has no grid to choose from', async () => {
    const tree = await renderUi(
      <LineSwapModal visible onClose={jest.fn()} item={item} onSwap={jest.fn()} loadProduct={async () => null} />
    );
    expect(hasText(tree, 'apparel.swap.unavailable')).toBe(true);
  });
});
