import React from 'react';
import { renderUi, hasText, pressByText, getAllText } from '../../../tests/testUtils';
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

  it('shows a phone icon and (no name) for nameless phone-only customers, never the synthetic key or "P"', async () => {
    (localCustomerService.findAll as jest.Mock).mockResolvedValue([
      {
        id: 'c2',
        email: 'phone-01009990000@no-email.local',
        name: null,
        phone: '01009990000',
        segment: null,
        totalOrders: 0,
        totalSpend: 0,
      },
      {
        // Legacy row polluted with the synthetic key stored as the name.
        id: 'c3',
        email: 'phone-01008880000@no-email.local',
        name: 'phone-01008880000@no-email.local',
        phone: '01008880000',
        segment: null,
        totalOrders: 0,
        totalSpend: 0,
      },
    ]);

    const tree = await renderUi(<CustomersScreen />);

    expect(hasText(tree, '(no name)')).toBe(true);
    expect(hasText(tree, '01009990000')).toBe(true);
    expect(hasText(tree, '01008880000')).toBe(true);
    expect(hasText(tree, '@no-email.local')).toBe(false);
    expect(getAllText(tree).includes('P')).toBe(false);
    expect(tree.root.findAll(n => n.type === 'MaterialIcons' && n.props.name === 'phone')).toHaveLength(2);
  });
});
