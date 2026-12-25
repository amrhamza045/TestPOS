/**
 * Finds sales for returns and exchanges, by receipt barcode, order number, phone or date.
 * The data comes through an injected source, so the matching rules are tested without a
 * database. The SQLite source below is what the till uses.
 */
import type { OrderRow } from '../../orders-sync/repositories/OrderRepository';
import { phoneCustomerKey } from '../../customers/domain/purchaseInsights';
import { phonesMatch } from '../domain/phoneMatch';
import type { SaleQuery } from '../domain/saleQuery';
import { db } from '../../../shared/utils/db';

export interface SaleLookupSource {
  findById(orderId: string): Promise<OrderRow | null>;
  findAll(): Promise<OrderRow[]>;
  findByDateRange(fromTimestamp: number, toTimestamp: number): Promise<OrderRow[]>;
  /** Emails of local customers whose stored phone number matches these digits. */
  customerEmailsByPhone(digits: string): Promise<string[]>;
  /** Orders carrying this fiscal invoice number. Fiscal receipts print this, not the order id. */
  findByFiscalNumber?(fiscalNumber: string): Promise<OrderRow[]>;
}

export const SALE_LOOKUP_LIMIT = 50;

/** Order number as printed on the receipt: the last eight characters of the id. */
export function orderNumberOf(orderId: string): string {
  return orderId.slice(-8).toUpperCase();
}

export async function findSales(query: SaleQuery, source: SaleLookupSource, limit = SALE_LOOKUP_LIMIT): Promise<OrderRow[]> {
  let found: OrderRow[] = [];

  switch (query.kind) {
    case 'receipt': {
      const row = await source.findById(query.code);
      if (row) {
        found = [row];
        break;
      }
      // A fiscal receipt's barcode carries its fiscal number, which is not the order id
      found = source.findByFiscalNumber ? await source.findByFiscalNumber(query.code) : [];
      break;
    }
    case 'order_number': {
      found = (await source.findAll()).filter(o => orderNumberOf(o.id).includes(query.number));
      break;
    }
    case 'phone': {
      const emails = new Set((await source.customerEmailsByPhone(query.digits)).map(e => e.toLowerCase()));
      emails.add(phoneCustomerKey(query.digits).toLowerCase());
      found = (await source.findAll()).filter(o => {
        if (o.customer_email && emails.has(o.customer_email.toLowerCase())) return true;
        // Walk-in phone customers keep the digits in their generated key
        return !!o.customer_email && phonesMatch(o.customer_email.replace(/@.*$/, ''), query.digits);
      });
      break;
    }
    case 'date': {
      const [y, m, d] = query.day.split('-').map(Number);
      const from = new Date(y, m - 1, d).getTime();
      const to = new Date(y, m - 1, d + 1).getTime();
      found = await source.findByDateRange(from, to);
      break;
    }
    case 'invalid':
      found = [];
      break;
  }

  return found.sort((a, b) => b.created_at - a.created_at).slice(0, limit);
}

/** SQLite source over the local orders and customers. */
export function sqliteSaleLookupSource(orders: {
  findById(orderId: string): Promise<OrderRow | null>;
  findAll(): Promise<OrderRow[]>;
  findByDateRange(fromTimestamp: number, toTimestamp: number): Promise<OrderRow[]>;
}): SaleLookupSource {
  return {
    ...orders,
    async findByFiscalNumber(fiscalNumber: string) {
      return db.getAllAsync<OrderRow>(`SELECT * FROM orders WHERE fiscal_number = ? LIMIT ?`, [fiscalNumber, SALE_LOOKUP_LIMIT]);
    },
    async customerEmailsByPhone(digits: string) {
      const rows = await db.getAllAsync<{ email: string; phone: string | null }>(
        `SELECT email, phone FROM local_customers WHERE phone IS NOT NULL AND phone <> ''`
      );
      return rows.filter(r => phonesMatch(r.phone ?? '', digits)).map(r => r.email);
    },
  };
}
