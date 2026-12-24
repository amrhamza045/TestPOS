import React from 'react';
import { renderUi, hasText } from '../../../tests/testUtils';
import { CustomerInsightsCard } from './CustomerInsightsCard';
import { localCustomerService } from '../services/customer/LocalCustomerService';

jest.mock('../../../shared/hooks/useTranslate', () => ({
  useTranslate: () => ({
    t: (k: string, params?: Record<string, unknown>) => (params ? `${k}:${Object.values(params).join(',')}` : k),
  }),
}));

jest.mock('../../platform-clients/hooks/useCurrency', () => ({
  useCurrency: () => ({ code: 'GBP', symbol: '£' }),
}));

jest.mock('../services/customer/LocalCustomerService', () => ({
  localCustomerService: { getPurchaseInsights: jest.fn() },
}));

const flush = () => new Promise(resolve => setImmediate(resolve));

describe('CustomerInsightsCard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('shows the first-visit line for a customer with no purchases', async () => {
    (localCustomerService.getPurchaseInsights as jest.Mock).mockResolvedValue({
      insights: { orderCount: 0, totalSpend: 0, preferredSize: null },
      recent: [],
    });

    const tree = await renderUi(<CustomerInsightsCard email="new@example.com" />);
    await flush();

    expect(hasText(tree, 'checkout.customer.firstVisit')).toBe(true);
    expect(hasText(tree, 'checkout.customer.visits')).toBe(false);
  });

  it('shows visits, spend, usual size and the recent purchases', async () => {
    (localCustomerService.getPurchaseInsights as jest.Mock).mockResolvedValue({
      insights: { orderCount: 3, totalSpend: 12000, preferredSize: 'M' },
      recent: [
        {
          createdAt: Date.UTC(2026, 0, 5),
          total: 4500,
          items: [{ quantity: 2 }, { quantity: 1 }],
        },
      ],
    });

    const tree = await renderUi(<CustomerInsightsCard email="bob@example.com" />);
    await flush();

    expect(hasText(tree, 'checkout.customer.visits')).toBe(true);
    expect(hasText(tree, '3')).toBe(true);
    expect(hasText(tree, 'checkout.customer.usualSize')).toBe(true);
    expect(hasText(tree, 'M')).toBe(true);
    expect(hasText(tree, 'checkout.customer.recent')).toBe(true);
    expect(hasText(tree, 'checkout.customer.itemCount:3')).toBe(true);
  });

  it('shows a generic name for a phone-only customer instead of the placeholder email', async () => {
    (localCustomerService.getPurchaseInsights as jest.Mock).mockResolvedValue({
      insights: { orderCount: 0, totalSpend: 0, preferredSize: null },
      recent: [],
    });

    const tree = await renderUi(<CustomerInsightsCard email="phone-0123456789@no-email.local" />);
    await flush();

    expect(hasText(tree, 'checkout.customer.phoneCustomer')).toBe(true);
    expect(hasText(tree, '@no-email.local')).toBe(false);
  });

  it('renders nothing when the history cannot be read', async () => {
    (localCustomerService.getPurchaseInsights as jest.Mock).mockRejectedValue(new Error('db'));

    const tree = await renderUi(<CustomerInsightsCard email="x@example.com" />);
    await flush();

    expect(hasText(tree, 'checkout.customer.title')).toBe(false);
  });
});
