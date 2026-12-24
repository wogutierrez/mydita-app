export default function CartModal({
  isOpen,
  cart,
  cartTotal,
  onClose,
  onAddToCart,
  onRemoveFromCart,
  onConfirmTransaction,
}) {
  if (!isOpen) return null;

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="absolute inset-0 bg-slate-900/95 backdrop-blur-md z-50 flex flex-col p-3 sm:p-4 overflow-hidden">
      <div className="flex items-center justify-between pb-3 border-b border-slate-700 shrink-0">
        <h2 className="text-base sm:text-lg font-black tracking-wide text-slate-100">
          Review Order ({totalItems} items)
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-xl font-bold text-xs text-slate-300"
        >
          ✕ Close
        </button>
      </div>

      <div className="flex-1 overflow-y-auto py-3 space-y-2">
        {cart.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-slate-500 italic">
            Basket is empty. Select items from the main screen!
          </div>
        ) : (
          cart.map((item) => {
            const unitSell = item.sellPrice ?? item.price ?? 0;
            const maxStock = typeof item.stock === "number" ? item.stock : 0;

            return (
              <div
                key={item.id}
                className="bg-slate-800 p-3 rounded-2xl flex items-center justify-between border border-slate-700 shadow-md"
              >
                <div className="flex flex-col pr-2">
                  <span className="font-bold text-sm text-slate-100">
                    {item.name}
                  </span>
                  <span className="text-xs text-slate-400">
                    ${unitSell.toFixed(2)} × {item.quantity} ={" "}
                    <strong className="text-emerald-400">
                      ${(unitSell * item.quantity).toFixed(2)}
                    </strong>
                  </span>
                </div>

                <div className="flex items-center bg-slate-900/60 p-1 rounded-xl border border-slate-700 shrink-0">
                  <button
                    type="button"
                    onClick={() => onRemoveFromCart(item.id)}
                    className="h-10 w-11 bg-rose-600/20 text-rose-400 font-black rounded-lg text-lg"
                  >
                    −
                  </button>
                  <span className="w-9 text-center font-black text-sm text-slate-200">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    disabled={item.quantity >= maxStock}
                    onClick={() => onAddToCart(item)}
                    className="h-10 w-11 bg-emerald-600/20 text-emerald-400 font-black rounded-lg text-lg disabled:opacity-40"
                  >
                    +
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="pt-3 border-t border-slate-700 flex flex-col gap-2 shrink-0">
        <div className="flex justify-between items-center px-1">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
            Total Due:
          </span>
          <span className="text-2xl sm:text-3xl font-black text-emerald-400">
            ${cartTotal.toFixed(2)}
          </span>
        </div>

        <button
          type="button"
          disabled={cart.length === 0}
          onClick={onConfirmTransaction}
          className="w-full py-3.5 sm:py-4 bg-emerald-600 disabled:bg-slate-800 disabled:text-slate-600 hover:bg-emerald-500 text-white font-black text-sm sm:text-base uppercase tracking-wider rounded-2xl shadow-2xl"
        >
          Confirm Transaction
        </button>
      </div>
    </div>
  );
}
