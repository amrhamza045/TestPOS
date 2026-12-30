import { isPhoneCustomerKey, phonesMatch } from './purchaseInsights';

/** The fields customer lookup searches across, shared by the checkout lookup and the Customers list. */
export interface CustomerSearchFields {
  name?: string | null;
  email: string;
  phone?: string | null;
  totalOrders?: number;
  updatedAt?: number;
}

/**
 * Normalizes text for customer search: case-folded, accent- and
 * Arabic-diacritic-insensitive, whitespace-collapsed. Cashiers type names
 * quickly and inconsistently ("jose", "José", double spaces) and still
 * expect a hit.
 */
export function normalizeCustomerSearchText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u0640\u064b-\u065f\u0670]/g, '')
    .trim()
    .replace(/\s+/g, ' ');
}

const phoneDigitsOf = (phone?: string | null): string => (phone ?? '').replace(/\D/g, '');

/** A query with only digits and phone punctuation is a phone search, never a name search. */
function isPhoneLikeQuery(raw: string): boolean {
  const digits = raw.replace(/\D/g, '').length;
  return digits >= 3 && raw.replace(/[\d\s().+-]/g, '').length === 0;
}

function isPhoneLikeToken(token: string): boolean {
  return token.replace(/\D/g, '').length >= 3 && token.replace(/[\d().+-]/g, '').length === 0;
}

/** A name a phone-only customer really has; a legacy row may store the synthetic key as its name. */
function searchableName(customer: CustomerSearchFields): string {
  if (isPhoneCustomerKey(customer.email) && customer.name === customer.email) return '';
  return normalizeCustomerSearchText(customer.name ?? '');
}

/** Synthetic phone keys are plumbing, not an email address — they are never searched as one (C3). */
function searchableEmail(customer: CustomerSearchFields): string {
  return isPhoneCustomerKey(customer.email) ? '' : normalizeCustomerSearchText(customer.email);
}

/**
 * Whether a customer matches a lookup query.
 *
 * - Phone-like queries ("+20 100 …", "0100 999") match on the stored phone
 *   digits (substring, or the phonesMatch last-nine rule) in any format.
 * - Other queries match token-by-token against name and email, so word
 *   order does not matter ("Ali Mona" finds "Mona Ali", "mona example"
 *   finds mona@example.com). Digit tokens inside a mixed query ("Mona
 *   0100") match the phone, but a stray digit in a name ("Mona 2") never
 *   matches every phone containing it.
 */
export function customerMatchesSearch(customer: CustomerSearchFields, query: string): boolean {
  const rawQuery = query.trim();
  if (!rawQuery) return true;

  const phone = customer.phone ?? '';
  const phoneDigits = phoneDigitsOf(phone);

  if (isPhoneLikeQuery(rawQuery)) {
    const qDigits = rawQuery.replace(/\D/g, '');
    return phoneDigits.includes(qDigits) || phonesMatch(phone, rawQuery);
  }

  const name = searchableName(customer);
  const email = searchableEmail(customer);
  const tokens = normalizeCustomerSearchText(rawQuery).split(' ').filter(Boolean);

  return tokens.every(token => {
    if (name.includes(token) || email.includes(token)) return true;
    if (phoneDigits && isPhoneLikeToken(token)) {
      const tokenDigits = token.replace(/\D/g, '');
      return phoneDigits.includes(tokenDigits) || phonesMatch(phone, token);
    }
    return false;
  });
}

/**
 * Relevance rank for a matching customer (lower is better): exact
 * email/phone first, then name/email prefixes, then substring and phone
 * fragment hits. Non-matches rank last.
 */
export function customerSearchRank(customer: CustomerSearchFields, query: string): number {
  const rawQuery = query.trim();
  if (!rawQuery) return 50;

  const q = normalizeCustomerSearchText(rawQuery);
  const qDigits = rawQuery.replace(/\D/g, '');
  const name = searchableName(customer);
  const email = searchableEmail(customer);
  const phone = customer.phone ?? '';
  const phoneDigits = phoneDigitsOf(phone);

  if (email && email === q) return 0;
  if (phoneDigits && phoneDigits === qDigits) return 1;
  if (phoneDigits && qDigits.length >= 6 && phonesMatch(phone, rawQuery)) return 2;
  if (phoneDigits && isPhoneLikeQuery(rawQuery) && phoneDigits.includes(qDigits)) return 3;
  if (name && name.startsWith(q)) return 4;
  if (email && email.startsWith(q)) return 5;

  const tokens = q.split(' ').filter(Boolean);
  const tokenStartsField = tokens.some(
    token => name.split(' ').some(word => word.startsWith(token)) || email.split(/[@._-]+/).some(part => part.startsWith(token))
  );
  if (tokenStartsField) return 6;
  if (name.includes(q)) return 7;
  if (email.includes(q)) return 8;
  if (phoneDigits && qDigits.length >= 3 && phoneDigits.includes(qDigits)) return 9;
  return customerMatchesSearch(customer, query) ? 10 : 100;
}

/**
 * Filters customers by a lookup query and orders them by relevance, then
 * most orders, then most recently updated. An empty query preserves the
 * caller's order (the Customers list is alphabetical with no search).
 */
export function filterAndRankCustomers<T extends CustomerSearchFields>(customers: T[], query: string, limit?: number): T[] {
  const matched = customers.filter(c => customerMatchesSearch(c, query));
  const ranked =
    query.trim().length === 0
      ? matched
      : matched
          .map(customer => ({ customer, rank: customerSearchRank(customer, query) }))
          .sort((a, b) => {
            if (a.rank !== b.rank) return a.rank - b.rank;
            const byOrders = (b.customer.totalOrders ?? 0) - (a.customer.totalOrders ?? 0);
            if (byOrders !== 0) return byOrders;
            const byUpdated = (b.customer.updatedAt ?? 0) - (a.customer.updatedAt ?? 0);
            if (byUpdated !== 0) return byUpdated;
            return (
              searchableName(a.customer).localeCompare(searchableName(b.customer)) ||
              searchableEmail(a.customer).localeCompare(searchableEmail(b.customer))
            );
          })
          .map(entry => entry.customer);
  return limit === undefined ? ranked : ranked.slice(0, limit);
}
