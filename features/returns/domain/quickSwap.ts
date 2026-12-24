/**
 * The money side of a two-tap swap: one unit of a sold line goes back and a replacement
 * (another size or colour, at its current price) is taken. Everything is in cents.
 * A positive difference means the customer pays; a negative one means the store owes them.
 */

export interface QuickSwapPlan {
  returnCreditCents: number;
  replacementCents: number;
  differenceCents: number;
}

/**
 * @param paidCentsForLine what the customer paid for the whole returned line
 * @param soldQuantity the quantity on that line
 * @param replacementUnitCents the replacement's price, tax included
 */
export function quickSwapPlan(paidCentsForLine: number, soldQuantity: number, replacementUnitCents: number): QuickSwapPlan {
  if (!Number.isInteger(soldQuantity) || soldQuantity <= 0) {
    throw new Error('quickSwapPlan: sold quantity must be a positive whole number');
  }
  // One unit goes back, so one unit's share of what was paid is credited.
  const returnCreditCents = Math.round(paidCentsForLine / soldQuantity);
  return {
    returnCreditCents,
    replacementCents: replacementUnitCents,
    differenceCents: replacementUnitCents - returnCreditCents,
  };
}
