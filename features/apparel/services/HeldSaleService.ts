import { generateUUID } from '../../../shared/utils/uuid';
import { heldSaleRepository, HeldSaleRepository, HeldSaleRow } from '../repositories/HeldSaleRepository';
import type { ApparelSaleLine } from './apparelTypes';

export interface HeldSale {
  id: string;
  name: string;
  items: ApparelSaleLine[];
  customerEmail?: string;
  customerName?: string;
  salespersonId?: string;
  note?: string;
  heldBy?: string;
  createdAt: Date;
}

export interface HoldSaleInput {
  name: string;
  items: ApparelSaleLine[];
  customerEmail?: string;
  customerName?: string;
  salespersonId?: string;
  note?: string;
  heldBy?: string;
}

/**
 * Hold / name / resume sales (fitting room). A held sale is a named snapshot of
 * the basket. Resuming returns the lines so the caller can rebuild the basket;
 * the snapshot itself is never edited once saved.
 */
export class HeldSaleService {
  constructor(
    private readonly repo: HeldSaleRepository = heldSaleRepository,
    private readonly now: () => number = () => Date.now()
  ) {}

  async hold(input: HoldSaleInput): Promise<HeldSale> {
    const name = input.name.trim();
    if (!name) throw new Error('A held sale needs a name');
    if (input.items.length === 0) throw new Error('Nothing to hold — the basket is empty');
    if (input.items.some(i => !Number.isFinite(i.quantity) || i.quantity <= 0)) {
      throw new Error('Held lines must have a positive quantity');
    }

    const id = generateUUID();
    const createdAt = this.now();
    await this.repo.insert({
      id,
      name,
      items_json: JSON.stringify(input.items),
      customer_email: input.customerEmail ?? null,
      customer_name: input.customerName ?? null,
      salesperson_id: input.salespersonId ?? null,
      note: input.note ?? null,
      held_by: input.heldBy ?? null,
      created_at: createdAt,
    });
    return this.toHeldSale({
      id,
      name,
      items_json: JSON.stringify(input.items),
      customer_email: input.customerEmail ?? null,
      customer_name: input.customerName ?? null,
      salesperson_id: input.salespersonId ?? null,
      note: input.note ?? null,
      status: 'held',
      held_by: input.heldBy ?? null,
      created_at: createdAt,
      updated_at: createdAt,
    });
  }

  async list(): Promise<HeldSale[]> {
    return (await this.repo.findHeld()).map(row => this.toHeldSale(row));
  }

  /** Marks the held sale as resumed and returns its lines. Only a held sale can be resumed. */
  async resume(id: string): Promise<HeldSale> {
    const row = await this.repo.findById(id);
    if (!row) throw new Error('Held sale not found');
    if (row.status !== 'held') throw new Error(`Held sale is ${row.status}, not held`);
    await this.repo.setStatus(id, 'resumed', this.now());
    return this.toHeldSale({ ...row, status: 'resumed' });
  }

  async cancel(id: string): Promise<void> {
    const row = await this.repo.findById(id);
    if (!row) throw new Error('Held sale not found');
    if (row.status !== 'held') throw new Error(`Held sale is ${row.status}, not held`);
    await this.repo.setStatus(id, 'cancelled', this.now());
  }

  private toHeldSale(row: HeldSaleRow): HeldSale {
    return {
      id: row.id,
      name: row.name,
      items: JSON.parse(row.items_json) as ApparelSaleLine[],
      customerEmail: row.customer_email ?? undefined,
      customerName: row.customer_name ?? undefined,
      salespersonId: row.salesperson_id ?? undefined,
      note: row.note ?? undefined,
      heldBy: row.held_by ?? undefined,
      createdAt: new Date(row.created_at),
    };
  }
}

export const heldSaleService = new HeldSaleService();
