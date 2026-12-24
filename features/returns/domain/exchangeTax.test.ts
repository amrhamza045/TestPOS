import { exchangeLineTaxFields } from './exchangeTax';
import { exchangeLineGrossCents } from './exchangeTotals';

describe('exchangeLineTaxFields', () => {
  it('a line with a resolved rate is taxable and charges that tax', () => {
    const fields = exchangeLineTaxFields(0.2);
    expect(fields).toEqual({ taxable: true, taxRate: 0.2 });
    expect(exchangeLineGrossCents({ price: 10, quantity: 1, ...fields })).toBe(1200);
  });

  it('a line with no resolved rate is not taxed', () => {
    const fields = exchangeLineTaxFields(undefined);
    expect(fields.taxable).toBe(false);
    expect(exchangeLineGrossCents({ price: 10, quantity: 1, ...fields })).toBe(1000);
  });
});
