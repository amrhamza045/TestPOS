import React from 'react';
import { renderUi, hasText } from '../../../tests/testUtils';
import OrderCard from './OrderCard';
import type { LocalOrder } from '../../basket/services/BasketServiceInterface';

jest.mock('../../platform-clients/hooks/useCurrency', () => ({
  useCurrency: () => ({ code: 'EGP', symbol: 'E£' }),
}));

jest.mock('../../platform-clients/hooks/useEcommerceSettings', () => ({
  useEcommerceSettings: () => ({ ecommerceSettings: { platform: 'offline' } }),
}));

jest.mock('../../../shared/hooks/useDateTimeFormat', () => ({
  useDateTimeFormat: () => ({ formatTime: () => '04:20 PM' }),
}));

const translations: Record<string, string> = {
  'checkout.saleState.paid': 'مدفوع',
  'nav.Exchange': 'استبدال',
  'nav.Refund': 'استرداد',
  'receipt.print': 'طباعة الإيصال',
};

jest.mock('../../../shared/hooks/useTranslate', () => ({
  useTranslate: () => ({ t: (key: string) => translations[key] ?? key }),
}));

const baseOrder: LocalOrder = {
  id: '0dd99b15-5150-43fb-8d4a-24db097ee692',
  items: [{ id: 'i1', productId: 'p1', name: 'Shirt', price: 100, quantity: 1 }],
  subtotal: 100,
  tax: 0,
  total: 100,
  status: 'paid',
  syncStatus: 'pending',
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('OrderCard', () => {
  it('shows translated Paid badge (not Pending) for offline paid orders and translates Print, Exchange, and Refund buttons', async () => {
    const tree = await renderUi(
      <OrderCard
        order={baseOrder}
        isSyncing={false}
        onResync={jest.fn()}
        onPrintReceipt={jest.fn()}
        onExchange={jest.fn()}
        onRefund={jest.fn()}
      />
    );

    expect(hasText(tree, 'مدفوع')).toBe(true);
    expect(hasText(tree, 'Pending')).toBe(false);
    expect(hasText(tree, 'طباعة الإيصال')).toBe(true);
    expect(hasText(tree, 'استبدال')).toBe(true);
    expect(hasText(tree, 'استرداد')).toBe(true);
  });
});
