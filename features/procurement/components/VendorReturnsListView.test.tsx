import React from 'react';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import { VendorReturnsListView } from './VendorReturnsListView';
import type { VendorReturnRow, VendorRow } from '../repositories/ProcurementRepository';

jest.mock('../../../shared/contexts/ThemeProvider', () => ({
  useTheme: () => ({ colors: require('../../../shared/utils/theme').lightColors }),
}));

jest.mock('../../../shared/hooks/useTranslate', () => ({
  useTranslate: () => ({ t: (key: string) => key }),
}));

const vendors: VendorRow[] = [
  {
    id: 'v1',
    name: 'Acme Supplies',
    contact_name: null,
    email: null,
    phone: null,
    address: null,
    notes: null,
    tax_id: null,
    payment_terms: null,
    currency: null,
    is_active: 1,
    created_at: 0,
    updated_at: 0,
    deleted_at: null,
  },
];

const vendorReturn: VendorReturnRow = {
  id: 'vr-1',
  purchase_order_id: 'po-1',
  vendor_id: 'v1',
  debit_note_number: 'DN-2026-0001',
  status: 'pending',
  total_credit: 25,
  credit_status: 'pending',
  confirmed_at: null,
  notes: 'Damaged goods',
  created_by: null,
  created_at: 0,
  updated_at: 0,
};

const baseProps = {
  returns: [vendorReturn],
  vendors,
  currencyCode: 'GBP',
  statusFilter: 'all' as const,
  isLoading: false,
  onStatusFilterChange: jest.fn(),
  onCreate: jest.fn(),
  onSelectReturn: jest.fn(),
};

describe('VendorReturnsListView', () => {
  it('renders debit note number, vendor name, credit total, status and notes', async () => {
    const tree = await renderUi(<VendorReturnsListView {...baseProps} />);
    expect(hasText(tree, 'DN-2026-0001')).toBe(true);
    expect(hasText(tree, 'Acme Supplies')).toBe(true);
    expect(hasText(tree, '£25.00')).toBe(true);
    expect(hasText(tree, 'Damaged goods')).toBe(true);
  });

  it('fires onSelectReturn and onStatusFilterChange', async () => {
    const onSelectReturn = jest.fn();
    const onStatusFilterChange = jest.fn();
    const tree = await renderUi(
      <VendorReturnsListView {...baseProps} onSelectReturn={onSelectReturn} onStatusFilterChange={onStatusFilterChange} />
    );
    await pressByText(tree, 'Acme Supplies');
    expect(onSelectReturn).toHaveBeenCalledWith(vendorReturn);
    await pressByText(tree, 'purchases.returns.status.confirmed');
    expect(onStatusFilterChange).toHaveBeenCalledWith('confirmed');
  });

  it('shows the empty state when there are no returns', async () => {
    const tree = await renderUi(<VendorReturnsListView {...baseProps} returns={[]} />);
    expect(hasText(tree, 'purchases.returns.empty')).toBe(true);
  });
});
