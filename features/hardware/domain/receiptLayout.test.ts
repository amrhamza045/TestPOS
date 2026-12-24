import { receiptLayout } from './receiptLayout';

describe('receiptLayout', () => {
  it('a normal receipt shows everything', () => {
    expect(receiptLayout({})).toEqual({ title: null, showItemPrices: true, showTotals: true, showPayment: true });
  });

  it('an exchange receipt is titled and keeps prices', () => {
    expect(receiptLayout({ exchange: true })).toMatchObject({ title: 'exchange', showItemPrices: true, showTotals: true });
  });

  it('a gift receipt hides every price, total and payment line', () => {
    expect(receiptLayout({ gift: true })).toEqual({
      title: 'gift',
      showItemPrices: false,
      showTotals: false,
      showPayment: false,
    });
  });

  it('gift wins over exchange so no price can leak', () => {
    expect(receiptLayout({ gift: true, exchange: true })).toMatchObject({ title: 'gift', showItemPrices: false });
  });
});
