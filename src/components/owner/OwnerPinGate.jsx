export default function OwnerPinGate({
  defaultPin,
  pinInput,
  pinError,
  onPinChange,
  onUnlock,
  onCancel,
}) {
  return (
    <main className="flex-1 min-h-0 flex items-center justify-center p-4 bg-slate-900">
      <form
        onSubmit={onUnlock}
        className="w-full max-w-xs rounded-2xl bg-slate-800 border border-slate-700 p-5 flex flex-col gap-3"
      >
        <h2 className="text-base font-bold text-amber-400">Owner Mode PIN</h2>
        <p className="text-xs text-slate-400">
          Enter your shop PIN (default: {defaultPin}) to view cash
          reconciliation, profit reports, expenses, and Shop ID.
        </p>
        <input
          type="password"
          inputMode="numeric"
          value={pinInput}
          onChange={(e) => onPinChange(e.target.value)}
          placeholder="Enter PIN"
          className="rounded-xl bg-slate-900 border border-slate-600 px-3 py-2 text-sm text-slate-100"
        />
        {pinError && <p className="text-xs text-rose-400">{pinError}</p>}
        <div className="flex gap-2">
          <button
            type="submit"
            className="flex-1 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs"
          >
            Unlock
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-2 rounded-xl bg-slate-700 text-slate-200 text-xs font-semibold"
          >
            Cancel
          </button>
        </div>
      </form>
    </main>
  );
}
