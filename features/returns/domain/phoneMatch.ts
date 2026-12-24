/**
 * Two phone numbers refer to the same person when their last nine digits agree. That copes
 * with a leading country code on one side only ("+20 100 123 4567" vs "0100 123 4567").
 * Numbers shorter than six digits are never matched, so a stray digit cannot match everyone.
 */
export function phonesMatch(a: string, b: string): boolean {
  const da = a.replace(/\D/g, '');
  const db = b.replace(/\D/g, '');
  if (da.length < 6 || db.length < 6) return false;
  const n = Math.min(9, da.length, db.length);
  return da.slice(-n) === db.slice(-n);
}
