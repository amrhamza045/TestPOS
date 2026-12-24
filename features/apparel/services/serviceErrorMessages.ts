/**
 * Maps the English messages thrown by apparel and basket services to i18n keys,
 * so cashiers see their own language. Unknown messages fall back to the thrown text.
 */

export const SERVICE_ERROR_KEYS: Record<string, string> = {
  'Cart line not found': 'apparel.errors.lineNotFound',
  'An alteration needs a note describing the work': 'apparel.errors.alterationNote',
  'The alteration fee cannot be negative': 'apparel.errors.alterationFee',
  'An alteration must be linked to an order': 'apparel.errors.alterationOrder',
  'Alteration not found': 'apparel.errors.alterationNotFound',
  'A held sale needs a name': 'apparel.errors.holdName',
  'Nothing to hold — the basket is empty': 'apparel.errors.holdEmpty',
  'Held lines must have a positive quantity': 'apparel.errors.holdQuantity',
  'Held sale not found': 'apparel.errors.heldNotFound',
  'A layaway needs at least one item': 'apparel.errors.layawayItems',
  'A deposit greater than zero is required': 'apparel.errors.layawayDeposit',
  'The deposit cannot be more than the total': 'apparel.errors.layawayDepositTooHigh',
  'The due date must be in the future': 'apparel.errors.dueDate',
  'Layaway not found': 'apparel.errors.layawayNotFound',
  'Payment must be greater than zero': 'apparel.errors.paymentZero',
  'Payment is more than the balance due': 'apparel.errors.paymentTooHigh',
  'Layaway still has a balance due': 'apparel.errors.layawayBalance',
  'A salesperson needs a name': 'apparel.errors.salespersonName',
  'A salesperson with this name already exists': 'apparel.errors.salespersonDuplicate',
  'Salesperson not found': 'apparel.errors.salespersonNotFound',
  'Salesperson is not active': 'apparel.errors.salespersonInactive',
  'The current sale has items. Hold or clear it before resuming.': 'apparel.errors.basketNotEmpty',
  'The held sale has no items': 'apparel.errors.heldEmpty',
  'Nothing to redeem for this basket': 'apparel.errors.nothingToRedeem',
};

/** Returns the translated message for a known service error, or the original text. */
export function translateServiceError(err: unknown, t: (key: string) => string): string | null {
  if (!(err instanceof Error)) return null;
  const key = SERVICE_ERROR_KEYS[err.message];
  return key ? t(key) : err.message;
}
