import { receiptDiscountDetails, receiptDiscountLines, receiptLineAmounts } from './receiptPricing';

describe('receipt pricing for a line', () => {
  it('a line at list price has no discount lines', () => {
    const item = { price: 25, quantity: 2 };
    expect(receiptLineAmounts(item)).toEqual({ gross: 50, discount: 0, net: 50 });
    expect(receiptDiscountDetails(item)).toEqual([]);
  });

  it('shows the list value, each promotion, and the line discount with its reason', () => {
    const item = {
      price: 100,
      quantity: 1,
      pricing: { promotions: [{ name: 'Season sale', amount: 30 }], promotionAmount: 30, lineDiscountAmount: 7 },
      lineDiscount: { reason: 'Loyal customer' },
    };
    expect(receiptLineAmounts(item)).toEqual({ gross: 100, discount: 37, net: 63 });
    expect(receiptDiscountDetails(item)).toEqual([
      { kind: 'was', amount: 100 },
      { kind: 'promotion', name: 'Season sale', amount: 30 },
      { kind: 'discount', reason: 'Loyal customer', amount: 7 },
    ]);
  });

  it('net never goes below zero', () => {
    const item = { price: 10, quantity: 1, pricing: { promotions: [], promotionAmount: 0, lineDiscountAmount: 99 } };
    expect(receiptLineAmounts(item).net).toBe(0);
  });
});

describe('receipt discount text', () => {
  const t = (key: string, p?: Record<string, string>) => `${key}|${JSON.stringify(p ?? {})}`;

  it('turns each discount into a printed line with its amount', () => {
    const lines = receiptDiscountLines(
      {
        price: 100,
        quantity: 1,
        pricing: { promotions: [{ name: 'Season sale', amount: 30 }], promotionAmount: 30, lineDiscountAmount: 7 },
        lineDiscount: { reason: 'Loyal' },
      },
      '£',
      t
    );
    expect(lines).toEqual([
      'pricing.receipt.was|{"amount":"£100.00"}',
      'pricing.receipt.promotion|{"name":"Season sale","amount":"-£30.00"}',
      'pricing.receipt.discountReason|{"reason":"Loyal","amount":"-£7.00"}',
    ]);
  });

  it('prints nothing for a line sold at list price', () => {
    expect(receiptDiscountLines({ price: 5, quantity: 1 }, '£', t)).toEqual([]);
  });
});
