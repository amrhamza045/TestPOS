import React from 'react';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import { TransferOrdersListView } from './TransferOrdersListView';
import type { TransferOrderRow } from '../repositories/ProcurementRepository';

jest.mock('../../../shared/contexts/ThemeProvider', () => ({
  useTheme: () => ({ colors: require('../../../shared/utils/theme').lightColors }),
}));

jest.mock('../../../shared/hooks/useTranslate', () => ({
  useTranslate: () => ({ t: (key: string) => key }),
}));

const transfer: TransferOrderRow = {
  id: 'to-1',
  from_location: 'Main Store',
  to_location: 'Warehouse',
  status: 'draft',
  notes: 'Urgent',
  created_by: null,
  created_at: 0,
  updated_at: 0,
};

const baseProps = {
  transfers: [transfer],
  statusFilter: 'all' as const,
  isLoading: false,
  onStatusFilterChange: jest.fn(),
  onCreate: jest.fn(),
  onSelectTransfer: jest.fn(),
};

describe('TransferOrdersListView', () => {
  it('renders transfer cards with route and status', async () => {
    const tree = await renderUi(<TransferOrdersListView {...baseProps} />);
    expect(hasText(tree, 'purchases.transfers.title')).toBe(true);
    expect(hasText(tree, 'Main Store → Warehouse')).toBe(true);
    expect(hasText(tree, 'purchases.transfers.status.draft')).toBe(true);
  });

  it('fires onSelectTransfer and onStatusFilterChange', async () => {
    const onSelectTransfer = jest.fn();
    const onStatusFilterChange = jest.fn();
    const tree = await renderUi(
      <TransferOrdersListView {...baseProps} onSelectTransfer={onSelectTransfer} onStatusFilterChange={onStatusFilterChange} />
    );
    await pressByText(tree, 'Main Store → Warehouse');
    expect(onSelectTransfer).toHaveBeenCalledWith(transfer);
    await pressByText(tree, 'purchases.transfers.status.received');
    expect(onStatusFilterChange).toHaveBeenCalledWith('received');
  });

  it('shows empty state when there are no transfers', async () => {
    const tree = await renderUi(<TransferOrdersListView {...baseProps} transfers={[]} />);
    expect(hasText(tree, 'purchases.transfers.empty')).toBe(true);
  });
});
