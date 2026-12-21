import React from 'react';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import VendorReturnsScreen from './VendorReturnsScreen';
import { procurementService } from '../services/ProcurementService';

jest.mock('../../../shared/contexts/ThemeProvider', () => ({
  useTheme: () => ({ colors: require('../../../shared/utils/theme').lightColors }),
}));

jest.mock('../../../shared/hooks/useTranslate', () => ({
  useTranslate: () => ({ t: (key: string) => key }),
}));

jest.mock('../../platform-clients/hooks/useCurrency', () => ({
  useCurrency: () => ({ code: 'GBP', symbol: '£' }),
}));

jest.mock('../../authentication/contexts/AuthProvider', () => ({
  useAuthContext: () => ({ user: { id: 'u1', role: 'admin' } }),
}));

jest.mock('../../platform-clients/hooks/useEcommerceSettings', () => ({
  useEcommerceSettings: () => ({ ecommerceSettings: { platform: 'offline' } }),
}));

jest.mock('../services/VendorService', () => ({
  vendorService: {
    findAll: jest.fn().mockResolvedValue([{ id: 'v1', name: 'Bakery Supplier', is_active: 1 }]),
  },
}));

jest.mock('../services/ProcurementService', () => ({
  procurementService: {
    findAllVendorReturns: jest.fn(),
    findAllPOs: jest.fn().mockResolvedValue([]),
    findVendorReturnItems: jest.fn(),
    getAlreadyReturnedQtyByPO: jest.fn().mockResolvedValue(new Map()),
    createVendorReturn: jest.fn(),
    confirmVendorReturn: jest.fn(),
    cancelVendorReturn: jest.fn(),
  },
}));

describe('VendorReturnsScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (procurementService.findAllVendorReturns as jest.Mock).mockResolvedValue([
      {
        id: 'vr-1',
        purchase_order_id: 'po-1',
        vendor_id: 'v1',
        debit_note_number: 'DN-2026-0001',
        status: 'pending',
        total_credit: 15,
        credit_status: 'pending',
        confirmed_at: null,
        notes: 'Damaged box',
        created_by: 'u1',
        created_at: 1700000000000,
        updated_at: 1700000000000,
      },
    ]);
    (procurementService.findVendorReturnItems as jest.Mock).mockResolvedValue([
      {
        id: 'vri-1',
        vendor_return_id: 'vr-1',
        product_id: 'p1',
        variant_id: null,
        product_name: 'Croissants',
        return_qty: 6,
        unit_cost: 2.5,
        line_credit: 15,
        reason: 'Stale',
      },
    ]);
  });

  it('lists vendor returns and opens detail view with Confirm Return button', async () => {
    const tree = await renderUi(<VendorReturnsScreen />);
    expect(hasText(tree, 'DN-2026-0001')).toBe(true);
    expect(hasText(tree, 'Bakery Supplier')).toBe(true);

    await pressByText(tree, 'Bakery Supplier');
    expect(hasText(tree, 'Croissants')).toBe(true);
    expect(hasText(tree, 'purchases.returns.confirmAction')).toBe(true);
  });
});
