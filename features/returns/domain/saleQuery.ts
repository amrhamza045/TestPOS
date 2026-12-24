/**
 * Works out what the cashier typed or scanned when looking for a sale. A scanner reads the
 * receipt barcode, which carries the full order id. A typed order number is the last eight
 * characters shown on the receipt. A phone number is six or more digits. A date is YYYY-MM-DD.
 */

export type SaleQuery =
  | { kind: 'receipt'; code: string }
  | { kind: 'order_number'; number: string }
  | { kind: 'phone'; digits: string }
  | { kind: 'date'; day: string }
  | { kind: 'invalid' };

const ORDER_NUMBER_LENGTH = 8;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function parseSaleQuery(raw: string): SaleQuery {
  const text = raw.trim();
  if (!text) return { kind: 'invalid' };

  if (DATE_PATTERN.test(text)) {
    const [y, m, d] = text.split('-').map(Number);
    const check = new Date(Date.UTC(y, m - 1, d));
    if (check.getUTCFullYear() === y && check.getUTCMonth() === m - 1 && check.getUTCDate() === d) {
      return { kind: 'date', day: text };
    }
    return { kind: 'invalid' };
  }

  // A receipt barcode is the full order id: a UUID, or a long code that mixes letters and digits.
  // A long run of digits alone is a phone number, so it is not taken as a receipt code.
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(text);
  if (isUuid || (text.length > ORDER_NUMBER_LENGTH && /^[A-Za-z0-9-]+$/.test(text) && /[A-Za-z]/.test(text) && /\d/.test(text))) {
    return { kind: 'receipt', code: text };
  }

  const digits = text.replace(/\D/g, '');
  const onlyPhoneChars = /^[+\d\s()-]+$/.test(text);
  if (onlyPhoneChars && digits.length >= 6) {
    return { kind: 'phone', digits };
  }

  if (/^[A-Za-z0-9]{1,8}$/.test(text)) {
    return { kind: 'order_number', number: text.toUpperCase() };
  }

  return { kind: 'invalid' };
}
