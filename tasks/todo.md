# Task List: RetailPOS Team Split (Baby Steps)

Source plan: [plan.md](file:///c:/Users/amr_h/Downloads/NewRetail/tasks/plan.md)

---

## Phase 0: Shared Contracts & Git Safety (Everyone — Do First)

## Task 1: Sync repo and confirm the 3 integration contracts with Mostafa & Hany

**Owner:** Amr (with Mostafa & Hany)  
**Description:** Make sure local `main` matches `origin/main` (`5ed0cb1` confirmed) and align with Mostafa and Hany on the 3 contracts in `tasks/plan.md` (Sale → Inventory, Refund/Exchange → Inventory, Sale → Order History & Reports) so nobody writes conflicting code.

**Acceptance criteria:**

- [ ] Local `main` is up to date with `origin/main` (already verified at `5ed0cb1`)
- [ ] Mostafa confirms Contract 1 (sale deduction call) & Contract 3 (`payments_json` / `returns.exchange_order_id`)
- [ ] Hany confirms Contract 1 & Contract 2 (`InventoryUpdate` metadata fields & negative-stock policy)

**Verification:**

- [ ] Manual check: Written agreement or note from Mostafa and Hany on the 4 open questions in `tasks/plan.md`

**Dependencies:** None

**Files likely touched:**

- `tasks/plan.md`

**Estimated scope:** XS (0-1 files)

---

## Task 2: Verify `InventoryUpdate` contract fields for `sale`, `return`, and `exchange`

**Owner:** Hany (reviewed by Amr & Mostafa)  
**Description:** Inspect `InventoryServiceInterface.ts` and `OfflineInventoryService.ts` to confirm `updateInventory()` accepts `reason` (`'sale' | 'return' | 'exchange'`), `referenceType`, `referenceId`, `actorId`, and `variantId`, and handles relative adjustments (`adjustment: true`) plus untracked products cleanly.

**Acceptance criteria:**

- [ ] Confirm `InventoryUpdate` type supports `productId`, `variantId`, `quantity` (signed delta), `adjustment: true`, `reason`, `referenceType`, `referenceId`, `actorId`
- [ ] Confirm `OfflineInventoryService.updateInventory()` writes matching rows to `stock_movements`
- [ ] Confirm behavior for untracked products and negative stock is documented

**Verification:**

- [ ] Tests pass: `npx jest --config tests/jest.config.js features/inventory/services/platforms/OfflineInventoryService.test.ts`
- [ ] Build succeeds: `npx tsc --noEmit`

**Dependencies:** Task 1

**Files likely touched:**

- `features/inventory/services/InventoryServiceInterface.ts`
- `features/inventory/services/platforms/OfflineInventoryService.ts`

**Estimated scope:** Small (1-2 files)

---

## Checkpoint: After Tasks 1–2 (Contracts Frozen)

- [ ] Mostafa, Hany, and Amr agree on all 3 contracts
- [ ] `OfflineInventoryService` tests pass
- [ ] `npx tsc --noEmit` passes with 0 errors
- [ ] Review with human before proceeding to Phase 1

---

## Phase 1: Contract Wiring (Baby Steps — Resolve Conflict Zones First)

## Task 3: Restock inventory inside `ReturnService.processReturn()` (Conflict 2)

**Owner:** Amr (coordinate with Hany)  
**Description:** Update `ReturnService.processReturn()` so that when `item.restock === true` (default true), it calls `InventoryServiceFactory.getInstance().getService().updateInventory(...)` with positive relative delta `+item.quantity`, `adjustment: true`, `reason: 'return'` (or `'exchange'` when passed by caller), `referenceType: 'return'`, `referenceId: returnId`, and `actorId`. Ensure `OfflineRefundService` does NOT also restock.

**Acceptance criteria:**

- [ ] Returning a line with `restock: true` increments inventory by `+quantity` for the exact `productId` + `variantId`
- [ ] Returning a line with `restock: false` leaves inventory unchanged
- [ ] Failure to update inventory is logged as non-fatal warning and does not roll back the completed return record

**Verification:**

- [ ] Tests pass: `npx jest --config tests/jest.config.js features/returns/services/refunds/ReturnService.test.ts`
- [ ] Build succeeds: `npx tsc --noEmit`
- [ ] Manual check: Refund 1 unit offline → inventory increases by 1 and `stock_movements` logs 1 `'return'` row

**Dependencies:** Task 2

**Files likely touched:**

- `features/returns/services/refunds/RefundService.ts`
- `features/returns/services/refunds/ReturnService.test.ts`

**Estimated scope:** Small (2 files)

---

## Task 4: Wire exchange reason & rollback compensation in `ExchangeService.confirm()` (Conflict 2)

**Owner:** Amr (coordinate with Hany & Mostafa)  
**Description:** Pass the `'exchange'` movement reason from `ExchangeService.confirm()` into `returnService.processReturn()` (and exchange options on `checkoutService.completePayment()` if supported). If order creation fails after returns succeed, compensate both the return rows and any restock movement.

**Acceptance criteria:**

- [ ] Exchange return leg records inventory `+qty` with reason `'exchange'`
- [ ] Exchange compensation on failed new-order creation reverses the restocked quantity (`-qty`)
- [ ] Successful exchange links `returns.exchange_order_id = newOrderId` so Reports never double-count

**Verification:**

- [ ] Tests pass: `npx jest --config tests/jest.config.js features/returns/services/exchange/ExchangeService.test.ts`
- [ ] Build succeeds: `npx tsc --noEmit`
- [ ] Manual check: Size swap `M -> L` leaves `M` at `+1`, `L` at `-1`

**Dependencies:** Task 3

**Files likely touched:**

- `features/returns/services/exchange/ExchangeService.ts`
- `features/returns/services/exchange/ExchangeService.test.ts`

**Estimated scope:** Small (2 files)

---

## Task 5: Deduct inventory inside `CheckoutService.completePayment()` (Conflict 1)

**Owner:** Mostafa (coordinate with Hany)  
**Description:** In `CheckoutService.completePayment()` Phase 2 (non-fatal post-payment, right after payment is durably `'paid'`), call `InventoryServiceFactory.getInstance().getService().updateInventory(...)` with negative relative deltas (`-item.quantity`), `adjustment: true`, `reason: 'sale'` (or `'exchange'`), `referenceType: 'order'`, `referenceId: orderId`, and `actorId: orderRow.cashier_id`.

**Acceptance criteria:**

- [ ] Completing a sale deducts `-item.quantity` per line item keyed by `productId` + `variantId`
- [ ] Inventory deduction failure never flips a `'paid'` order back to `'failed'`; it logs and appends to `warnings[]`
- [ ] `checkReorderPointsAfterSale` runs _after_ deduction so reorder alerts reflect updated stock

**Verification:**

- [ ] Tests pass: `npx jest --config tests/jest.config.js features/checkout/`
- [ ] Build succeeds: `npx tsc --noEmit`
- [ ] Manual check: Sell 2 units offline → inventory decreases by 2 and `stock_movements` logs `'sale'`

**Dependencies:** Task 2

**Files likely touched:**

- `features/checkout/services/CheckoutService.ts`
- `features/checkout/services/CheckoutService.test.ts` (or equivalent existing test)

**Estimated scope:** Small (2 files)

---

## Checkpoint: After Tasks 3–5 (Conflict Zones Resolved)

- [ ] Targeted Jest tests for `inventory`, `checkout`, and `returns` pass
- [ ] `npx tsc --noEmit` passes with 0 errors
- [ ] End-to-end check: Sale (-qty), Refund (+qty), Exchange (+old / -new)
- [ ] Verify Reports do not double-count exchange revenue
- [ ] Review with human before starting Phase 2 feature work

---

## Phase 2: Amr's Feature Work (Baby Steps)

> Confirm the exact requested additions/modifications with Amr before implementing each task below.

## Task 6: General settings additions & alignment

**Owner:** Amr  
**Description:** Review `features/settings/` general & POS config tabs, ensure role gating (`settings:edit`) is enforced, and apply Amr's requested general settings additions while keeping `POSConfigService` as the single source of truth for currency/store settings.

**Acceptance criteria:**

- [ ] General settings changes persist across restart via `POSConfigService`
- [ ] Currency change reflects consistently via `useCurrency` across Order History and Reports
- [ ] Non-admin roles respect `settings:edit` permissions

**Verification:**

- [ ] Tests pass: `npx jest --config tests/jest.config.js features/settings/`
- [ ] Build succeeds: `npx tsc --noEmit`
- [ ] Manual check: Update store name/currency in General Settings and verify in Order History & Reports

**Dependencies:** Task 1

**Files likely touched:**

- `features/settings/services/SettingsTabComposer.ts`
- `features/settings/screens/` (specific tab to confirm with Amr)

**Estimated scope:** Small–Medium (2-4 files)

---

## Task 7: Order History modifications

**Owner:** Amr  
**Description:** Implement Amr's requested Order History improvements in `features/orders-sync/` (aligned with Mostafa's Contract 3 `OrderRow` / `payments_json` / `returns.exchange_order_id` schema).

