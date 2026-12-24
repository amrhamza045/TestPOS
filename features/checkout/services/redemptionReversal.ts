/**
 * Puts back every balance a checkout debited but did not settle. Used when a
 * single tender line is removed and when the whole checkout is cancelled.
 * Each reversal is idempotent in the owning service, so retries are safe.
 */
import { redemptionRef, RedemptionRef } from '../domain/redemptionLines';
import { loyaltyService } from '../../customers/services/loyalty/LoyaltyService';
import { storeCreditService } from '../../customers/services/customer/StoreCreditService';
import { giftCardService } from '../../payments/services/GiftCardService';

export interface RedemptionReverser {
  reverse(ref: RedemptionRef): Promise<void>;
}

/** Routes each redemption to the service that owns its ledger. */
export const ledgerRedemptionReverser: RedemptionReverser = {
  async reverse(ref) {
    switch (ref.kind) {
      case 'loyalty':
        return loyaltyService.reverseRedemption(ref.id);
      case 'store_credit':
        return storeCreditService.reverseRedemption(ref.id);
      case 'gift_card':
        return giftCardService.reverse(ref.id);
    }
  },
};

export interface ReversalFailure {
  ref: RedemptionRef;
  error: unknown;
}

/**
 * Reverses each redemption among `lines`. A failure on one does not stop the
 * others; failures are returned so the caller can show them.
 */
export async function reverseRedemptionLines(
  lines: ReadonlyArray<{ method: string; note?: string | null }>,
  reverser: RedemptionReverser = ledgerRedemptionReverser
): Promise<ReversalFailure[]> {
  const failures: ReversalFailure[] = [];
  for (const line of lines) {
    const ref = redemptionRef(line);
    if (!ref) continue;
    try {
      await reverser.reverse(ref);
    } catch (error) {
      failures.push({ ref, error });
    }
  }
  return failures;
}
