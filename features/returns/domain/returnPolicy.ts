/**
 * Return policy: how long after the sale a line may come back, and which lines can never
 * come back (final sale). Pure functions only; the service supplies the data.
 */

export const DEFAULT_RETURN_WINDOW_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export type PolicyBlock = 'final_sale' | 'window_expired';

export interface PolicyLine {
  orderItemId: string;
  productId: string;
}

export interface PolicyBlockedLine extends PolicyLine {
  blocks: PolicyBlock[];
}

/**
 * The configured window in days. Absent or invalid falls back to the default. 0 means no
 * time limit (returns are allowed at any age, final sale still applies).
 */
export function resolveReturnWindowDays(configured: number | undefined | null): number {
  if (configured === undefined || configured === null || !Number.isFinite(configured)) {
    return DEFAULT_RETURN_WINDOW_DAYS;
  }
  return Math.max(0, Math.floor(configured));
}

/** Whole days since the sale, from the time it was paid. */
export function daysSinceSale(paidAt: number, now: number): number {
  return Math.max(0, Math.floor((now - paidAt) / DAY_MS));
}

export function isWithinReturnWindow(paidAt: number | null, now: number, windowDays: number): boolean {
  if (windowDays === 0) return true;
  if (paidAt === null) return false;
  return daysSinceSale(paidAt, now) <= windowDays;
}

/**
 * Which of these lines the policy blocks. A line is blocked when its product is final sale,
 * or when the sale is older than the window. Lines not blocked are not returned.
 */
export function evaluateReturnPolicy(
  lines: PolicyLine[],
  options: { nonReturnableProductIds: ReadonlySet<string>; paidAt: number | null; now: number; windowDays: number }
): PolicyBlockedLine[] {
  const windowOk = isWithinReturnWindow(options.paidAt, options.now, options.windowDays);
  const blocked: PolicyBlockedLine[] = [];
  for (const line of lines) {
    const blocks: PolicyBlock[] = [];
    if (options.nonReturnableProductIds.has(line.productId)) blocks.push('final_sale');
    if (!windowOk) blocks.push('window_expired');
    if (blocks.length > 0) blocked.push({ ...line, blocks });
  }
  return blocked;
}

/** Human-readable summary of why lines are blocked, for error messages and audit. */
export function describePolicyBlocks(blocked: PolicyBlockedLine[]): string {
  const reasons = new Set<PolicyBlock>();
  for (const line of blocked) line.blocks.forEach(b => reasons.add(b));
  return [...reasons].sort().join(', ');
}
