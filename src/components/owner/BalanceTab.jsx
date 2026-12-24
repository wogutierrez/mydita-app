export default function BalanceTab({
  todayKey,
  financialSummary,
  todayCashLog,
  openingFloatInput,
  actualCashInput,
  cashLogStatus,
  balancePeriod,
  onOpeningFloatChange,
  onActualCashChange,
  onSaveCashLog,
  onBalancePeriodChange,
}) {
  const {
    openingFloat,
    todayCashSales,
    todaySupplierPayouts,
    expectedCash,
    cashDifference,
    revenue,
    stockSpend,
    grossProfit,
    monthlyOverhead,
    netBalance,
    topItems,
  } = financialSummary;

  return (
    <section className="rounded-xl bg-slate-800 border border-slate-700 p-3 flex flex-col gap-3">
      <div className="rounded-xl bg-slate-900/90 border border-sky-700/50 p-3 flex flex-col gap-2 text-xs">
        <h3 className="font-bold text-sky-400 uppercase tracking-wider">
          End-of-Day Cash Reconciliation ({todayKey})
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="rounded-lg bg-slate-800/80 p-2">
            <span className="text-slate-400 block">Opening Float</span>
            <strong className="text-sm text-slate-100">
              ${openingFloat.toFixed(2)}
            </strong>
          </div>
          <div className="rounded-lg bg-slate-800/80 p-2">
            <span className="text-slate-400 block">+ Cash Sales</span>
            <strong className="text-sm text-emerald-400">
              ${todayCashSales.toFixed(2)}
            </strong>
          </div>
          <div className="rounded-lg bg-slate-800/80 p-2">
            <span className="text-slate-400 block">− Stock Paid</span>
            <strong className="text-sm text-amber-400">
              ${todaySupplierPayouts.toFixed(2)}
            </strong>
          </div>
          <div className="rounded-lg bg-sky-950/60 border border-sky-800 p-2">
            <span className="text-sky-300 block">Expected Cash</span>
            <strong className="text-sm text-sky-200">
              ${expectedCash.toFixed(2)}
            </strong>
          </div>
        </div>

        {todayCashLog?.updatedByDeviceLabel && (
          <p className="text-[11px] text-slate-400">
            Last float update: {todayCashLog.updatedByDeviceLabel} (
            {todayCashLog.updatedByMode || "—"})
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <input
            type="number"
            step="0.01"
            value={openingFloatInput}
            onChange={(e) => onOpeningFloatChange(e.target.value)}
            placeholder="Opening float $"
            className="w-32 rounded-lg bg-slate-800 border border-slate-600 px-2.5 py-1.5 text-xs"
          />
          <input
            type="number"
            step="0.01"
            value={actualCashInput}
            onChange={(e) => onActualCashChange(e.target.value)}
            placeholder="Actual cash counted $"
            className="flex-1 min-w-[140px] rounded-lg bg-slate-800 border border-slate-600 px-2.5 py-1.5 text-xs"
          />
          <button
            type="button"
            onClick={onSaveCashLog}
            className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs"
          >
            Save Count
          </button>
        </div>

        {cashDifference !== null && (
          <p
            className={`text-xs font-bold ${
              cashDifference === 0
                ? "text-emerald-400"
                : cashDifference > 0
                  ? "text-sky-300"
                  : "text-rose-400"
            }`}
          >
            {cashDifference === 0
              ? "✓ Drawer balanced exactly ($0.00 difference)."
              : cashDifference > 0
                ? `Over by +$${cashDifference.toFixed(2)}`
                : `Short by -$${Math.abs(cashDifference).toFixed(2)}`}
          </p>
        )}
        {cashLogStatus && (
          <p className="text-[11px] text-emerald-300">{cashLogStatus}</p>
        )}
      </div>

      <div className="flex gap-2">
        {["DAILY", "WEEKLY", "MONTHLY"].map((period) => (
          <button
            key={period}
            type="button"
            onClick={() => onBalancePeriodChange(period)}
            className={`px-3 py-1 rounded-lg text-xs font-bold ${
              balancePeriod === period
                ? "bg-emerald-600 text-white"
                : "bg-slate-700 text-slate-300"
            }`}
          >
            {period}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-xl bg-slate-900 p-3 border border-slate-700">
          <span className="text-slate-400">Sales Revenue</span>
          <p className="text-lg font-black text-emerald-400">
            ${revenue.toFixed(2)}
          </p>
        </div>
        <div className="rounded-xl bg-slate-900 p-3 border border-slate-700">
          <span className="text-slate-400">Stock Spend (Intake)</span>
          <p className="text-lg font-black text-amber-400">
            ${stockSpend.toFixed(2)}
          </p>
        </div>
        <div className="rounded-xl bg-slate-900 p-3 border border-slate-700">
          <span className="text-slate-400">Gross Product Profit</span>
          <p className="text-lg font-black text-slate-100">
            ${grossProfit.toFixed(2)}
          </p>
        </div>
        <div className="rounded-xl bg-slate-900 p-3 border border-slate-700">
          <span className="text-slate-400">
            {balancePeriod === "MONTHLY"
              ? `Net Balance (after $${monthlyOverhead.toFixed(2)} overhead)`
              : "Period Profit"}
          </span>
          <p className="text-lg font-black text-emerald-300">
            ${netBalance.toFixed(2)}
          </p>
        </div>
      </div>

      <div className="rounded-xl bg-slate-900 p-3 border border-slate-700 text-xs">
        <h3 className="font-bold text-slate-300 mb-1.5">Top Items Sold</h3>
        {topItems.length === 0 ? (
          <p className="text-slate-500">No sales in this window.</p>
        ) : (
          <ul className="space-y-1">
            {topItems.map(([name, qty]) => (
              <li key={name} className="flex justify-between">
                <span>{name}</span>
                <span className="font-bold text-emerald-400">
                  {qty} units
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}