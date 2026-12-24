/**
 * Startup sweep. A till checkout that was open when the app stopped may have
 * debited points, store credit or a gift card that the sale never settled.
 *
 * What it does, for this register's open orders only:
 *  - finds every redemption debit on those orders that has no reversal yet, from
 *    the ledgers themselves (so a debit is found even if its tender line was never
 *    saved), and puts it back;
 *  - removes the restored redemption lines from those orders' saved tender lines, so the
 *    balance is not restored a second time (only lines whose reversal failed are kept);
 *  - lists every card charge still recorded on an open order. The list is shown on each
 *    start until the order is resolved. The sweep never reverses a card charge on its own.
 *
 * "Open" means 'pending' (not yet paid) or 'processing' (payment in flight). A 'paid'
 * order is a completed sale and is never touched. Platform orders are skipped.
 */
import { OrderRow } from '../../orders-sync/repositories/OrderRepository';
import { PaymentLine } from '../../orders-sync/services/order/order';
import { redemptionRef } from '../domain/redemptionLines';
import { ledgerRedemptionReverser, RedemptionReverser } from './redemptionReversal';
import { RedemptionLedgerQuery, sqliteRedemptionLedgerQuery } from './redemptionLedgerQuery';

export const OPEN_TILL_STATUSES = ['pending', 'processing'] as const;

/** The order-repository calls the sweep needs. */
export interface SweepOrderRepository {
  findAll(status?: string): Promise<OrderRow[]>;
  /** Writes only the saved lines; never touches the order status. Absent in client mode. */
  updatePaymentAttempt?(orderId: string, patch: { transactionId?: string | null; paymentsJson?: string | null }): Promise<void>;
}

export interface SweepScope {
  /** This till's register id. Null for a standalone till. Only orders from this register are swept. */
  registerId: string | null;
}

export interface CardChargeToReview {
  orderId: string;
  transactionId: string;
}

export interface SweepResult {
  ordersChecked: number;
  redemptionsReversed: number;
  redemptionFailures: number;
  cardChargesToReview: CardChargeToReview[];
}

function parseLines(json: string | null): PaymentLine[] {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? (parsed as PaymentLine[]) : [];
  } catch {
    return [];
  }
}

const isCardCharge = (line: PaymentLine) => (line.method === 'card' || line.method === 'card_terminal') && !!line.transactionId;

export async function sweepAbandonedRedemptions(
  repo: SweepOrderRepository,
  scope: SweepScope,
  ledger: RedemptionLedgerQuery = sqliteRedemptionLedgerQuery,
  reverser: RedemptionReverser = ledgerRedemptionReverser
): Promise<SweepResult> {
  const result: SweepResult = { ordersChecked: 0, redemptionsReversed: 0, redemptionFailures: 0, cardChargesToReview: [] };
  // A store that keeps payment attempts on the server has no local ledgers to reconcile.
  if (!repo.updatePaymentAttempt) return result;

  const thisRegister = scope.registerId || null;
  const open: OrderRow[] = [];
  for (const status of OPEN_TILL_STATUSES) {
    for (const order of await repo.findAll(status)) {
      if (order.platform) continue; // platform orders are not this till's checkout
      if ((order.register_id || null) !== thisRegister) continue; // another till's order
      open.push(order);
    }
  }
  result.ordersChecked = open.length;
  if (open.length === 0) return result;

  // 1. Put back every redemption debit that has no reversal yet.
  const unreversed = await ledger.unreversedRedemptionsFor(open.map(o => o.id));
  const failedIds = new Set<string>();
  for (const ref of unreversed) {
    try {
      await reverser.reverse({ kind: ref.kind, id: ref.id });
      result.redemptionsReversed++;
    } catch {
      result.redemptionFailures++;
      failedIds.add(ref.id);
    }
  }

  // 2. Clean each order's saved lines, keeping only what still needs attention.
  for (const order of open) {
    const lines = parseLines(order.payments_json);
    for (const line of lines.filter(isCardCharge)) {
      result.cardChargesToReview.push({ orderId: order.id, transactionId: line.transactionId! });
    }
    const kept = lines.filter(line => {
      const ref = redemptionRef(line);
      if (!ref) return true; // cash, card: left as recorded
      return failedIds.has(ref.id); // a redemption still owed back stays visible
    });
    if (kept.length !== lines.length) {
      await repo.updatePaymentAttempt(order.id, { paymentsJson: kept.length ? JSON.stringify(kept) : null });
    }
  }
  return result;
}
