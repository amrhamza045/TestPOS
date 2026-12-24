/**
 * Apparel selling on real SQLite: holds, layaways, alterations, salespeople,
 * and the v20 migration. Money math is checked in cents.
 */
import { initializeSchema } from '../../../shared/utils/dbSchema';
import { openDb } from '../../../tests/helpers/nodeSqliteAdapter';

const mockDbState: { db: unknown } = { db: null };
jest.mock('../../../shared/utils/db', () => ({
  get db() {
    return mockDbState.db;
  },
}));

const { HeldSaleService } = require('./HeldSaleService') as typeof import('./HeldSaleService');
const { HeldSaleRepository } = require('../repositories/HeldSaleRepository') as typeof import('../repositories/HeldSaleRepository');
const { LayawayService } = require('./LayawayService') as typeof import('./LayawayService');
const { LayawayRepository } = require('../repositories/LayawayRepository') as typeof import('../repositories/LayawayRepository');
const { AlterationService } = require('./AlterationService') as typeof import('./AlterationService');
const { AlterationRepository } = require('../repositories/AlterationRepository') as typeof import('../repositories/AlterationRepository');
const { SalespersonService } = require('./SalespersonService') as typeof import('./SalespersonService');

const line = (productId: string, price: number, quantity = 1) => ({
  productId,
  name: productId,
  price,
  quantity,
});

