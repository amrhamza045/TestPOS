/**
 * Tax-inclusive totals for exchange lines. Basket prices are tax-exclusive, and the order that
 * settles the exchange charges tax on top, so the difference must include that tax as well.
 * Otherwise the customer is credited tax they never paid on the returned item.
 */
import { toCents } from '../../../shared/utils/money';

export interface ExchangeLineTaxInput {
  price: number;
  quantity: number;
  taxable?: boolean;
  taxRate?: number;
}

export function exchangeLineGrossCents(line: ExchangeLineTaxInput): number {
  const netCents = toCents(line.price) * line.quantity;
  const taxCents = line.taxable && line.taxRate ? Math.round(netCents * line.taxRate) : 0;
  return netCents + taxCents;
}
