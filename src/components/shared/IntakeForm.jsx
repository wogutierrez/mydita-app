export default function IntakeForm({
  categories,
  shopProducts,
  intakeMode,
  selectedProductId,
  intakeName,
  intakeCategory,
  intakeBuyPrice,
  intakeSellPrice,
  intakeQty,
  intakeStatus,
  unitProfit,
  marginPct,
  parsedBuy,
  parsedQty,
  showTable = true,
  onIntakeModeChange,
  onSelectRestockProduct,
  onIntakeNameChange,
  onIntakeCategoryChange,
  onIntakeBuyPriceChange,
  onIntakeSellPriceChange,
  onIntakeQtyChange,
  onSaveIntake,
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => onIntakeModeChange("NEW")}
          className={`px-3 py-1 rounded-lg text-xs font-bold ${
            intakeMode === "NEW"
              ? "bg-emerald-600 text-white"
              : "bg-slate-700 text-slate-300"
          }`}
        >
          + New Product
        </button>
        <button
          type="button"
          onClick={() => onIntakeModeChange("RESTOCK")}
          className={`px-3 py-1 rounded-lg text-xs font-bold ${
            intakeMode === "RESTOCK"
              ? "bg-emerald-600 text-white"
              : "bg-slate-700 text-slate-300"
          }`}
        >
          Restock Existing
        </button>
      </div>

      <form
        onSubmit={onSaveIntake}
        className="grid grid-cols-1 sm:grid-cols-2 gap-2"
      >
        {intakeMode === "RESTOCK" ? (
          <select
            value={selectedProductId}
            onChange={(e) => onSelectRestockProduct(e.target.value)}
            className="sm:col-span-2 rounded-lg bg-slate-900 border border-slate-600 px-3 py-2 text-xs"
          >
            <option value="">Select product to restock...</option>
            {shopProducts.map((p) => (
              <option key={p.productId || p.id} value={p.productId || p.id}>
                {p.name} (Stock: {p.stock ?? 0})
              </option>
            ))}
          </select>
        ) : (
          <>
            <input
              type="text"
              value={intakeName}
              onChange={(e) => onIntakeNameChange(e.target.value)}
              placeholder="Product name (e.g., Mazoe 2L)"
              className="rounded-lg bg-slate-900 border border-slate-600 px-3 py-2 text-xs"
            />
            <select
              value={intakeCategory}
              onChange={(e) => onIntakeCategoryChange(e.target.value)}
              className="rounded-lg bg-slate-900 border border-slate-600 px-3 py-2 text-xs"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </>
        )}

        <input
          type="number"
          step="0.01"
          value={intakeBuyPrice}
          onChange={(e) => onIntakeBuyPriceChange(e.target.value)}
          placeholder="Buy price (supplier cost)"
          className="rounded-lg bg-slate-900 border border-slate-600 px-3 py-2 text-xs"
        />
        <input
          type="number"
          step="0.01"
          value={intakeSellPrice}
          onChange={(e) => onIntakeSellPriceChange(e.target.value)}
          placeholder="Sell price (retail)"
          className="rounded-lg bg-slate-900 border border-slate-600 px-3 py-2 text-xs"
        />
        <input
          type="number"
          value={intakeQty}
          onChange={(e) => onIntakeQtyChange(e.target.value)}
          placeholder="Quantity received"
          className="rounded-lg bg-slate-900 border border-slate-600 px-3 py-2 text-xs"
        />

        <div className="rounded-lg bg-slate-900/80 border border-slate-700 px-3 py-2 text-xs flex items-center justify-between">
          <span>
            Profit:{" "}
            <strong className="text-emerald-400">
              ${unitProfit.toFixed(2)}
            </strong>
          </span>
          <span>
            Margin:{" "}
            <strong className="text-amber-400">{marginPct.toFixed(1)}%</strong>
          </span>
        </div>

        <button
          type="submit"
          className="sm:col-span-2 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold text-xs text-white"
        >
          Save Stock &amp; Cash Payout (${(parsedBuy * parsedQty).toFixed(2)})
        </button>
      </form>

      {intakeStatus && (
        <p className="text-xs text-emerald-300">{intakeStatus}</p>
      )}

      {showTable && (
        <div className="overflow-x-auto border-t border-slate-700 pt-2">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-slate-400 border-b border-slate-700">
                <th className="py-1">Item</th>
                <th className="py-1">Stock</th>
                <th className="py-1">Buy</th>
                <th className="py-1">Sell</th>
              </tr>
            </thead>
            <tbody>
              {shopProducts.map((p) => (
                <tr
                  key={p.productId || p.id}
                  className="border-b border-slate-800"
                >
                  <td className="py-1.5 font-medium">{p.name}</td>
                  <td className="py-1.5">{p.stock ?? 0}</td>
                  <td className="py-1.5">
                    ${Number(p.buyPrice ?? 0).toFixed(2)}
                  </td>
                  <td className="py-1.5 text-emerald-400">
                    ${Number(p.sellPrice ?? p.price ?? 0).toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
