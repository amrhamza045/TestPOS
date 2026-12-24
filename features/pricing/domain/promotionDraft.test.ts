import { emptyPromotionDraft, promotionToDraft, toPromotionInput, PromotionDraftError, PromotionDraft } from './promotionDraft';
import type { Promotion } from './promotions';

const draft = (over: Partial<PromotionDraft> = {}): PromotionDraft => ({ ...emptyPromotionDraft(), name: 'SS27 sale', ...over });

const keyOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (err) {
    if (err instanceof PromotionDraftError) return err.message;
    throw err;
  }
  return null;
};

describe('toPromotionInput', () => {
  it('builds a season sale from a category, percentage and dates', () => {
    const input = toPromotionInput(
      draft({ percentOff: '30', scope: { category: ' Shirts ', brand: '', season: 'SS27' }, startsOn: '2027-03-01', endsOn: '2027-03-31' })
    );

    expect(input).toMatchObject({
      name: 'SS27 sale',
      kind: 'season_sale',
      scope: { category: 'Shirts', season: 'SS27' },
      percentOff: 30,
      priority: 100,
      stackable: true,
      active: true,
    });
    expect(input.scope).not.toHaveProperty('brand');
    expect(input.startsAt).toBe(new Date('2027-03-01T00:00:00.000').getTime());
    // End dates are inclusive: the last millisecond of the day.
    expect(input.endsAt).toBe(new Date('2027-03-31T23:59:59.999').getTime());
  });

  it('a second piece needs a percentage and a scope', () => {
    expect(
      keyOf(() => toPromotionInput(draft({ kind: 'second_piece', percentOff: '50', scope: { category: '', brand: '', season: '' } })))
    ).toBe('pricing.promotions.errors.scope');
    expect(
      keyOf(() => toPromotionInput(draft({ kind: 'second_piece', percentOff: '0', scope: { category: 'Tees', brand: '', season: '' } })))
    ).toBe('pricing.promotions.errors.percent');
    expect(
      toPromotionInput(draft({ kind: 'second_piece', percentOff: '50', scope: { category: 'Tees', brand: '', season: '' } }))
    ).toMatchObject({
      kind: 'second_piece',
      percentOff: 50,
    });
  });

  it('buy X get Y needs whole numbers of at least one', () => {
    expect(keyOf(() => toPromotionInput(draft({ kind: 'buy_x_get_y', buyQty: '2.5', getQty: '1' })))).toBe(
      'pricing.promotions.errors.buyGet'
    );
    expect(toPromotionInput(draft({ kind: 'buy_x_get_y', buyQty: '3', getQty: '1' }))).toMatchObject({ buyQty: 3, getQty: 1 });
  });

  it('a bundle needs two scoped slots and a price in cents', () => {
    const slots = [
      { category: 'Shirts', brand: '', season: '' },
      { category: 'Trousers', brand: '', season: '' },
    ];
    expect(
      keyOf(() =>
        toPromotionInput(draft({ kind: 'bundle', bundle: [slots[0], { category: '', brand: '', season: '' }], bundlePrice: '40' }))
      )
    ).toBe('pricing.promotions.errors.bundleSlots');
    expect(keyOf(() => toPromotionInput(draft({ kind: 'bundle', bundle: [slots[0], slots[1]], bundlePrice: '0' })))).toBe(
      'pricing.promotions.errors.bundlePrice'
    );
    expect(toPromotionInput(draft({ kind: 'bundle', bundle: [slots[0], slots[1]], bundlePrice: '39.90' }))).toMatchObject({
      kind: 'bundle',
      bundleScopes: [{ category: 'Shirts' }, { category: 'Trousers' }],
      bundlePriceCents: 3990,
    });
  });

  it('rejects a blank name, a bad priority and an end before the start', () => {
    expect(keyOf(() => toPromotionInput(draft({ name: '  ' })))).toBe('pricing.promotions.errors.name');
    expect(keyOf(() => toPromotionInput(draft({ priority: 'high' })))).toBe('pricing.promotions.errors.priority');
    expect(
      keyOf(() =>
        toPromotionInput(
          draft({ percentOff: '10', scope: { category: 'Tees', brand: '', season: '' }, startsOn: '2027-04-02', endsOn: '2027-04-01' })
        )
      )
    ).toBe('pricing.promotions.errors.dates');
  });

  it('rejects a malformed date', () => {
    expect(
      keyOf(() => toPromotionInput(draft({ percentOff: '10', scope: { category: 'Tees', brand: '', season: '' }, startsOn: '1 March' })))
    ).toBe('pricing.promotions.errors.date');
  });
});

describe('promotionToDraft', () => {
  it('round-trips a saved promotion back to the same input', () => {
    const saved: Promotion = {
      id: 'p1',
      name: 'Bundle',
      kind: 'bundle',
      scope: {},
      bundleScopes: [{ category: 'Shirts' }, { category: 'Trousers' }],
      bundlePriceCents: 3990,
      stackable: false,
      allowManualDiscount: false,
      priority: 10,
      active: false,
    };
    const { id: _id, ...expected } = saved;

    expect(toPromotionInput(promotionToDraft(saved))).toEqual({ ...expected, startsAt: undefined, endsAt: undefined });
  });
});
