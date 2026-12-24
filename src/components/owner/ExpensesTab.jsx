export default function ExpensesTab({
  shopExpenses,
  expenseTitle,
  expenseCategory,
  expenseAmount,
  onExpenseTitleChange,
  onExpenseCategoryChange,
  onExpenseAmountChange,
  onAddExpense,
  onDeleteExpense,
}) {
  return (
    <section className="rounded-xl bg-slate-800 border border-slate-700 p-3 flex flex-col gap-3">
      <form
        onSubmit={onAddExpense}
        className="grid grid-cols-1 sm:grid-cols-3 gap-2"
      >
        <input
          type="text"
          value={expenseTitle}
          onChange={(e) => onExpenseTitleChange(e.target.value)}
          placeholder="Bill (e.g., ZESA / Clerk pay)"
          className="rounded-lg bg-slate-900 border border-slate-600 px-3 py-2 text-xs"
        />
        <select
          value={expenseCategory}
          onChange={(e) => onExpenseCategoryChange(e.target.value)}
          className="rounded-lg bg-slate-900 border border-slate-600 px-3 py-2 text-xs"
        >
          <option>Clerk Salary</option>
          <option>Electricity</option>
          <option>Taxes &amp; Licenses</option>
          <option>App Maintenance Fee</option>
        </select>
        <div className="flex gap-2">
          <input
            type="number"
            step="0.01"
            value={expenseAmount}
            onChange={(e) => onExpenseAmountChange(e.target.value)}
            placeholder="Monthly $"
            className="flex-1 rounded-lg bg-slate-900 border border-slate-600 px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="px-3 py-2 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs"
          >
            Add
          </button>
        </div>
      </form>

      <div className="space-y-1.5">
        {shopExpenses.length === 0 ? (
          <p className="text-xs text-slate-400">
            No monthly overhead expenses logged yet.
          </p>
        ) : (
          shopExpenses.map((exp) => (
            <div
              key={exp.id}
              className="flex items-center justify-between bg-slate-900/80 border border-slate-700 rounded-lg px-3 py-2 text-xs"
            >
              <div>
                <span className="font-semibold">{exp.title}</span>{" "}
                <span className="text-slate-400">
                  ({exp.category}
                  {exp.month ? ` • ${exp.month}` : ""})
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-bold text-amber-400">
                  ${Number(exp.amount).toFixed(2)}/mo
                </span>
                <button
                  type="button"
                  onClick={() => onDeleteExpense(exp.expenseId)}
                  className="text-rose-400 hover:underline"
                >
                  Remove
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}