/**
 * Fills the apparel and loyalty parts of a receipt from the local database, keyed by order id.
 * Used by the printers and by the on-screen receipt. Only fills fields the caller did not provide.
 */
import type { ReceiptData } from './PrinterTypes';
import type { ReceiptExtras } from '../../domain/receiptDocument';

function formatDate(ms: number | null | undefined): string | undefined {
  if (ms === null || ms === undefined) return undefined;
  return new Date(ms).toLocaleDateString();
}

/** Salesperson, loyalty, layaway and alterations for one order. Missing parts are left undefined. */
export async function enrichReceiptExtras(orderId: string): Promise<ReceiptExtras> {
  // Loaded on demand: the order and apparel repositories pull in the POS config graph,
  // which printer modules must not load when they are imported.
  const [{ db }, { getOrderRepository }, { layawayRepository }, { AlterationService }] = await Promise.all([
    import('../../../../shared/utils/db'),
    import('../../../orders-sync/repositories/OrderRepository'),
    import('../../../apparel/repositories/LayawayRepository'),
    import('../../../apparel/services/AlterationService'),
  ]);

  const order = await getOrderRepository().findById(orderId);
  const email = order?.customer_email ?? null;

  let loyalty: ReceiptExtras['loyalty'];
  if (email) {
    const earned = await db.getFirstAsync<{ points: number | null }>(
      `SELECT SUM(points) AS points FROM loyalty_transactions WHERE order_id = ? AND type = 'earn' AND customer_email = ?`,
      [orderId, email.toLowerCase()]
    );
    const balance = await db.getFirstAsync<{ points: number | null }>(
      'SELECT SUM(points) AS points FROM loyalty_transactions WHERE customer_email = ?',
      [email.toLowerCase()]
    );
    const earnedPoints = earned?.points ?? 0;
    if (earnedPoints !== 0) {
      loyalty = { earned: earnedPoints, balance: balance?.points ?? 0 };
    }
  }

  let layaway: ReceiptExtras['layaway'];
  const layawayRow = await layawayRepository.findByCompletedOrderId(orderId);
  if (layawayRow) {
    const payments = await layawayRepository.findPayments(layawayRow.id);
    const paid = payments.reduce((sum, payment) => sum + payment.amount, 0);
    layaway = {
      total: layawayRow.total,
      paid,
      balance: Math.max(0, layawayRow.total - paid),
      dueDate: formatDate(layawayRow.due_date),
    };
  }

  let alterations: ReceiptExtras['alterations'];
  const rows = await new AlterationService().listForOrder(orderId);
  if (rows.length > 0) {
    alterations = rows.map(row => ({
      itemName: row.productName,
      note: row.note,
      fee: row.fee,
      dueDate: row.dueDate ? row.dueDate.toLocaleDateString() : undefined,
    }));
  }

  return {
    salesperson: order?.salesperson_name ?? undefined,
    loyalty,
    layaway,
    alterations,
  };
}

/** Fills the apparel and loyalty fields of a receipt that the caller did not already provide. */
export async function enrichReceiptData(data: ReceiptData): Promise<ReceiptData> {
  if (!data.orderId || data.layawayDeposit) return data;
  const extras = await enrichReceiptExtras(data.orderId);
  return {
    ...data,
    salesperson: data.salesperson ?? extras.salesperson,
    loyalty: data.loyalty ?? extras.loyalty,
    layaway: data.layaway ?? extras.layaway,
    alterations: data.alterations ?? extras.alterations,
  };
}
