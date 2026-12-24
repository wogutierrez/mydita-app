import IntakeForm from "../shared/IntakeForm";

export default function ClerkIntakeModal({
  isOpen,
  todayKey,
  openingFloatInput,
  cashLogStatus,
  onOpeningFloatChange,
  onSaveOpeningFloat,
  onClose,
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
  onIntakeModeChange,
  onSelectRestockProduct,
  onIntakeNameChange,
  onIntakeCategoryChange,
  onIntakeBuyPriceChange,
  onIntakeSellPriceChange,
  onIntakeQtyChange,
  onSaveIntake,
}) {
  if (!isOpen) return null;

  return (
    <div className="absolute inset-0 bg-slate-900/95 backdrop-blur-md z-50 flex flex-col p-3 sm:p-4 overflow-y-auto gap-4">
      <div className="flex items-center justify-between pb-2 border-b border-slate-700 shrink-0">
        <div>
          <h2 className="text-base font-black text-amber-400">
            Daily Stock &amp; Cash Drawer
          </h2>
          <p className="text-[11px] text-slate-400">
            Record supplier deliveries paid from till &amp; opening cash
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-xl font-bold text-xs text-slate-300"
        >
          ✕ Close
        </button>
      </div>

      <div className="rounded-xl bg-slate-800 border border-slate-700 p-3 flex flex-col gap-2">
        <h3 className="text-xs font-bold text-sky-400 uppercase tracking-wider">
          Opening Cash Float ({todayKey})
        </h3>
        <div className="flex gap-2">
          <input
            type="number"
            step="0.01"
            value={openingFloatInput}
            onChange={(e) => onOpeningFloatChange(e.target.value)}
            placeholder="Cash in till at start of day ($)"
            className="flex-1 rounded-lg bg-slate-900 border border-slate-600 px-3 py-2 text-xs"
          />
          <button
            type="button"
            onClick={onSaveOpeningFloat}
            className="px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs"
          >
            Save Float
          </button>
        </div>
        {cashLogStatus && (
          <p className="text-xs text-emerald-300">{cashLogStatus}</p>
        )}
      </div>

      <div className="rounded-xl bg-slate-800 border border-slate-700 p-3">
        <h3 className="text-xs font-bold text-emerald-400 uppercase tracking-wider mb-2">
          Receive Stock / Pay Supplier
        </h3>
        <IntakeForm
          categories={categories}
          shopProducts={shopProducts}
          intakeMode={intakeMode}
          selectedProductId={selectedProductId}
          intakeName={intakeName}
          intakeCategory={intakeCategory}
          intakeBuyPrice={intakeBuyPrice}
          intakeSellPrice={intakeSellPrice}
          intakeQty={intakeQty}
          intakeStatus={intakeStatus}
          unitProfit={unitProfit}
          marginPct={marginPct}
          parsedBuy={parsedBuy}
          parsedQty={parsedQty}
          showTable={false}
          onIntakeModeChange={onIntakeModeChange}
          onSelectRestockProduct={onSelectRestockProduct}
          onIntakeNameChange={onIntakeNameChange}
          onIntakeCategoryChange={onIntakeCategoryChange}
          onIntakeBuyPriceChange={onIntakeBuyPriceChange}
          onIntakeSellPriceChange={onIntakeSellPriceChange}
          onIntakeQtyChange={onIntakeQtyChange}
          onSaveIntake={onSaveIntake}
        />
      </div>
    </div>
  );
}
