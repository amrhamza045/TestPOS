import { GIFT_CARD_PRODUCT_PREFIX, giftCardBasketProduct, giftCardErrorKey, isGiftCardProductId, isGiftCardSaleLine } from './tenderLine';

describe('gift card basket rules', () => {
  it('gives each denomination its own product id so lines never merge', () => {
    const fifty = giftCardBasketProduct(50, 'Gift card');
    const hundred = giftCardBasketProduct(100, 'Gift card');

    expect(fifty.id).toBe(`${GIFT_CARD_PRODUCT_PREFIX}5000`);
    expect(hundred.id).not.toBe(fifty.id);
  });

  it('marks the line as a gift card sale and keeps it untaxed', () => {
    const product = giftCardBasketProduct(25, 'Gift card');

    expect(product.taxable).toBe(false);
    expect(isGiftCardSaleLine({ productId: product.id, properties: product.properties })).toBe(true);
    expect(isGiftCardSaleLine({ productId: 'shirt-1', properties: {} })).toBe(false);
  });

  it('recognises gift card product ids only by their prefix', () => {
    expect(isGiftCardProductId('gift-card:2500')).toBe(true);
    expect(isGiftCardProductId('gift-cardigan')).toBe(false);
  });

  it('maps every gift card error to a translation key', () => {
    expect(giftCardErrorKey('no_balance')).toBe('payment.giftCard.errors.noBalance');
    expect(giftCardErrorKey('not_found')).toBe('payment.giftCard.errors.notFound');
    expect(giftCardErrorKey('something-else')).toBe('payment.giftCard.errors.generic');
    expect(giftCardErrorKey(undefined)).toBe('payment.giftCard.errors.generic');
  });
});
