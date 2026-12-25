# TestPOS team plan

Goal: a simple offline POS for clothing shops moving off pen and paper. One branch, one register.
Source of truth for behaviour: the "Expected ERP Workflow" PDF (sections A–K below refer to it).

## 1. Where the code is today (checked 25 Dec 2026, commit `7488386`)

- **PRs merged on `main`:** `#29` (`A5`), `#30` (`A6`), `#31` (`A4`), `#32` (`A8`), `#33` (desktop QA & offline inventory fixes), `#34` (updated `graphify-out/`).
- **Issues on GitHub:** labels and all 28 issues (`#1`–`#28`) created. **5 closed** (`#4`, `#24`, `#25`, `#26`, `#28`), **23 open**.
- **Earlier merge:** `phase-1-2-rebased` (Phases 1–5) was merged into `main` at `c80cfd7`. **Reproduce/check current `main` before changing code** so finished work is not duplicated.
- **Desktop QA fixes merged in PR `#33` (`a383ea9`):**
  - Order History **View Report** now works even when no shift is open (daily summary across displayed orders).
  - **Order Receipt** and **Shift Report** modals use the active store currency symbol and close when clicking outside.
  - **Refund** defaults to **Return with Refund** (not Transaction ID), with live autocomplete and flexible date formats (`DD-MM-YYYY`, `DD/MM/YYYY`, `YYYY/MM/DD`, `YYYY-MM-DD`) plus partial order-number matching.
  - **POS Config** defaults blank Tax Rate to `0%` and shows inline validation errors instead of failing silently on desktop.
  - Universal stack-based Back button (`app/navigation/backStack.ts`, `MoreNavigator.tsx`, `MainMenu.tsx`).
  - Offline mode hides `pending sync` banners, `1 ISSUE TO RESOLVE`, side-menu **Sync orders**, and order-card **Resync** (online sync code kept).
  - Offline inventory fixes: `OfflineInventoryService` handles `offline-`-prefixed IDs in both `resolveVariant()` and `getInventory()` and backfills missing legacy `product_variants` rows; `OfflineInventoryService.updateInventory()` emits `inventory:updated` and `useOfflineProducts` emits `product:updated` so **POS** and **Inventory** refresh immediately without restarting.
- **Knowledge graph:** `graphify-out/GRAPH_REPORT.md` and `graphify-out/graph.html` updated (PR `#34`, AST-only on 723 source files: 6,799 nodes, 20,923 edges, 238 communities).

## 2. Who owns what

| Person  | Areas                                                                                                          |
| ------- | -------------------------------------------------------------------------------------------------------------- |
| Mostafa | Sale (POS), Payment settings, Receipt                                                                          |
| Hany    | Inventory, Customers, Theme, **product setup** (added)                                                         |
| Amr     | General settings, Refund / Exchange / Order History, Reports, **users, roles, first-run setup, menus** (added) |

The "added" items are in the PDF but were not in anyone's list. Move them if you disagree.

## 3. Rules so you don't break each other's work

1. One task = one GitHub issue = one branch (`hany/H1-stock-movement`) = one small PR. No direct pushes to `main`.
2. Before a PR: `yarn lint` and `yarn test` pass. The agent merges after CI passes and its person says OK in chat. Money, stock and database PRs also get a review from another person's agent.
3. `shared/utils/dbSchema.ts`: announce in an issue before adding a migration, so two people don't take the same version number. Merge one migration PR at a time.
4. Shared files (`shared/**`, locale files, `app/navigation/**`): keep edits small and merge quickly. New UI text goes in every locale (there is a parity test).
5. Hide unused features (online platforms, multi-register, fiscal, procurement, KDS). **Don't delete them** during parallel work.
6. No new dependencies without saying why in the issue.

## 4. Shared contracts (agree these first, one `contract` issue each)

| ID  | Issue | Status   | Contract                                                                                                                                                                                     | Provides | Uses it      |
| --- | ----- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------ |
| C1  | `#1`  | OPEN     | **Stock movement**: one function for sale (−), saleable return (+), exchange (+ and −). Keyed by product + variant, with order ID. Calling it twice for one event must not move stock twice. | Hany     | Mostafa, Amr |
| C2  | `#2`  | OPEN     | **Order number**: short, unique, sequential, stored on the order.                                                                                                                            | Mostafa  | Amr          |
| C3  | `#3`  | OPEN     | **Customer identity**: phone + name, no email needed.                                                                                                                                        | Hany     | Mostafa      |
| C4  | `#4`  | **DONE** | **Currency**: canonical `pos.currencyCode` with derived `pos.currencySymbol`; `useCurrency()`, sync `getStoreCurrency()`, and `getStoreCurrencyCode()`.                                      | Amr      | everyone     |
| C5  | `#5`  | OPEN     | **Line label**: product name + size/colour (`optionSummary`) on receipts, history and reports.                                                                                               | Mostafa  | Amr          |

