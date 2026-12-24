import { useMemo } from "react";
import { getTodayDateKey } from "../utils/dates";

export function useFinancialSummary({
  balancePeriod,
  shopSales,
  shopPurchases,
  shopExpenses,
  todayCashLog,
  todayKey,
}) {
  return useMemo(() => {
    const now = Date.now();
    const windowMs =
      balancePeriod === "DAILY"
        ? 24 * 60 * 60 * 1000
        : balancePeriod === "WEEKLY"
          ? 7 * 24 * 60 * 60 * 1000
          : 30 * 24 * 60 * 60 * 1000;

    const inWindow = (iso) => {
      if (!iso) return true;
      const t = new Date(iso).getTime();
      return Number.isNaN(t) ? true : now - t <= windowMs;
    };

    const filteredSales = shopSales.filter((s) => inWindow(s.timestamp));
    const filteredPurchases = shopPurchases.filter((p) =>
      inWindow(p.timestamp),
    );

    const todaySales = shopSales.filter(
      (s) => getTodayDateKey(s.timestamp) === todayKey,
    );
    const todayPurchases = shopPurchases.filter(
      (p) => getTodayDateKey(p.timestamp) === todayKey,
    );
    const todayCashSales = todaySales.reduce(
      (sum, s) => sum + Number(s.total ?? s.totalAmount ?? 0),
      0,
    );
    const todaySupplierPayouts = todayPurchases.reduce(
      (sum, p) =>
        sum +
        Number(
          p.totalCost ?? p.totalSpend ?? (p.buyPrice ?? 0) * (p.quantity ?? 0),
        ),
      0,
    );
    const openingFloat = Number(todayCashLog?.openingFloat ?? 0);
    const expectedCash = openingFloat + todayCashSales - todaySupplierPayouts;
    const actualCash =
      todayCashLog?.actualCash !== undefined &&
      todayCashLog?.actualCash !== null
        ? Number(todayCashLog.actualCash)
        : null;
    const cashDifference =
      actualCash !== null ? actualCash - expectedCash : null;

    let revenue = 0;
    let cogs = 0;
    const itemCounts = new Map();

    for (const sale of filteredSales) {
      const items = Array.isArray(sale.items) ? sale.items : [];
      if (items.length === 0) {
        revenue += Number(sale.total ?? sale.totalAmount ?? 0);
      } else {
        for (const it of items) {
          const qty = Number(it.quantity ?? 0);
          const sell = Number(it.sellPrice ?? it.price ?? 0);
          const buy = Number(it.buyPrice ?? 0);
          revenue += sell * qty;
          cogs += buy * qty;
          itemCounts.set(it.name, (itemCounts.get(it.name) ?? 0) + qty);
        }
      }
    }

    const stockSpend = filteredPurchases.reduce(
      (sum, p) =>
        sum +
        Number(
          p.totalCost ?? p.totalSpend ?? (p.buyPrice ?? 0) * (p.quantity ?? 0),
        ),
      0,
    );

    const monthlyOverhead = shopExpenses.reduce(
      (sum, e) => sum + Number(e.amount ?? 0),
      0,
    );

    const grossProfit = revenue - cogs;
    const netBalance =
      balancePeriod === "MONTHLY" ? grossProfit - monthlyOverhead : grossProfit;

    const topItems = [...itemCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    return {
      revenue,
      cogs,
      stockSpend,
      monthlyOverhead,
      grossProfit,
      netBalance,
      topItems,
      openingFloat,
      todayCashSales,
      todaySupplierPayouts,
      expectedCash,
      actualCash,
      cashDifference,
    };
  }, [
    balancePeriod,
    shopSales,
    shopPurchases,
    shopExpenses,
    todayCashLog,
    todayKey,
  ]);
}