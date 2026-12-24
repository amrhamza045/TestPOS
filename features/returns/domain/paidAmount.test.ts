import { paidCentsByLine } from './paidAmount';

describe('paidCentsByLine', () => {
  it('uses the full line price for an undiscounted sale, with tax on top', () => {
    const paid = paidCentsByLine([{ id: 'a', price: 10, quantity: 2, tax_rate: 0.2 }], { discount_amount: 0 });
    expect(paid.get('a')).toBe(2400); // 20.00 + 4.00 tax
  });

  it('subtracts a line discount from that line only', () => {
    const paid = paidCentsByLine(
      [
        { id: 'a', price: 10, quantity: 1, tax_rate: null, line_discount: 3 },
        { id: 'b', price: 10, quantity: 1, tax_rate: null },
      ],
      { discount_amount: 3 }
    );
    expect(paid.get('a')).toBe(700);
    expect(paid.get('b')).toBe(1000);
  });

  it('subtracts a promotion discount from the line it applied to', () => {
    const paid = paidCentsByLine([{ id: 'a', price: 40, quantity: 1, tax_rate: null, promotion_discount: 10 }], { discount_amount: 10 });
    expect(paid.get('a')).toBe(3000);
  });

  it('allocates a cart discount pro-rata over the lines it was taken from', () => {
    const paid = paidCentsByLine(
      [
        { id: 'a', price: 30, quantity: 1, tax_rate: null },
        { id: 'b', price: 10, quantity: 1, tax_rate: null },
      ],
      { discount_amount: 8 }
    );
    // 8.00 spread 3:1 → 6.00 and 2.00
    expect(paid.get('a')).toBe(2400);
    expect(paid.get('b')).toBe(800);
  });

  it('keeps the shares exact to the cent even when the split does not divide evenly', () => {
    const paid = paidCentsByLine(
      [
        { id: 'a', price: 1, quantity: 1, tax_rate: null },
        { id: 'b', price: 1, quantity: 1, tax_rate: null },
        { id: 'c', price: 1, quantity: 1, tax_rate: null },
      ],
      { discount_amount: 1 }
    );
    const total = [...paid.values()].reduce((sum, v) => sum + v, 0);
    expect(total).toBe(200);
  });

  it('never goes below zero, even if a discount exceeds the price', () => {
    const paid = paidCentsByLine([{ id: 'a', price: 5, quantity: 1, tax_rate: 0.2, line_discount: 9 }], { discount_amount: 9 });
    expect(paid.get('a')).toBe(0);
  });

  it('gives the same result as before for legacy sales with no line-level discounts', () => {
    const paid = paidCentsByLine([{ id: 'a', price: 50, quantity: 2, tax_rate: 0.1 }], { discount_amount: 10 });
    // 100.00 - 10.00 cart discount = 90.00, plus 9.00 tax
    expect(paid.get('a')).toBe(9900);
  });
});