## 5. Order of work

1. **Setup:** labels & issues (**DONE**); confirm collaborators & protected `main` on GitHub.
2. **P0:** `#1` C1 → `#14` H1 → `#6` M1 & `#21` A1. Nothing else matters if stock and money are wrong.
3. **P1:** remaining contracts (`#2` C2, `#3` C3, `#5` C5), then the PDF gaps.
4. **P2:** polish and theme sweep.
5. **Acceptance:** run the shop-day test (section 9) together.

---

## 6. Mostafa: Sale, Payment settings, Receipt

| ID  | Issue | Status | Pri | Task                                                                                                                                                                                                                                                                    | Done when                                                                                        |
| --- | ----- | ------ | --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| M1  | `#6`  | OPEN   | P0  | **Deduct stock on sale** (needs C1). `CheckoutService.deductStockForSale` is already in `main` from `phase-1-2-rebased`; check against `#1` C1 notes (incl. `offline-` ID prefixes and line-level partial failure).                                                     | Selling 1 of M/Black lowers only M/Black by 1, once, and a stock movement is logged. Test added. |
| M2  | `#7`  | OPEN   | P1  | Order number (C2). Today receipts use the last 8 characters of the ID.                                                                                                                                                                                                  | New sales get a sequential number shown in history and on the receipt.                           |
| M3  | `#8`  | OPEN   | P1  | Payment settings (PDF F). `PaymentSettingsTab` only sets up card terminals, and cash is always on. Add on/off for cash, card (shop's own machine, recorded by hand) and one or two local methods (e.g. InstaPay, Vodafone Cash), a default, and a split-payment on/off. | Checkout shows only enabled methods. No terminal SDK needed to record a card sale.               |
| M4  | `#9`  | OPEN   | P1  | Success screen after payment (PDF D8): order number, total, method, received, change, Print / Skip. Save amount received and change on the order.                                                                                                                       | Cashier sees it after every sale, with or without a printer.                                     |
| M5  | `#10` | OPEN   | P1  | Fix receipt data. Reuse `getStoreCurrency()` (from C4/`#24`) and line labels (C5). Build the receipt data in **one** function used by checkout and both reprint paths.                                                                                                  | Auto-print and reprint are identical: currency, variant, cashier, method.                        |
| M6  | `#11` | OPEN   | P1  | **Test Arabic on a real thermal printer early.** `BasePrinterService` sends UTF-8 bytes, which many ESC/POS printers can't render in Arabic.                                                                                                                            | A real Arabic receipt prints correctly, or the chosen fallback (image or system print) does.     |
| M7  | `#12` | OPEN   | P2  | Receipt settings (PDF G): put the auto-print switch here (it lives in printer settings). Check on-screen receipt shows the configured header/footer.                                                                                                                    | Header, footer, paper width and auto-print all change the real output.                           |
| M8  | `#13` | OPEN   | P2  | Sale screen check (PDF D): search by name, category, code, barcode; variant must be chosen; cart `+` cannot exceed stock.                                                                                                                                               | Each point tried by hand and fixed if it fails.                                                  |

Main files: `features/checkout/`, `features/basket/`, `features/payments/`, `features/settings/screens/PaymentSettingsTab.tsx` and `ReceiptSettingsTab.tsx`, `features/orders-sync/components/Receipt*`, `features/hardware/services/printer/`.

## 7. Hany: Inventory, Customers, Theme, Product setup

| ID  | Issue | Status | Pri | Task                                                                                                                                                                                                                                                                      | Done when                                                                                       |
| --- | ----- | ------ | --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| H1  | `#14` | OPEN   | P0  | Build C1. Review Amr's audit notes on `#1` & `#14` (idempotency inside `updateInventory`, line-level `hasMovement`, exchange return reason, reversal on aborted exchange, and `offline-` ID prefix handling merged in PR `#33`).                                          | Sale, return and exchange reasons work and are tested, including no double apply.               |
| H2  | `#15` | OPEN   | P1  | Per-variant stock and barcode (PDF B). `buildProductVariants` gives every new variant the same stock and puts the barcode on the first one only. Add a small grid: size/colour, stock, barcode.                                                                           | Each variant can be entered and edited separately, and scanning it picks that variant.          |
| H3  | `#16` | OPEN   | P1  | Optional cost price on products and variants; custom sizes and colours (e.g. waist 28–38).                                                                                                                                                                                | Cost shows up in profit reports; custom values can be typed.                                    |
| H4  | `#17` | OPEN   | P1  | "Stock received" action (PDF C2). Quick adjust has no received reason; add one (`purchase_receive` exists). Keep damage and count corrections with a required reason.                                                                                                     | Receiving 10 adds 10 and shows in movement history. No purchase order needed.                   |
| H5  | `#18` | OPEN   | P1  | Customers by phone (C3, PDF E). Today checkout offline asks for **email only**, and the table requires a unique email. Lazy option: keep the schema and store an internal key made from the phone number, never shown to anyone. Note the choice in the issue.            | Add or find by phone or name at checkout; "Walk-in" needs nothing; no duplicates for one phone. |
| H6  | `#19` | OPEN   | P2  | "Add customer" and edit on the Customers screen; purchase history opens the order. (`CustomerProfileScreen` edit/adjust/issue buttons are now role-gated from PR `#30`; verify `localCustomerService.update` permission server/service-side.)                             | Works for a phone-only customer.                                                                |
| H7  | `#20` | OPEN   | P2  | Theme (PDF A4). About 93 component files use fixed `lightColors`, so a theme change only reaches part of the app. Hany converts shared components, writes a short how-to in the issue, and checks each theme. **Each owner converts their own screens** with that how-to. | Sale, inventory, customers, history, refund and reports follow the theme, including dark.       |

Main files: `features/inventory/`, `features/customers/`, `features/catalogue/`, `features/settings/components/ProductFormModal.tsx`, `features/settings/utils/productFormData.ts`, `shared/utils/themes.ts`, `shared/contexts/ThemeProvider.tsx`.

## 8. Amr: General settings, Refund / Exchange / History, Reports, Users

| ID  | Issue | Status              | Pri | Task                                                                                                                                                                                                                                                                                            | Done when                                                                                    |
| --- | ----- | ------------------- | --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| A1  | `#21` | OPEN                | P0  | **Add stock back on return and exchange** (needs C1/H1). Audit posted on `#1` & `#21`: Saleable/Damaged chooser and `RefundService` stock calls already exist on `main`; remaining gaps are aborted-exchange stock reversal, retry/failure handling, DB default fallback, and end-to-end tests. | Saleable: stock goes up. Damaged: it doesn't. Exchange replacement goes down. Tested.        |
| A2  | `#22` | OPEN                | P1  | Refund from the order (PDF H3). `RefundScreen` asks the user to type an order ID (now defaults to live autocomplete order search from PR `#33`). Add a Refund button in history that opens the order preloaded, with manager PIN.                                                               | No ID is ever typed. Can't refund more than was bought.                                      |
| A3  | `#23` | OPEN                | P1  | History search by order number (C2), customer name or phone, plus the existing date range. Show items, variants, payment method and cashier.                                                                                                                                                    | A receipt in hand finds its order in a few seconds.                                          |
| A4  | `#24` | **DONE** (PR `#31`) | P1  | One currency setting (C4). Canonical `pos.currencyCode` with derived `pos.currencySymbol` and reactive `useCurrency()`.                                                                                                                                                                         | Changing currency (e.g. EGP) changes every screen and receipt.                               |
| A5  | `#25` | **DONE** (PR `#29`) | P1  | Date/time format saved by `GenericSettingsTab` now applied via `shared/utils/dateTimeFormat.ts` & `useDateTimeFormat()` across Orders, Returns, Reports, and PDF export. (Printer files left for Mostafa; Stock Movements left for Hany.)                                                       | The setting visibly works.                                                                   |
| A6  | `#26` | **DONE** (PR `#30`) | P1  | Two roles in the UI: Management and Cashier (`manager` rows display as `Management`, no DB change). Cashiers can open Customers read-only; Exchange/Refund require manager PIN.                                                                                                                 | Cashier can sell, find customers, see history and reprint; refunds and exchanges need a PIN. |
| A7  | `#27` | OPEN                | P2  | Reports check (PDF K): compare each figure with a hand-counted test day. Returns shown separately; exchanges not counted twice; variant breakdown; CSV opens correctly with Arabic.                                                                                                             | Totals match the hand count exactly.                                                         |
| A8  | `#28` | **DONE** (PR `#32`) | P2  | Simplify menus and first-run setup (PDF A): offline mode hides `SyncQueue`, `Procurement`, `ecommerce`, and `multiregister` (without deleting them); onboarding goes straight to shop details + currency + tax + first Management user.                                                         | A new shop owner finishes setup without seeing online-platform options.                      |

Main files: `features/returns/`, `features/orders-sync/screens/`, `features/reporting/`, `features/settings/screens/POSConfigSettingsTab.tsx` and `GenericSettingsTab.tsx`, `features/authentication/`, `features/onboarding/`, `app/navigation/`.

## 9. Acceptance test: one shop day (all three together)

1. Fresh install: shop name, EGP, one Management and one Cashier account.
2. Add a simple item and a shirt in S/M/L × 2 colours with different stock.
3. Sell both for cash to a walk-in; check change, receipt and stock.
4. Sell to a new customer by phone.
5. Exchange M for L; refund one damaged item and one good item.
6. Reprint an old receipt: no new sale, no stock change.
7. Count the cash and stock by hand. They must match Reports and Inventory.

Don't show it to a real shop until step 7 matches.
