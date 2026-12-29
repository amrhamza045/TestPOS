import { buildLayawayDepositReceipt } from './layawayReceipt';

jest.mock('../../../shared/locales/i18n', () => ({ __esModule: true, default: { getFixedT: () => (key: string) => key } }));

const payment = {
  layawayId: 'lay-123',
  amount: 100,
  method: 'cash',
  total: 300,
  paid: 150,
  balance: 150,
  dueDate: new Date(2027, 0, 31),
  customerName: 'Dana',
};

describe('buildLayawayDepositReceipt', () => {
  it('marks the receipt as a layaway deposit with one deposit line in the receipt language', () => {
    const receipt = buildLayawayDepositReceipt(payment, {
      cashierName: 'Sam',
      currencySymbol: '$',
      language: 'en',
      date: new Date(2026, 11, 24),
    });
    expect(receipt.layawayDeposit).toBe(true);
    expect(receipt.items).toEqual([{ name: 'Layaway deposit', quantity: 1, price: 100 }]);
    expect(receipt.total).toBe(100);
    expect(receipt.paymentMethod).toBe('cash');
  });

  it('carries the layaway position: total, paid so far and balance due', () => {
    const receipt = buildLayawayDepositReceipt(payment, { cashierName: 'Sam', currencySymbol: '$', language: 'en', date: new Date() });
    expect(receipt.layaway).toEqual({ total: 300, paid: 150, balance: 150, dueDate: new Date(2027, 0, 31).toLocaleDateString() });
    expect(receipt.customerName).toBe('Dana');
  });

  it('uses the Arabic deposit label when the receipt language is Arabic', () => {
    const receipt = buildLayawayDepositReceipt(payment, { cashierName: 'Sam', currencySymbol: '$', language: 'ar', date: new Date() });
    expect(receipt.items[0].name).toBe('عربون حجز');
  });
});
