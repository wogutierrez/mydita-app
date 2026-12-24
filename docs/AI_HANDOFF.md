# Mydita POS — AI Handoff

## System Purpose & Stack

Offline-first PWA (**React, Vite, Dexie/IndexedDB, Firestore sync, Cloudflare Pages**) for Mydita POS (`mydita-app`).

## Directory Map

- `src/App.jsx` — Route check (`/admin` vs `PosApp`) and top-level controller wiring.
- `src/hooks/` — `useShopData.js`, `usePosActions.js`, `useFinancialSummary.js`.
- `src/components/clerk/` — `ClerkPosView.jsx`, `ClerkIntakeModal.jsx`, `CartModal.jsx`.
- `src/components/owner/` — `OwnerPinGate.jsx`, `OwnerConsole.jsx`, `BalanceTab.jsx`, `IntakeTab.jsx`, `ExpensesTab.jsx`, `ShopTab.jsx`.
- `src/components/shared/` & `src/components/` — `IntakeForm.jsx`, `Header.jsx`, `MenuDrawer.jsx`.
- `src/config/constants.js` & `src/utils/dates.js` — Shared constants and date keys.
- `src/db.js`, `src/seed.js`, `src/deviceMeta.js`, `src/sync.js`, `src/Admin.jsx` — Persistence, seeding, audit stamps, cloud sync, and admin console.

## Data Ownership & Write Rules

- **Dexie tables:** `shops`, `products`, `sales`, `purchases`, `expenses`, `cashLogs`.
- **Hook ownership:** `useShopData` manages DB init, active shop, filtered collections, and sync; `usePosActions` manages cart, checkout, intake, expenses, and cash logs; `useFinancialSummary` computes memoized KPIs and drawer reconciliation.
- **Mutations:** Soft deletes use `isDeleted` (plus `deletedAt` where applicable); writes stamp device/mode metadata via `withDeviceStamp` (`CLERK` vs `OWNER`).

## Active Invariants & Known Gotchas

- Scope queries and UI selectors by `shopId` (and normalize legacy rows missing `shopId`).
- Keep `onAfterReset` callback ordering safe (avoid temporal dead-zone references to `pos` in `useShopData`).
- Guard `dataEpoch` / reset flows so remote sync does not resurrect cleared or deleted records.

## Current Symptom & Reproduction Steps

- **Trigger:**
- **Expected:**
- **Actual:**
- **Console / Network Errors:**
