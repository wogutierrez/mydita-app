# How to Generate & Package a Troubleshooting Handoff

1. **Copy the filtered file tree (paths only, no contents):**
   Get-ChildItem . -Recurse -File |
   Where-Object { $_.FullName -notmatch '\\(node_modules|dist|\.git|\.wrangler)\\' -and $_.Name -notmatch '^(package-lock\.json|pnpm-lock\.yaml|yarn\.lock)$' } |
   ForEach-Object { $\_.FullName.Replace((Get-Location).Path + '\', '') } |
   Set-Clipboard

2. Update docs/AI_HANDOFF.md with the current symptom, reproduction steps, and any console/network errors.
3. Copy a targeted file bundle (adjust the array to match the bug):

$files = @("docs/AI_HANDOFF.md", "package.json", "src/sync.js", "src/hooks/useShopData.js", "src/db.js")
($files | ForEach-Object { "=== $_ ===`n" + (Get-Content $_ -Raw) }) -join "`n`n" | Set-Clipboard

4. Paste into the AI chat:
   File tree (from step 1)
   File bundle (from step 3 — skip unrelated Clerk/Owner tab JSX)
   One sanitized payload/state snapshot
   Request: root-cause hypothesis + minimal diff before editing unrelated files.

You have a solid draft there, William—it's just **missing the actual PowerShell commands** from the previous message and could use a clean split so the handoff doc stays focused on the app while the guide handles the copy/paste workflow.

Here is a polished, ready-to-save **`docs/AI_HANDOFF.md`** (the app context) followed by a quick **`docs/AI_HANDOFF_GUIDE.md`** (the generation & prompt-packaging steps).

### 1. Save as `docs/AI_HANDOFF.md`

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

### 2. Save as `docs/AI_HANDOFF_GUIDE.md`

````markdown
# How to Generate & Package a Troubleshooting Handoff

1. **Copy the filtered file tree (paths only, no contents):**

   ```powershell
   Get-ChildItem . -Recurse -File |
     Where-Object { $_.FullName -notmatch '\\(node_modules|dist|\.git|\.wrangler)\\' -and $_.Name -notmatch '^(package-lock\.json|pnpm-lock\.yaml|yarn\.lock)$' } |
     ForEach-Object { $_.FullName.Replace((Get-Location).Path + '\', '') } |
     Set-Clipboard

   ```

2. **Update `docs/AI_HANDOFF.md`** with the current symptom, reproduction steps, and any console/network errors.
3. **Copy a targeted file bundle (adjust the array to match the bug):**

```powershell
$files = @("docs/AI_HANDOFF.md", "package.json", "src/sync.js", "src/hooks/useShopData.js", "src/db.js")
($files | ForEach-Object { "=== $_ ===`n" + (Get-Content $_ -Raw) }) -join "`n`n" | Set-Clipboard


4. **Paste into the AI chat:**
* File tree (from step 1)
* File bundle (from step 3 — skip unrelated Clerk/Owner tab JSX)
* One sanitized payload/state snapshot
* Request: **root-cause hypothesis + minimal diff** before editing unrelated files.


Once you fill in the symptom block in `docs/AI_HANDOFF.md`, you're ready to drop it into any fresh thread.
```
````
