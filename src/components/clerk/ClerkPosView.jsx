export default function ClerkPosView({
  currentView,
  selectedCategory,
  cart,
  lastItemAdded,
  cartTotal,
  visibleItems,
  safePage,
  totalPages,
  onSelectCategory,
  onAddToCart,
  onPrevPage,
  onNextPage,
  onOpenCart,
  onOpenIntake,
  onGoHome,
  onGoBack,
}) {
  const lastItemQty = lastItemAdded
    ? cart.find((item) => item.id === lastItemAdded.id)?.quantity || 1
    : 0;

  return (
    <main className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <section className="h-[11%] min-h-[52px] bg-slate-850 border-b border-slate-700 flex items-center justify-between px-3 sm:px-4 py-1 shrink-0">
        <div className="flex flex-col min-w-0 pr-2">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
            Last Item Added
          </span>
          <div className="text-xs sm:text-sm font-bold text-slate-200 truncate">
            {lastItemAdded ? (
              <span>
                {lastItemQty} × {lastItemAdded.name}
              </span>
            ) : (
              <span className="text-slate-500 italic font-normal">
                Basket Empty
              </span>
            )}
          </div>
        </div>
        <div className="text-right flex flex-col items-end shrink-0">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
            Total Order
          </span>
          <span className="text-xl sm:text-2xl font-black text-emerald-400 leading-tight">
            ${cartTotal.toFixed(2)}
          </span>
        </div>
      </section>

      <section className="flex-1 min-h-0 bg-slate-900 flex flex-col justify-between p-2 sm:p-3 overflow-hidden">
        <p className="text-[11px] sm:text-xs font-bold text-slate-400 mb-1.5 uppercase tracking-wider shrink-0 truncate">
          {currentView === "CATEGORIES"
            ? "Select Category"
            : `Category: ${selectedCategory}`}
        </p>

        <div className="h-[65%] grid grid-cols-3 grid-rows-3 gap-1.5 sm:gap-2 mb-2 overflow-hidden">
          {visibleItems.map((item) => {
            const qtyInCart =
              cart.find((cartItem) => cartItem.id === item.id)?.quantity ?? 0;
            const remainingStock =
              typeof item.stock === "number" ? item.stock - qtyInCart : 0;
            const isOutOfStock =
              currentView === "PRODUCTS" && remainingStock <= 0;
            const displayPrice = item.sellPrice ?? item.price ?? 0;

            return (
              <button
                key={item.id ?? item.productId}
                type="button"
                disabled={isOutOfStock}
                onClick={() => {
                  if (currentView === "CATEGORIES") {
                    onSelectCategory(item.name);
                  } else {
                    onAddToCart(item);
                  }
                }}
                className={`${
                  isOutOfStock
                    ? "bg-slate-800 text-slate-500 opacity-60 cursor-not-allowed"
                    : item.color
                } w-full h-full rounded-xl sm:rounded-2xl p-2 sm:p-3 flex flex-col justify-between items-start font-black text-xs sm:text-base shadow-lg active:scale-95 transition-transform`}
              >
                {currentView === "PRODUCTS" ? (
                  <span
                    className={`text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full ${
                      remainingStock <= 0
                        ? "bg-rose-950 text-rose-300"
                        : "bg-black/30 text-white"
                    }`}
                  >
                    {remainingStock <= 0 ? "Out" : `Stock: ${remainingStock}`}
                  </span>
                ) : (
                  <span />
                )}

                <span className="leading-tight break-words text-left">
                  {item.name}
                  {currentView === "PRODUCTS" && (
                    <span className="block text-[10px] sm:text-[11px] font-normal opacity-85 mt-0.5">
                      ${displayPrice.toFixed(2)}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>

        <div className="h-[13%] min-h-[44px] bg-slate-800 rounded-xl sm:rounded-2xl flex items-center justify-between p-1.5 sm:p-2 mb-2 border border-slate-700 shrink-0">
          <button
            type="button"
            disabled={safePage === 0}
            onClick={onPrevPage}
            className="h-full w-16 sm:w-24 font-black text-slate-200 bg-slate-700 rounded-lg sm:rounded-xl flex items-center justify-center active:bg-slate-600 active:scale-95 transition-transform shadow-md disabled:opacity-40"
          >
            ←
          </button>
          <span className="text-xs sm:text-sm font-black text-slate-300 tracking-wider uppercase">
            Page {safePage + 1} of {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages - 1}
            onClick={onNextPage}
            className="h-full w-16 sm:w-24 font-black text-slate-200 bg-slate-700 rounded-lg sm:rounded-xl flex items-center justify-center active:bg-slate-600 active:scale-95 transition-transform shadow-md disabled:opacity-40"
          >
            →
          </button>
        </div>

        <div className="h-[18%] min-h-[54px] grid grid-cols-4 gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenCart}
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-xl sm:rounded-2xl flex flex-col items-center justify-center gap-1 shadow-xl active:scale-95 transition-transform"
          >
            <span className="text-xs sm:text-sm">Pay</span>
          </button>

          <button
            type="button"
            onClick={onOpenIntake}
            className="bg-amber-600 hover:bg-amber-500 text-white font-black rounded-xl sm:rounded-2xl flex flex-col items-center justify-center gap-1 shadow-xl active:scale-95 transition-transform"
          >
            <span className="text-xs sm:text-sm">+ Stock</span>
          </button>

          <button
            type="button"
            onClick={onGoHome}
            className="bg-slate-700 hover:bg-slate-600 text-slate-100 font-black rounded-xl sm:rounded-2xl flex flex-col items-center justify-center gap-1 shadow-xl active:scale-95 transition-transform"
          >
            <span className="text-xs sm:text-sm">Home</span>
          </button>

          <button
            type="button"
            onClick={onGoBack}
            className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-black rounded-xl sm:rounded-2xl flex flex-col items-center justify-center gap-1 border border-slate-700 shadow-xl active:scale-95 transition-transform"
          >
            <span className="text-xs sm:text-sm">Back</span>
          </button>
        </div>
      </section>
    </main>
  );
}
