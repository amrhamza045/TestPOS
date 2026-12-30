import React from 'react';
import { renderUi, hasText, pressByText, act } from '../../../tests/testUtils';
import CustomerProfileScreen from './CustomerProfileScreen';
import { localCustomerService } from '../services/customer/LocalCustomerService';
import { mockNavigate, useNavigation } from '../../../tests/__mocks__/uiMocks';

let mockLanguage = 'en';
jest.mock('../../../shared/hooks/useTranslate', () => {
  const en = jest.requireActual('../../../shared/locales/en/common.json');
  const ar = jest.requireActual('../../../shared/locales/ar/common.json');
  const lookup = (key: string, params?: Record<string, unknown>) => {
    const dict = mockLanguage === 'ar' ? ar : en;
    let value = key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], dict) as string;
    if (typeof value !== 'string') value = key;
    if (params) {
      for (const [name, param] of Object.entries(params)) value = value.replaceAll(`{{${name}}}`, String(param));
    }
    return value;
  };
  return { useTranslate: () => ({ t: lookup }) };
});

const mockReplace = jest.fn();

const mockUseAuthContext = jest.fn(() => ({ user: { id: 'u1', role: 'admin' } }));
jest.mock('../../authentication/contexts/AuthProvider', () => ({
  useAuthContext: () => mockUseAuthContext(),
}));

jest.mock('../../platform-clients/hooks/useCurrency', () => ({
  useCurrency: () => ({ code: 'GBP', symbol: '£' }),
}));

const mockReload = jest.fn();
jest.mock('../hooks/useCustomerProfile', () => ({
  useCustomerProfile: () => ({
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
        paymentMethod: 'cash',
        createdAt: 1700000000000,
        items: [{ name: 'Latte', quantity: 2 }],
      },
    ],
    loyaltyBalance: { points: 150, valueInCents: 750, tier: 'Gold' },
    storeCreditDollars: 10,
    isLoading: false,
    error: null,
    reload: mockReload,
  }),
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
    mockLanguage = 'en';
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

  it('renders profile and edit-form labels in Arabic when the app language is Arabic', async () => {
    mockLanguage = 'ar';
    const tree = await renderUi(<CustomerProfileScreen />);

    expect(hasText(tree, 'تعديل الملف')).toBe(true);
    expect(hasText(tree, 'نقاط الولاء')).toBe(true);
    expect(hasText(tree, 'آخر الطلبات')).toBe(true);

    await pressByText(tree, 'تعديل الملف');
    expect(tree.root.findAll(n => n.type === 'TextInput' && n.props.placeholder === 'الهاتف')[0]).toBeDefined();
    expect(hasText(tree, 'حفظ')).toBe(true);
    expect(hasText(tree, 'إلغاء')).toBe(true);
  });

  it('shows the payment method and navigates from recent orders and View all to Order History', async () => {
    (useNavigation as jest.Mock).mockReturnValue({
      navigate: mockNavigate,
      replace: mockReplace,
      goBack: jest.fn(),
      setOptions: jest.fn(),
      addListener: jest.fn(() => jest.fn()),
    });

    const tree = await renderUi(<CustomerProfileScreen />);
    expect(hasText(tree, 'cash')).toBe(true);

    await pressByText(tree, '#12345678');
    expect(mockNavigate).toHaveBeenCalledWith('OrderHistory', { orderId: 'order-12345678' });

    await pressByText(tree, 'View all');
    expect(mockNavigate).toHaveBeenCalledWith('OrderHistory');
  });

  it('hides edit, loyalty adjust, and store credit issue actions for cashiers', async () => {
    mockUseAuthContext.mockReturnValueOnce({ user: { id: 'u2', role: 'cashier' } });
    const tree = await renderUi(<CustomerProfileScreen />);
    expect(hasText(tree, 'Alice Smith')).toBe(true);
    expect(hasText(tree, 'Edit profile')).toBe(false);
    expect(hasText(tree, 'Adjust')).toBe(false);
    expect(hasText(tree, 'Issue')).toBe(false);
  });

  it('follows a phone rekey to the new customer key after save', async () => {
    (useNavigation as jest.Mock).mockReturnValue({
      navigate: jest.fn(),
      replace: mockReplace,
      goBack: jest.fn(),
      setOptions: jest.fn(),
      addListener: jest.fn(() => jest.fn()),
    });
    (localCustomerService.update as jest.Mock).mockResolvedValueOnce('phone-01009998888@no-email.local');

    const tree = await renderUi(<CustomerProfileScreen />);
    await pressByText(tree, 'Edit profile');
    await pressByText(tree, 'Save');

    expect(localCustomerService.update).toHaveBeenCalled();
    expect(mockReplace).toHaveBeenCalledWith('CustomerProfile', { email: 'phone-01009998888@no-email.local' });
    expect(mockReload).not.toHaveBeenCalled();
  });

  it('shows the save error and stays in edit mode when the update is rejected', async () => {
    (localCustomerService.update as jest.Mock).mockRejectedValueOnce(new Error('A customer with this phone number already exists'));

    const tree = await renderUi(<CustomerProfileScreen />);
    await pressByText(tree, 'Edit profile');
    await pressByText(tree, 'Save');

    expect(hasText(tree, 'A customer with this phone number already exists')).toBe(true);
    expect(mockReload).not.toHaveBeenCalled();
  });

  it('assigns an agreed segment via chips and saves it', async () => {
    (localCustomerService.update as jest.Mock).mockResolvedValueOnce('alice@example.com');
    const tree = await renderUi(<CustomerProfileScreen />);

    await pressByText(tree, 'Edit profile');
    await pressByText(tree, 'Regular');
    await pressByText(tree, 'Save');

    expect(localCustomerService.update).toHaveBeenCalledWith('c1', expect.objectContaining({ segment: 'Regular' }), 'u1');
  });

  it('assigns a custom segment through the Other field', async () => {
    (localCustomerService.update as jest.Mock).mockResolvedValueOnce('alice@example.com');
    const tree = await renderUi(<CustomerProfileScreen />);

    await pressByText(tree, 'Edit profile');
    await pressByText(tree, 'Other');
    const customInput = tree.root.findAll(n => n.type === 'TextInput' && n.props.placeholder === 'Custom segment')[0];
    expect(customInput).toBeDefined();
    await act(async () => {
      customInput.props.onChangeText('Staff');
    });
    await pressByText(tree, 'Save');

    expect(localCustomerService.update).toHaveBeenCalledWith('c1', expect.objectContaining({ segment: 'Staff' }), 'u1');
  });
});