**Acceptance criteria:**

- [ ] Completed sales from Mostafa's POS flow display accurately with exact payment method(s) and totals
- [ ] Exchange replacement orders and refunded orders are clearly indicated without confusing totals
- [ ] Manager approval continues to gate `exchange:process` and `refund:process`

**Verification:**

- [ ] Tests pass: `npx jest --config tests/jest.config.js features/orders-sync/screens/OrderHistoryScreen.test.tsx`
- [ ] Build succeeds: `npx tsc --noEmit`
- [ ] Manual check: View today's sales, refunded order, and exchange order in Order History

**Dependencies:** Tasks 3, 4, 5

**Files likely touched:**

- `features/orders-sync/screens/OrderHistoryScreen.tsx`
- `features/orders-sync/components/OrderCard.tsx` (or `OrderHistoryListItem.tsx`)
- `features/orders-sync/screens/OrderHistoryScreen.test.tsx`

**Estimated scope:** Small–Medium (2-4 files)

---

## Task 8: Refund & Exchange UX polish

**Owner:** Amr  
**Description:** Refine `RefundScreen` / `ExchangeScreen` per Amr's requirements (e.g., per-item restock toggle visibility, clear feedback on refund/restock outcome, smooth size-swap flow).

**Acceptance criteria:**

- [ ] Users can clearly see and control whether returned items are restocked
- [ ] Partial failures (e.g., return saved, restock warning) surface clear messages
- [ ] Exchange totals and net due / credit owed use `shared/utils/money.ts`

