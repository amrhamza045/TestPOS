import { buildSwapReturnLine } from './exchangeSwap';

const base = {
  orderItemId: 'line-1',
  productId: 'p-1',
  variantId: 'v-M-RED',
  name: 'Linen shirt',
  price: 20,
  refundableAmount: 30,
  returnableQuantity: 3,
};

describe('buildSwapReturnLine', () => {
  it('credits one unit of what was actually paid for the line', () => {
    const line = buildSwapReturnLine(base);
    expect(line.quantity).toBe(1);
    expect(line.refundAmount).toBe(10);
    expect(line.variantId).toBe('v-M-RED');
    expect(line.orderItemId).toBe('line-1');
  });

  it('keeps cents exact on uneven splits', () => {
    const line = buildSwapReturnLine({ ...base, refundableAmount: 10, returnableQuantity: 3 });
    expect(line.refundAmount).toBe(3.33);
  });

  it('refuses a line with nothing left to return', () => {
    expect(() => buildSwapReturnLine({ ...base, returnableQuantity: 0 })).toThrow();
  });
});
