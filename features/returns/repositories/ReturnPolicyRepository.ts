/**
 * Final-sale flags per product. A product flagged non-returnable can never be returned or
 * exchanged, unless a manager overrides the policy at the till.
 */
import { db } from '../../../shared/utils/db';

export interface ReturnPolicyRepository {
  /** The subset of these product ids that are flagged final sale. */
  nonReturnableProductIds(productIds: string[]): Promise<Set<string>>;
  setNonReturnable(productId: string, nonReturnable: boolean): Promise<void>;
}

export const returnPolicyRepository: ReturnPolicyRepository = {
  async nonReturnableProductIds(productIds: string[]): Promise<Set<string>> {
    const ids = [...new Set(productIds)];
    if (ids.length === 0) return new Set();
    const marks = ids.map(() => '?').join(',');
    const rows = await db.getAllAsync<{ product_id: string }>(
      `SELECT product_id FROM return_policies WHERE non_returnable = 1 AND product_id IN (${marks})`,
      ids
    );
    return new Set(rows.map(r => r.product_id));
  },

  async setNonReturnable(productId: string, nonReturnable: boolean): Promise<void> {
    await db.runAsync(
      `INSERT INTO return_policies (product_id, non_returnable, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(product_id) DO UPDATE SET non_returnable = excluded.non_returnable, updated_at = excluded.updated_at`,
      [productId, nonReturnable ? 1 : 0, Date.now()]
    );
  },
};
