import React from 'react';
import { act } from '@testing-library/react-native';
import { renderUi, hasText } from '../../../tests/testUtils';
import { ExchangeRestockChooser } from './ExchangeRestockChooser';
import type { ReturnLineInput } from '../services/exchange/ExchangeService';

jest.mock('../../../shared/hooks/useTranslate', () => {
  const en = jest.requireActual('../../../shared/locales/en/common.json');
  const lookup = (key: string): string =>
    (key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], en) as string) ?? key;
  return { useTranslate: () => ({ t: lookup }) };
});

const line = (overrides: Partial<ReturnLineInput> = {}): ReturnLineInput => ({
  orderItemId: 'oi-1',
  productId: 'p-1',
  productName: 'Linen shirt',
  quantity: 1,
  price: 20,
  refundAmount: 20,
  ...overrides,
});

// Radio buttons in tree order: for each line, [saleable, damaged]
type Tree = Awaited<ReturnType<typeof renderUi>>;
const radios = (tree: Tree) => tree.container.queryAll(n => n.props.accessibilityRole === 'radio' && typeof n.props.onPress === 'function');
const choice = (tree: Tree, line: number, saleable: boolean) => radios(tree)[line * 2 + (saleable ? 0 : 1)];

describe('ExchangeRestockChooser', () => {
  it('renders nothing when there are no returned lines', async () => {
    const tree = await renderUi(<ExchangeRestockChooser returnItems={[]} onChange={jest.fn()} />);
    expect(tree.toJSON()).toBeNull();
  });

  it('nothing is pre-selected, so a new line has no restock choice', async () => {
    const tree = await renderUi(<ExchangeRestockChooser returnItems={[line()]} onChange={jest.fn()} />);
    expect(hasText(tree, 'Linen shirt × 1')).toBe(true);
    expect(choice(tree, 0, true).props.accessibilityState.selected).toBe(false);
    expect(choice(tree, 0, false).props.accessibilityState.selected).toBe(false);
  });

  it('reports saleable (true) and damaged (false) for the right line', async () => {
    const onChange = jest.fn();
    const tree = await renderUi(
      <ExchangeRestockChooser returnItems={[line(), line({ orderItemId: 'oi-2', productName: 'Tee' })]} onChange={onChange} />
    );
    await act(async () => choice(tree, 0, true).props.onPress());
    expect(onChange).toHaveBeenLastCalledWith(0, true);
    await act(async () => choice(tree, 1, false).props.onPress());
    expect(onChange).toHaveBeenLastCalledWith(1, false);
  });

  it('shows the recorded choice as selected', async () => {
    const tree = await renderUi(<ExchangeRestockChooser returnItems={[line({ restock: false })]} onChange={jest.fn()} />);
    expect(choice(tree, 0, false).props.accessibilityState.selected).toBe(true);
    expect(choice(tree, 0, true).props.accessibilityState.selected).toBe(false);
  });
});
