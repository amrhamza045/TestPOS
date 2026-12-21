# Offline Clothing RetailPOS — Code Review & Phased Implementation Plan

**Target Audience:** Small-to-mid clothing shops transitioning from manual pen-and-paper / spreadsheets to their first POS.  
**Product Principles:** 100% Offline-first (SQLite), zero required product image uploads, no heavy locked PO/ERP bureaucracy, fast counter selling, effortless size-swap exchanges, and clear end-of-day cash & profit visibility.  
**Baseline:** `npx jest --config tests/jest.config.js` (290 suites / 1,079 tests passing), `npx tsc --noEmit` (0 errors), live 6-role QA run on `http://localhost:8082/`.

---

## Part 1: Multi-Axis Code Review (`/code-review-and-quality`)

### 1.1 Correctness Findings

| Severity | Area & Location | Finding | Structural Remedy |
|---|---|---|---|
| **Critical** | **Offline Inventory Lockout**<br>[InventoryScreen.tsx](file:///c:/Users/amr_h/Downloads/NewRetail/features/inventory/screens/InventoryScreen.tsx#L27), [useEcommerceSettings.ts](file:///c:/Users/amr_h/Downloads/NewRetail/features/platform-clients/hooks/useEcommerceSettings.ts#L162-L169) | `InventoryScreen` checks `ecommerceInitialized`, which is only `true` if `keyValueRepository.getItem('ecommercePlatform')` exists—even though `EcommerceSettingsStorage` saves to `config:ecommerceSettings`. Result: `Inventory` displays `E-Commerce Not Configured` in Offline Mode, which also blocks `InventoryCountScreen`. | Derive readiness from `EcommerceSettingsStorage` / `useActivePlatform()` (treating `'offline'` as configured) instead of a duplicate `'ecommercePlatform'` KV key. |
| **Critical** | **Split `OfflineProductService` Instances**<br>[OnboardingScreen.tsx](file:///c:/Users/amr_h/Downloads/NewRetail/features/onboarding/screens/OnboardingScreen.tsx#L33), [useOfflineProducts.ts](file:///c:/Users/amr_h/Downloads/NewRetail/features/catalogue/hooks/useOfflineProducts.ts#L24), [ProductServiceFactory.ts](file:///c:/Users/amr_h/Downloads/NewRetail/features/catalogue/services/product/ProductServiceFactory.ts#L34) | `OnboardingScreen` and `useOfflineProducts` mutate the exported `offlineProductService` singleton, while `SaleScreen` reads a separate `new OfflineProductService()` inside `ProductServiceFactory`. New products do not appear on `Sale` until a full page reload. | Route all offline product reads/writes through `ProductServiceFactory.getInstance().getService(ECommercePlatform.OFFLINE)` and remove/deprecate the duplicate singleton instance. |
| **Critical** | **0-Stock Onboarding & Hidden Management Items**<br>[OnboardingScreen.tsx](file:///c:/Users/amr_h/Downloads/NewRetail/features/onboarding/screens/OnboardingScreen.tsx#L193), [useOfflineProducts.ts](file:///c:/Users/amr_h/Downloads/NewRetail/features/catalogue/hooks/useOfflineProducts.ts#L36) | Onboarding creates products with `inventoryQuantity: 0` (so they render `Out of Stock` and disabled on `Sale`), and `useOfflineProducts.loadProducts()` calls `getProducts({ limit: 1000 })` without `includeOutOfStock: true`, hiding them from `Offline -> Products` too. | Pass `includeOutOfStock: true` in `useOfflineProducts`, and default onboarding offline products to editable starting stock (e.g., `10` or an optional stock field, or `trackInventory: false` when unspecified). |
| **Critical** | **Cash Checkout Cart Persistence & Cross-User Leak**<br>[CheckoutService.ts](file:///c:/Users/amr_h/Downloads/NewRetail/features/checkout/services/CheckoutService.ts#L474), [useCheckout.ts](file:///c:/Users/amr_h/Downloads/NewRetail/features/checkout/hooks/useCheckout.ts) | Completing a Cash payment creates the order (`status: pending/paid`), but the UI basket remains populated and persists across logout/login between `Salesman` and `Manager`. | Refresh/clear `BasketStateProvider` state immediately when checkout completes, and clear/scope active draft baskets on `AuthService.logout()`. |
| **Critical** | **Exchange Double-Counting in Reports**<br>[ExchangeService.ts](file:///c:/Users/amr_h/Downloads/NewRetail/features/returns/services/exchange/ExchangeService.ts), [ReportingService.ts](file:///c:/Users/amr_h/Downloads/NewRetail/features/reporting/services/ReportingService.ts#L59-L61) | An even-value Exchange (`£0.00` net) creates a new paid order (`£89.00`, `store_credit`), which `ReportingService` counts as a full new sale, inflating `Total Sales` from `£143.50` to `£232.50`. | Tag exchange replacement orders or record net exchange delta so `ReportingService` only counts net new revenue (and reflects returned item value separately). |
| **Required** | **Hardcoded `£` Currency Fallback**<br>[useCurrency.ts](file:///c:/Users/amr_h/Downloads/NewRetail/features/platform-clients/hooks/useCurrency.ts#L14) | `useCurrency()` reads `ecommerceSettings?.offline?.currency || 'GBP'` instead of `POSConfigService` (`currencySymbol` / currency code), and ignores `USD` selected in `POS Config`. | Unify currency resolution on a single source of truth (`POSConfigService` / `ecommerceSettings`) so all screens (`Sale`, `Products`, `Reports`, `ShiftModal`, `OrderHistory`) match. |
| **Required** | **Missing i18n Keys**<br>[OnboardingScreen.tsx](file:///c:/Users/amr_h/Downloads/NewRetail/features/onboarding/screens/OnboardingScreen.tsx), Cash checkout modal | Raw keys `onboarding.steps.peripherals` and `checkout.*` (`checkout.enterCashAmount`, `checkout.cashPayment`, `checkout.confirmCash`, etc.) render literally in the UI. | Add the missing keys to the translation JSON files and add a unit check ensuring no raw `checkout.*` / `onboarding.*` keys are missing. |
| **Required** | **Web `HidCaptureField` Polling Crash**<br>[HidCaptureField.tsx](file:///c:/Users/amr_h/Downloads/NewRetail/features/scanning/components/HidCaptureField.tsx#L38-L47) | `if (Platform.OS === 'web') return null;` comes *after* `useEffect`, so `setInterval` runs every 400ms on web and throws `TypeError: TextInput.State.currentlyFocusedInput is not a function`. | Return early inside `useEffect` when `Platform.OS === 'web'`. |
| **Required** | **Web CSV Export No-Op**<br>[ReportingScreen.tsx](file:///c:/Users/amr_h/Downloads/NewRetail/features/reporting/screens/ReportingScreen.tsx#L62) | `Share.share({ message: csv })` silently does nothing on web browsers. | Branch on `Platform.OS === 'web'` to trigger a standard `Blob` + `<a download>` CSV download. |
| **Required** | **Broken Procurement Screens**<br>[PurchaseOrdersScreen.tsx](file:///c:/Users/amr_h/Downloads/NewRetail/features/procurement/screens/PurchaseOrdersScreen.tsx), `InventoryCountScreen`, `ReorderPointConfigScreen`, `TransferOrdersScreen` | `PurchaseOrdersScreen` has no Create PO button (also blocking `VendorReturnsScreen`), `InventoryCountScreen` has no Start Count button, `ReorderPointConfigScreen` Save is a no-op, and `TransferOrdersScreen` has no product picker. | For our lean manual-to-digital MVP, replace heavy PO/Transfer friction with a fast **Quick Stock Adjust / Restock** flow on `InventoryScreen`, and hide unused enterprise procurement items (see Dead Code / Clutter Hygiene). |

### 1.2 Security & RBAC Findings

| Severity | Area & Location | Finding | Structural Remedy |
|---|---|---|---|
| **Critical** | **Cashier RBAC Bypass on Exchange**<br>[OrderHistoryScreen.tsx](file:///c:/Users/amr_h/Downloads/NewRetail/features/orders-sync/screens/OrderHistoryScreen.tsx#L77-L79), [OrderCard.tsx](file:///c:/Users/amr_h/Downloads/NewRetail/features/orders-sync/components/OrderCard.tsx#L75-L78) | `OrderCard` renders the `Exchange` button for all users and `handleExchange` navigates directly to `ExchangeScreen` without checking `exchange:process` or prompting for Manager PIN (unlike `Refund`). | Gate `handleExchange` with `permissionService.can` / `useManagerApproval` (or hide/lock with Manager PIN prompt on click) before opening `ExchangeScreen`. |
| **Required** | **Manager Access to Admin Settings & Users**<br>[SettingsTabComposer.ts](file:///c:/Users/amr_h/Downloads/NewRetail/features/settings/services/SettingsTabComposer.ts#L48-L97) | `offline` tab lacks `requiredAction: 'settings:edit'`, allowing `manager` role to access `OfflineManagementTab` and create/edit/delete users (`user:*` is `admin`-only in `actionRegistry.ts`). | Gate `offline` users section with `PermissionGate` (`user:edit` — already present on line 67 of `OfflineManagementTab.tsx`, verify `UsersSettingsTab` & `generic`/`pos` edits enforce `settings:edit`). |
| **Consider** | **Unreachable `PermissionSetsScreen`**<br>[MoreNavigator.tsx](file:///c:/Users/amr_h/Downloads/NewRetail/app/navigation/MoreNavigator.tsx#L277) | `PermissionSetsScreen` is registered in `MoreNavigator`, but has no menu entry in `MoreMenuComposer` or `Settings`. | Expose under `Settings -> Authentication` (for `admin`) once custom roles are needed. |

### 1.3 Architecture, Readability & Performance Findings

- **Architecture (Duplicate State Sources):** `ecommerceSettings` is stored in `MemorySecretsService` / `config:ecommerceSettings` while `ecommercePlatform` is checked separately in `keyValueRepository` (`useEcommerceSettings.ts:162`). Collapse to one source of truth.
- **Readability / Change Sizing:** `useCheckout.ts` (620 lines) and `ProcurementRepository.ts` (478 lines) are manageable, while `OfflineSetupStep` + `ProductFormModal` should be kept clean by extracting a small `VariantMatrixBuilder` helper rather than bloating `ProductFormModal.tsx`.
- **Performance (Web OPFS Lock & Scanner Polling):**
  - `expo-sqlite` on web uses `createSyncAccessHandle()` (exclusive single-tab lock). Surface a friendly **"RetailPOS is already open in another tab"** error boundary instead of silently falling back to Onboarding if OPFS lock fails.
  - Fixing `HidCaptureField.tsx` eliminates a 400ms error loop on web.

### 1.4 Clutter / Scope Hygiene (Ask Before Removing/Hiding)
For manual-to-digital clothing shops that do **not** want a locked PO/ERP system:
- `PurchaseOrdersScreen`, `VendorReturnsScreen`, `TransferOrdersScreen`, `VendorsScreen`, and `ReorderPointConfigScreen` add menu clutter and currently have broken/incomplete UI flows.
- **Proposal:** Hide `Procurement` (`Purchase Orders`, `Transfer Orders`, `Vendor Returns`, `Vendors`) behind an optional **"Advanced Inventory / Procurement"** toggle in `Settings` (off by default for Offline Retail), while keeping **Inventory (Quick Stock Adjust)**, **Inventory Count**, and **Print Labels** directly accessible.

---

## Part 2: Phased Implementation Plan (100% Offline Clothing POS)

We will execute phase by phase, verifying each phase with `npx jest`, `npx tsc --noEmit`, and live browser checks before moving to the next.

### Phase 1: Offline Core Stabilization, Currency, Cart & i18n
**Goal:** Make the existing Offline POS rock-solid on web & mobile with zero deadlocks, zero raw i18n keys, accurate currency, and clean cart lifecycle.
1. **Unblock Offline `InventoryScreen`:** Fix `useEcommerceSettings` readiness so `platform === 'offline'` is recognized as configured; allow direct stock viewing and **Quick Stock Adjustment** (`+1`, `-1`, `Set Qty`) on `InventoryScreen`.
2. **Unify `OfflineProductService`:** Route `OnboardingScreen` and `useOfflineProducts` through `ProductServiceFactory.getInstance().getService(ECommercePlatform.OFFLINE)`. Pass `includeOutOfStock: true` in `useOfflineProducts` and default onboarding offline items to sellable stock (or `trackInventory: false` if stock is omitted).
3. **Fix Cash Checkout & Cart Isolation:** Ensure `CheckoutService` / `useCheckout` refreshes/clears `BasketStateProvider` immediately on Cash completion, and clear/reset active draft basket on user logout.
4. **Fix Currency (`useCurrency`):** Read currency from `POSConfigService` / store config consistently across `Sale`, `Products`, `OrderHistory`, `Reports`, and `ShiftModal`.
5. **Fix i18n & Web Stability:** Add missing `checkout.*` and `onboarding.steps.peripherals` translations; guard `HidCaptureField.tsx` `useEffect` on `Platform.OS === 'web'`; add friendly OPFS multi-tab lock detection in `db.ts` / `OnboardingProvider`.
- **Verification:** `npx jest` + `npx tsc --noEmit` + browser test: onboard Offline USD store -> sell item with Cash -> verify cart clears, `$` renders everywhere, `Inventory` lists all products and updates stock without page reload.

### Phase 2: RBAC Hardening, Exchange Accounting & Simplified Navigation
**Goal:** Prevent Cashier privilege leaks, fix Exchange revenue inflation in Reports, and declutter the menu for first-time shop owners.
1. **Enforce RBAC on `OrderHistoryScreen`:** Gate `Exchange` (and `Refund`) with `permissionService.can` / `useManagerApproval` so Cashiers must enter a Manager PIN.
2. **Enforce `Settings` RBAC:** Ensure `manager` cannot edit `admin`-only settings (`settings:edit`) and cannot manage `Offline -> Users`.
3. **Fix Exchange Double-Counting:** Update `ExchangeService` / `ReportingService` so an even-value Exchange (`0.00` net) does not inflate `Total Sales` as a new `store_credit` sale, while still tracking net additional payment or net refund accurately.
4. **Declutter Navigation:** Gate `Procurement` (`Purchase Orders`, `Transfer Orders`, `Vendor Returns`, `Vendors`) behind an optional setting (hidden by default for simple offline shops), and surface `Print Labels` cleanly.
- **Verification:** Unit tests for `ReportingService` (exchange net-zero & up-sell) + `OrderHistoryScreen` RBAC + browser test as `Cashier` and `Manager`.

### Phase 3: Clothing Catalogue — Fast Size/Color Matrix (No Pictures Required)
**Goal:** Let a clothing shop add a garment style with multiple sizes/colors in seconds without uploading photos, and sell by size at the counter.
1. **Text-First `ProductFormModal`:** Make Image URL optional/collapsed under "Optional"; add quick **Size & Color Matrix** chips (e.g., `XS, S, M, L, XL` or waist `28–38` + Color tags + shared Price + optional Cost Price + per-size starting Stock) that generate `ProductVariant` rows on a single `Product`.
2. **1-Tap Size/Color Grid on `SaleScreen`:** Enhance `VariantPicker` so tapping a multi-variant garment tile shows a clean Size × Color grid with live stock per size and 1-tap add to cart.
3. **Garment Hangtag Labels:** Update `BarcodeLabelScreen` to display Style Name, Size/Color variant label, Price, and Barcode/SKU.
- **Verification:** Jest tests for variant matrix generation & `VariantPicker` + browser test: create `Classic Polo` (`S, M, L` × `Black, White`), sell `M / Black`, verify stock decrements only for `M / Black`.

### Phase 4: Counter Selling Experience — Quick Discounts & 1-Tap Size Swaps
**Goal:** Match the real-world speed of a clothing counter (quick discounts/bargaining, effortless size exchanges, gift receipts).
1. **Manual Line & Cart Discounts:** Add a clean `%` or fixed-amount discount button on cart items / tender bar (using `discount:manual` + Manager PIN modal if Cashier).
2. **1-Tap Size-Swap Exchange:** Add a fast "Swap Size/Variant" path in `ExchangeScreen` for same-product exchanges (`M -> L`) preserving original discounted price.
3. **Store Credit & Gift Receipt:** Surface Store Credit issuance on returns and redemption at checkout; add a "Gift Receipt" print/view option (hiding prices).
- **Verification:** Jest tests for discount & size-swap pricing + browser test: sell discounted item -> swap size `M -> L` with `0.00` difference.

### Phase 5: Simple Day-End Cash Reconciliation, Profit & Web CSV Export
**Goal:** Give the shop owner a trustworthy answer to *"How much did I sell today, how much cash should be in the drawer, and how much profit did I make?"*
1. **Cost Price & Daily Profit:** Add `costPrice` on variants and show **COGS, Gross Profit, and Margin %** in `ReportingScreen`.
2. **True End-of-Day Shift / Z-Report:** Fix `ShiftModal` (match store currency, hide behind-modal overlap), compute **Expected Drawer Cash** (`Opening Float + Cash Sales - Cash Refunds`), show **Over/Short Variance**, and persist shift history.
3. **Web CSV Export:** Implement browser `Blob` CSV download in `ReportingScreen` so Finance/Owner can export daily sales to Excel/Google Sheets.
- **Verification:** Jest tests for COGS/margin & shift variance math + browser test: open shift with `$100`, sell `$50` cash, close shift counting `$150` (`$0.00` variance), export CSV.