**Verification:**

- [ ] Tests pass: `npx jest --config tests/jest.config.js features/returns/`
- [ ] Build succeeds: `npx tsc --noEmit`
- [ ] Manual check: Complete a partial refund and a size-swap exchange

**Dependencies:** Tasks 3, 4

**Files likely touched:**

- `features/returns/screens/RefundScreen.tsx`
- `features/returns/screens/ExchangeScreen.tsx`
- `features/returns/components/ReturnItemsForm.tsx`

**Estimated scope:** Medium (3-4 files)

---

## Task 9: Reports additions & verification

**Owner:** Amr  
**Description:** Verify and extend `features/reporting/` per Amr's requirements, confirming completed sales, payment breakdown, refunds, and exchange net-revenue match Order History and physical drawer cash (including web CSV download if needed).

**Acceptance criteria:**

- [ ] Even-value exchange (`0.00` net) does not inflate `Total Sales`
- [ ] Paid sales with `store_credit` (non-exchange) still count as full sales
- [ ] Report currency matches `useCurrency()` / General Settings (no hardcoded `'GBP'` fallback mismatch)
- [ ] CSV export works on web (Blob download) and native (Share)

**Verification:**

- [ ] Tests pass: `npx jest --config tests/jest.config.js features/reporting/`
- [ ] Build succeeds: `npx tsc --noEmit`
- [ ] Manual check: Run a sale, refund, and exchange and verify totals reconcile in Reports

**Dependencies:** Tasks 4, 5, 6

**Files likely touched:**

- `features/reporting/services/ReportingService.ts`
- `features/reporting/services/salesReportAggregator.ts`
- `features/reporting/screens/ReportingScreen.tsx`

**Estimated scope:** Medium (3 files)

---

## Checkpoint: After Tasks 6–9 (Amr's Scope Complete)

- [ ] `npx jest --config tests/jest.config.js features/settings/ features/orders-sync/ features/returns/ features/reporting/` passes
- [ ] `npx tsc --noEmit` passes with 0 errors
- [ ] End-to-end check passes: Sale → Order History → Refund/Exchange → Inventory → Reports
- [ ] Ready for PR / review with Mostafa and Hany
