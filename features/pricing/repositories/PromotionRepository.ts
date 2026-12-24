import { db } from '../../../shared/utils/db';
import type { Promotion, PromotionScope } from '../domain/promotions';

interface PromotionRow {
  id: string;
  name: string;
  kind: Promotion['kind'];
  scope_json: string;
  percent_off: number | null;
  buy_qty: number | null;
  get_qty: number | null;
  bundle_scopes_json: string | null;
  bundle_price_cents: number | null;
  stackable: number;
  allow_manual_discount: number;
  priority: number;
  starts_at: number | null;
  ends_at: number | null;
  active: number;
}

export class PromotionRepository {
  async list(): Promise<Promotion[]> {
    const rows = await db.getAllAsync<PromotionRow>(`SELECT * FROM promotions ORDER BY priority ASC, name ASC`);
    return rows.map(mapRow);
  }

  async save(p: Promotion, now: number): Promise<void> {
    await db.runAsync(
      `INSERT INTO promotions (
         id, name, kind, scope_json, percent_off, buy_qty, get_qty, bundle_scopes_json, bundle_price_cents,
         stackable, allow_manual_discount, priority, starts_at, ends_at, active, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name, kind = excluded.kind, scope_json = excluded.scope_json,
         percent_off = excluded.percent_off, buy_qty = excluded.buy_qty, get_qty = excluded.get_qty,
         bundle_scopes_json = excluded.bundle_scopes_json, bundle_price_cents = excluded.bundle_price_cents,
         stackable = excluded.stackable, allow_manual_discount = excluded.allow_manual_discount,
         priority = excluded.priority, starts_at = excluded.starts_at, ends_at = excluded.ends_at,
         active = excluded.active, updated_at = excluded.updated_at`,
      [
        p.id,
        p.name,
        p.kind,
        JSON.stringify(p.scope),
        p.percentOff ?? null,
        p.buyQty ?? null,
        p.getQty ?? null,
        p.bundleScopes ? JSON.stringify(p.bundleScopes) : null,
        p.bundlePriceCents ?? null,
        p.stackable ? 1 : 0,
        p.allowManualDiscount ? 1 : 0,
        p.priority,
        p.startsAt ?? null,
        p.endsAt ?? null,
        p.active ? 1 : 0,
        now,
        now,
      ]
    );
  }

  async setActive(id: string, active: boolean, now: number): Promise<void> {
    await db.runAsync(`UPDATE promotions SET active = ?, updated_at = ? WHERE id = ?`, [active ? 1 : 0, now, id]);
  }
}

function mapRow(r: PromotionRow): Promotion {
  return {
    id: r.id,
    name: r.name,
    kind: r.kind,
    scope: JSON.parse(r.scope_json) as PromotionScope,
    percentOff: r.percent_off ?? undefined,
    buyQty: r.buy_qty ?? undefined,
    getQty: r.get_qty ?? undefined,
    bundleScopes: r.bundle_scopes_json ? (JSON.parse(r.bundle_scopes_json) as PromotionScope[]) : undefined,
    bundlePriceCents: r.bundle_price_cents ?? undefined,
    stackable: r.stackable === 1,
    allowManualDiscount: r.allow_manual_discount === 1,
    priority: r.priority,
    startsAt: r.starts_at ?? undefined,
    endsAt: r.ends_at ?? undefined,
    active: r.active === 1,
  };
}
