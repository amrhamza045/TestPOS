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
  localCustomerService: { quickAddByPhone: jest.fn() },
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
});
