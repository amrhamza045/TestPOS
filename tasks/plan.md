# Implementation Plan: RetailPOS Team Split (Mostafa, Hany, Amr)

## Overview

We are splitting upcoming RetailPOS additions and modifications across three developers working on the same repository (`main` at `5ed0cb1`):

- **Mostafa:** Sale (POS), Payment settings, Receipt
- **Hany:** Inventory, Customers, Theme
- **Amr (You):** General settings, Refund / Exchange & Order History, Reports

Because all three streams touch shared offline-first SQLite state (`orders`, `order_items`, `returns`, `inventory` / `stock_movements`), we **freeze the 3 integration contracts first (Phase 0)** before anyone starts parallel feature work, then execute in small, verifiable baby steps.

---

## Key Codebase Findings (Baseline `5ed0cb1`)

1. **Conflict 1 (Mostafa ↔ Hany) — Sales do NOT currently deduct inventory:**
   - `features/checkout/services/CheckoutService.ts` (`completePayment`, lines 470–510) only calls `checkReorderPointsAfterSale(orderId)`, which _reads_ `inventoryService.getInventory([item.product_id])`. It never calls `inventoryService.updateInventory(...)`.
   - `features/inventory/services/platforms/OfflineInventoryService.ts` already supports `updateInventory()` and records ledger entries in `stockMovementRepository` (`features/inventory/services/StockMovementRepository.ts`, reasons include `'sale'`, `'return'`, `'exchange'`, `'manual_adjustment'`, `'damage'`, `'loss'`, `'opening_stock'`).
2. **Conflict 2 (Hany ↔ Amr) — Offline refunds/exchanges do NOT currently restock inventory:**
   - `features/returns/services/refunds/RefundService.ts` persists `restock: 1 | 0` in the `returns` table and forwards `restockInventory` to the platform refund service only when `issueRefund: true`.
   - `features/returns/services/refunds/platforms/OfflineRefundService.ts` only writes refund records to `keyValueRepository` (`offline_local_refunds`); it never updates inventory.
   - `features/returns/services/exchange/ExchangeService.ts` calls `returnService.processReturn(..., restock: true, issueRefund: false)` and `checkoutService.completePayment(..., { preserveBasket: true })`.
3. **Conflict 3 (Mostafa ↔ Amr) — Reports already handle exchange offsets, but require strict data consistency:**
   - `features/reporting/services/salesReportAggregator.ts` already uses `buildExchangeOrderIdSet(returns)` and `normalizeOrder()` to subtract `store_credit` legs _only_ for orders referenced by `returns.exchange_order_id`.
   - `features/orders-sync/screens/OrderHistoryScreen.tsx` already gates `handleExchange` with `requestApproval('exchange:process')`.

---

## The 3 Frozen Contracts (Agree Before Coding)

### Contract 1: Completed Sale → Inventory Deduction (Mostafa ↔ Hany)

- **Trigger point:** Inside `CheckoutService.completePayment()` **Phase 2 (non-fatal post-payment)**, immediately after payment is durably recorded as `'paid'`.
- **Call:** `InventoryServiceFactory.getInstance().getService().updateInventory(updates)` using **relative adjustment (`adjustment: true`)** with negative quantity (`-item.quantity`), `reason: 'sale'` (or `'exchange'` when part of an exchange flow if passed via options), `referenceType: 'order'`, `referenceId: orderId`, and `actorId: orderRow.cashier_id`.
- **Failure rule:** Non-fatal — payment stays `'paid'`, failure is logged & added to `warnings[]` (and retried by `RetryingInventoryService` / pending store).
- **Variant key:** Always pass both `productId` and `variantId` (never `productId` alone when a variant exists).

### Contract 2: Refund & Exchange → Inventory Quantities (Hany ↔ Amr)

- **Refund trigger:** Inside `ReturnService.processReturn()`, for every returned item where `item.restock === true` (after the return row is durably created), call `InventoryServiceFactory.getInstance().getService().updateInventory(...)` with **positive relative delta (`+item.quantity`)**, `adjustment: true`, `reason: 'return'` (or `'exchange'` when initiated by `ExchangeService`), `referenceType: 'return'`, `referenceId: returnId`, and `actorId: input.processedBy`.
- **Exchange trigger:**
  - Returned leg: restocks via Contract 2 (`+qty`, `reason: 'exchange'`) when `restock: true`.
  - New replacement leg: deducts via Contract 1 (`-qty`, `reason: 'exchange'`) inside `CheckoutService.completePayment()`.
  - Net result for a size swap (`M -> L`): `M` gets `+1`, `L` gets `-1`, both recorded in `stock_movements`.
- **Compensation rule:** If `ExchangeService.confirm()` compensates (deletes) return records after a failed order step, it must also reverse the restock movement (`-qty`).
- **Offline refund rule:** `OfflineRefundService` remains purely a financial refund ledger; inventory restock lives once in `ReturnService.processReturn()` so restocking never happens twice!

### Contract 3: Completed Sale → Order History & Reports (Mostafa ↔ Amr)

