import React from 'react';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import ProcurementScreen from './ProcurementScreen';
import { mockNavigate, useFocusEffect } from '../../../tests/__mocks__/uiMocks';
import { lightColors } from '../../../shared/utils/theme';

jest.mock('../../../shared/contexts/ThemeProvider', () => ({
  useTheme: () => ({ colors: lightColors }),
}));

jest.mock('../../../shared/hooks/useTranslate', () => ({
  useTranslate: () => ({ t: (key: string) => key }),
}));

jest.mock('../../../shared/hooks/useResponsive', () => ({
  useResponsive: () => ({ isTabletOrDesktop: false, width: 400 }),
}));

jest.mock('../../platform-clients/hooks/useCurrency', () => ({
  useCurrency: () => ({ code: 'GBP', symbol: '£' }),
}));

jest.mock('../services/ProcurementService', () => ({
  procurementService: {
    getOpenAndOverduePOs: jest.fn().mockResolvedValue([{ poId: 'po-1', isOverdue: true }]),
    findAllVendorReturns: jest.fn().mockResolvedValue([{ id: 'vr-1' }]),
    getPurchaseSummary: jest.fn().mockResolvedValue({ totalOutstandingAP: 250 }),
  },
}));

describe('ProcurementScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Avoid synchronous render loop in uiMocks.useFocusEffect
    (useFocusEffect as jest.Mock).mockImplementation(() => undefined);
  });

  it('renders KPIs, quick actions, and all 5 workflow cards and navigates on tap', async () => {
    const tree = await renderUi(<ProcurementScreen />);
    expect(hasText(tree, 'purchases.hub.vendorsTitle')).toBe(true);
    expect(hasText(tree, 'purchases.hub.ordersTitle')).toBe(true);
    expect(hasText(tree, 'purchases.hub.countTitle')).toBe(true);
    expect(hasText(tree, 'purchases.hub.transfersTitle')).toBe(true);
    expect(hasText(tree, 'purchases.hub.returnsTitle')).toBe(true);
    expect(hasText(tree, '£250.00')).toBe(true);

    await pressByText(tree, 'purchases.hub.ordersTitle');
    expect(mockNavigate).toHaveBeenCalledWith('PurchaseOrders');

    await pressByText(tree, 'purchases.hub.newPO');
    expect(mockNavigate).toHaveBeenCalledWith('PurchaseOrders', { mode: 'create' });

    await pressByText(tree, 'purchases.hub.quickStockIn');
    expect(mockNavigate).toHaveBeenCalledWith('PurchaseOrders', { mode: 'quick_purchase' });
  });
});
