/**
 * Works out what the cashier typed or scanned when looking for a sale. A scanner reads the
 * receipt barcode, which carries the full order id. A typed order number is part or all of the
 * last eight characters shown on the receipt. A phone number is six or more digits.
 * Dates accept YYYY-MM-DD, YYYY/MM/DD, DD-MM-YYYY, or DD/MM/YYYY.
 */

export type SaleQuery =
  | { kind: 'receipt'; code: string }
  | { kind: 'order_number'; number: string }
  | { kind: 'phone'; digits: string }
  | { kind: 'date'; day: string }
  | { kind: 'invalid' };

const ORDER_NUMBER_LENGTH = 8;
const ISO_DATE_PATTERN = /^(\d{4})[-/](\d{2})[-/](\d{2})$/;
const DMY_DATE_PATTERN = /^(\d{2})[-/](\d{2})[-/](\d{4})$/;

function toValidIsoDate(year: number, month: number, day: number): string | null {
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() === year && check.getUTCMonth() === month - 1 && check.getUTCDate() === day) {
    return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  return null;
}

export function parseSaleQuery(raw: string): SaleQuery {
  const text = raw.trim();
  if (!text) return { kind: 'invalid' };

  const isoMatch = ISO_DATE_PATTERN.exec(text);
  if (isoMatch) {
    const day = toValidIsoDate(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
    return day ? { kind: 'date', day } : { kind: 'invalid' };
  }

  const dmyMatch = DMY_DATE_PATTERN.exec(text);
  if (dmyMatch) {
    const day = toValidIsoDate(Number(dmyMatch[3]), Number(dmyMatch[2]), Number(dmyMatch[1]));
    return day ? { kind: 'date', day } : { kind: 'invalid' };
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
