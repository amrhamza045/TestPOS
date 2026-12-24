/**
 * Two-tap swap: the cashier taps "Swap" on a sold line, then taps the size/colour cell.
 * The sold unit goes back and the replacement is taken, both in one exchange session.
 */
import { quickSwapPlan } from './quickSwap';
import { toCents, toDollars } from '../../../shared/utils/money';
import type { ReturnLineInput } from '../services/exchange/ExchangeService';

export interface SwapSourceLine {
  orderItemId: string;
  productId: string;
  variantId: string | null;
  name: string;
  price: number;
  /** What the customer paid for returnableQuantity units of this line */
  refundableAmount: number;
  returnableQuantity: number;
}

/** The returned unit for a swap. Its credit is one unit's share of what was actually paid. */
export function buildSwapReturnLine(source: SwapSourceLine): ReturnLineInput {
  if (source.returnableQuantity <= 0) {
    throw new Error('buildSwapReturnLine: nothing left to return on this line');
  }
  const plan = quickSwapPlan(toCents(source.refundableAmount), source.returnableQuantity, 0);
  return {
    orderItemId: source.orderItemId,
    productId: source.productId,
    variantId: source.variantId ?? undefined,
    productName: source.name,
    quantity: 1,
    price: source.price,
    refundAmount: toDollars(plan.returnCreditCents),
  };
}
