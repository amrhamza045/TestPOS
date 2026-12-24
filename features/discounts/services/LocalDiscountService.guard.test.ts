/**
 * Loyalty and store-credit redemptions must never be accepted as typed coupon
 * codes — that path could apply a discount without spending the balance.
 */
import { LocalDiscountService } from './LocalDiscountService';

describe('LocalDiscountService redemption-code guard', () => {
  it.each(['LOYALTY_5.00', 'CREDIT_12.50', 'loyalty_1.00', 'credit_3'])('rejects typed code %s', async code => {
    const service = new LocalDiscountService();
    const result = await service.validateDiscount(code, 10000);

    expect(result.valid).toBe(false);
    expect(result.discountAmount).toBe(0);
    expect(result.error).toMatch(/loyalty or store credit/i);
  });
});
