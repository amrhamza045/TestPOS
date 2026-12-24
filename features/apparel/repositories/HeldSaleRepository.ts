import { db } from '../../../shared/utils/db';

export type HeldSaleStatus = 'held' | 'resumed' | 'cancelled';

export interface HeldSaleRow {
  id: string;
  name: string;
  items_json: string;
  customer_email: string | null;
  customer_name: string | null;
  salesperson_id: string | null;
  note: string | null;
  status: HeldSaleStatus;
  held_by: string | null;
  created_at: number;
  updated_at: number;
}

export class HeldSaleRepository {
  async insert(row: Omit<HeldSaleRow, 'status' | 'updated_at'> & { status?: HeldSaleStatus }): Promise<void> {
    await db.runAsync(
      `INSERT INTO held_sales (id, name, items_json, customer_email, customer_name, salesperson_id, note, status, held_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        row.id,
        row.name,
        row.items_json,
        row.customer_email,
        row.customer_name,
        row.salesperson_id,
        row.note,
        row.status ?? 'held',
        row.held_by,
        row.created_at,
        row.created_at,
      ]
    );
  }

  async findById(id: string): Promise<HeldSaleRow | null> {
    return db.getFirstAsync<HeldSaleRow>('SELECT * FROM held_sales WHERE id = ?', [id]);
  }

  async findHeld(): Promise<HeldSaleRow[]> {
    return db.getAllAsync<HeldSaleRow>("SELECT * FROM held_sales WHERE status = 'held' ORDER BY created_at ASC");
  }

  async setStatus(id: string, status: HeldSaleStatus, now: number): Promise<void> {
    await db.runAsync('UPDATE held_sales SET status = ?, updated_at = ? WHERE id = ?', [status, now, id]);
  }
}

export const heldSaleRepository = new HeldSaleRepository();
