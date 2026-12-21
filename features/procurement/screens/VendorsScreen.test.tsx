import React from 'react';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import VendorsScreen from './VendorsScreen';
import { vendorService } from '../services/VendorService';

import { useRoute } from '../../../tests/__mocks__/uiMocks';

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

jest.mock('../services/VendorService', () => ({
  vendorService: {
    findAllWithStats: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    softDelete: jest.fn(),
  },
}));

jest.mock('../services/ProcurementService', () => ({
  procurementService: {
    findPOsByVendor: jest.fn().mockResolvedValue([]),
  },
}));

describe('VendorsScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useRoute as jest.Mock).mockReturnValue({ key: 'vendors', name: 'Vendors', params: undefined });
    (vendorService.findAllWithStats as jest.Mock).mockResolvedValue([
      {
        id: 'v1',
        name: 'Bean Suppliers',
        contact_name: 'Sam',
        email: 'sam@beans.com',
        phone: '0123456',
        address: null,
        notes: null,
        tax_id: null,
        payment_terms: 'NET30',
        currency: 'GBP',
        is_active: 1,
        created_at: 0,
        updated_at: 0,
        deleted_at: null,
        stats: { vendorId: 'v1', poCount: 1, openPOCount: 1, totalOrdered: 100, totalPaid: 20, outstandingAP: 80, returnCredit: 0 },
      },
    ]);
  });

  it('renders vendor list with AP balance and opens New Vendor form', async () => {
    const tree = await renderUi(<VendorsScreen />);
    expect(hasText(tree, 'Bean Suppliers')).toBe(true);
    expect(hasText(tree, 'sam@beans.com')).toBe(true);
    expect(hasText(tree, '£80.00')).toBe(true);

    await pressByText(tree, 'purchases.vendors.addBtn');
    expect(hasText(tree, 'purchases.vendors.newTitle')).toBe(true);
  });
});
