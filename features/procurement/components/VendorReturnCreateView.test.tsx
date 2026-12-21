import React from 'react';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import { VendorReturnCreateView } from './VendorReturnCreateView';
import type { PurchaseOrderItemRow } from '../repositories/ProcurementRepository';

jest.mock('../../../shared/contexts/ThemeProvider', () => ({
  useTheme: () => ({ colors: require('../../../shared/utils/theme').lightColors }),
}));

jest.mock('../../../shared/hooks/useTranslate', () => ({
  useTranslate: () => ({ t: (key: string) => key }),
}));

const poItems: PurchaseOrderItemRow[] = [
  {
    id: 'poi-1',
    purchase_order_id: 'po-1',
    product_id: 'p1',
    variant_id: null,
    product_name: 'Iced Latte',
    sku: 'IL-1',
    option_summary: null,
    ordered_qty: 10,
    received_qty: 8,
    rejected_qty: 0,
    unit_cost: 1.5,
    discount_amount: 0,
    tax_rate: null,
    landed_unit_cost: 1.5,
    line_total: 15,
  },
];

const baseProps = {
  purchaseOrders: [],
  vendors: [],
  selectedPOId: '',
  selectedVendorId: '',
  notes: '',
  poItems,
  alreadyReturnedByKey: new Map<string, number>(),
  returnQtys: {},
  currencyCode: 'GBP',
  isProcessing: false,
  onBack: jest.fn(),
  onSelectPO: jest.fn(),
  onNotesChange: jest.fn(),
  onReturnQtyChange: jest.fn(),
  onCreate: jest.fn(),
};

describe('VendorReturnCreateView', () => {
  it('renders PO picker placeholder and return item rows', async () => {
    const tree = await renderUi(<VendorReturnCreateView {...baseProps} />);
    expect(hasText(tree, 'purchases.returns.newTitle')).toBe(true);
    expect(hasText(tree, 'purchases.returns.selectPOPlaceholder')).toBe(true);
    expect(hasText(tree, 'Iced Latte')).toBe(true);
  });

  it('fires onReturnQtyChange for qty and reason inputs', async () => {
    const onReturnQtyChange = jest.fn();
    const tree = await renderUi(<VendorReturnCreateView {...baseProps} onReturnQtyChange={onReturnQtyChange} />);
    const qtyInput = tree.root.findAll(n => n.type === 'TextInput' && n.props.placeholder === 'purchases.form.qtyLabel')[0];
    qtyInput.props.onChangeText('2');
    expect(onReturnQtyChange).toHaveBeenCalledWith('poi-1', 'qty', '2');
    const reasonInput = tree.root.findAll(n => n.type === 'TextInput' && n.props.placeholder === 'purchases.returns.reasonPlaceholder')[0];
    reasonInput.props.onChangeText('Damaged');
    expect(onReturnQtyChange).toHaveBeenCalledWith('poi-1', 'reason', 'Damaged');
  });

  it('fires onCreate when PO selected', async () => {
    const onCreate = jest.fn();
    const tree = await renderUi(<VendorReturnCreateView {...baseProps} selectedPOId="po-1" onCreate={onCreate} />);
    await pressByText(tree, 'purchases.returns.createAction');
    expect(onCreate).toHaveBeenCalledTimes(1);
  });
});
