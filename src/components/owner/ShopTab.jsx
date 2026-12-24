export default function ShopTab({
  shopName,
  currentShopId,
  deviceLabelInput,
  shopStatus,
  joinShopId,
  joinShopPin,
  isUpdatingShop,
  onDeviceLabelChange,
  onSaveDeviceLabel,
  onJoinShopIdChange,
  onJoinShopPinChange,
  onJoinShop,
}) {
  return (
    <section className="rounded-xl bg-slate-800 border border-slate-700 p-3 flex flex-col gap-4">
      <div className="rounded-lg bg-slate-900/80 border border-slate-700 p-3 text-xs">
        <p className="text-slate-400">Active Shop</p>
        <p className="text-sm font-bold text-slate-100">
          {shopName ?? "Mydita Local Shop"}
        </p>
        <p className="text-slate-400 mt-1">
          Shop ID:{" "}
          <span className="font-mono text-amber-400">{currentShopId}</span>
        </p>
      </div>

      <form
        onSubmit={onSaveDeviceLabel}
        className="flex flex-col gap-2 border-t border-slate-700 pt-3"
      >
        <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
          Device Audit Label
        </h3>
        <div className="flex gap-2">
          <input
            type="text"
            value={deviceLabelInput}
            onChange={(e) => onDeviceLabelChange(e.target.value)}
            placeholder="e.g., PC Owner Desk or Android Register"
            className="flex-1 rounded-lg bg-slate-900 border border-slate-600 px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="px-3 py-2 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs"
          >
            Save Label
          </button>
        </div>
      </form>

      {shopStatus && (
        <p className="text-xs text-emerald-300 bg-slate-900/80 border border-slate-700 rounded-lg px-3 py-2">
          {shopStatus}
        </p>
      )}

      <form
        onSubmit={onJoinShop}
        className="flex flex-col gap-2 border-t border-slate-700 pt-3"
      >
        <h3 className="text-xs font-bold text-sky-400 uppercase tracking-wider">
          Connect to Your Shop
        </h3>
        <p className="text-[11px] text-slate-400">
          Enter the Shop ID and Owner PIN provided by Escatega.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            type="text"
            value={joinShopId}
            onChange={(e) => onJoinShopIdChange(e.target.value)}
            placeholder="Shop ID (e.g., pulperia-conchita-489)"
            className="rounded-lg bg-slate-900 border border-slate-600 px-3 py-2 text-xs font-mono"
          />
          <input
            type="password"
            inputMode="numeric"
            value={joinShopPin}
            onChange={(e) => onJoinShopPinChange(e.target.value)}
            placeholder="Owner PIN"
            className="rounded-lg bg-slate-900 border border-slate-600 px-3 py-2 text-xs"
          />
        </div>
        <button
          type="submit"
          disabled={isUpdatingShop}
          className="py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-bold text-xs"
        >
          Verify PIN &amp; Switch Shop
        </button>
      </form>
    </section>
  );
}