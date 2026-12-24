# Amr Plan: Low-Conflict Enhancements (Settings, Full Arabic/i18n, Theme, Reporting)

> Separate from the shared team contract plan in [plan.md](file:///c:/Users/amr_h/Downloads/NewRetail/tasks/plan.md) and [todo.md](file:///c:/Users/amr_h/Downloads/NewRetail/tasks/todo.md). This plan covers **Amr's low-conflict, standalone work** that can be executed step-by-step without blocking on Mostafa's POS/Checkout/Payment/Receipt changes or Hany's Inventory/Customers changes.

---

## Overview

Baseline verified at `main` (`5ed0cb1`). Key discoveries from reading the code:

1. **`ar/common.json` already has full key parity with `en/common.json` (1,046 / 1,046 keys, 0 missing).** The remaining gaps for _true_ system-wide Arabic support are:
   - Persisting the selected language across app restarts (`shared/locales/i18n.ts` currently only reads `expo-localization`).
   - RTL direction switching (`I18nManager` on native + `document.documentElement.dir` on web).
   - Replacing hardcoded English strings in UI components (e.g. `ThemeSettingsTab.tsx` uses literal `"Choose a theme"`, `"· Dark"`).
2. **`GenericSettingsTab.tsx`** still imports `lightColors` directly (ignores active theme) and has a `"Coming soon"` placeholder for Date & Time format.
3. **`ThemeProvider.tsx` / `ThemeSettingsTab.tsx`** currently only supports selecting a preset ID from `THEME_PRESETS` (`app.theme`).

> **Heads-up on Hany:** Hany's original list includes **Theme**. Before editing `shared/utils/themes.ts`, `shared/contexts/ThemeProvider.tsx`, or `ThemeSettingsTab.tsx`, give Hany a quick ping (or claim Phase 3 as Amr's branch) so you two don't duplicate work.

---

## Conflict Boundary (What This Plan Will NOT Touch)

To stay merge-conflict-free with Mostafa and Hany:

- **Do NOT touch:** `features/checkout/*`, `features/payments/*`, `features/hardware/*` (receipts), `features/inventory/*`, `features/customers/*`, `features/returns/services/refunds/RefundService.ts` (handled in `plan.md` Phase 1), `features/returns/services/exchange/ExchangeService.ts` (handled in `plan.md` Phase 1).
- **Safe to own directly:**
  - `shared/locales/*` (i18n persistence, RTL helper, missing hardcoded keys)
  - `features/settings/screens/GenericSettingsTab.tsx` (+ tests)
  - `features/settings/screens/POSConfigSettingsTab.tsx` (general store config / date-time / currency alignment)
  - `features/reporting/*` (read-only UI, CSV web export, i18n)
  - `features/orders-sync/screens/OrderHistoryScreen.tsx` (read-only display polish, i18n)
- **Coordinate once with Hany before starting:** `shared/utils/themes.ts`, `shared/contexts/ThemeProvider.tsx`, `features/settings/screens/ThemeSettingsTab.tsx`.

---

## Task Breakdown (Baby Steps)

### Phase 1: General Settings & Language Persistence (Zero Conflicts)

## Task 1: Persist selected language across restarts

**Description:** Update `shared/locales/i18n.ts` so `initI18n()` reads a saved language code from `keyValueRepository` (falling back to device locale, then `'en'`), and `changeLanguage()` persists the new selection so switching to Arabic (`ar`) survives restarts.

**Acceptance criteria:**

- [ ] Calling `changeLanguage('ar')` saves the preference in `keyValueRepository` under a dedicated key (e.g. `'app.language'`)
- [ ] On restart, `initI18n()` initializes with the saved language instead of resetting to device locale
- [ ] Invalid/missing stored values safely fall back to device locale or `'en'`

**Verification:**

- [ ] Tests pass: `npx jest --config tests/jest.config.js shared/locales/` (or unit test added for persistence)
- [ ] Build succeeds: `npx tsc --noEmit`
- [ ] Manual check: Switch to `العربية` in General Settings, refresh/restart → app stays in Arabic

