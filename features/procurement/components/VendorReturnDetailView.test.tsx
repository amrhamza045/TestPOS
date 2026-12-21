import React from 'react';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import { VendorReturnDetailView } from './VendorReturnDetailView';
import type { VendorReturnRow, VendorReturnItemRow } from '../repositories/ProcurementRepository';

jest.mock('../../../shared/contexts/ThemeProvider', () => ({
  useTheme: () => ({ colors: require('../../../shared/utils/theme').lightColors }),
}));

jest.mock('../../../shared/hooks/useTranslate', () => ({
  useTranslate: () => ({
    t: (key: string, params?: Record<string, unknown>) => (params?.qty !== undefined ? `${key}:${params.qty}` : key),
  }),
}));

const makeReturn = (status: VendorReturnRow['status']): VendorReturnRow => ({
  id: 'vr-1',
  purchase_order_id: 'po-1',
  vendor_id: 'v1',
  debit_note_number: 'DN-2026-0001',
  status,
  total_credit: 15,
  credit_status: status === 'confirmed' ? 'credited' : 'pending',
  confirmed_at: null,
  notes: 'Damaged goods',
  created_by: null,
  created_at: 0,
  updated_at: 0,
});

const items: VendorReturnItemRow[] = [
  {
    id: 'i1',
    vendor_return_id: 'vr-1',
    product_id: 'p1',
    variant_id: null,
    product_name: 'Iced Latte',
    return_qty: 3,
    unit_cost: 5,
    line_credit: 15,
    reason: 'Broken',
  },
];

const baseProps = {
  items,
  vendorName: 'Acme Supplies',
  currencyCode: 'GBP',
  isProcessing: false,
  onBack: jest.fn(),
  onConfirm: jest.fn(),
  onCancel: jest.fn(),
};

describe('VendorReturnDetailView', () => {
  it('renders debit note, vendor, credit total, notes and line items', async () => {
    const tree = await renderUi(<VendorReturnDetailView {...baseProps} vendorReturn={makeReturn('pending')} />);
    expect(hasText(tree, 'DN-2026-0001')).toBe(true);
    expect(hasText(tree, 'Acme Supplies')).toBe(true);
    expect(hasText(tree, '£15.00')).toBe(true);
    expect(hasText(tree, 'Iced Latte')).toBe(true);
    expect(hasText(tree, 'purchases.returns.qtyValue:3')).toBe(true);
  });

  it('shows Confirm and Cancel for a pending return and hides for confirmed', async () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    const tree = await renderUi(
      <VendorReturnDetailView {...baseProps} vendorReturn={makeReturn('pending')} onConfirm={onConfirm} onCancel={onCancel} />
    );
    await pressByText(tree, 'purchases.returns.confirmAction');
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await pressByText(tree, 'purchases.common.cancel');
    expect(onCancel).toHaveBeenCalledTimes(1);

    const confirmed = await renderUi(<VendorReturnDetailView {...baseProps} vendorReturn={makeReturn('confirmed')} />);
    expect(hasText(confirmed, 'purchases.returns.confirmAction')).toBe(false);
  });
});
