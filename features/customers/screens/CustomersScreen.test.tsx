import React from 'react';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import CustomersScreen from './CustomersScreen';
import { localCustomerService } from '../services/customer/LocalCustomerService';
import { mockNavigate } from '../../../tests/__mocks__/uiMocks';

jest.mock('../../platform-clients/hooks/useCurrency', () => ({
  useCurrency: () => ({ code: 'GBP', symbol: '£' }),
}));

jest.mock('../services/customer/LocalCustomerService', () => ({
  localCustomerService: {
    findAll: jest.fn(),
  },
}));

describe('CustomersScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (localCustomerService.findAll as jest.Mock).mockResolvedValue([
      {
        id: 'c1',
        email: 'alice@example.com',
        name: 'Alice Smith',
        phone: '07700900000',
        segment: 'VIP',
        totalOrders: 4,
        totalSpend: 120.5,
      },
    ]);
  });

  it('loads and displays customer list and navigates to CustomerProfile on tap', async () => {
    const tree = await renderUi(<CustomersScreen />);
    expect(hasText(tree, 'Alice Smith')).toBe(true);
    expect(hasText(tree, 'VIP')).toBe(true);

    await pressByText(tree, 'Alice Smith');
    expect(mockNavigate).toHaveBeenCalledWith('CustomerProfile', { email: 'alice@example.com' });
  });

  it('shows a phone icon avatar for an unnamed phone-only customer', async () => {
    (localCustomerService.findAll as jest.Mock).mockResolvedValue([
      {
        id: 'c2',
        email: 'phone-01009990000@no-email.local',
        // Legacy pollution: unnamed quick-add once stored the key as the name
        name: 'phone-01009990000@no-email.local',
        phone: '01009990000',
        segment: null,
        totalOrders: 0,
        totalSpend: 0,
      },
    ]);
    const tree = await renderUi(<CustomersScreen />);
    expect(hasText(tree, '(no name)')).toBe(true);
    expect(tree.root.findAll(n => n.props?.name === 'phone').length).toBeGreaterThan(0);
  });
});