**Dependencies:** None

**Files likely touched:**

- `shared/locales/i18n.ts`
- `shared/hooks/useTranslate.ts` (only if needed)

**Estimated scope:** Small (1–2 files)

---

## Task 2: Add Theme-awareness & Date/Time format options to `GenericSettingsTab`

**Description:** Migrate `GenericSettingsTab.tsx` from hardcoded `lightColors` to `useTheme().colors`, and replace the Date & Time `"Coming soon"` placeholder with real, persisted format preferences (e.g. `12h` / `24h` time format and date format `DD/MM/YYYY` / `MM/DD/YYYY` / `YYYY-MM-DD`).

**Acceptance criteria:**

- [ ] `GenericSettingsTab` updates colors immediately when theme changes (no hardcoded `lightColors`)
- [ ] Date format and 12h/24h time format selections persist in `keyValueRepository`
- [ ] All visible strings use `t(...)` and exist in both `en/common.json` and `ar/common.json`

**Verification:**

- [ ] Tests pass: `npx jest --config tests/jest.config.js features/settings/screens/GenericSettingsTab.test.tsx`
- [ ] Build succeeds: `npx tsc --noEmit`
- [ ] Manual check: Change theme + date/time format → reload and confirm both persist

**Dependencies:** Task 1

**Files likely touched:**

- `features/settings/screens/GenericSettingsTab.tsx`
- `features/settings/screens/GenericSettingsTab.test.tsx`
- `shared/locales/en/common.json`
- `shared/locales/ar/common.json`

**Estimated scope:** Medium (3–4 files)

---

## Task 3: Add Currency & Store General Settings consistency check

**Description:** Audit `POSConfigSettingsTab.tsx` and `useCurrency.ts` so store currency symbol/code, store name, and tax/locale display read consistently from one source (`POSConfigService`) across General Settings, Order History, and Reports.

**Acceptance criteria:**

