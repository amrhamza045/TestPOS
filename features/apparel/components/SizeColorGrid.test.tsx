import React from 'react';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import type { Product } from '../../catalogue/services/product/ProductServiceInterface';
import { SizeColorGrid } from './SizeColorGrid';

const v = (id: string, size: string, color: string, stock: number, extra: Record<string, unknown> = {}) => ({
  id,
  title: `${size} / ${color}`,
  sku: `TEE-${size}-${color}`,
  price: 25,
  inventoryQuantity: stock,
  options: [size, color],
  ...extra,
});

const tee = (variants: unknown[], images: { id: string; url: string }[] = []): Product =>
  ({
    id: 'tee',
    title: 'Linen tee',
    options: [
      { id: 'o1', name: 'Size', values: ['S', 'M'] },
      { id: 'o2', name: 'Color', values: ['Red', 'Blue'] },
    ],
    variants,
    images,
  }) as unknown as Product;

describe('SizeColorGrid', () => {
  const product = tee(
    [v('red-s', 'S', 'Red', 3, { imageId: 'img-red' }), v('red-m', 'M', 'Red', 0), v('blue-m', 'M', 'Blue', 5)],
    [{ id: 'img-red', url: 'https://cdn/red.jpg' }]
  );

  it('shows colour rows, size columns and each cell’s stock', async () => {
    const tree = await renderUi(<SizeColorGrid product={product} onSelect={jest.fn()} />);
    expect(hasText(tree, 'Red')).toBe(true);
    expect(hasText(tree, 'Blue')).toBe(true);
    expect(hasText(tree, '3')).toBe(true);
    expect(hasText(tree, '5')).toBe(true);
  });

  it('selects the exact variant of a tapped cell', async () => {
    const onSelect = jest.fn();
    const tree = await renderUi(<SizeColorGrid product={product} onSelect={onSelect} />);
    await pressByText(tree, '3');
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'red-s' }));
  });

  it('shows the selected variant', async () => {
    const tree = await renderUi(<SizeColorGrid product={product} selectedVariantId="blue-m" onSelect={jest.fn()} />);
    expect(hasText(tree, 'apparel.grid.selected')).toBe(true);
    expect(hasText(tree, 'M')).toBe(true);
  });

  it('shows a message when there are no size or colour options', async () => {
    const plain = { id: 'mug', title: 'Mug', options: [], variants: [v('mug', '', '', 2)] } as unknown as Product;
    const tree = await renderUi(<SizeColorGrid product={plain} onSelect={jest.fn()} />);
    expect(hasText(tree, 'apparel.grid.noVariants')).toBe(true);
  });
});
