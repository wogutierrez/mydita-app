import { useState, useEffect, useMemo, useCallback } from "react";
import { db } from "../db";
import { seedDatabase } from "../seed";
import { getDeviceLabel, setDeviceLabel, withDeviceStamp } from "../deviceMeta";
import { syncShopData, formatSyncTimestamp, joinRemoteShop } from "../sync";

async function loadAllTables() {
  const [sales, products, purchases, expenses, cashLogs] = await Promise.all([
    db.sales.toArray(),
    db.products.toArray(),
    db.purchases ? db.purchases.toArray() : Promise.resolve([]),
    db.expenses ? db.expenses.toArray() : Promise.resolve([]),
    db.cashLogs ? db.cashLogs.toArray() : Promise.resolve([]),
  ]);
  return { sales, products, purchases, expenses, cashLogs };
}

export function useShopData({
  todayKey,
  mode,
  isOwnerUnlocked,
  activeWriteMode,
  onAfterReset,
}) {
  const [transactions, setTransactions] = useState([]);
  const [activeShop, setActiveShop] = useState(null);
  const [dbProducts, setDbProducts] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [cashLogs, setCashLogs] = useState([]);

  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [syncMessage, setSyncMessage] = useState("");

  const [deviceLabelInput, setDeviceLabelInput] = useState(() =>
    getDeviceLabel(),
  );
  const [joinShopId, setJoinShopId] = useState("");
  const [joinShopPin, setJoinShopPin] = useState("");
  const [shopStatus, setShopStatus] = useState("");
  const [isUpdatingShop, setIsUpdatingShop] = useState(false);

  const currentShopId = activeShop?.shopId ?? "shop_local_01";

  const applyTables = useCallback((tables) => {
    setTransactions(tables.sales);
    setDbProducts(tables.products);
    setPurchases(tables.purchases);
    setExpenses(tables.expenses);
    setCashLogs(tables.cashLogs);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function initLocalDb() {
      try {
        await db.open();
        const allShops = await db.shops.toArray();
        for (const s of allShops) {
          if (!s.shopId) {
            await db.shops.delete(s.shopId ?? s.id);
          }
        }
        await seedDatabase();

        const shopsFromDb = await db.shops.toArray();
        const savedShopId = localStorage.getItem("mydita_active_shop_id");
        const matchedShop = savedShopId
          ? shopsFromDb.find((s) => s.shopId === savedShopId)
          : null;

        if (cancelled) return;
        if (matchedShop) {
          setActiveShop(matchedShop);
        } else if (shopsFromDb.length > 0) {
          setActiveShop(shopsFromDb[0]);
        }

        const tables = await loadAllTables();
        if (!cancelled) applyTables(tables);
      } catch (err) {
        console.error("IndexedDB init/seed error:", err);
      }
    }
    initLocalDb();
    return () => {
      cancelled = true;
    };
  }, [applyTables]);

  useEffect(() => {
    const stored = localStorage.getItem(`mydita_last_sync_${currentShopId}`);
    setLastSyncedAt(stored || null);
    setSyncMessage("");
  }, [currentShopId]);

  const shopProducts = useMemo(
    () =>
      dbProducts.filter(
        (item) => item.shopId === currentShopId && !item.isDeleted,
      ),
    [dbProducts, currentShopId],
  );
  const shopSales = useMemo(
    () =>
      transactions.filter(
        (row) => row.shopId === currentShopId && !row.isDeleted,
      ),
    [transactions, currentShopId],
  );
  const shopPurchases = useMemo(
    () =>
      purchases.filter((row) => row.shopId === currentShopId && !row.isDeleted),
    [purchases, currentShopId],
  );
  const shopExpenses = useMemo(
    () =>
      expenses.filter((row) => row.shopId === currentShopId && !row.isDeleted),
    [expenses, currentShopId],
  );
  const shopCashLogs = useMemo(
    () =>
      cashLogs.filter((row) => row.shopId === currentShopId && !row.isDeleted),
    [cashLogs, currentShopId],
  );

  const todayCashLog = useMemo(
    () => shopCashLogs.find((c) => c.dateKey === todayKey) ?? null,
    [shopCashLogs, todayKey],
  );

  const runSyncForShop = async (shopIdToSync, syncMode) => {
    if (isSyncing) return;
    setIsSyncing(true);
    setSyncMessage("Syncing...");

    try {
      const result = await syncShopData(shopIdToSync, syncMode);
      applyTables(await loadAllTables());

      const syncedIso = result?.syncedAt || new Date().toISOString();
      localStorage.setItem(`mydita_last_sync_${shopIdToSync}`, syncedIso);
      setLastSyncedAt(syncedIso);
      setSyncMessage(`Synced (${result.pushed}↑ / ${result.pulled}↓)`);
    } catch (err) {
      console.error("Sync failed:", err);
      setSyncMessage(err.message || "Sync failed — check internet");
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSyncNow = async () => {
    const effectiveMode =
      mode === "OWNER" && isOwnerUnlocked ? "OWNER" : "CLERK";
    await runSyncForShop(currentShopId, effectiveMode);
  };

  const handleSaveDeviceLabel = (e) => {
    e.preventDefault();
    const saved = setDeviceLabel(deviceLabelInput);
    setDeviceLabelInput(saved);
    setShopStatus(`Device label saved: "${saved}".`);
  };

  const activateShopLocally = async (shopData) => {
    const resolvedShopId = String(
      shopData?.shopId || shopData?.id || "",
    ).trim();
    if (!resolvedShopId) {
      throw new Error("Remote shop record is missing shopId.");
    }

    const normalizedShop = {
      ...shopData,
      shopId: resolvedShopId,
      name: shopData?.name || resolvedShopId,
    };

    const existing = await db.shops
      .where("shopId")
      .equals(resolvedShopId)
      .first();
    if (existing) {
      await db.shops.delete(existing.shopId);
    }

    await db.shops.put(normalizedShop);
    localStorage.setItem("mydita_active_shop_id", resolvedShopId);
    setActiveShop(normalizedShop);
    return resolvedShopId;
  };

  const handleJoinShop = async (e) => {
    e.preventDefault();
    setShopStatus("");
    setIsUpdatingShop(true);

    try {
      const joined = await joinRemoteShop({
        shopId: joinShopId,
        ownerPin: joinShopPin,
      });
      const joinedShopId = await activateShopLocally(joined);
      setJoinShopId("");
      setJoinShopPin("");
      onAfterReset?.();
      setShopStatus(
        `Connected to "${joined.name}" (ID: ${joined.shopId}). Syncing shop data...`,
      );
      await runSyncForShop(joinedShopId, "OWNER");
    } catch (err) {
      console.error("Join shop error:", err);
      setShopStatus(err.message || "Could not join shop.");
    } finally {
      setIsUpdatingShop(false);
    }
  };

  const handleClearSales = async () => {
    if (!isOwnerUnlocked) return;
    const confirmed = window.confirm(
      "Mark all recorded sales from this device as deleted? This will sync to other devices.",
    );
    if (!confirmed) return;

    const stamp = withDeviceStamp(
      { isDeleted: true, deletedAt: new Date().toISOString() },
      activeWriteMode,
    );
    const all = await db.sales.toArray();
    await db.transaction("rw", db.sales, async () => {
      for (const row of all) {
        await db.sales.update(row.transactionId, stamp);
      }
    });
    setTransactions(await db.sales.toArray());
  };

  const handleResetAllData = async () => {
    if (!isOwnerUnlocked) return;
    const confirmed = window.confirm(
      "Reset ALL local data (shops, products, sales, purchases, expenses, cash logs) and restore sample data?",
    );
    if (!confirmed) return;

    const preservedLabel = getDeviceLabel();

    await db.delete();
    await db.open();
    await seedDatabase();
    setDeviceLabel(preservedLabel);
    setDeviceLabelInput(getDeviceLabel());

    localStorage.removeItem("mydita_active_shop_id");

    const shopsFromDb = await db.shops.toArray();
    setActiveShop(shopsFromDb[0] ?? null);
    setDbProducts(await db.products.toArray());
    setTransactions([]);
    setPurchases([]);
    setExpenses([]);
    setCashLogs([]);
    onAfterReset?.();

    try {
      const targetShop = shopsFromDb[0];
      if (targetShop) {
        await syncShopData(targetShop.shopId, "OWNER");
        applyTables(await loadAllTables());
      }
    } catch (err) {
      console.warn("Post-reset pull failed:", err);
    }
  };

  const syncBadgeText =
    syncMessage ||
    (lastSyncedAt
      ? `Last: ${formatSyncTimestamp(lastSyncedAt)}`
      : "Local Mode");

  return {
    activeShop,
    currentShopId,
    shopProducts,
    shopSales,
    shopPurchases,
    shopExpenses,
    todayCashLog,
    setTransactions,
    setDbProducts,
    setPurchases,
    setExpenses,
    setCashLogs,
    isSyncing,
    syncBadgeText,
    handleSyncNow,
    handleClearSales,
    handleResetAllData,
    shopProps: {
      shopName: activeShop?.name,
      currentShopId,
      deviceLabelInput,
      shopStatus,
      joinShopId,
      joinShopPin,
      isUpdatingShop,
      onDeviceLabelChange: setDeviceLabelInput,
      onSaveDeviceLabel: handleSaveDeviceLabel,
      onJoinShopIdChange: setJoinShopId,
      onJoinShopPinChange: setJoinShopPin,
      onJoinShop: handleJoinShop,
    },
  };
}