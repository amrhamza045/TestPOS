import {
  allocateProportionally,
  DiscountValidationError,
  manualDiscountCents,
  needsManagerApproval,
  priceBasket,
  PricingLine,
  validateManualDiscount,
} from './pricing';
import { Promotion } from './promotions';

const NOW = Date.parse('2026-12-24T10:00:00Z');

function line(over: Partial<PricingLine> & Pick<PricingLine, 'id' | 'priceCents' | 'quantity'>): PricingLine {
  return { productId: over.id, taxable: true, taxRate: 0, ...over };
}

const seasonSale = (percentOff: number, extra: Partial<Promotion> = {}): Promotion => ({
  id: 'ss',
  name: 'Season sale',
  kind: 'season_sale',
  scope: {},
  percentOff,
  stackable: true,
  allowManualDiscount: true,
  priority: 1,
  active: true,
  ...extra,
});

describe('line and cart discounts', () => {
  it('a percentage line discount comes off the line before tax', () => {
    const r = priceBasket(
      [line({ id: 'a', priceCents: 10000, quantity: 1, taxRate: 0.2, lineDiscount: { kind: 'percent', value: 10, reason: 'Loyal' } })],
      { now: NOW }
    );
    expect(r.lines[0].lineDiscountCents).toBe(1000);
    expect(r.lines[0].netCents).toBe(9000);
    expect(r.taxCents).toBe(1800); // 20% of the net 90.00, not of 100.00
    expect(r.totalCents).toBe(10800);
  });

  it('an amount line discount is capped at the line value', () => {
    const r = priceBasket(
      [line({ id: 'a', priceCents: 1000, quantity: 1, lineDiscount: { kind: 'amount', value: 5000, reason: 'Damaged' } })],
      { now: NOW }
    );
    expect(r.lines[0].lineDiscountCents).toBe(1000);
    expect(r.totalCents).toBe(0);
  });

  it('a cart discount is shared across lines and the shares add up to the exact amount', () => {
    const lines = [
      line({ id: 'a', priceCents: 333, quantity: 1 }),
      line({ id: 'b', priceCents: 333, quantity: 1 }),
      line({ id: 'c', priceCents: 334, quantity: 1 }),
    ];
    const r = priceBasket(lines, { cartDiscount: { kind: 'amount', value: 100, reason: 'Goodwill', source: 'manual' }, now: NOW });
    expect(r.cartDiscountCents).toBe(100);
    expect(r.lines.reduce((s, l) => s + l.cartDiscountCents, 0)).toBe(100);
    expect(r.subtotalCents - r.discountCents).toBe(1000 - 100);
  });

  it('a percentage cart discount applies after line discounts, not to the list price', () => {
    const r = priceBasket([line({ id: 'a', priceCents: 10000, quantity: 1, lineDiscount: { kind: 'percent', value: 50, reason: 'x' } })], {
      cartDiscount: { kind: 'percent', value: 10, reason: 'y', source: 'manual' },
      now: NOW,
    });
    expect(r.lines[0].lineDiscountCents).toBe(5000);
    expect(r.cartDiscountCents).toBe(500); // 10% of 50.00
    expect(r.totalCents).toBe(4500);
  });
});

describe('promotions in the basket', () => {
  it('a promotion comes off the line; the line discount is then taken from what remains', () => {
    const r = priceBasket(
      [line({ id: 'a', category: 'Shirts', priceCents: 10000, quantity: 1, lineDiscount: { kind: 'percent', value: 10, reason: 'x' } })],
      { promotions: [seasonSale(20, { scope: { category: 'Shirts' } })], now: NOW }
    );
    expect(r.lines[0].promotionCents).toBe(2000);
    expect(r.lines[0].lineDiscountCents).toBe(800); // 10% of 80.00
    expect(r.lines[0].netCents).toBe(7200);
  });

  it('a line on a promotion that forbids manual discounts ignores its manual discount', () => {
    const r = priceBasket(
      [line({ id: 'a', category: 'Shirts', priceCents: 10000, quantity: 1, lineDiscount: { kind: 'percent', value: 50, reason: 'x' } })],
      { promotions: [seasonSale(20, { scope: { category: 'Shirts' }, allowManualDiscount: false })], now: NOW }
    );
    expect(r.lines[0].manualDiscountAllowed).toBe(false);
    expect(r.lines[0].lineDiscountCents).toBe(0);
    expect(r.lines[0].netCents).toBe(8000);
  });
});

describe('tax', () => {
  it('a non-taxable line adds no tax even when a rate is stored', () => {
    const r = priceBasket([line({ id: 'a', priceCents: 1000, quantity: 1, taxable: false, taxRate: 0.2 })], { now: NOW });
    expect(r.taxCents).toBe(0);
  });

  it('tax follows the discount: the total is subtotal minus discounts plus tax', () => {
    const r = priceBasket(
      [
        line({ id: 'a', priceCents: 2500, quantity: 2, taxRate: 0.08, lineDiscount: { kind: 'amount', value: 500, reason: 'x' } }),
        line({ id: 'b', priceCents: 1999, quantity: 1, taxRate: 0.08 }),
      ],
      { cartDiscount: { kind: 'percent', value: 15, reason: 'y', source: 'coupon' }, promotions: [seasonSale(10)], now: NOW }
    );
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });
});

describe('approval and validation', () => {
  it('percentages above the cashier limit need a manager', () => {
    expect(needsManagerApproval({ kind: 'percent', value: 10, reason: 'x' }, 100000)).toBe(false);
    expect(needsManagerApproval({ kind: 'percent', value: 10.5, reason: 'x' }, 100000)).toBe(true);
  });

  it('amounts above the limit share of the base need a manager', () => {
    // 10% of 200.00 is 20.00
    expect(needsManagerApproval({ kind: 'amount', value: 2000, reason: 'x' }, 20000)).toBe(false);
    expect(needsManagerApproval({ kind: 'amount', value: 2001, reason: 'x' }, 20000)).toBe(true);
  });

  it('a discount needs a reason', () => {
    expect(() => validateManualDiscount({ kind: 'percent', value: 5, reason: '   ' })).toThrow(DiscountValidationError);
  });

  it('percentage must be above 0 and at most 100; amount must be a positive whole number of cents', () => {
    expect(() => validateManualDiscount({ kind: 'percent', value: 0, reason: 'x' })).toThrow(DiscountValidationError);
    expect(() => validateManualDiscount({ kind: 'percent', value: 101, reason: 'x' })).toThrow(DiscountValidationError);
    expect(() => validateManualDiscount({ kind: 'amount', value: 1.5, reason: 'x' })).toThrow(DiscountValidationError);
    expect(() => validateManualDiscount({ kind: 'amount', value: 0, reason: 'x' })).toThrow(DiscountValidationError);
    expect(() => validateManualDiscount({ kind: 'amount', value: 100, reason: 'x' })).not.toThrow();
  });
});

describe('helpers', () => {
  it('manualDiscountCents rounds percentages to the cent and never exceeds the base', () => {
    expect(manualDiscountCents(999, { kind: 'percent', value: 33, reason: 'x' })).toBe(330);
    expect(manualDiscountCents(100, { kind: 'amount', value: 500, reason: 'x' })).toBe(100);
    expect(manualDiscountCents(0, { kind: 'percent', value: 50, reason: 'x' })).toBe(0);
  });

  it('allocateProportionally always sums to the total', () => {
    const shares = allocateProportionally(10, [1, 1, 1]);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(10);
    expect(shares).toEqual([4, 3, 3]);
  });
});
