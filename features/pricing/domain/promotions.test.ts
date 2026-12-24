import { evaluatePromotions, Promotion, PromotionLineInput } from './promotions';

const NOW = Date.parse('2026-12-24T10:00:00Z');

function promo(over: Partial<Promotion> & Pick<Promotion, 'id' | 'kind' | 'scope'>): Promotion {
  return { name: over.id, stackable: true, allowManualDiscount: true, priority: 10, active: true, ...over } as Promotion;
}

function line(over: Partial<PromotionLineInput> & Pick<PromotionLineInput, 'id' | 'priceCents' | 'quantity'>): PromotionLineInput {
  return { productId: over.id, ...over } as PromotionLineInput;
}

const cents = (byLine: Map<string, { cents: number }[]>, id: string) => (byLine.get(id) ?? []).reduce((s, p) => s + p.cents, 0);

describe('season sale', () => {
  it('takes the percentage off every matching unit, by category', () => {
    const lines = [
      line({ id: 'shirt', category: 'Shirts', priceCents: 2000, quantity: 2 }),
      line({ id: 'trousers', category: 'Trousers', priceCents: 5000, quantity: 1 }),
    ];
    const r = evaluatePromotions(lines, [promo({ id: 'ss', kind: 'season_sale', percentOff: 30, scope: { category: 'Shirts' } })], NOW);
    expect(cents(r.byLine, 'shirt')).toBe(1200); // 2 × 600
    expect(cents(r.byLine, 'trousers')).toBe(0);
  });

  it('matches by season and brand together', () => {
    const lines = [
      line({ id: 'a', season: 'SS27', brand: 'Acme', priceCents: 1000, quantity: 1 }),
      line({ id: 'b', season: 'SS27', brand: 'Other', priceCents: 1000, quantity: 1 }),
    ];
    const r = evaluatePromotions(
      lines,
      [promo({ id: 'p', kind: 'season_sale', percentOff: 50, scope: { season: 'SS27', brand: 'Acme' } })],
      NOW
    );
    expect(cents(r.byLine, 'a')).toBe(500);
    expect(cents(r.byLine, 'b')).toBe(0);
  });
});

describe('second piece', () => {
  it('discounts every second unit, pairing the dearest first', () => {
    const lines = [line({ id: 't', priceCents: 1000, quantity: 4 })];
    const r = evaluatePromotions(lines, [promo({ id: 'sp', kind: 'second_piece', percentOff: 50, scope: {} })], NOW);
    expect(cents(r.byLine, 't')).toBe(1000); // units 2 and 4 at 500 each
  });

  it('leaves an unpaired last unit at full price', () => {
    const r = evaluatePromotions(
      [line({ id: 't', priceCents: 1000, quantity: 3 })],
      [promo({ id: 'sp', kind: 'second_piece', percentOff: 50, scope: {} })],
      NOW
    );
    expect(cents(r.byLine, 't')).toBe(500);
  });
});

describe('buy X get Y', () => {
  it('buy 2 get 1 free: the cheapest of each full group of three is free', () => {
    const lines = [line({ id: 'a', priceCents: 3000, quantity: 3 }), line({ id: 'b', priceCents: 1000, quantity: 1 })];
    const r = evaluatePromotions(lines, [promo({ id: 'bx', kind: 'buy_x_get_y', buyQty: 2, getQty: 1, scope: {} })], NOW);
    // Sorted dearest first: 3000, 3000, 3000, 1000. One full group (3 units): the third (3000) is free.
    expect(cents(r.byLine, 'a')).toBe(3000);
    expect(cents(r.byLine, 'b')).toBe(0);
  });

  it('gives nothing for an incomplete group', () => {
    const r = evaluatePromotions(
      [line({ id: 'a', priceCents: 3000, quantity: 2 })],
      [promo({ id: 'bx', kind: 'buy_x_get_y', buyQty: 2, getQty: 1, scope: {} })],
      NOW
    );
    expect(cents(r.byLine, 'a')).toBe(0);
  });
});