- **Source of truth:** SQLite `orders`, `order_items`, and `returns` tables (`OrderRow`, `OrderItemRow`, `ReturnRow`).
- **Payment lines:** `CheckoutService.completePayment()` must always write `payments_json` with normalized lowercase `method` values (e.g., `'cash'`, `'card'`, `'store_credit'`) and exact `amount` matching `order.total` (within 1 cent).
- **Exchange tagging:** Exchange replacement orders MUST continue to be linked via `returns.exchange_order_id = newOrderId` so `salesReportAggregator.buildExchangeOrderIdSet(returns)` excludes the `store_credit` swap leg from inflating Total Sales.
- **Receipt:** Receipt preview/print reads from the persisted `LocalOrder` / `OrderRow` (plus fiscal fields if enabled) — never mutating order totals or payment methods.
- **Currency & Time:** All screens use the single currency source (`useCurrency` backed by `POSConfigService`) and integer-cent math via `shared/utils/money.ts`.

---

## Architecture Decisions

- **Single writer per table:**
  - `orders` / `order_items`: owned by Mostafa (`CheckoutService` / `OrderRepository`)
  - `inventory` / `stock_movements`: owned by Hany (`OfflineInventoryService` / `StockMovementRepository`)
  - `returns`: owned by Amr (`ReturnService` / `ReturnRepository`)
- **Cross-feature calls go through service interfaces only** (`InventoryServiceFactory`, `CheckoutServiceInterface`, `ReturnService`), never direct SQL writes into another team member's table.
- **Non-fatal post-payment inventory sync:** A stock update failure must never roll back or fail an already-paid transaction.
- **Git hygiene (3 developers on one repo):** Pull `origin/main` before each baby step; work in small feature branches (e.g. `feat/amr-general-settings`, `feat/amr-returns-inventory`, `feat/amr-reports`) and avoid editing another owner's UI files unless agreed.

---

## Task List

See [todo.md](file:///c:/Users/amr_h/Downloads/NewRetail/tasks/todo.md) for the full baby-step checklist with acceptance criteria, verification steps, dependencies, and checkpoints.

### Phase 0: Shared Contracts & Git Safety (Everyone — First!)

- [ ] Task 1: Agree and document the 3 integration contracts (no feature code yet)
- [ ] Task 2: Check `InventoryUpdate` / `StockMovementReason` metadata compatibility for `sale`, `return`, `exchange`

### Checkpoint: Contracts Frozen

- [ ] Mostafa, Hany, and Amr confirm the 3 contracts before parallel implementation

### Phase 1: Contract Wiring (Baby Steps — Conflict Zones First)

- [ ] Task 3 (Amr + Hany): Wire restock inventory update in `ReturnService.processReturn()` with unit tests
- [ ] Task 4 (Amr + Hany): Handle exchange movement reason & rollback compensation in `ExchangeService.confirm()`
- [ ] Task 5 (Mostafa + Hany): Wire sale inventory deduction in `CheckoutService.completePayment()` with unit tests

### Checkpoint: Conflict Zones Green

- [ ] Sale deducts stock once; Refund restocks once; Exchange swaps stock (`+old / -new`)
- [ ] Reports do not double-count exchange revenue
- [ ] Targeted Jest tests & `tsc --noEmit` pass

### Phase 2: Parallel Feature Work — Amr's Scope (Baby Steps)

- [ ] Task 6 (Amr): Audit & align General settings (`POSConfig` / currency / language / store info)
- [ ] Task 7 (Amr): Order History enhancements (filters, exchange/refund linkage display, receipt reprint)
- [ ] Task 8 (Amr): Refund & Exchange UX polish (clear restock toggle per line, status badges, error messages)
- [ ] Task 9 (Amr): Reports accuracy & export (verify exchange net revenue, daily summary, web CSV download)

### Checkpoint: Amr's Scope Complete

- [ ] All unit tests for `settings`, `orders-sync`, `returns`, and `reporting` pass
- [ ] End-to-end flow verified: Sale → Order History → Refund/Exchange → Inventory → Reports

### Parallel Tracks (For Team Reference — Owned by Mostafa & Hany)

- **Mostafa:** Sale (POS) → Payment settings → Receipt (uses Contracts 1 & 3)
- **Hany:** Inventory → Customers → Theme (uses Contracts 1 & 2)

---

## Risks and Mitigations

| Risk                                                                     | Impact | Mitigation                                                                                         |
| ------------------------------------------------------------------------ | ------ | -------------------------------------------------------------------------------------------------- |
| Double-restocking on offline refunds                                     | High   | Restock only in `ReturnService.processReturn()`, never in `OfflineRefundService`.                  |
| Exchange inflating Total Sales in Reports                                | High   | Keep `returns.exchange_order_id` link mandatory and verify with `salesReportAggregator` unit test. |
| Sale completes but stock isn't deducted (or fails)                       | High   | Wire Contract 1 in Phase 2 post-payment as non-fatal with `warnings[]` + retry store.              |
| Merge conflicts on `shared/locales/*`, `app/navigation/*`, `dbSchema.ts` | Medium | Announce edits before modifying shared files; keep PRs small and pull `origin/main` frequently.    |
| Divergent currency between screens                                       | Medium | Use `useCurrency` / `POSConfigService` everywhere; no hardcoded `'GBP'`/`'£'` fallbacks.           |

## Open Questions

1. **Exact scope of additions/modifications per area:** Before implementing Phase 2, confirm the specific changes Amr wants first in **General settings**, **Refund/Exchange & Order History**, and **Reports**.
2. **Inventory when `trackInventory` is off:** Confirm with Hany whether `OfflineInventoryService.updateInventory()` already skips untracked items (or should be skipped by caller).
3. **Branching strategy:** Confirm whether the team is committing directly to `main` or using per-feature PR branches (recommended: short-lived feature branches).
4. **Negative stock policy:** On Contract 1 (`sale`), should stock be allowed to go negative (warn only) or clamped to `0`?
