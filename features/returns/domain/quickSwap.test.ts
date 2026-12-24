import { quickSwapPlan } from './quickSwap';

describe('quickSwapPlan', () => {
  it('asks for the difference when the replacement costs more', () => {
    // Sold 2 for 40.00 paid (20.00 each); swap one unit for a 25.00 size
    expect(quickSwapPlan(4000, 2, 2500)).toEqual({
      returnCreditCents: 2000,
      replacementCents: 2500,
      differenceCents: 500,
    });
  });

  it('owes the customer the difference when the replacement costs less', () => {
    expect(quickSwapPlan(4000, 2, 1500).differenceCents).toBe(-500);
  });

  it('settles to zero for an even swap', () => {
    expect(quickSwapPlan(3000, 1, 3000).differenceCents).toBe(0);
  });

  it('rejects a line with no positive whole quantity', () => {
    expect(() => quickSwapPlan(1000, 0, 1000)).toThrow();
    expect(() => quickSwapPlan(1000, 1.5, 1000)).toThrow();
  });
});