describe('apparel services on SQLite', () => {
  let clock: number;
  const now = () => clock;

  beforeEach(async () => {
    mockDbState.db = openDb();
    await initializeSchema(mockDbState.db as never);
    clock = Date.parse('2026-12-01T10:00:00Z');
  });

  describe('schema v20', () => {
    it('creates the apparel tables and salesperson columns', async () => {
      const db = mockDbState.db as { getAllAsync: <T>(sql: string, p?: unknown[]) => Promise<T[]> };
      const tables = (await db.getAllAsync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")).map(t => t.name);
      for (const t of ['held_sales', 'layaways', 'layaway_payments', 'alteration_requests']) {
        expect(tables).toContain(t);
      }
      const orderCols = (await db.getAllAsync<{ name: string }>('PRAGMA table_info(orders)')).map(c => c.name);
      const itemCols = (await db.getAllAsync<{ name: string }>('PRAGMA table_info(order_items)')).map(c => c.name);
      expect(orderCols).toEqual(expect.arrayContaining(['salesperson_id', 'salesperson_name']));
      expect(itemCols).toEqual(expect.arrayContaining(['salesperson_id', 'salesperson_name']));
    });
  });

  describe('HeldSaleService', () => {
    it('holds a named sale and resumes it exactly once', async () => {
      const svc = new HeldSaleService(new HeldSaleRepository(), now);
      const held = await svc.hold({ name: '  Mrs Adel  ', items: [line('dress', 80), line('belt', 15, 2)], customerName: 'Adel' });

      expect(held.name).toBe('Mrs Adel');
      expect(held.items).toHaveLength(2);
      expect(await svc.list()).toHaveLength(1);

      const resumed = await svc.resume(held.id);
      expect(resumed.items[1]).toMatchObject({ productId: 'belt', quantity: 2 });
      await expect(svc.resume(held.id)).rejects.toThrow('resumed, not held');
      expect(await svc.list()).toHaveLength(0);
    });

    it('rejects an unnamed or empty hold', async () => {
      const svc = new HeldSaleService(new HeldSaleRepository(), now);
      await expect(svc.hold({ name: '   ', items: [line('a', 1)] })).rejects.toThrow('needs a name');
      await expect(svc.hold({ name: 'x', items: [] })).rejects.toThrow('empty');
    });

    it('cancels a held sale so it cannot be resumed', async () => {
      const svc = new HeldSaleService(new HeldSaleRepository(), now);
      const held = await svc.hold({ name: 'x', items: [line('a', 1)] });
      await svc.cancel(held.id);
      await expect(svc.resume(held.id)).rejects.toThrow('cancelled');
    });
  });

  describe('LayawayService', () => {
    it('takes a deposit, balances in cents, and completes only when paid in full', async () => {
      const svc = new LayawayService(new LayawayRepository(), now);
      const layaway = await svc.create({
        items: [line('coat', 99.99), line('scarf', 0.1, 3)],
        deposit: 50,
        depositMethod: 'cash',
        dueDate: new Date(clock + 7 * 86400000),
      });

      expect(layaway.total).toBe(100.29);
      expect(layaway.balanceDue).toBe(50.29);
      expect(layaway.payments).toHaveLength(1);

      await expect(svc.complete(layaway.id, async () => 'order-1')).rejects.toThrow('balance due');

      const afterSecond = await svc.addPayment(layaway.id, 50.29, 'card');
      expect(afterSecond.balanceDue).toBe(0);

      const done = await svc.complete(layaway.id, async () => 'order-1');
      expect(done.status).toBe('completed');
      expect(done.completedOrderId).toBe('order-1');
      await expect(svc.addPayment(layaway.id, 1, 'cash')).rejects.toThrow('completed');
    });

    it('refuses a payment larger than the balance', async () => {
      const svc = new LayawayService(new LayawayRepository(), now);
      const layaway = await svc.create({ items: [line('a', 20)], deposit: 5, depositMethod: 'cash' });
      await expect(svc.addPayment(layaway.id, 15.01, 'cash')).rejects.toThrow('more than the balance');
    });

    it('requires a deposit that is positive and not more than the total', async () => {
      const svc = new LayawayService(new LayawayRepository(), now);
      await expect(svc.create({ items: [line('a', 20)], deposit: 0, depositMethod: 'cash' })).rejects.toThrow('greater than zero');
      await expect(svc.create({ items: [line('a', 20)], deposit: 21, depositMethod: 'cash' })).rejects.toThrow('more than the total');
    });

    it('cancels with the amount paid returned for refund', async () => {
      const svc = new LayawayService(new LayawayRepository(), now);
      const layaway = await svc.create({ items: [line('a', 40)], deposit: 10, depositMethod: 'cash' });
      const { layaway: cancelled, refundDue } = await svc.cancel(layaway.id);
      expect(cancelled.status).toBe('cancelled');
      expect(refundDue).toBe(10);
    });

    it('lists overdue open layaways only', async () => {
      const svc = new LayawayService(new LayawayRepository(), now);
      await svc.create({ items: [line('a', 40)], deposit: 10, depositMethod: 'cash', dueDate: new Date(clock + 10 * 86400000) });
      const late = await svc.create({ items: [line('b', 40)], deposit: 10, depositMethod: 'cash', dueDate: new Date(clock + 86400000) });
      clock += 2 * 86400000;
      const overdue = await svc.listOverdue();
      expect(overdue.map(l => l.id)).toEqual([late.id]);
    });
  });

  describe('AlterationService', () => {
    it('creates a request with a note, fee and due date, then follows the status flow', async () => {
      const svc = new AlterationService(new AlterationRepository(), now);
      const alt = await svc.create({
        orderId: 'order-9',
        productName: 'Trousers',
        note: 'Hem 3cm',
        fee: 12.5,
        dueDate: new Date(clock + 3 * 86400000),
      });

      expect(alt.status).toBe('requested');
      expect(alt.fee).toBe(12.5);

      await svc.updateStatus(alt.id, 'in_progress');
      await svc.updateStatus(alt.id, 'ready');
      const collected = await svc.updateStatus(alt.id, 'collected');
      expect(collected.status).toBe('collected');
      await expect(svc.updateStatus(alt.id, 'cancelled')).rejects.toThrow('Cannot move');
    });

    it('blocks skipping a step', async () => {
      const svc = new AlterationService(new AlterationRepository(), now);
      const alt = await svc.create({ orderId: 'o', productName: 'Skirt', note: 'Take in waist' });
      await expect(svc.updateStatus(alt.id, 'ready')).rejects.toThrow('Cannot move');
    });

    it('rejects an empty note or a negative fee', async () => {
      const svc = new AlterationService(new AlterationRepository(), now);
      await expect(svc.create({ orderId: 'o', productName: 'x', note: '  ' })).rejects.toThrow('needs a note');
      await expect(svc.create({ orderId: 'o', productName: 'x', note: 'n', fee: -1 })).rejects.toThrow('negative');
    });
  });

  describe('SalespersonService', () => {
    it('adds people and keeps names unique (case-insensitive)', async () => {
      const svc = new SalespersonService();
      await svc.add('Sara');
      await expect(svc.add('sara')).rejects.toThrow('already exists');
      expect((await svc.list()).map(p => p.name)).toEqual(['Sara']);
    });

    it('selects a salesperson for the sale and drops the selection when they are deactivated', async () => {
      const svc = new SalespersonService();
      const sara = await svc.add('Sara');
      await svc.setActiveForSale(sara.id);
      expect((await svc.getActiveForSale())?.name).toBe('Sara');

      await svc.setActive(sara.id, false);
      expect(await svc.getActiveForSale()).toBeNull();
      await expect(svc.setActiveForSale(sara.id)).rejects.toThrow('not active');
    });
  });
});
