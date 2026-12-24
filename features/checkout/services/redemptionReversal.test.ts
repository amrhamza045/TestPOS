import { reverseRedemptionLines, RedemptionReverser } from './redemptionReversal';
import type { RedemptionRef } from '../domain/redemptionLines';

describe('reverseRedemptionLines', () => {
  const lines = [
    { method: 'cash' },
    { method: 'loyalty', note: 'Loyalty redemption: tx-1' },
    { method: 'store_credit', note: 'Store credit redemption: cr-1' },
    { method: 'gift_card', note: 'Gift card redemption: gc-1' },
  ];

  it('reverses every balance debit and nothing else', async () => {
    const reverse = jest.fn(async (_ref: RedemptionRef) => {});
    const reverser: RedemptionReverser = { reverse };

    const failures = await reverseRedemptionLines(lines, reverser);

    expect(failures).toEqual([]);
    expect(reverse.mock.calls.map(c => c[0])).toEqual([
      { kind: 'loyalty', id: 'tx-1' },
      { kind: 'store_credit', id: 'cr-1' },
      { kind: 'gift_card', id: 'gc-1' },
    ]);
  });

  it('keeps going when one reversal fails and reports the failure', async () => {
    const reverse = jest.fn(async (ref: { kind: string }) => {
      if (ref.kind === 'store_credit') throw new Error('ledger locked');
    });

    const failures = await reverseRedemptionLines(lines, { reverse });

    expect(reverse).toHaveBeenCalledTimes(3);
    expect(failures).toHaveLength(1);
    expect(failures[0].ref).toEqual({ kind: 'store_credit', id: 'cr-1' });
  });

  it('does nothing for a sale with no balance debits', async () => {
    const reverse = jest.fn(async () => {});
    expect(await reverseRedemptionLines([{ method: 'cash' }], { reverse })).toEqual([]);
    expect(reverse).not.toHaveBeenCalled();
  });
});
