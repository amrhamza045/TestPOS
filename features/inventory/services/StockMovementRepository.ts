/**
 * StockMovementRepository
 *
 * SQLite audit ledger for stock level changes (table created in dbSchema v18).
 * Tracks every adjustment, sale, return, exchange, purchase receipt, vendor
 * return, transfer, and stock count with before/after quantities and optional
 * unit cost in integer cents.
 */

import { db } from '../../../shared/utils/db';
import { generateUUID } from '../../../shared/utils/uuid';
import { toCents } from '../../../shared/utils/money';

export type StockMovementReason =
  | 'sale'
  | 'return'
  | 'exchange'
  | 'purchase_receive'
  | 'vendor_return'
  | 'transfer_in'
  | 'transfer_out'
  | 'stock_count'
  | 'manual_adjustment'
  | 'damage'
  | 'loss'
  | 'opening_stock';

export type StockMovementRefType = 'order' | 'return' | 'purchase_order' | 'vendor_return' | 'transfer_order' | 'inventory_count';

export interface StockMovementRow {
  id: string;
  product_id: string;
  variant_id: string;
  sku: string | null;
  delta: number;
  quantity_before: number;
  quantity_after: number;
  reason: StockMovementReason;
  reference_type: StockMovementRefType | null;
  reference_id: string | null;
  unit_cost_cents: number | null;
  notes: string | null;
  actor_id: string | null;
  created_at: number;
}

export interface RecordStockMovementInput {
  productId: string;
  variantId?: string | null;
  sku?: string | null;
  delta: number;
  quantityBefore: number;
  quantityAfter: number;
  reason: StockMovementReason;
  referenceType?: StockMovementRefType | null;
  referenceId?: string | null;
  /** Unit cost in major currency units (e.g. GBP/USD); persisted as integer cents. */
  unitCost?: number | null;
  notes?: string | null;
  actorId?: string | null;
  createdAt?: number;
}

export interface StockMovementFilter {
  startMs?: number;
  endMs?: number;
  productId?: string;
  variantId?: string;
  reason?: StockMovementReason;
  limit?: number;
  offset?: number;
}

export interface StockMovementReasonSummary {
  count: number;
  netDelta: number;
  inUnits: number;
  outUnits: number;
}

export interface StockMovementQueryResult {
  movements: StockMovementRow[];
  totalCount: number;
  summaryByReason: Record<string, StockMovementReasonSummary>;
}

interface CountRow {
  total: number;
}

interface ReasonAggRow {
  reason: string;
  count: number;
  net_delta: number | null;
  in_units: number | null;
  out_units: number | null;
}

export class StockMovementRepository {
  /**
   * Whether a movement for this business event was already recorded. Used to
   * make stock deduction/restock idempotent when a flow is retried.
   */
  async hasMovement(referenceType: StockMovementRefType, referenceId: string, reason: StockMovementReason): Promise<boolean> {
    const row = await db.getFirstAsync<{ n: number }>(
      'SELECT COUNT(*) AS n FROM stock_movements WHERE reference_type = ? AND reference_id = ? AND reason = ?',
      [referenceType, referenceId, reason]
    );
    return (row?.n ?? 0) > 0;
  }

  /**
   * Line-level variant of {@link hasMovement} for the C1 stock movement
   * contract: whether this exact product/variant line was already recorded
   * for the business event. Used inside `updateInventory` so retrying a
   * partially-applied multi-line event applies only the missing lines.
   */
  async hasLineMovement(
    referenceType: StockMovementRefType,
    referenceId: string,
    reason: StockMovementReason,
    productId: string,
    variantId: string
  ): Promise<boolean> {
    const row = await db.getFirstAsync<{ n: number }>(
      'SELECT COUNT(*) AS n FROM stock_movements WHERE reference_type = ? AND reference_id = ? AND reason = ? AND product_id = ? AND variant_id = ?',
      [referenceType, referenceId, reason, productId, variantId]
    );
    return (row?.n ?? 0) > 0;
  }

  async recordMovement(input: RecordStockMovementInput): Promise<string> {
    const id = generateUUID();
    const createdAt = input.createdAt ?? Date.now();
    const unitCostCents =
      input.unitCost !== undefined && input.unitCost !== null && Number.isFinite(input.unitCost) ? toCents(input.unitCost) : null;

    await db.runAsync(
      `INSERT INTO stock_movements (
        id, product_id, variant_id, sku, delta, quantity_before, quantity_after,
        reason, reference_type, reference_id, unit_cost_cents, notes, actor_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.productId,
        input.variantId ?? '',
        input.sku ?? null,
        input.delta,
        input.quantityBefore,
        input.quantityAfter,
        input.reason,
        input.referenceType ?? null,
        input.referenceId ?? null,
        unitCostCents,
        input.notes ?? null,
        input.actorId ?? null,
        createdAt,
      ]
    );

    return id;
  }

  async recordMovements(inputs: RecordStockMovementInput[]): Promise<string[]> {
    const ids: string[] = [];
    for (const input of inputs) {
      const id = await this.recordMovement(input);
      ids.push(id);
    }
    return ids;
  }

  async queryMovements(filter: StockMovementFilter = {}): Promise<StockMovementQueryResult> {
    const clauses: string[] = [];
    const params: Array<string | number> = [];

    if (filter.startMs !== undefined) {
      clauses.push('created_at >= ?');
      params.push(filter.startMs);
    }
    if (filter.endMs !== undefined) {
      clauses.push('created_at <= ?');
      params.push(filter.endMs);
    }
    if (filter.productId) {
      clauses.push('product_id = ?');
      params.push(filter.productId);
    }
    if (filter.variantId !== undefined) {
      clauses.push('variant_id = ?');
      params.push(filter.variantId);
    }
    if (filter.reason) {
      clauses.push('reason = ?');
      params.push(filter.reason);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const limit = filter.limit ?? 200;
    const offset = filter.offset ?? 0;

    const movements = await db.getAllAsync<StockMovementRow>(
      `SELECT id, product_id, variant_id, sku, delta, quantity_before, quantity_after,
              reason, reference_type, reference_id, unit_cost_cents, notes, actor_id, created_at
       FROM stock_movements
       ${whereSql}
       ORDER BY created_at DESC, rowid DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const countRow = await db.getFirstAsync<CountRow>(`SELECT COUNT(*) as total FROM stock_movements ${whereSql}`, params);

    const aggRows = await db.getAllAsync<ReasonAggRow>(
      `SELECT reason,
              COUNT(*) as count,
              SUM(delta) as net_delta,
              SUM(CASE WHEN delta > 0 THEN delta ELSE 0 END) as in_units,
              SUM(CASE WHEN delta < 0 THEN ABS(delta) ELSE 0 END) as out_units
       FROM stock_movements
       ${whereSql}
       GROUP BY reason`,
      params
    );

    const summaryByReason: Record<string, StockMovementReasonSummary> = {};
    for (const row of aggRows) {
      summaryByReason[row.reason] = {
        count: row.count,
        netDelta: row.net_delta ?? 0,
        inUnits: row.in_units ?? 0,
        outUnits: row.out_units ?? 0,
      };
    }

    return {
      movements,
      totalCount: countRow?.total ?? 0,
      summaryByReason,
    };
  }
}

export const stockMovementRepository = new StockMovementRepository();