- [ ] Changing currency in POS Config updates currency display in Order History and Reports without hardcoded `'£'`/`'GBP'` overrides
- [ ] No changes to payment processor config or checkout logic (Mostafa's scope)

**Verification:**

- [ ] Tests pass: `npx jest --config tests/jest.config.js features/settings/screens/POSConfigSettingsTab.test.tsx features/platform-clients/hooks/useCurrency.test.ts` (run existing tests)
- [ ] Build succeeds: `npx tsc --noEmit`

**Dependencies:** None

**Files likely touched:**

- `features/platform-clients/hooks/useCurrency.ts`
- `features/settings/screens/POSConfigSettingsTab.tsx` (only if needed)

**Estimated scope:** Small (1–2 files)

---

### Checkpoint: Phase 1 Complete (Settings & Language Persistence)

- [ ] Language persists across restart
- [ ] `GenericSettingsTab` is theme-aware and date/time preferences persist
- [ ] `npx tsc --noEmit` passes with 0 errors

---

### Phase 2: Full System-Wide Arabic & RTL Support (i18n)

## Task 4: Wire RTL direction utility for Arabic (`ar`)

**Description:** Create a small helper (e.g. `shared/locales/rtl.ts` or inside `i18n.ts`) that detects RTL languages (`ar`), sets `document.documentElement.dir = isRTL ? 'rtl' : 'ltr'` and `lang` on web, and calls `I18nManager.allowRTL` / `I18nManager.forceRTL` on native when needed (with a clear restart toast on native if direction changed).

**Acceptance criteria:**

- [ ] Switching to `ar` immediately flips web `dir="rtl"` and `lang="ar"`
- [ ] Switching back to `en` / `es` / `fr` / `de` flips back to `dir="ltr"`
- [ ] Native safely guards `Platform.OS !== 'web'` and notifies user if restart is required

**Verification:**

- [ ] Tests pass: unit test for `isRtlLanguage()` and direction helper
- [ ] Build succeeds: `npx tsc --noEmit`
- [ ] Manual check: Toggle Arabic ↔ English on web and verify layout direction flips

**Dependencies:** Task 1

**Files likely touched:**

- `shared/locales/i18n.ts`
- `shared/locales/i18n.test.ts` (new or existing)

**Estimated scope:** Small (1–2 files)

---

## Task 5: Replace hardcoded English strings in Amr's screens with `t(...)`

**Description:** Audit Amr-owned screens and shared settings chrome for hardcoded English strings (starting with `ThemeSettingsTab.tsx`, `SettingsScreen.tsx`, `OrderHistoryScreen.tsx`, `ReportingScreen.tsx`, and `RefundScreen.tsx` / `ExchangeScreen.tsx` UI labels) and move them into `en/common.json` + `ar/common.json`.

**Acceptance criteria:**

- [ ] Zero hardcoded English titles/descriptions/badges in `ThemeSettingsTab.tsx`, `GenericSettingsTab.tsx`, `SettingsScreen.tsx`, `ReportingScreen.tsx`, and `OrderHistoryScreen.tsx`
- [ ] `en/common.json` and `ar/common.json` maintain 100% key parity (0 missing keys)

**Verification:**

- [ ] Key parity script passes (0 missing keys between `en` and `ar`)
- [ ] Build succeeds: `npx tsc --noEmit`
- [ ] Tests pass for edited screens

**Dependencies:** Task 4

**Files likely touched:**

- `shared/locales/en/common.json`
- `shared/locales/ar/common.json`
- `features/settings/screens/ThemeSettingsTab.tsx`
- `features/reporting/screens/ReportingScreen.tsx`
- `features/orders-sync/screens/OrderHistoryScreen.tsx`

**Estimated scope:** Medium (4–5 files)

---

## Task 6: Add automated i18n parity test (EN ↔ AR)

**Description:** Add a lightweight Jest test verifying every translation key in `shared/locales/en/common.json` exists in `shared/locales/ar/common.json` (and vice versa) with non-empty values so Mostafa and Hany can't accidentally ship missing Arabic keys either.

**Acceptance criteria:**

- [ ] Test fails if any key exists in `en` but is missing or empty in `ar`
- [ ] Test runs fast (<1s) with no mocks or network calls

**Verification:**

- [ ] Tests pass: `npx jest --config tests/jest.config.js shared/locales/`

**Dependencies:** Task 5

**Files likely touched:**

- `shared/locales/i18nParity.test.ts`

**Estimated scope:** XS (1 file)

---

### Checkpoint: Phase 2 Complete (System-Wide Arabic & RTL)

- [ ] EN ↔ AR parity test passes (0 missing keys)
- [ ] Switching to Arabic persists, applies RTL, and renders Amr's screens cleanly in Arabic
- [ ] Review with human before starting Phase 3

---

### Phase 3: Expanded Theme Customizations (Confirm With Hany First!)

> **Quick check before starting:** Hany also has "Theme" on his list. Confirm with Hany that Amr owns these files (or agree on the split) before editing.

## Task 7: Extend `ThemeProvider` to support persisted customization overrides

**Description:** Keep existing `THEME_PRESETS` intact, and add an optional persisted customization object (e.g. `'app.theme.custom'`) supporting:

- **Primary accent color** (curated brand swatches)
- **Density / spacing scale** (`compact` | `comfortable` | `spacious`)
- **Font scale** (`small` | `medium` | `large`) for readability on small tablets / counters
- **Border radius style** (`sharp` | `rounded` | `pill`)

Expose these cleanly from `useTheme()` with backward-compatible defaults so no existing component breaks.

**Acceptance criteria:**

- [ ] Existing consumers using `useTheme().colors` continue working unchanged
- [ ] Custom accent color, font scale, density, and radius persist in `keyValueRepository`
- [ ] One-tap "Reset to preset defaults" restores clean preset values

**Verification:**

- [ ] Tests pass: `npx jest --config tests/jest.config.js shared/contexts/ThemeProvider.test.tsx` (or new test)
- [ ] Build succeeds: `npx tsc --noEmit`

**Dependencies:** Quick confirmation with Hany

**Files likely touched:**

- `shared/utils/themes.ts`
- `shared/contexts/ThemeProvider.tsx`

**Estimated scope:** Small (2 files)

---

## Task 8: Upgrade `ThemeSettingsTab` UI with live preview & controls

**Description:** Add clean, localized (`t(...)`) sections inside `ThemeSettingsTab.tsx` below the preset selector for:

1. Accent color swatch picker
2. Font size toggle (Small / Medium / Large)
3. UI density toggle (Compact / Comfortable / Spacious)
4. Corner radius toggle (Sharp / Rounded)
5. Live mini preview card + "Reset to defaults" button

**Acceptance criteria:**

- [ ] All controls update `useTheme()` immediately with live preview
- [ ] Every label uses `t(...)` in both `en` and `ar`
- [ ] Layout works cleanly in both LTR and RTL

**Verification:**

- [ ] Tests pass: `npx jest --config tests/jest.config.js features/settings/screens/ThemeSettingsTab.test.tsx`
- [ ] Build succeeds: `npx tsc --noEmit`
- [ ] Manual check: Customize theme in Arabic + Dark preset, reload, verify all overrides persist

**Dependencies:** Task 5, Task 7

**Files likely touched:**

- `features/settings/screens/ThemeSettingsTab.tsx`
- `features/settings/screens/ThemeSettingsTab.test.tsx`
- `shared/locales/en/common.json`
- `shared/locales/ar/common.json`

**Estimated scope:** Medium (3–4 files)

---

### Checkpoint: Phase 3 Complete (Theme Customizations)

- [ ] `ThemeSettingsTab` + `ThemeProvider` tests pass
- [ ] Existing screens remain unaffected when using default preset

---

### Phase 4: Safe Reporting Polish (Zero Conflicts)

## Task 9: Web CSV download in `ReportingScreen`

**Description:** Fix the web no-op where `Share.share({ message: csv })` does nothing on browsers by branching on `Platform.OS === 'web'` to trigger a standard `Blob` + `<a download>` CSV download.

**Acceptance criteria:**

- [ ] Clicking Export CSV on web downloads a valid `.csv` file with proper filename
- [ ] Native platforms continue using `Share.share` unchanged

**Verification:**

- [ ] Tests pass: `npx jest --config tests/jest.config.js features/reporting/screens/ReportingScreen.test.tsx`
- [ ] Build succeeds: `npx tsc --noEmit`
- [ ] Manual check: Export CSV from Reports on web and open in Excel/Sheets

**Dependencies:** None

**Files likely touched:**

- `features/reporting/screens/ReportingScreen.tsx`
- `features/reporting/screens/ReportingScreen.test.tsx`

**Estimated scope:** Small (2 files)

---

## Risks and Mitigations

| Risk                                                         | Impact  | Mitigation                                                                                                                    |
| ------------------------------------------------------------ | ------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Overlap with Hany on Theme files                             | Medium  | Ping Hany before Phase 3 (Tasks 7–8); Phases 1, 2, and 4 have zero overlap.                                                   |
| Large merge conflicts in `en/common.json` / `ar/common.json` | Low–Med | Group new keys neatly under existing namespaces (`settings.general.*`, `settings.theme.*`) and pull `origin/main` frequently. |
| Native RTL layout requires reload                            | Low     | Apply `dir="rtl"` immediately on web; show a clear localized notice on native if `I18nManager.forceRTL` changes.              |

## Recommended Order (Baby Steps)

1. **Task 1** → Persist selected language (`ar` survives restart)
2. **Task 2** → Theme-aware `GenericSettingsTab` + Date/Time format options
3. **Task 4** → RTL direction utility (`dir="rtl"` / `I18nManager`)
4. **Task 5 & 6** → Replace hardcoded strings in Amr's screens + EN↔AR parity test
5. **Task 9** → Web CSV download in `ReportingScreen`
6. **Task 3** → Currency source consistency check
7. **Task 7 & 8** → Expanded theme customizations (after quick OK from Hany)
