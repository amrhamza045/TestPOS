import React from 'react';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import CustomerProfileScreen from './CustomerProfileScreen';

const mockUseAuthContext = jest.fn(() => ({ user: { id: 'u1', role: 'admin' } }));
jest.mock('../../authentication/contexts/AuthProvider', () => ({
  useAuthContext: () => mockUseAuthContext(),
}));

jest.mock('../../platform-clients/hooks/useCurrency', () => ({
  useCurrency: () => ({ code: 'GBP', symbol: '£' }),
}));

const mockReload = jest.fn();
const mockUseCustomerProfile = jest.fn(() => ({
  customer: {
    id: 'c1',
    email: 'alice@example.com',
    name: 'Alice Smith',
    phone: '07700900000',
    segment: 'VIP',
    notes: 'Prefers oat milk',
    totalOrders: 3,
    totalSpend: 45,
  },
  orderHistory: [
    {
      orderId: 'order-12345678',
      total: 15,
      status: 'paid',
      createdAt: 1700000000000,
      items: [{ name: 'Latte', quantity: 2 }],
    },
  ],
  loyaltyBalance: { points: 150, valueInCents: 750, tier: 'Gold' },
  storeCreditDollars: 10,
  isLoading: false,
  error: null,
  reload: mockReload,
}));
jest.mock('../hooks/useCustomerProfile', () => ({
  useCustomerProfile: () => mockUseCustomerProfile(),
}));

jest.mock('../services/customer/LocalCustomerService', () => ({
  localCustomerService: { update: jest.fn().mockResolvedValue(undefined) },
}));

jest.mock('../services/loyalty/LoyaltyService', () => ({
  loyaltyService: { adjustPoints: jest.fn().mockResolvedValue(undefined) },
}));

jest.mock('../services/customer/StoreCreditService', () => ({
  storeCreditService: { issue: jest.fn().mockResolvedValue(undefined) },
}));

describe('CustomerProfileScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders customer details, loyalty points, store credit, order history, and opens edit form', async () => {
    const tree = await renderUi(<CustomerProfileScreen />);
    expect(hasText(tree, 'Alice Smith')).toBe(true);
    expect(hasText(tree, '150 pts')).toBe(true);
    expect(hasText(tree, 'Tier: Gold')).toBe(true);
    expect(hasText(tree, 'Latte ×2')).toBe(true);

    await pressByText(tree, 'Edit profile');
    expect(hasText(tree, 'Save')).toBe(true);
  });

  it('hides edit, loyalty adjust, and store credit issue actions for cashiers', async () => {
    mockUseAuthContext.mockReturnValueOnce({ user: { id: 'u2', role: 'cashier' } });
    const tree = await renderUi(<CustomerProfileScreen />);
    expect(hasText(tree, 'Alice Smith')).toBe(true);
    expect(hasText(tree, 'Edit profile')).toBe(false);
    expect(hasText(tree, 'Adjust')).toBe(false);
    expect(hasText(tree, 'Issue')).toBe(false);
  });

  it('shows an error state with Retry instead of zeroed data when loading fails', async () => {
    mockUseCustomerProfile.mockReturnValueOnce({
      customer: null,
      orderHistory: [],
      loyaltyBalance: null,
      storeCreditDollars: 0,
      isLoading: false,
      error: 'Failed to load customer profile',
      reload: mockReload,
    });
    const tree = await renderUi(<CustomerProfileScreen />);
    expect(hasText(tree, "Couldn't load customer")).toBe(true);
    expect(hasText(tree, '0 pts')).toBe(false);
    expect(hasText(tree, 'No orders yet')).toBe(false);

    await pressByText(tree, 'Retry');
    expect(mockReload).toHaveBeenCalled();
  });

  it('shows a not-found state when the customer no longer exists', async () => {
    mockUseCustomerProfile.mockReturnValueOnce({
      customer: null,
      orderHistory: [],
      loyaltyBalance: null,
      storeCreditDollars: 0,
      isLoading: false,
      error: null,
      reload: mockReload,
    });
    const tree = await renderUi(<CustomerProfileScreen />);
    expect(hasText(tree, 'Customer not found')).toBe(true);
    expect(hasText(tree, 'Recent Orders')).toBe(false);
  });
});
