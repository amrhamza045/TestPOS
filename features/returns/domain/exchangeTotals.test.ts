import { exchangeLineGrossCents } from './exchangeTotals';

describe('exchangeLineGrossCents', () => {
  it('adds tax on a taxable line', () => {
    expect(exchangeLineGrossCents({ price: 25, quantity: 2, taxable: true, taxRate: 0.2 })).toBe(6000);
  });

  it('adds no tax on an untaxed line or one with no rate', () => {
    expect(exchangeLineGrossCents({ price: 25, quantity: 2, taxable: false, taxRate: 0.2 })).toBe(5000);
    expect(exchangeLineGrossCents({ price: 25, quantity: 2, taxable: true })).toBe(5000);
  });
});
