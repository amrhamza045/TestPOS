import { generateUUID } from '../../../shared/utils/uuid';
import { alterationRepository, AlterationRepository, AlterationRow, AlterationStatus } from '../repositories/AlterationRepository';

export type { AlterationStatus };

export interface Alteration {
  id: string;
  orderId: string;
  orderItemId?: string;
  productName: string;
  note: string;
  fee: number;
  dueDate?: Date;
  status: AlterationStatus;
  createdAt: Date;
}

export interface CreateAlterationInput {
  orderId: string;
  orderItemId?: string;
  productName: string;
  note: string;
  fee?: number;
  dueDate?: Date;
}

/** Allowed status moves. Collected and cancelled are final. */
const NEXT_STATUSES: Record<AlterationStatus, AlterationStatus[]> = {
  requested: ['in_progress', 'cancelled'],
  in_progress: ['ready', 'cancelled'],
  ready: ['collected', 'cancelled'],
  collected: [],
  cancelled: [],
};

/**
 * Alteration requests against a sold line (e.g. hemming). The request carries
 * the note, the fee and the due date, and moves through a fixed status flow.
 */
export class AlterationService {
  constructor(
    private readonly repo: AlterationRepository = alterationRepository,
    private readonly now: () => number = () => Date.now()
  ) {}

  async create(input: CreateAlterationInput): Promise<Alteration> {
    const note = input.note.trim();
    if (!note) throw new Error('An alteration needs a note describing the work');
    const fee = input.fee ?? 0;
    if (!Number.isFinite(fee) || fee < 0) throw new Error('The alteration fee cannot be negative');
    if (!input.orderId) throw new Error('An alteration must be linked to an order');

    const id = generateUUID();
    const createdAt = this.now();
    await this.repo.insert({
      id,
      order_id: input.orderId,
      order_item_id: input.orderItemId ?? null,
      product_name: input.productName,
      note,
      fee: Math.round(fee * 100) / 100,
      due_date: input.dueDate?.getTime() ?? null,
      created_at: createdAt,
    });
    return this.toAlteration((await this.repo.findById(id)) as AlterationRow);
  }

  async updateStatus(id: string, next: AlterationStatus): Promise<Alteration> {
    const row = await this.repo.findById(id);
    if (!row) throw new Error('Alteration not found');
    if (!NEXT_STATUSES[row.status].includes(next)) {
      throw new Error(`Cannot move an alteration from ${row.status} to ${next}`);
    }
    await this.repo.setStatus(id, next, this.now());
    return this.toAlteration((await this.repo.findById(id)) as AlterationRow);
  }

  async listOpen(): Promise<Alteration[]> {
    return (await this.repo.findOpen()).map(r => this.toAlteration(r));
  }

  async listForOrder(orderId: string): Promise<Alteration[]> {
    return (await this.repo.findByOrder(orderId)).map(r => this.toAlteration(r));
  }

  private toAlteration(row: AlterationRow): Alteration {
    return {
      id: row.id,
      orderId: row.order_id,
      orderItemId: row.order_item_id ?? undefined,
      productName: row.product_name,
      note: row.note,
      fee: row.fee,
      dueDate: row.due_date ? new Date(row.due_date) : undefined,
      status: row.status,
      createdAt: new Date(row.created_at),
    };
  }
}

export const alterationService = new AlterationService();
