/**
 * Gift-card rules that sit between the basket and checkout. Pure: no storage, no UI.
 */
import type { PaymentLine } from '../../orders-sync/services/order/order';
import type { GiftCardErrorCode } from '../../payments/services/GiftCardService';

/**
 * A tender the cashier is adding. A gift card also carries the code typed at the
 * till: the code is used to redeem the card and is never written to the order.
 */
export type TenderLineInput = Omit<PaymentLine, 'id' | 'processedAt'> & { giftCardCode?: string };

/** Basket lines for gift cards sold at the till use this product-id prefix. */
export const GIFT_CARD_PRODUCT_PREFIX = 'gift-card:';

/** Marks a basket line as "sell a gift card" (as opposed to a physical product). */
export const GIFT_CARD_PROPERTY = { key: 'giftCard', value: 'issue' } as const;

export function isGiftCardProductId(productId: string): boolean {
  return productId.startsWith(GIFT_CARD_PRODUCT_PREFIX);
}

/**
 * The basket product for selling a gift card of `amount`. The amount is part of the
 * id, so cards of different values never merge into one basket line. Gift cards are
 * not taxable and do not touch stock.
 */
export function giftCardBasketProduct(amount: number, name: string) {
  return {
    id: `${GIFT_CARD_PRODUCT_PREFIX}${Math.round(amount * 100)}`,
    name,
    price: amount,
    taxable: false,
    properties: { [GIFT_CARD_PROPERTY.key]: GIFT_CARD_PROPERTY.value },
  };
}

export function isGiftCardSaleLine(line: { productId: string; properties?: Record<string, string> }): boolean {
  return isGiftCardProductId(line.productId) && line.properties?.[GIFT_CARD_PROPERTY.key] === GIFT_CARD_PROPERTY.value;
}

/** Translation key for a gift-card error. Unknown errors fall back to a generic message. */
export function giftCardErrorKey(code: GiftCardErrorCode | string | undefined): string {
  switch (code) {
    case 'invalid_amount':
      return 'payment.giftCard.errors.invalidAmount';
    case 'not_found':
      return 'payment.giftCard.errors.notFound';
    case 'no_balance':
      return 'payment.giftCard.errors.noBalance';
    case 'already_reversed':
      return 'payment.giftCard.errors.alreadyReversed';
    case 'not_redeemable':
      return 'payment.giftCard.errors.notRedeemable';
    default:
      return 'payment.giftCard.errors.generic';
  }
}
