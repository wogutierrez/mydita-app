import BalanceTab from "./BalanceTab";
import IntakeTab from "./IntakeTab";
import ExpensesTab from "./ExpensesTab";
import ShopTab from "./ShopTab";

const OWNER_TABS = [
  { id: "BALANCE", label: "Cash & Balance" },
  { id: "INTAKE", label: "Stock" },
  { id: "EXPENSES", label: "Expenses" },
  { id: "SHOP", label: "Shop" },
];

export default function OwnerConsole({
  shopName,
  currentShopId,
  productCount,
  receiptCount,
  ownerTab,
  onOwnerTabChange,
  onLockOwner,
  balanceProps,
  intakeProps,
  expensesProps,
  shopProps,
}) {
  return (
    <main className="flex-1 min-h-0 flex flex-col p-3 gap-3 overflow-y-auto bg-slate-900">
      <div className="rounded-xl bg-slate-800 border border-slate-700 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-amber-400 truncate">
            Owner Console — {shopName ?? "Mydita Local Shop"}
          </h2>
          <p className="text-[11px] text-slate-400 truncate">
            ID:{" "}
            <span className="font-mono text-slate-200">{currentShopId}</span> •{" "}
            {productCount} products • {receiptCount} receipts
          </p>
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 shrink-0">
          {OWNER_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onOwnerTabChange(tab.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap ${
                ownerTab === tab.id
                  ? "bg-amber-500 text-slate-950"
                  : "bg-slate-700 text-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
          <button
            type="button"
            onClick={onLockOwner}
            className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-600 text-xs font-semibold text-slate-300 whitespace-nowrap"
          >
            Lock
          </button>
        </div>
      </div>

      {ownerTab === "BALANCE" && <BalanceTab {...balanceProps} />}
      {ownerTab === "INTAKE" && <IntakeTab {...intakeProps} />}
      {ownerTab === "EXPENSES" && <ExpensesTab {...expensesProps} />}
      {ownerTab === "SHOP" && <ShopTab {...shopProps} />}
    </main>
  );
}