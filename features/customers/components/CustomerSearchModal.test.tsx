import React from 'react';
import { renderUi, hasText, pressByText, getAllText, act } from '../../../tests/testUtils';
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
  localCustomerService: { searchLocalCustomers: jest.fn(), quickAddByPhone: jest.fn(), findByEmail: jest.fn() },
}));

const findInput = (tree: Awaited<ReturnType<typeof renderUi>>, label: string) =>
  tree.root.findAll(n => n.props.accessibilityLabel === label && typeof n.props.onChangeText === 'function')[0];

// The local lookup shares the remote debounce; let the window elapse.
const pastDebounce = () =>
  act(async () => {
    await new Promise(resolve => setTimeout(resolve, 250));
  });

const remoteState = (overrides: Record<string, unknown> = {}) => ({
  customers: [],
  isSearching: false,
  error: null,
  hasMore: false,
  search: jest.fn(),
  loadMore: jest.fn(),
  clear: jest.fn(),
  isAvailable: true,
  ...overrides,
});

describe('CustomerSearchModal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (localCustomerService.searchLocalCustomers as jest.Mock).mockResolvedValue([]);
  });

  it('renders customer search results and calls onSelect when a customer is tapped', async () => {
    const sampleCustomer = {
      id: 'c1',
      platformId: 'c1',
      platform: ECommercePlatform.SHOPIFY,
      email: 'bob@example.com',
      firstName: 'Bob',
      lastName: 'Jones',
    };
    (useCustomerSearch as jest.Mock).mockReturnValue(remoteState({ customers: [sampleCustomer] }));

    const onSelect = jest.fn();
    const tree = await renderUi(
      <CustomerSearchModal visible platform={ECommercePlatform.SHOPIFY} onSelect={onSelect} onClose={jest.fn()} />
    );
    expect(hasText(tree, 'Bob Jones')).toBe(true);

    await pressByText(tree, 'Bob Jones');
    expect(onSelect).toHaveBeenCalledWith(sampleCustomer);
  });

  it('searches local customers even with a platform configured, and de-duplicates by email', async () => {
    (localCustomerService.searchLocalCustomers as jest.Mock).mockResolvedValue([
      {
        id: 'loc-1',
        email: 'alice@example.com',
        name: 'Alice Local',
        phone: '01001112222',
        notes: null,
        segment: null,
        totalOrders: 2,
        totalSpend: 40,
        createdAt: 1,
        updatedAt: 2,
      },
    ]);
    const searchRemote = jest.fn();
    (useCustomerSearch as jest.Mock).mockReturnValue(
      remoteState({
        search: searchRemote,
        customers: [
          {
            id: 'r1',
            platformId: 'r1',
            platform: ECommercePlatform.SHOPIFY,
            email: 'alice@example.com',
            firstName: 'Alice',
            lastName: 'Remote',
          },
          {
            id: 'r2',
            platformId: 'r2',
            platform: ECommercePlatform.SHOPIFY,
            email: 'bob@example.com',
            firstName: 'Bob',
            lastName: 'Jones',
          },
        ],
      })
    );

    const tree = await renderUi(
      <CustomerSearchModal visible platform={ECommercePlatform.SHOPIFY} onSelect={jest.fn()} onClose={jest.fn()} />
    );

    await act(async () => {
      findInput(tree, 'customerSearch.searchLabel').props.onChangeText('Alice');
    });
    await pastDebounce();

    expect(localCustomerService.searchLocalCustomers).toHaveBeenCalledWith('Alice', 20);
    expect(searchRemote).toHaveBeenCalledWith('Alice');
    expect(hasText(tree, 'Alice Local')).toBe(true);
    expect(hasText(tree, 'Bob Jones')).toBe(true);
    // Same email from both sources appears once, not as two tappable rows.
    expect(getAllText(tree).filter(t => t === 'alice@example.com')).toHaveLength(1);
  });

  it('shows a no-results state with a working clear action', async () => {
    (useCustomerSearch as jest.Mock).mockReturnValue(remoteState());

    const tree = await renderUi(
      <CustomerSearchModal visible platform={ECommercePlatform.SHOPIFY} onSelect={jest.fn()} onClose={jest.fn()} />
    );
    expect(hasText(tree, 'customerSearch.searchPrompt')).toBe(true);

    await act(async () => {
      findInput(tree, 'customerSearch.searchLabel').props.onChangeText('zzz');
    });
    await pastDebounce();
    expect(hasText(tree, 'customerSearch.noResults')).toBe(true);

    const clearButton = tree.root.findAll(
      n => n.props.accessibilityLabel === 'customerSearch.clearSearch' && typeof n.props.onPress === 'function'
    )[0];
    expect(clearButton).toBeDefined();
    await act(async () => {
      clearButton.props.onPress();
    });

    expect(findInput(tree, 'customerSearch.searchLabel').props.value).toBe('');
    expect(hasText(tree, 'customerSearch.searchPrompt')).toBe(true);
  });

  it('validates the offline attach-by-email fallback before attaching', async () => {
    (useCustomerSearch as jest.Mock).mockReturnValue(remoteState({ isAvailable: false }));
    const onSelect = jest.fn();
    const onClose = jest.fn();
    const tree = await renderUi(<CustomerSearchModal visible platform={ECommercePlatform.OFFLINE} onSelect={onSelect} onClose={onClose} />);

    await pressByText(tree, 'customerSearch.enterEmailInstead');
    await act(async () => {
      findInput(tree, 'customerSearch.emailLabel').props.onChangeText('not-an-email');
    });
    await pressByText(tree, 'customerSearch.attachEmail');

    expect(hasText(tree, 'customerSearch.emailInvalid')).toBe(true);
    expect(onSelect).not.toHaveBeenCalled();

    await act(async () => {
      findInput(tree, 'customerSearch.emailLabel').props.onChangeText('valid@example.com');
    });
    await pressByText(tree, 'customerSearch.attachEmail');

    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ email: 'valid@example.com', platform: ECommercePlatform.OFFLINE }));
    expect(onClose).toHaveBeenCalled();
  });
});
