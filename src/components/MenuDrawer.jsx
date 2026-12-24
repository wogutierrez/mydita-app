export default function MenuDrawer({
  isOpen,
  shopName,
  currentShopId,
  deviceLabel,
  syncBadgeText,
  mode,
  isOwnerUnlocked,
  menuPinInput,
  menuPinError,
  onClose,
  onModeToggle,
  onLockOwner,
  onMenuPinChange,
  onUnlockFromMenu,
  onClearSales,
  onResetAllData,
}) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 flex justify-end"
      onClick={onClose}
    >
      <aside
        className="w-72 max-w-[85vw] h-full bg-slate-900 border-l border-slate-700 p-4 flex flex-col gap-4 overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h2 className="text-sm font-black text-slate-100">Menu</h2>
            <p className="text-[11px] text-slate-400 truncate">
              {shopName ?? "Mydita Local Shop"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 rounded-lg bg-slate-800 text-xs font-bold text-slate-300"
          >
            ✕
          </button>
        </div>

        <div className="rounded-xl bg-slate-800/80 border border-slate-700 p-3 text-xs space-y-1">
          <div className="text-slate-400">
            Shop ID:{" "}
            <span className="font-mono text-amber-400">{currentShopId}</span>
          </div>
          <div className="text-slate-400">
            Device: <span className="text-slate-200">{deviceLabel}</span>
          </div>
          <div className="text-slate-400">Sync: {syncBadgeText}</div>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onModeToggle}
            className="w-full py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-left text-xs font-bold text-slate-100"
          >
            Switch to {mode === "OWNER" ? "Clerk Mode" : "Owner Mode"}
          </button>
          {isOwnerUnlocked && (
            <button
              type="button"
              onClick={onLockOwner}
              className="w-full py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-left text-xs font-bold text-amber-300"
            >
              Lock Owner PIN
            </button>
          )}
        </div>

        <div className="border-t border-slate-800 pt-3 flex flex-col gap-2.5">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-rose-400">
            Protected Actions
          </h3>

          {!isOwnerUnlocked ? (
            <form
              onSubmit={onUnlockFromMenu}
              className="rounded-xl bg-slate-800/80 border border-slate-700 p-3 flex flex-col gap-2"
            >
              <p className="text-[11px] text-slate-400">
                Enter Owner PIN to unlock destructive actions.
              </p>
              <input
                type="password"
                inputMode="numeric"
                value={menuPinInput}
                onChange={(e) => onMenuPinChange(e.target.value)}
                placeholder="Owner PIN"
                className="rounded-lg bg-slate-900 border border-slate-600 px-2.5 py-1.5 text-xs"
              />
              {menuPinError && (
                <p className="text-[11px] text-rose-400">{menuPinError}</p>
              )}
              <button
                type="submit"
                className="py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs"
              >
                Unlock Actions
              </button>
            </form>
          ) : (
            <>
              <button
                type="button"
                onClick={onClearSales}
                className="w-full py-2.5 px-3 rounded-xl bg-rose-950/70 hover:bg-rose-900 border border-rose-800 text-left text-xs font-bold text-rose-200"
              >
                Clear Sales (Sync Delete)
              </button>
              <button
                type="button"
                onClick={onResetAllData}
                className="w-full py-2.5 px-3 rounded-xl bg-amber-950/70 hover:bg-amber-900 border border-amber-800 text-left text-xs font-bold text-amber-200"
              >
                Reset All Local Data
              </button>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
