import React from 'react';
import { renderUi, hasText, pressByText, getAllText, act } from '../../../tests/testUtils';
import CustomersScreen from './CustomersScreen';
import { localCustomerService } from '../services/customer/LocalCustomerService';
import { mockNavigate } from '../../../tests/__mocks__/uiMocks';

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

jest.mock('../../platform-clients/hooks/useCurrency', () => ({
  useCurrency: () => ({ code: 'GBP', symbol: '£' }),
}));

jest.mock('../services/customer/LocalCustomerService', () => ({
  localCustomerService: {
    findAll: jest.fn(),
    createCustomer: jest.fn(),
  },
}));

describe('CustomersScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLanguage = 'en';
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

  it('renders list and create-form labels in Arabic when the app language is Arabic', async () => {
    mockLanguage = 'ar';
    const tree = await renderUi(<CustomersScreen />);

    expect(tree.root.findAll(n => n.type === 'TextInput' && n.props.placeholder === 'ابحث بالاسم أو البريد أو الهاتف…')[0]).toBeDefined();
    expect(hasText(tree, 'إضافة عميل')).toBe(true);

    await pressByText(tree, 'إضافة عميل');
    expect(tree.root.findAll(n => n.type === 'TextInput' && n.props.placeholder === 'الاسم')[0]).toBeDefined();
    expect(hasText(tree, 'إنشاء العميل')).toBe(true);
    expect(hasText(tree, 'إلغاء')).toBe(true);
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

  const findInputByPlaceholder = (tree: Awaited<ReturnType<typeof renderUi>>, placeholder: string) =>
    tree.root.findAll(n => n.type === 'TextInput' && n.props.placeholder === placeholder)[0];

  it('creates a customer from the list form and shows it immediately', async () => {
    const alice = {
      id: 'c1',
      email: 'alice@example.com',
      name: 'Alice Smith',
      phone: '07700900000',
      segment: 'VIP',
      totalOrders: 4,
      totalSpend: 120.5,
    };
    const created = {
      id: 'c9',
      email: 'phone-201001210001@no-email.local',
      name: 'Created Mona',
      phone: '201001210001',
      segment: null,
      totalOrders: 0,
      totalSpend: 0,
    };
    (localCustomerService.createCustomer as jest.Mock).mockResolvedValueOnce({ customer: created, created: true });

    const tree = await renderUi(<CustomersScreen />);
    await pressByText(tree, 'Add customer');

    await act(async () => {
      findInputByPlaceholder(tree, 'Name').props.onChangeText('Created Mona');
      findInputByPlaceholder(tree, 'Phone').props.onChangeText('+20 100 121 0001');
      findInputByPlaceholder(tree, 'Notes (optional)').props.onChangeText('From list');
    });

    (localCustomerService.findAll as jest.Mock).mockResolvedValue([alice, created]);
    await pressByText(tree, 'Create customer');

    expect(localCustomerService.createCustomer).toHaveBeenCalledWith({
      name: 'Created Mona',
      phone: '+20 100 121 0001',
      email: null,
      notes: 'From list',
    });
    expect(hasText(tree, 'Created Mona')).toBe(true);
    expect(hasText(tree, 'Customer added')).toBe(true);
  });

  it('flags an existing customer when the phone number is reused', async () => {
    (localCustomerService.createCustomer as jest.Mock).mockResolvedValueOnce({
      customer: {
        id: 'c1',
        email: 'alice@example.com',
        name: 'Alice Smith',
        phone: '07700900000',
        segment: 'VIP',
        totalOrders: 4,
        totalSpend: 120.5,
      },
      created: false,
    });

    const tree = await renderUi(<CustomersScreen />);
    await pressByText(tree, 'Add customer');
    await act(async () => {
      findInputByPlaceholder(tree, 'Name').props.onChangeText('Duplicate Alice');
      findInputByPlaceholder(tree, 'Phone').props.onChangeText('07700900000');
    });
    await pressByText(tree, 'Create customer');

    expect(localCustomerService.createCustomer).toHaveBeenCalled();
    expect(hasText(tree, 'Existing customer found')).toBe(true);
  });

  it('shows a validation error without calling createCustomer when the name is missing', async () => {
    const tree = await renderUi(<CustomersScreen />);
    await pressByText(tree, 'Add customer');
    await pressByText(tree, 'Create customer');

    expect(hasText(tree, 'Enter the customer name')).toBe(true);
    expect(localCustomerService.createCustomer).not.toHaveBeenCalled();
  });

  const pressSegmentChip = async (tree: Awaited<ReturnType<typeof renderUi>>, label: string) => {
    const chip = tree.root.findAll(
      n => n.props.accessibilityLabel === `${label} segment filter` && typeof n.props.onPress === 'function'
    )[0];
    expect(chip).toBeDefined();
    await act(async () => {
      chip.props.onPress();
    });
  };

  it('filters by segment (including Other) and clearing back to All restores every customer', async () => {
    const row = (id: string, name: string, segment: string | null) => ({
      id,
      email: `${id}@example.com`,
      name,
      phone: '07700900000',
      segment,
      totalOrders: 1,
      totalSpend: 10,
    });
    (localCustomerService.findAll as jest.Mock).mockResolvedValue([
      row('s1', 'Alice VIP', 'VIP'),
      row('s2', 'Bob Regular', 'Regular'),
      row('s3', 'Carol Staff', 'Staff'),
    ]);

    const tree = await renderUi(<CustomersScreen />);
    expect(hasText(tree, 'Alice VIP')).toBe(true);
    expect(hasText(tree, 'Bob Regular')).toBe(true);
    expect(hasText(tree, 'Carol Staff')).toBe(true);

    await pressSegmentChip(tree, 'Regular');
    expect(hasText(tree, 'Bob Regular')).toBe(true);
    expect(hasText(tree, 'Alice VIP')).toBe(false);
    expect(hasText(tree, 'Carol Staff')).toBe(false);

    await pressSegmentChip(tree, 'All');
    expect(hasText(tree, 'Alice VIP')).toBe(true);
    expect(hasText(tree, 'Bob Regular')).toBe(true);
    expect(hasText(tree, 'Carol Staff')).toBe(true);

    await pressSegmentChip(tree, 'Other');
    expect(hasText(tree, 'Carol Staff')).toBe(true);
    expect(hasText(tree, 'Alice VIP')).toBe(false);
    expect(hasText(tree, 'Bob Regular')).toBe(false);

    await pressSegmentChip(tree, 'All');
    expect(hasText(tree, 'Alice VIP')).toBe(true);
    expect(hasText(tree, 'Bob Regular')).toBe(true);
    expect(hasText(tree, 'Carol Staff')).toBe(true);
  });

  it('searches by reversed name tokens and formatted phone fragment, and clearing restores the list', async () => {
    const row = (id: string, name: string, phone: string) => ({
      id,
      email: `${id}@example.com`,
      name,
      phone,
      segment: null,
      totalOrders: 1,
      totalSpend: 10,
    });
    (localCustomerService.findAll as jest.Mock).mockResolvedValue([
      row('s1', 'Alice Smith', '07700900000'),
      row('s2', 'Bob Jones', '07700111111'),
    ]);

    const tree = await renderUi(<CustomersScreen />);
    const searchInput = () => findInputByPlaceholder(tree, 'Search by name, email or phone…');

    await act(async () => {
      searchInput().props.onChangeText('smith alice');
    });
    expect(hasText(tree, 'Alice Smith')).toBe(true);
    expect(hasText(tree, 'Bob Jones')).toBe(false);

    await act(async () => {
      searchInput().props.onChangeText('07700 900');
    });
    expect(hasText(tree, 'Alice Smith')).toBe(true);
    expect(hasText(tree, 'Bob Jones')).toBe(false);

    await act(async () => {
      searchInput().props.onChangeText('zzz');
    });
    expect(hasText(tree, 'No customers match your search')).toBe(true);

    await pressByText(tree, 'Clear search and filters');
    expect(hasText(tree, 'Alice Smith')).toBe(true);
    expect(hasText(tree, 'Bob Jones')).toBe(true);
  });
});
