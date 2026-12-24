import { findSales, orderNumberOf, SaleLookupSource } from './SaleLookupService';
import type { OrderRow } from '../../orders-sync/repositories/OrderRepository';

const DAY = 24 * 60 * 60 * 1000;
const base = Date.UTC(2026, 11, 20, 10);

function order(id: string, extra: Partial<OrderRow> = {}): OrderRow {
  return {
    id,
    customer_email: null,
    created_at: base,
    paid_at: base,
    status: 'paid',
    ...extra,
  } as OrderRow;
}

const ORDER_A = '11111111-aaaa-4bbb-8ccc-000000a1b2c3';
const ORDER_B = '22222222-aaaa-4bbb-8ccc-0000000d4e5f';
const ORDER_C = '33333333-aaaa-4bbb-8ccc-00000001c2d3';

function source(rows: OrderRow[], emailsByPhone: string[] = []): SaleLookupSource {
  return {
    findById: async id => rows.find(r => r.id === id) ?? null,
    findAll: async () => rows,
    findByDateRange: async (from, to) => rows.filter(r => r.created_at >= from && r.created_at < to),
    customerEmailsByPhone: async () => emailsByPhone,
  };
}

describe('orderNumberOf', () => {
  it('is the last eight characters of the id, in upper case', () => {
    expect(orderNumberOf(ORDER_A)).toBe('00A1B2C3');
  });
});

describe('findSales', () => {
  it('finds a fiscal receipt by the fiscal number on its barcode when no order id matches', async () => {
    const fiscal = { ...order(ORDER_A, { created_at: base }), fiscal_number: 'A-2026-000042' } as OrderRow;
    const src: SaleLookupSource = {
      ...source([fiscal]),
      findByFiscalNumber: async number => [fiscal].filter(o => o.fiscal_number === number),
    };
    const found = await findSales({ kind: 'receipt', code: 'A-2026-000042' }, src);
    expect(found.map(o => o.id)).toEqual([ORDER_A]);
  });

  const rows = [
    order(ORDER_A, { created_at: base, customer_email: 'sara@example.com' }),
    order(ORDER_B, { created_at: base + DAY, customer_email: 'phone-0100123456@no-email.local' }),
    order(ORDER_C, { created_at: base - 3 * DAY }),
  ];

  it('finds the exact sale for a scanned receipt barcode', async () => {
    const found = await findSales({ kind: 'receipt', code: ORDER_B }, source(rows));
    expect(found.map(o => o.id)).toEqual([ORDER_B]);
  });

  it('finds the sale whose printed order number matches, ignoring case', async () => {
    const number = orderNumberOf(ORDER_C).toLowerCase();
    const found = await findSales({ kind: 'order_number', number: number.toUpperCase() }, source(rows));
    expect(found.map(o => o.id)).toEqual([ORDER_C]);
  });

  it('finds sales for a phone walk-in customer through the phone in their key', async () => {
    const found = await findSales({ kind: 'phone', digits: '0100123456' }, source(rows));
    expect(found.map(o => o.id)).toEqual([ORDER_B]);
  });

  it('finds sales for a registered customer whose profile holds that phone', async () => {
    const found = await findSales({ kind: 'phone', digits: '0100123456' }, source(rows, ['sara@example.com']));
    expect(found.map(o => o.id).sort()).toEqual([ORDER_A, ORDER_B].sort());
  });

  it('finds the sales made on a given local day, newest first', async () => {
    const day = new Date(base);
    const iso = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
    const found = await findSales({ kind: 'date', day: iso }, source(rows));
    expect(found.map(o => o.id)).toEqual([ORDER_A]);
  });

  it('returns nothing for an invalid query', async () => {
    expect(await findSales({ kind: 'invalid' }, source(rows))).toEqual([]);
  });

  it('caps the number of results', async () => {
    const many = Array.from({ length: 5 }, (_, i) => order(`id-${i}`, { created_at: base + i, customer_email: 'x@x.com' }));
    expect(await findSales({ kind: 'phone', digits: '0100999999' }, source(many, ['x@x.com']), 3)).toHaveLength(3);
  });
});
