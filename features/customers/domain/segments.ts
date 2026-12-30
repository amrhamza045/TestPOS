/**
 * Customer segments: the small agreed set used by the profile editor and
 * the Customers list filter. Stored values are the canonical labels below;
 * anything else is a legacy/custom "Other" free-text value, preserved as-is.
 */

export const CUSTOMER_SEGMENTS = ['VIP', 'Regular', 'New', 'Wholesale'] as const;

export type CustomerSegment = (typeof CUSTOMER_SEGMENTS)[number];

/** Filter sentinel for "any segment outside the agreed set" (Other). */
export const OTHER_SEGMENT_FILTER = '__other__';

export function isCustomerSegment(value: string | null | undefined): value is CustomerSegment {
  return !!value && (CUSTOMER_SEGMENTS as readonly string[]).includes(value);
}

/**
 * Canonicalize a segment coming from the editor: trim, map case-insensitive
 * matches to the agreed label's casing, keep custom (Other) text as typed,
 * and treat empty as no segment.
 */
export function normalizeSegment(value: string | null | undefined): string | null {
  const trimmed = value?.trim() || null;
  if (!trimmed) return null;
  return CUSTOMER_SEGMENTS.find(s => s.toLowerCase() === trimmed.toLowerCase()) ?? trimmed;
}

export type CustomerTranslateFn = (key: string, options?: unknown) => string;

/**
 * Display label for a stored segment. Agreed segment values stay canonical in
 * storage (VIP, Regular, …) but are shown through translations; custom
 * "Other" free text is displayed exactly as entered.
 */
export function customerSegmentLabel(t: CustomerTranslateFn, segment: string): string {
  return isCustomerSegment(segment) ? t(`customers.segments.${segment.toLowerCase()}`) : segment;
}
