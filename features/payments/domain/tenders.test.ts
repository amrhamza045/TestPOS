import { TENDER_METHODS, enabledTenders, defaultTender, normalizeGiftCardCode, parseGiftCardAmount } from './tenders';

describe('enabledTenders', () => {
  it('offers every tender when the store has not configured the list', () => {
    expect(enabledTenders(undefined)).toEqual([...TENDER_METHODS]);
  });

  it('keeps only the tenders switched on, in their canonical order', () => {
    expect(enabledTenders(['gift_card', 'cash'])).toEqual(['cash', 'gift_card']);
  });

  it('an empty list means no tenders at all', () => {
    expect(enabledTenders([])).toEqual([]);
  });
});

describe('defaultTender', () => {
  it('preselects the configured default while it is switched on', () => {
    expect(defaultTender(['cash', 'card'], 'card')).toBe('card');
  });

  it('falls back to the first enabled primary tender when the default is switched off', () => {
    expect(defaultTender(['card', 'gift_card'], 'cash')).toBe('card');
  });

  it('falls back to cash when no primary tender is enabled', () => {
    expect(defaultTender(['gift_card', 'loyalty'])).toBe('cash');
  });
});

describe('normalizeGiftCardCode', () => {
  it('ignores case, spaces and dashes', () => {
    expect(normalizeGiftCardCode(' gc4k-99 a1 ')).toBe('GC4K99A1');
  });
});

describe('parseGiftCardAmount', () => {
  it('accepts whole and two-decimal amounts, with a comma or a point', () => {
    expect(parseGiftCardAmount('25')).toBe(25);
    expect(parseGiftCardAmount('25.5')).toBe(25.5);
    expect(parseGiftCardAmount('12,75')).toBe(12.75);
  });

  it('refuses zero, negatives, junk and more than two decimals', () => {
    expect(parseGiftCardAmount('0')).toBeNull();
    expect(parseGiftCardAmount('-5')).toBeNull();
    expect(parseGiftCardAmount('abc')).toBeNull();
    expect(parseGiftCardAmount('')).toBeNull();
    expect(parseGiftCardAmount('10.555')).toBeNull();
  });
});
