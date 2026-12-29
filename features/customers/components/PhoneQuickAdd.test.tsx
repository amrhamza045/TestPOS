import React from 'react';
import { renderUi, hasText, pressByText, act } from '../../../tests/testUtils';
import CustomerSearchModal from './CustomerSearchModal';
import { useCustomerSearch } from '../hooks/useCustomerSearch';
import { localCustomerService } from '../services/customer/LocalCustomerService';
import { ECommercePlatform } from '../../../shared/utils/platforms';

jest.mock('../../../shared/hooks/useTranslate', () => ({
  useTranslate: () => ({ t: (k: string) => k }),
}));

jest.mock('../hooks/useCustomerSearch', () => ({
  useCustomerSearch: jest.fn(),
}));

jest.mock('../services/customer/LocalCustomerService', () => ({
  localCustomerService: { quickAddByPhone: jest.fn(), searchLocalCustomers: jest.fn(), findByEmail: jest.fn() },
}));

const searchState = {
  customers: [],
  isSearching: false,
  error: null,
  hasMore: false,
  search: jest.fn(),
  loadMore: jest.fn(),
  clear: jest.fn(),
  isAvailable: true,
};

function findInput(tree: Awaited<ReturnType<typeof renderUi>>, label: string) {
  return tree.root.findAll(n => n.props.accessibilityLabel === label && typeof n.props.onChangeText === 'function')[0];
}

describe('PhoneQuickAdd (inside CustomerSearchModal)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useCustomerSearch as jest.Mock).mockReturnValue(searchState);
  });

  it('rejects a phone number with too few digits and does not create a customer', async () => {
    const tree = await renderUi(
      <CustomerSearchModal visible platform={ECommercePlatform.OFFLINE} onClose={jest.fn()} onSelect={jest.fn()} />
    );

    await act(async () => {
      findInput(tree, 'customerSearch.phone.label').props.onChangeText('12-34');
    });
    await pressByText(tree, 'customerSearch.phone.add');

    expect(hasText(tree, 'customerSearch.phone.invalid')).toBe(true);
    expect(localCustomerService.quickAddByPhone).not.toHaveBeenCalled();
  });

  it('adds a phone-only customer, selects it and closes the modal', async () => {
    (localCustomerService.quickAddByPhone as jest.Mock).mockResolvedValue('phone-0123456789@no-email.local');
    (localCustomerService.findByEmail as jest.Mock).mockResolvedValue({
      id: 'cust-9',
      email: 'phone-0123456789@no-email.local',
      name: 'Sara',
      phone: '0123456789',
      notes: null,
      segment: null,
      totalOrders: 0,
      totalSpend: 0,
      createdAt: 1,
      updatedAt: 1,
    });
    const onSelect = jest.fn();
    const onClose = jest.fn();
    const tree = await renderUi(<CustomerSearchModal visible platform={ECommercePlatform.OFFLINE} onClose={onClose} onSelect={onSelect} />);

    await act(async () => {
      findInput(tree, 'customerSearch.phone.label').props.onChangeText('0123 456 789');
      findInput(tree, 'customerSearch.phone.nameLabel').props.onChangeText('Sara');
    });
    await pressByText(tree, 'customerSearch.phone.add');

    expect(localCustomerService.quickAddByPhone).toHaveBeenCalledWith('0123 456 789', 'Sara');
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'phone-0123456789@no-email.local', firstName: 'Sara', phone: '0123456789' })
    );
    expect(onClose).toHaveBeenCalled();
  });

  it('finds a phone-only customer by name in offline search without showing the synthetic key', async () => {
    (useCustomerSearch as jest.Mock).mockReturnValue({ ...searchState, isAvailable: false });
    (localCustomerService.searchLocalCustomers as jest.Mock).mockResolvedValue([
      {
        id: 'cust-1',
        email: 'phone-01005550001@no-email.local',
        name: 'Mona Ali',
        phone: '201005550001',
        notes: null,
        segment: null,
        totalOrders: 3,
        totalSpend: 100,
        createdAt: 1,
        updatedAt: 2,
      },
    ]);
    const onSelect = jest.fn();
    const tree = await renderUi(
      <CustomerSearchModal visible platform={ECommercePlatform.OFFLINE} onClose={jest.fn()} onSelect={onSelect} />
    );

    await act(async () => {
      findInput(tree, 'customerSearch.searchLabel').props.onChangeText('Mona');
    });

    expect(localCustomerService.searchLocalCustomers).toHaveBeenCalledWith('Mona', 5);
    expect(hasText(tree, 'Mona Ali')).toBe(true);
    expect(hasText(tree, '201005550001')).toBe(true);
    expect(hasText(tree, 'phone-01005550001@no-email.local')).toBe(false);

    const itemNode = tree.root.findAll(
      n =>
        typeof n.props.accessibilityLabel === 'string' &&
        n.props.accessibilityLabel.includes('Mona Ali') &&
        typeof n.props.onPress === 'function'
    )[0];
    await act(async () => {
      itemNode.props.onPress();
    });

    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'phone-01005550001@no-email.local', firstName: 'Mona Ali', phone: '201005550001' })
    );
  });
});
