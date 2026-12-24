import React from 'react';
import { act } from '@testing-library/react-native';
import { renderUi, hasText, findPressableByText, pressByText } from '../../../tests/testUtils';
import { SaleFindPanel } from './SaleFindPanel';

const mockFindSales = jest.fn();
jest.mock('../services/SaleLookupService', () => ({
  findSales: (...args: unknown[]) => mockFindSales(...args),
  sqliteSaleLookupSource: () => ({}),
  orderNumberOf: (id: string) => id.slice(-8).toUpperCase(),
}));

jest.mock('../../orders-sync/repositories/OrderRepository', () => ({
  getOrderRepository: () => ({}),
}));

jest.mock('../../../shared/hooks/useTranslate', () => {
  const en = jest.requireActual('../../../shared/locales/en/common.json');
  const lookup = (key: string): string =>
    (key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], en) as string) ?? key;
  return { useTranslate: () => ({ t: lookup }) };
});

const order = (id: string, total: number) => ({ id, total, status: 'paid', created_at: Date.UTC(2026, 11, 24, 10) }) as never;

type Tree = Awaited<ReturnType<typeof renderUi>>;

const typeQuery = async (tree: Tree, text: string) => {
  const input = tree.container.queryAll(n => n.props.accessibilityLabel === 'Find a sale' && typeof n.props.onChangeText === 'function')[0];
  await act(async () => input.props.onChangeText(text));
};

describe('SaleFindPanel', () => {
  beforeEach(() => mockFindSales.mockReset());

  it('searches with the parsed query and lists the matching sales', async () => {
    mockFindSales.mockResolvedValue([order('3f9c2a7e-0000-4000-8000-00000000ABCD', 42.5)]);
    const tree = await renderUi(<SaleFindPanel currencyCode="USD" onSelect={jest.fn()} />);

    await typeQuery(tree, '2026-12-24');
    await pressByText(tree, 'Search');

    expect(mockFindSales).toHaveBeenCalledWith({ kind: 'date', day: '2026-12-24' }, expect.anything());
    expect(hasText(tree, '#0000ABCD · $42.50')).toBe(true);
    expect(hasText(tree, 'paid')).toBe(true);
  });

  it('selecting a result passes its order id to onSelect', async () => {
    const onSelect = jest.fn();
    const id = '3f9c2a7e-0000-4000-8000-00000000ABCD';
    mockFindSales.mockResolvedValue([order(id, 10)]);
    const tree = await renderUi(<SaleFindPanel currencyCode="USD" onSelect={onSelect} />);

    await typeQuery(tree, 'ABCD1234');
    await pressByText(tree, 'Search');
    await pressByText(tree, '#0000ABCD');

    expect(onSelect).toHaveBeenCalledWith(id);
  });

  it('shows the empty message when nothing matches', async () => {
    mockFindSales.mockResolvedValue([]);
    const tree = await renderUi(<SaleFindPanel currencyCode="USD" onSelect={jest.fn()} />);

    await typeQuery(tree, '+20 100 000 0000');
    await pressByText(tree, 'Search');

    expect(hasText(tree, 'No sales found')).toBe(true);
  });

  it('keeps Search disabled while the box is empty', async () => {
    const tree = await renderUi(<SaleFindPanel currencyCode="USD" onSelect={jest.fn()} />);
    expect(findPressableByText(tree, 'Search')?.props.disabled).toBe(true);
  });
});