describe('bundle', () => {
  it('one top plus one trouser for a fixed price: the saving is spread over the chosen units', () => {
    const lines = [
      line({ id: 'top', category: 'Tops', priceCents: 3000, quantity: 1 }),
      line({ id: 'pants', category: 'Trousers', priceCents: 5000, quantity: 1 }),
    ];
    const r = evaluatePromotions(
      lines,
      [
        promo({
          id: 'b',
          kind: 'bundle',
          bundleScopes: [{ category: 'Tops' }, { category: 'Trousers' }],
          bundlePriceCents: 6000,
          scope: {},
        }),
      ],
      NOW
    );
    // List 8000, bundle 6000: 2000 saved, split 3000:5000 → 750 and 1250.
    expect(cents(r.byLine, 'top') + cents(r.byLine, 'pants')).toBe(2000);
    expect(cents(r.byLine, 'top')).toBe(750);
    expect(cents(r.byLine, 'pants')).toBe(1250);
  });

  it('does nothing when the bundle price is not a saving', () => {
    const lines = [
      line({ id: 'top', category: 'Tops', priceCents: 3000, quantity: 1 }),
      line({ id: 'pants', category: 'Trousers', priceCents: 5000, quantity: 1 }),
    ];
    const r = evaluatePromotions(
      lines,
      [
        promo({
          id: 'b',
          kind: 'bundle',
          bundleScopes: [{ category: 'Tops' }, { category: 'Trousers' }],
          bundlePriceCents: 9000,
          scope: {},
        }),
      ],
      NOW
    );
    expect(cents(r.byLine, 'top') + cents(r.byLine, 'pants')).toBe(0);
  });

  it('does not form a bundle when a slot has no unit', () => {
    const lines = [line({ id: 'top', category: 'Tops', priceCents: 3000, quantity: 1 })];
    const r = evaluatePromotions(
      lines,
      [
        promo({
          id: 'b',
          kind: 'bundle',
          bundleScopes: [{ category: 'Tops' }, { category: 'Trousers' }],
          bundlePriceCents: 1000,
          scope: {},
        }),
      ],
      NOW
    );
    expect(cents(r.byLine, 'top')).toBe(0);
  });
});

describe('stacking rules', () => {
  it('a unit is never discounted twice', () => {
    const lines = [line({ id: 'a', category: 'Shirts', priceCents: 1000, quantity: 1 })];
    const r = evaluatePromotions(
      lines,
      [
        promo({ id: 'first', kind: 'season_sale', percentOff: 20, priority: 1, scope: {} }),
        promo({ id: 'second', kind: 'season_sale', percentOff: 20, priority: 2, scope: {} }),
      ],
      NOW
    );
    expect(cents(r.byLine, 'a')).toBe(200);
    expect(r.byLine.get('a')!.map(p => p.promotionId)).toEqual(['first']);
  });

  it('a non-stackable promotion takes the line, so a later promotion cannot touch it', () => {
    const lines = [line({ id: 'a', category: 'Shirts', priceCents: 1000, quantity: 2 })];
    const r = evaluatePromotions(
      lines,
      [
        promo({ id: 'exclusive', kind: 'season_sale', percentOff: 10, stackable: false, priority: 1, scope: {} }),
        promo({ id: 'later', kind: 'season_sale', percentOff: 50, priority: 2, scope: {} }),
      ],
      NOW
    );
    expect(cents(r.byLine, 'a')).toBe(200);
  });

  it('stackable promotions share a line but never the same unit', () => {
    const lines = [line({ id: 'a', priceCents: 1000, quantity: 2 })];
    const r = evaluatePromotions(
      lines,
      [
        promo({ id: 'sp', kind: 'second_piece', percentOff: 50, priority: 1, scope: {} }),
        promo({ id: 'ss', kind: 'season_sale', percentOff: 10, priority: 2, scope: {} }),
      ],
      NOW
    );
    // Second piece takes unit 2 (500). Season sale then takes unit 1 (100).
    expect(cents(r.byLine, 'a')).toBe(600);
  });

  it('a promotion that forbids manual discounts is reported for its lines', () => {
    const lines = [line({ id: 'a', priceCents: 1000, quantity: 1 }), line({ id: 'b', priceCents: 1000, quantity: 1, category: 'Other' })];
    const r = evaluatePromotions(
      lines,
      [
        promo({
          id: 'sale',
          kind: 'season_sale',
          percentOff: 10,
          allowManualDiscount: false,
          scope: { category: undefined, productIds: ['a'] },
        }),
      ],
      NOW
    );
    expect(r.manualAllowed.get('a')).toBe(false);
    expect(r.manualAllowed.get('b')).toBe(true);
  });

  it('ignores inactive and out-of-date promotions', () => {
    const lines = [line({ id: 'a', priceCents: 1000, quantity: 1 })];
    const r = evaluatePromotions(
      lines,
      [
        promo({ id: 'off', kind: 'season_sale', percentOff: 50, active: false, scope: {} }),
        promo({ id: 'early', kind: 'season_sale', percentOff: 50, startsAt: NOW + 1000, scope: {} }),
        promo({ id: 'expired', kind: 'season_sale', percentOff: 50, endsAt: NOW - 1, scope: {} }),
      ],
      NOW
    );
    expect(cents(r.byLine, 'a')).toBe(0);
  });
});
