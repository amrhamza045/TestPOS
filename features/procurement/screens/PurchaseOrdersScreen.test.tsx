import React from 'react';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import PurchaseOrdersScreen from './PurchaseOrdersScreen';
import { procurementService } from '../services/ProcurementService';

import { useRoute } from '../../../tests/__mocks__/uiMocks';

jest.mock('../../../shared/contexts/ThemeProvider', () => ({
  useTheme: () => ({ colors: require('../../../shared/utils/theme').lightColors }),
}));

jest.mock('../../../shared/hooks/useTranslate', () => ({
  useTranslate: () => ({ t: (key: string) => key }),
}));

jest.mock('../../authentication/contexts/AuthProvider', () => ({
  useAuthContext: () => ({ user: { id: 'u1', role: 'admin' } }),
}));

jest.mock('../../platform-clients/hooks/useCurrency', () => ({
  useCurrency: () => ({ code: 'GBP', symbol: '£' }),
}));

jest.mock('../../platform-clients/hooks/useEcommerceSettings', () => ({
  useEcommerceSettings: () => ({ ecommerceSettings: { platform: 'offline' } }),
}));

jest.mock('../services/VendorService', () => ({
  vendorService: {
    findAll: jest.fn().mockResolvedValue([{ id: 'v1', name: 'Roasters Ltd', is_active: 1 }]),
  },
}));

jest.mock('../services/ProcurementService', () => ({
  procurementService: {
    findAllPOs: jest.fn(),
    findPOItems: jest.fn(),
    findPaymentsByPO: jest.fn().mockResolvedValue([]),
    findPOById: jest.fn(),
    createPO: jest.fn(),
    updateDraftPO: jest.fn(),
    quickPurchase: jest.fn(),
    recordPayment: jest.fn(),
    submitPO: jest.fn(),
    cancelPO: jest.fn(),
    receivePO: jest.fn(),
    exportPurchaseOrdersCsv: jest.fn(),
    exportPurchaseOrderDetailCsv: jest.fn(),
  },
}));

describe('PurchaseOrdersScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useRoute as jest.Mock).mockReturnValue({ key: 'po', name: 'PurchaseOrders', params: undefined });
    (procurementService.findAllPOs as jest.Mock).mockResolvedValue([
      {
        id: 'po-12345678',
        po_number: 'PO-2026-0001',
        order_type: 'po',
        vendor_id: 'v1',
        status: 'ordered',
        expected_date: null,
        due_date: null,
        supplier_invoice_no: null,
        notes: null,
        subtotal: 80,
        discount_amount: 0,
        tax_rate: null,
        tax_amount: 0,
        shipping_cost: 0,
        total_amount: 80,
        currency: 'GBP',
        payment_status: 'unpaid',
        paid_amount: 0,
        payment_method: null,
        ordered_at: 1000,
        received_at: null,
        created_by: 'u1',
        created_at: 1000,
        updated_at: 1000,
      },
    ]);
    (procurementService.findPOItems as jest.Mock).mockResolvedValue([
      {
        id: 'item-1',
        purchase_order_id: 'po-12345678',
        product_id: 'p1',
        variant_id: null,
        product_name: 'Espresso Beans',
        sku: 'EB-1',
        option_summary: null,
        ordered_qty: 10,
        received_qty: 2,
        rejected_qty: 0,
        unit_cost: 8,
        discount_amount: 0,
        tax_rate: null,
        landed_unit_cost: 8,
        line_total: 80,
      },
    ]);
  });

  it('lists POs with Create/Quick buttons, opens detail view, and navigates to Receive view', async () => {
    const tree = await renderUi(<PurchaseOrdersScreen />);
    expect(hasText(tree, 'PO-2026-0001')).toBe(true);
    expect(hasText(tree, 'Roasters Ltd')).toBe(true);
    expect(hasText(tree, 'purchases.orders.newBtn')).toBe(true);
    expect(hasText(tree, 'purchases.orders.quickBtn')).toBe(true);

    await pressByText(tree, 'PO-2026-0001');
    expect(hasText(tree, 'Espresso Beans')).toBe(true);

    await pressByText(tree, 'purchases.detail.receiveGoods');
    expect(hasText(tree, 'purchases.receive.confirm')).toBe(true);
  });
});
