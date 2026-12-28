/**
 * Fills the apparel and loyalty parts of a receipt from the local database, keyed by order id.
 * Only fills fields the caller did not already provide.
 */
import type { ReceiptData } from './PrinterTypes';

function formatDate(ms: number | null | undefined): string | undefined {
  if (ms === null || ms === undefined) return undefined;
  return new Date(ms).toLocaleDateString();
}

export async function enrichReceiptData(data: ReceiptData): Promise<ReceiptData> {
  if (!data.orderId) return data;
  const orderId = data.orderId;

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

  let loyalty = data.loyalty;
  if (loyalty === undefined && email) {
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

  let layaway = data.layaway;
  if (layaway === undefined) {
    const row = await layawayRepository.findByCompletedOrderId(orderId);
    if (row) {
      const payments = await layawayRepository.findPayments(row.id);
      const paid = payments.reduce((sum, payment) => sum + payment.amount, 0);
      layaway = {
        total: row.total,
        paid,
        balance: Math.max(0, row.total - paid),
        dueDate: formatDate(row.due_date),
      };
    }
  }

  let alterations = data.alterations;
  if (alterations === undefined) {
    const rows = await new AlterationService().listForOrder(orderId);
    if (rows.length > 0) {
      alterations = rows.map(row => ({
        itemName: row.productName,
        note: row.note,
        fee: row.fee,
        dueDate: row.dueDate ? row.dueDate.toLocaleDateString() : undefined,
      }));
    }
  }

  return {
    ...data,
    salesperson: data.salesperson ?? order?.salesperson_name ?? undefined,
    loyalty,
    layaway,
    alterations,
  };
}
