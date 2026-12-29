import { db } from '../../../shared/utils/db';

export type LayawayStatus = 'open' | 'completed' | 'cancelled';

export interface LayawayRow {
  id: string;
  items_json: string;
  total: number;
  customer_email: string | null;
  customer_name: string | null;
  salesperson_id: string | null;
  due_date: number | null;
  status: LayawayStatus;
  completed_order_id: string | null;
  created_at: number;
  updated_at: number;
}

export interface LayawayPaymentRow {
  id: string;
  layaway_id: string;
  amount: number;
  method: string;
  created_at: number;
}

export class LayawayRepository {
  async insert(row: Omit<LayawayRow, 'status' | 'completed_order_id' | 'updated_at'>): Promise<void> {
    await db.runAsync(
      `INSERT INTO layaways (id, items_json, total, customer_email, customer_name, salesperson_id, due_date, status, completed_order_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'open', NULL, ?, ?)`,
      [
        row.id,
        row.items_json,
        row.total,
        row.customer_email,
        row.customer_name,
        row.salesperson_id,
        row.due_date,
        row.created_at,
        row.created_at,
      ]
    );
  }

  async insertPayment(payment: LayawayPaymentRow): Promise<void> {
    await db.runAsync('INSERT INTO layaway_payments (id, layaway_id, amount, method, created_at) VALUES (?, ?, ?, ?, ?)', [
      payment.id,
      payment.layaway_id,
      payment.amount,
      payment.method,
      payment.created_at,
    ]);
  }

  async findById(id: string): Promise<LayawayRow | null> {
    return db.getFirstAsync<LayawayRow>('SELECT * FROM layaways WHERE id = ?', [id]);
  }

  async findOpen(): Promise<LayawayRow[]> {
    return db.getAllAsync<LayawayRow>("SELECT * FROM layaways WHERE status = 'open' ORDER BY COALESCE(due_date, created_at) ASC");
  }

  async findByCompletedOrderId(orderId: string): Promise<LayawayRow | null> {
    return db.getFirstAsync<LayawayRow>('SELECT * FROM layaways WHERE completed_order_id = ?', [orderId]);
  }

  async findPayments(layawayId: string): Promise<LayawayPaymentRow[]> {
    return db.getAllAsync<LayawayPaymentRow>('SELECT * FROM layaway_payments WHERE layaway_id = ? ORDER BY created_at ASC', [layawayId]);
  }

  async setStatus(id: string, status: LayawayStatus, now: number, completedOrderId?: string): Promise<void> {
    await db.runAsync('UPDATE layaways SET status = ?, completed_order_id = COALESCE(?, completed_order_id), updated_at = ? WHERE id = ?', [
      status,
      completedOrderId ?? null,
      now,
      id,
    ]);
  }

  async withTransaction<T>(fn: () => Promise<T>): Promise<T> {
    let result: T | undefined;
    await db.withTransactionAsync(async () => {
      result = await fn();
    });
    return result as T;
  }
}

export const layawayRepository = new LayawayRepository();
