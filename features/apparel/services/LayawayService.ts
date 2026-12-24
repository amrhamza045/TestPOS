import { generateUUID } from '../../../shared/utils/uuid';
import { toCents, toDollars } from '../../../shared/utils/money';
import { layawayRepository, LayawayRepository, LayawayRow, LayawayPaymentRow } from '../repositories/LayawayRepository';
import type { ApparelSaleLine } from './apparelTypes';

export interface LayawayPayment {
  id: string;
  amount: number;
  method: string;
  createdAt: Date;
}

export interface Layaway {
  id: string;
  items: ApparelSaleLine[];
  total: number;
  amountPaid: number;
  balanceDue: number;
  customerEmail?: string;
  customerName?: string;
  salespersonId?: string;
  dueDate?: Date;
  status: LayawayRow['status'];
  completedOrderId?: string;
  payments: LayawayPayment[];
  createdAt: Date;
}

export interface CreateLayawayInput {
  items: ApparelSaleLine[];
  deposit: number;
  depositMethod: string;
  dueDate?: Date;
  customerEmail?: string;
  customerName?: string;
  salespersonId?: string;
}

/**
 * Settles a fully paid layaway into a sale. Injected so this service never
 * depends on checkout directly. Returns the id of the created order.
 */
export type LayawaySettler = (layaway: Layaway) => Promise<string>;

/**
 * Reserve items against a deposit, take balance payments, and settle into a
 * normal sale when paid in full. Money is compared in cents so the balance
 * never drifts.
 *
 * Open: a layaway records the items and their payments but does not lock
 * stock. Stock moves only when the sale is settled.
 */
export class LayawayService {
  constructor(
    private readonly repo: LayawayRepository = layawayRepository,
    private readonly now: () => number = () => Date.now()
  ) {}

  async create(input: CreateLayawayInput): Promise<Layaway> {
    if (input.items.length === 0) throw new Error('A layaway needs at least one item');
    const total = input.items.reduce((sum, i) => sum + toCents(i.price) * i.quantity, 0);
    const deposit = toCents(input.deposit);
    if (!Number.isFinite(deposit) || deposit <= 0) throw new Error('A deposit greater than zero is required');
    if (deposit > total) throw new Error('The deposit cannot be more than the total');
    if (input.dueDate && input.dueDate.getTime() <= this.now()) throw new Error('The due date must be in the future');

    const id = generateUUID();
    const createdAt = this.now();
    const paymentId = generateUUID();
    await this.repo.withTransaction(async () => {
      await this.repo.insert({
        id,
        items_json: JSON.stringify(input.items),
        total: toDollars(total),
        customer_email: input.customerEmail ?? null,
        customer_name: input.customerName ?? null,
        salesperson_id: input.salespersonId ?? null,
        due_date: input.dueDate?.getTime() ?? null,
        created_at: createdAt,
      });
      await this.repo.insertPayment({
        id: paymentId,
        layaway_id: id,
        amount: toDollars(deposit),
        method: input.depositMethod,
        created_at: createdAt,
      });
    });
    return this.get(id) as Promise<Layaway>;
  }

  async addPayment(layawayId: string, amount: number, method: string): Promise<Layaway> {
    const layaway = await this.get(layawayId);
    if (!layaway) throw new Error('Layaway not found');
    if (layaway.status !== 'open') throw new Error(`Layaway is ${layaway.status}`);
    const cents = toCents(amount);
    if (!Number.isFinite(cents) || cents <= 0) throw new Error('Payment must be greater than zero');
    if (cents > toCents(layaway.balanceDue)) throw new Error('Payment is more than the balance due');

    await this.repo.insertPayment({ id: generateUUID(), layaway_id: layawayId, amount: toDollars(cents), method, created_at: this.now() });
    await this.repo.setStatus(layawayId, 'open', this.now());
    return (await this.get(layawayId)) as Layaway;
  }

  /** Settles a layaway that is paid in full. The settler creates and pays the sale. */
  async complete(layawayId: string, settle: LayawaySettler): Promise<Layaway> {
    const layaway = await this.get(layawayId);
    if (!layaway) throw new Error('Layaway not found');
    if (layaway.status !== 'open') throw new Error(`Layaway is ${layaway.status}`);
    if (toCents(layaway.balanceDue) !== 0) throw new Error('Layaway still has a balance due');

    const orderId = await settle(layaway);
    await this.repo.setStatus(layawayId, 'completed', this.now(), orderId);
    return (await this.get(layawayId)) as Layaway;
  }

  /**
   * Cancels an open layaway. The amount paid is returned in `refundDue`; paying it
   * back (cash, card or store credit) is a separate refund step.
   */
  async cancel(layawayId: string): Promise<{ layaway: Layaway; refundDue: number }> {
    const layaway = await this.get(layawayId);
    if (!layaway) throw new Error('Layaway not found');
    if (layaway.status !== 'open') throw new Error(`Layaway is ${layaway.status}`);
    await this.repo.setStatus(layawayId, 'cancelled', this.now());
    return { layaway: (await this.get(layawayId)) as Layaway, refundDue: layaway.amountPaid };
  }

  async get(layawayId: string): Promise<Layaway | null> {
    const row = await this.repo.findById(layawayId);
    if (!row) return null;
    return this.toLayaway(row, await this.repo.findPayments(layawayId));
  }

  async listOpen(): Promise<Layaway[]> {
    const rows = await this.repo.findOpen();
    return Promise.all(rows.map(async row => this.toLayaway(row, await this.repo.findPayments(row.id))));
  }

  /** Open layaways whose due date has passed. */
  async listOverdue(): Promise<Layaway[]> {
    const now = this.now();
    return (await this.listOpen()).filter(l => l.dueDate && l.dueDate.getTime() < now);
  }

  private toLayaway(row: LayawayRow, payments: LayawayPaymentRow[]): Layaway {
    const paid = payments.reduce((sum, p) => sum + toCents(p.amount), 0);
    const total = toCents(row.total);
    return {
      id: row.id,
      items: JSON.parse(row.items_json) as ApparelSaleLine[],
      total: row.total,
      amountPaid: toDollars(paid),
      balanceDue: toDollars(Math.max(0, total - paid)),
      customerEmail: row.customer_email ?? undefined,
      customerName: row.customer_name ?? undefined,
      salespersonId: row.salesperson_id ?? undefined,
      dueDate: row.due_date ? new Date(row.due_date) : undefined,
      status: row.status,
      completedOrderId: row.completed_order_id ?? undefined,
      payments: payments.map(p => ({ id: p.id, amount: p.amount, method: p.method, createdAt: new Date(p.created_at) })),
      createdAt: new Date(row.created_at),
    };
  }
}

export const layawayService = new LayawayService();
