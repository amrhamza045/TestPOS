import React from 'react';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import { mockRouteParams } from '../../../tests/__mocks__/uiMocks';
import RefundScreen from './RefundScreen';

const mockLogger = { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() };
jest.mock('../../../shared/hooks/useLogger', () => ({
  useLogger: () => mockLogger,
}));
jest.mock('../../../shared/hooks/useTranslate', () => ({
  useTranslate: () => ({ t: (k: string) => k }),
}));

jest.mock('../../platform-clients/hooks/useCurrency', () => ({
  useCurrency: () => ({ code: 'GBP', symbol: '£' }),
}));

const mockRequestApproval = jest.fn().mockResolvedValue(true);
jest.mock('../../authentication/contexts/AuthProvider', () => ({
  useAuthContext: () => ({ user: { id: 'user-1', username: 'tester' } }),
}));

jest.mock('../../authentication/services/permissions/PermissionService', () => ({
  permissionService: { can: jest.fn(async () => false) },
}));

jest.mock('../repositories/ReturnPolicyRepository', () => ({
  returnPolicyRepository: { nonReturnableProductIds: jest.fn(), setNonReturnable: jest.fn() },
}));

jest.mock('../components/SaleFindPanel', () => ({ SaleFindPanel: () => null }));

jest.mock('../../authentication/hooks/useManagerApproval', () => ({
  useManagerApproval: () => ({ requestApproval: mockRequestApproval, isApproving: false }),
}));

const mockProcessPaymentRefund = jest.fn().mockResolvedValue({ success: true });
const mockProcessEcommerceRefund = jest.fn();
const mockProcessReturn = jest.fn();
const mockGetRefundHistory = jest.fn().mockResolvedValue([]);
const mockGetReturnableItems = jest.fn().mockResolvedValue([]);

jest.mock('../hooks/useRefund', () => ({
  useRefund: () => ({
    isInitialized: true,
    isLoading: false,
    error: null,
    processPaymentRefund: mockProcessPaymentRefund,
    processEcommerceRefund: mockProcessEcommerceRefund,
    processReturn: mockProcessReturn,
    getRefundHistory: mockGetRefundHistory,
    getReturnableItems: mockGetReturnableItems,
  }),
}));

describe('RefundScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    delete mockRouteParams.orderId;
    delete mockRouteParams.preApproved;
  });

  it('defaults to Return with Refund and validates Payment Refund fields when selected', async () => {
    const tree = await renderUi(<RefundScreen />);
    expect(hasText(tree, 'Returns & Refunds')).toBe(true);
    expect(hasText(tree, 'Process Return')).toBe(true);
    expect(hasText(tree, 'Payment Refund')).toBe(true);

    await pressByText(tree, 'Payment Refund');
    await pressByText(tree, 'Process Refund');
    expect(mockRequestApproval).toHaveBeenCalledWith('refund:process');
    expect(hasText(tree, 'Transaction ID and amount are required.')).toBe(true);
  });

  it('skips PIN once for a preApproved order, then asks again after switching refund type', async () => {
    mockRouteParams.orderId = 'ord-pre-1';
    mockRouteParams.preApproved = true;

    const tree = await renderUi(<RefundScreen />);
    await pressByText(tree, 'Process Return');
    expect(mockRequestApproval).not.toHaveBeenCalled();

    // Switching refund type clears the one-time pre-approval
    await pressByText(tree, 'Payment Refund');
    await pressByText(tree, 'Process Refund');
    expect(mockRequestApproval).toHaveBeenCalledTimes(1);
    expect(mockRequestApproval).toHaveBeenCalledWith('refund:process');

    // Switching back to Return with Refund must still require PIN
    mockRequestApproval.mockClear();
    await pressByText(tree, 'Return with Refund');
    await pressByText(tree, 'Process Return');
    expect(mockRequestApproval).toHaveBeenCalledTimes(1);
    expect(mockRequestApproval).toHaveBeenCalledWith('refund:process');
  });

  it('skips PIN for a preApproved return order on first submit without prompting twice', async () => {
    mockRouteParams.orderId = 'ord-pre-2';
    mockRouteParams.preApproved = true;
    mockGetReturnableItems.mockResolvedValue([
      {
        orderItemId: 'oi-1',
        productId: 'p-1',
        variantId: null,
        name: 'Shirt',
        price: 50,
        refundableAmount: 50,
        originalQuantity: 1,
        returnedQuantity: 0,
        returnableQuantity: 1,
        policyBlocks: [],
      },
    ]);
    mockProcessReturn.mockResolvedValue({ success: true, returnIds: ['ret-1'], totalRefund: 50 });

    const tree = await renderUi(<RefundScreen />);
    // Pre-approved covers the first return attempt without a second PIN prompt
    await pressByText(tree, 'Process Return');
    expect(mockRequestApproval).not.toHaveBeenCalled();
  });
});
