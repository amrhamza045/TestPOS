import { redemptionRef } from './redemptionLines';

describe('redemptionRef', () => {
  it('reads the ledger id from each redemption line note', () => {
    expect(redemptionRef({ method: 'loyalty', note: 'Loyalty redemption: tx-1' })).toEqual({ kind: 'loyalty', id: 'tx-1' });
    expect(redemptionRef({ method: 'store_credit', note: 'Store credit redemption: cr-2' })).toEqual({ kind: 'store_credit', id: 'cr-2' });
    expect(redemptionRef({ method: 'gift_card', note: 'Gift card redemption: gc-3' })).toEqual({ kind: 'gift_card', id: 'gc-3' });
  });

  it('ignores lines that do not debit a balance', () => {
    expect(redemptionRef({ method: 'cash' })).toBeNull();
    expect(redemptionRef({ method: 'card_terminal', note: 'Loyalty redemption: tx-1' })).toBeNull();
    expect(redemptionRef({ method: 'loyalty', note: null })).toBeNull();
    expect(redemptionRef({ method: 'loyalty', note: 'something else' })).toBeNull();
  });
});
