import { db } from '../../../shared/utils/db';

export type AlterationStatus = 'requested' | 'in_progress' | 'ready' | 'collected' | 'cancelled';

export interface AlterationRow {
  id: string;
  order_id: string;
  order_item_id: string | null;
  product_name: string;
  note: string;
  fee: number;
  due_date: number | null;
  status: AlterationStatus;
  created_at: number;
  updated_at: number;
}

export class AlterationRepository {
  async insert(row: Omit<AlterationRow, 'status' | 'updated_at'>): Promise<void> {
    await db.runAsync(
      `INSERT INTO alteration_requests (id, order_id, order_item_id, product_name, note, fee, due_date, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'requested', ?, ?)`,
      [row.id, row.order_id, row.order_item_id, row.product_name, row.note, row.fee, row.due_date, row.created_at, row.created_at]
    );
  }

  async findById(id: string): Promise<AlterationRow | null> {
    return db.getFirstAsync<AlterationRow>('SELECT * FROM alteration_requests WHERE id = ?', [id]);
  }

  async findOpen(): Promise<AlterationRow[]> {
    return db.getAllAsync<AlterationRow>(
      "SELECT * FROM alteration_requests WHERE status IN ('requested', 'in_progress', 'ready') ORDER BY COALESCE(due_date, created_at) ASC"
    );
  }

  async findByOrder(orderId: string): Promise<AlterationRow[]> {
    return db.getAllAsync<AlterationRow>('SELECT * FROM alteration_requests WHERE order_id = ? ORDER BY created_at ASC', [orderId]);
  }

  async setStatus(id: string, status: AlterationStatus, now: number): Promise<void> {
    await db.runAsync('UPDATE alteration_requests SET status = ?, updated_at = ? WHERE id = ?', [status, now, id]);
  }
}

export const alterationRepository = new AlterationRepository();
