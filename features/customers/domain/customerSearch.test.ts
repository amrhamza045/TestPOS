import { customerMatchesSearch, customerSearchRank, filterAndRankCustomers, normalizeCustomerSearchText } from './customerSearch';

const mona = { name: 'Mona Ali', email: 'mona@example.com', phone: '+20 100 777 8888' };
const phoneOnly = {
  name: 'Sara Phoneonly',
  email: 'phone-201009998888@no-email.local',
  phone: '201009998888',
};

describe('normalizeCustomerSearchText', () => {
  it('folds case, accents, Arabic diacritics, and extra whitespace', () => {
    expect(normalizeCustomerSearchText('  José   ÁLI ')).toBe('jose ali');
    expect(normalizeCustomerSearchText('مُنى')).toBe('منى');
  });
});

describe('customerMatchesSearch', () => {
  it('matches name tokens in any order and across name + email', () => {
    expect(customerMatchesSearch(mona, 'ali mona')).toBe(true);
    expect(customerMatchesSearch(mona, 'mona example')).toBe(true);
    expect(customerMatchesSearch(mona, 'mona other')).toBe(false);
  });

  it('matches formatted and partial phone numbers', () => {
    expect(customerMatchesSearch(mona, '+20 100 777 8888')).toBe(true);
    expect(customerMatchesSearch(mona, '0100 777')).toBe(true);
    expect(customerMatchesSearch(mona, '7778888')).toBe(true);
    expect(customerMatchesSearch(phoneOnly, '0100 999 8888')).toBe(true);
  });

  it('matches a mixed name + phone-fragment query, but not a stray digit', () => {
    expect(customerMatchesSearch(mona, 'mona 0100')).toBe(true);
    expect(customerMatchesSearch(mona, 'mona 2')).toBe(false);
    expect(customerMatchesSearch(mona, 'search 2')).toBe(false);
  });

  it('never matches a synthetic phone key as if it were searchable text', () => {
    expect(customerMatchesSearch(phoneOnly, 'no-email')).toBe(false);
    expect(customerMatchesSearch(phoneOnly, 'phone-201009998888')).toBe(false);
    // The real name and stored phone still match.
    expect(customerMatchesSearch(phoneOnly, 'sara')).toBe(true);
    expect(customerMatchesSearch(phoneOnly, '9998888')).toBe(true);
  });
});

describe('filterAndRankCustomers', () => {
  it('puts exact phone/email and name-prefix hits before weaker substring hits', () => {
    const substringOnly = { name: 'Ramona Rey', email: 'ramona@example.com', phone: '01005550000' };
    const ranked = filterAndRankCustomers([substringOnly, mona], 'mona');
    expect(ranked.map(c => c.email)).toEqual(['mona@example.com', 'ramona@example.com']);

    expect(customerSearchRank(mona, 'mona@example.com')).toBeLessThan(customerSearchRank(mona, 'mona'));
    expect(customerSearchRank(mona, '+20 100 777 8888')).toBeLessThan(customerSearchRank(mona, '7778888'));
  });

  it('ranks before applying the limit, so the best match is not crowded out alphabetically', () => {
    const filler = (n: number) => ({ name: `Aardvark ${n}`, email: `a${n}@example.com`, phone: `0100111000${n}` });
    const best = { name: 'Mona Zed', email: 'zed-mona@example.com', phone: '01007778888', totalOrders: 9 };
    const results = filterAndRankCustomers([filler(1), filler(2), filler(3), best], 'mona', 2);
    expect(results.some(c => c.email === 'zed-mona@example.com')).toBe(true);
  });

  it('preserves caller order when the query is empty', () => {
    const b = { name: 'B', email: 'b@example.com', phone: null };
    const a = { name: 'A', email: 'a@example.com', phone: null };
    expect(filterAndRankCustomers([b, a], '')).toEqual([b, a]);
  });
});
