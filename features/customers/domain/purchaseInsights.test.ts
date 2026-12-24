import { summarizePurchases, sizeFromOptionSummary, phoneCustomerKey, isPhoneCustomerKey, isPlausiblePhone } from './purchaseInsights';

describe('sizeFromOptionSummary', () => {
  it('reads the size from an option summary', () => {
    expect(sizeFromOptionSummary('Size: M / Color: Red')).toBe('M');
    expect(sizeFromOptionSummary('color: Blue / size: 10 ')).toBe('10');
  });

  it('returns undefined when there is no size', () => {
    expect(sizeFromOptionSummary('Color: Red')).toBeUndefined();
    expect(sizeFromOptionSummary(null)).toBeUndefined();
  });
});

describe('summarizePurchases', () => {
  it('counts visits and spend, ignoring unfinished orders', () => {
    const result = summarizePurchases([
      { createdAt: 100, total: 40, status: 'paid', items: [] },
      { createdAt: 300, total: 60, status: 'completed', items: [] },
      { createdAt: 500, total: 99, status: 'draft', items: [] },
    ]);

    expect(result).toEqual({ orderCount: 2, totalSpend: 100, lastVisit: 300, preferredSize: null });
  });

  it('picks the size bought most, by quantity', () => {
    const result = summarizePurchases([
      { createdAt: 100, total: 10, status: 'paid', items: [{ name: 'Tee', quantity: 1, size: 'S' }] },
      { createdAt: 200, total: 10, status: 'paid', items: [{ name: 'Tee', quantity: 4, size: 'M' }] },
      { createdAt: 300, total: 10, status: 'paid', items: [{ name: 'Tee', quantity: 2, size: 'S' }] },
    ]);

    expect(result.preferredSize).toBe('M');
  });

  it('breaks a tie in favour of the more recently bought size', () => {
    const result = summarizePurchases([
      { createdAt: 100, total: 10, status: 'paid', items: [{ name: 'Tee', quantity: 2, size: 'L' }] },
      { createdAt: 900, total: 10, status: 'paid', items: [{ name: 'Tee', quantity: 2, size: 'XS' }] },
    ]);

    expect(result.preferredSize).toBe('XS');
  });

  it('a customer with no sized purchases has no preferred size', () => {
    expect(summarizePurchases([]).preferredSize).toBeNull();
    expect(summarizePurchases([{ createdAt: 1, total: 5, status: 'paid', items: [{ name: 'Mug', quantity: 1 }] }]).lastVisit).toBe(1);
  });
});

describe('phone customer keys', () => {
  it('derives a stable key from the digits of the phone number', () => {
    expect(phoneCustomerKey('+20 (100) 123-4567')).toBe('phone-201001234567@no-email.local');
    expect(isPhoneCustomerKey(phoneCustomerKey('0100'))).toBe(true);
    expect(isPhoneCustomerKey('ana@example.com')).toBe(false);
  });
});

describe('isPlausiblePhone', () => {
  it('needs at least six digits, ignoring spaces and symbols', () => {
    expect(isPlausiblePhone('+20 100 123 4567')).toBe(true);
    expect(isPlausiblePhone('12345')).toBe(false);
    expect(isPlausiblePhone('')).toBe(false);
  });
});
