import React from 'react';
import { renderUi, hasText, pressByText, act } from '../../../tests/testUtils';
import CustomersScreen from './CustomersScreen';
import { localCustomerService } from '../services/customer/LocalCustomerService';
import { mockNavigate, useFocusEffect } from '../../../tests/__mocks__/uiMocks';

jest.mock('../../platform-clients/hooks/useCurrency', () => ({
  useCurrency: () => ({ code: 'GBP', symbol: '£' }),
}));

jest.mock('../services/customer/LocalCustomerService', () => ({
  localCustomerService: {
    findAll: jest.fn(),
  },
}));

let focusCallbacks: Array<() => void> = [];

describe('CustomersScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    focusCallbacks = [];
    // Capture focus callbacks instead of invoking them during render, so a
    // test can simulate returning to the screen after a profile edit.
    (useFocusEffect as jest.Mock).mockImplementation((cb: () => void) => {
      focusCallbacks.push(cb);
    });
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

  it('shows an error state with Retry when loading fails (not the empty state), and recovers on retry', async () => {
    (localCustomerService.findAll as jest.Mock).mockRejectedValueOnce(new Error('db gone'));
    const tree = await renderUi(<CustomersScreen />);
    expect(hasText(tree, "Couldn't load customers")).toBe(true);
    expect(hasText(tree, 'No customers yet')).toBe(false);

    await pressByText(tree, 'Retry');
    expect(hasText(tree, 'Alice Smith')).toBe(true);
    expect(hasText(tree, "Couldn't load customers")).toBe(false);
  });

  it('shows the genuine empty state when there are simply no customers', async () => {
    (localCustomerService.findAll as jest.Mock).mockResolvedValue([]);
    const tree = await renderUi(<CustomersScreen />);
    expect(hasText(tree, 'No customers yet')).toBe(true);
    expect(hasText(tree, "Couldn't load customers")).toBe(false);
  });

  it('reloads silently when the screen regains focus after a profile change', async () => {
    const tree = await renderUi(<CustomersScreen />);
    expect(hasText(tree, 'Alice Smith')).toBe(true);
    expect(hasText(tree, 'VIP')).toBe(true);

    const focus = focusCallbacks[focusCallbacks.length - 1];
    expect(focus).toBeDefined();
    // Simulate the initial mount focus (handled by the mount effect), then
    // a later refocus after returning from the profile.
    await act(async () => {
      focus();
    });

    (localCustomerService.findAll as jest.Mock).mockResolvedValueOnce([
      {
        id: 'c1',
        email: 'alice@example.com',
        name: 'Alice Updated',
        phone: '07700901111',
        segment: 'Regular',
        totalOrders: 5,
        totalSpend: 130,
      },
    ]);

    await act(async () => {
      focus();
    });

    expect(localCustomerService.findAll).toHaveBeenCalledTimes(2);
    expect(hasText(tree, 'Alice Updated')).toBe(true);
    expect(hasText(tree, 'Regular')).toBe(true);
    expect(hasText(tree, 'Alice Smith')).toBe(false);
    expect(hasText(tree, 'VIP')).toBe(false);
  });

  it('pull-to-refresh reloads the latest customer values and preserves the active search', async () => {
    const tree = await renderUi(<CustomersScreen />);
    const searchInput = tree.root.findByType('TextInput');
    await act(async () => {
      searchInput.props.onChangeText('Alice');
    });
    expect(hasText(tree, 'Alice Smith')).toBe(true);

    const list = tree.root.findByType('FlatList');
    const refreshControl = list.props.refreshControl;
    expect(refreshControl.props.refreshing).toBe(false);

    (localCustomerService.findAll as jest.Mock).mockResolvedValueOnce([
      {
        id: 'c1',
        email: 'alice@example.com',
        name: 'Alicia Smith',
        phone: '07700901111',
        segment: 'Regular',
        totalOrders: 6,
        totalSpend: 140,
      },
    ]);

    await act(async () => {
      await refreshControl.props.onRefresh();
    });

    expect(localCustomerService.findAll).toHaveBeenCalledTimes(2);
    expect(hasText(tree, 'Alicia Smith')).toBe(true);
    expect(hasText(tree, 'Alice Smith')).toBe(false);
    expect(hasText(tree, 'Regular')).toBe(true);
  });

  it('keeps visible rows and offers Retry if a silent focus reload fails', async () => {
    const tree = await renderUi(<CustomersScreen />);
    expect(hasText(tree, 'Alice Smith')).toBe(true);

    const focus = focusCallbacks[focusCallbacks.length - 1];
    await act(async () => {
      focus();
    });

    (localCustomerService.findAll as jest.Mock).mockRejectedValueOnce(new Error('db gone'));
    await act(async () => {
      focus();
    });

    expect(hasText(tree, 'Alice Smith')).toBe(true);
    expect(hasText(tree, 'Could not load customers. Please try again.')).toBe(true);
    expect(hasText(tree, "Couldn't load customers")).toBe(false);

    await pressByText(tree, 'Retry');
    expect(hasText(tree, 'Alice Smith')).toBe(true);
    expect(hasText(tree, 'Could not load customers. Please try again.')).toBe(false);
  });
});
