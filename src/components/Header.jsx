export default function Header({
  shopName,
  mode,
  isSyncing,
  syncBadgeText,
  onModeToggle,
  onSyncNow,
  onToggleMenu,
}) {
  return (
    <header className="h-12 bg-slate-800 border-b border-slate-700 flex items-center justify-between px-2.5 sm:px-3 shrink-0 gap-2">
      <div className="flex items-center gap-2 min-w-0">
        <h1 className="font-bold text-xs sm:text-base tracking-wide shrink-0">
          Mydita POS
        </h1>
        <span className="text-[11px] sm:text-xs text-amber-300/90 font-medium truncate">
          {shopName ?? "Loading..."}
        </span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onModeToggle}
          className={`text-[10px] font-bold px-2 py-1 rounded transition-colors ${
            mode === "OWNER"
              ? "bg-amber-500 text-slate-950 hover:bg-amber-400"
              : "bg-slate-700 hover:bg-slate-600 text-slate-100"
          }`}
        >
          {mode === "OWNER" ? "Owner" : "Clerk"}
        </button>

        <button
          type="button"
          onClick={onSyncNow}
          disabled={isSyncing}
          className="text-[10px] font-bold px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white transition-colors"
        >
          {isSyncing ? "..." : "Sync"}
        </button>

        <span
          title={syncBadgeText}
          className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse hidden sm:inline-block"
        />
        <span className="text-[10px] text-slate-400 font-medium hidden lg:inline">
          {syncBadgeText}
        </span>

        <button
          type="button"
          aria-label="Open menu"
          onClick={onToggleMenu}
          className="h-7 w-7 rounded bg-slate-700 hover:bg-slate-600 text-slate-100 font-black text-sm flex items-center justify-center"
        >
          ⋮
        </button>
      </div>
    </header>
  );
}
