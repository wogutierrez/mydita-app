import { useState, useEffect, useMemo } from "react";
import "./App.css";
// Local Dexie database instance (MyditaPOSDB) for offline-first reads/writes
import { db } from "./db";
// Helper that populates default shop and sample inventory on first launch
import { seedDatabase } from "./seed";

// Simple default Owner PIN for Phase 6 local UI gating (not cryptographic auth)
const DEFAULT_OWNER_PIN = "1234";

// Helper: returns "YYYY-MM" so monthly overhead records stay easy to group/sync
function getCurrentMonthKey(isoOrDate = new Date()) {
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return "1970-01";
  const month = String(d.getMonth() + 1).padStart(2, "0");
  return `${d.getFullYear()}-${month}`;
}

// Main Mydita POS component: holds shared app state and switches between
// Clerk Mode (fast 3x3 checkout) and Owner Mode (PIN-locked console)
function App() {
  // ---------------------------------------------------------------------------
  // STARTUP EFFECT: Opens IndexedDB, seeds data, and loads all Phase 6 stores
  // ---------------------------------------------------------------------------
  useEffect(() => {
    async function initLocalDb() {
      try {
        await db.open();
        await seedDatabase();

        const shopsFromDb = await db.shops.toArray();
        if (shopsFromDb.length > 0) {
          setActiveShop(shopsFromDb[0]);
        }

        const [savedSales, productsFromDb, savedPurchases, savedExpenses] =
          await Promise.all([
            db.sales.toArray(),
            db.products.toArray(),
            db.purchases ? db.purchases.toArray() : Promise.resolve([]),
            db.expenses ? db.expenses.toArray() : Promise.resolve([]),
          ]);

        setTransactions(savedSales);
        setDbProducts(productsFromDb);
        setPurchases(savedPurchases);
        setExpenses(savedExpenses);

        console.log("IndexedDB ready and seeded");
      } catch (err) {
        console.error("IndexedDB init/seed error:", err);
      }
    }
    initLocalDb();
  }, []);

  // ---------------------------------------------------------------------------
  // MAINTENANCE: Wipes db.sales after confirmation while keeping shop & stock
  // ---------------------------------------------------------------------------
  const handleClearSales = async () => {
    const confirmed = window.confirm(
      "Clear all recorded sales from this device? Shop and product data will stay intact.",
    );
    if (!confirmed) return;

    await db.sales.clear();
    setTransactions([]);
    console.log("Cleared all records from db.sales");
  };

  // ---------------------------------------------------------------------------
  // MAINTENANCE: Drops and recreates MyditaPOSDB, then re-seeds sample records
  // ---------------------------------------------------------------------------
  const handleResetAllData = async () => {
    const confirmed = window.confirm(
      "Reset ALL local data (shops, products, sales, purchases, expenses) and restore sample data?",
    );
    if (!confirmed) return;

    await db.delete();
    await db.open();
    await seedDatabase();

    const shopsFromDb = await db.shops.toArray();
    setActiveShop(shopsFromDb[0] ?? null);

    const productsFromDb = await db.products.toArray();
    setDbProducts(productsFromDb);

    // Clear volatile session UI state so it matches the fresh database
    setTransactions([]);
    setPurchases([]);
    setExpenses([]);
    setCart([]);
    setLastItemAdded(null);
    setIsOwnerUnlocked(false);
    setMode("CLERK");
    console.log("Reset database and re-seeded initial data");
  };

  // ---------------------------------------------------------------------------
  // COMPONENT STATE: Clerk POS, Dexie snapshots, Owner PIN lock & Phase 6 forms
  // ---------------------------------------------------------------------------
  const [count, setCount] = useState(0);
  const [currentView, setCurrentView] = useState("CATEGORIES");
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [cart, setCart] = useState([]);
  const [lastItemAdded, setLastItemAdded] = useState(null);
  const [isCartOpen, setIsCartOpen] = useState(false);

  // Dexie table mirrors scoped by activeShop.shopId
  const [transactions, setTransactions] = useState([]);
  const [activeShop, setActiveShop] = useState(null);
  const [dbProducts, setDbProducts] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [expenses, setExpenses] = useState([]);

  // ADDED (Phase 6.1): Workspace switcher ("CLERK" vs "OWNER") + PIN gate
  const [mode, setMode] = useState("CLERK");
  const [isOwnerUnlocked, setIsOwnerUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState("");
  const [ownerTab, setOwnerTab] = useState("INTAKE"); // "INTAKE" | "EXPENSES" | "BALANCE"

  // ADDED (Phase 6.2): [ INTAKE ] form state for adding or restocking products
  const [intakeMode, setIntakeMode] = useState("NEW"); // "NEW" | "RESTOCK"
  const [selectedProductId, setSelectedProductId] = useState("");
  const [intakeName, setIntakeName] = useState("");
  const [intakeCategory, setIntakeCategory] = useState(CATEGORIES[0].name);
  const [intakeBuyPrice, setIntakeBuyPrice] = useState("");
  const [intakeSellPrice, setIntakeSellPrice] = useState("");
  const [intakeQty, setIntakeQty] = useState("");
  const [intakeStatus, setIntakeStatus] = useState("");

  // ADDED (Phase 6.3): Monthly overhead expense form state
  const [expenseTitle, setExpenseTitle] = useState("");
  const [expenseCategory, setExpenseCategory] = useState("Clerk Salary");
  const [expenseAmount, setExpenseAmount] = useState("");

  // ADDED (Phase 6.4): Balance timeframe selector ("DAILY" | "WEEKLY" | "MONTHLY")
  const [balancePeriod, setBalancePeriod] = useState("DAILY");

  const currentShopId = activeShop?.shopId ?? "shop_local_01";

  // Derived lists scoped to the active tuck shop
  const shopProducts = useMemo(
    () => dbProducts.filter((item) => item.shopId === currentShopId),
    [dbProducts, currentShopId],
  );
  const shopSales = useMemo(
    () => transactions.filter((row) => row.shopId === currentShopId),
    [transactions, currentShopId],
  );
  const shopPurchases = useMemo(
    () => purchases.filter((row) => row.shopId === currentShopId),
    [purchases, currentShopId],
  );
  const shopExpenses = useMemo(
    () => expenses.filter((row) => row.shopId === currentShopId),
    [expenses, currentShopId],
  );

  // ---------------------------------------------------------------------------
  // OWNER LOCK: Verifies PIN before revealing Owner Mode console
  // ---------------------------------------------------------------------------
  const handleModeToggle = () => {
    if (mode === "OWNER") {
      setMode("CLERK");
      return;
    }
    if (isOwnerUnlocked) {
      setMode("OWNER");
      return;
    }
    setPinInput("");
    setPinError("");
    setMode("OWNER");
  };

  const handleUnlockOwner = (e) => {
    e.preventDefault();
    const expectedPin = activeShop?.ownerPin || DEFAULT_OWNER_PIN;
    if (pinInput.trim() === String(expectedPin)) {
      setIsOwnerUnlocked(true);
      setPinError("");
      setPinInput("");
    } else {
      setPinError("Incorrect PIN. Try again.");
    }
  };

  const handleLockOwner = () => {
    setIsOwnerUnlocked(false);
    setPinInput("");
    setPinError("");
    setMode("CLERK");
  };

  // ---------------------------------------------------------------------------
  // CART ACTION: Adds 1 unit if available stock permits (prevents overselling)
  // ---------------------------------------------------------------------------
  const addToCart = (product) => {
    const existingItem = cart.find((item) => item.id === product.id);
    const qtyInCart = existingItem ? existingItem.quantity : 0;
    const availableStock =
      typeof product.stock === "number" ? product.stock : 0;

    if (availableStock <= 0 || qtyInCart >= availableStock) {
      alert(
        availableStock <= 0
          ? `${product.name} is out of stock (0 left).`
          : `Only ${availableStock} ${product.name} in stock—cannot add more.`,
      );
      return;
    }

    setLastItemAdded(product);
    setCart((currentCart) =>
      existingItem
        ? currentCart.map((item) =>
            item.id === product.id
              ? { ...item, quantity: item.quantity + 1 }
              : item,
          )
        : [...currentCart, { ...product, quantity: 1 }],
    );
  };

  const cartTotal = cart.reduce(
    (total, item) =>
      total + (item.sellPrice ?? item.price ?? 0) * item.quantity,
    0,
  );

  // ---------------------------------------------------------------------------
  // CART ACTION: Decrements item quantity by 1, removing the row if it hits 0
  // ---------------------------------------------------------------------------
  const removeFromCart = (productId) => {
    setCart((currentCart) =>
      currentCart
        .map((item) =>
          item.id === productId
            ? { ...item, quantity: item.quantity - 1 }
            : item,
        )
        .filter((item) => item.quantity > 0),
    );
  };

  // ---------------------------------------------------------------------------
  // PHASE 6.2 [ INTAKE ]: Live profit & margin preview for form inputs
  // ---------------------------------------------------------------------------
  const parsedBuy = Number.parseFloat(intakeBuyPrice) || 0;
  const parsedSell = Number.parseFloat(intakeSellPrice) || 0;
  const parsedQty = Number.parseInt(intakeQty, 10) || 0;
  const unitProfit = parsedSell - parsedBuy;
  const marginPct = parsedSell > 0 ? (unitProfit / parsedSell) * 100 : 0;

  const handleSelectRestockProduct = (idStr) => {
    setSelectedProductId(idStr);
    const found = shopProducts.find((p) => String(p.id) === String(idStr));
    if (found) {
      setIntakeName(found.name);
      setIntakeCategory(found.category || CATEGORIES[0].name);
      setIntakeBuyPrice(String(found.buyPrice ?? 0));
      setIntakeSellPrice(String(found.sellPrice ?? found.price ?? 0));
    }
  };

  // Saves a new product or restocks an existing one AND logs spend in db.purchases
  const handleSaveIntake = async (e) => {
    e.preventDefault();
    setIntakeStatus("");

    if (parsedQty <= 0 || parsedSell <= 0) {
      setIntakeStatus("Enter a valid quantity (> 0) and sell price (> 0).");
      return;
    }

    const totalCost = Number((parsedBuy * parsedQty).toFixed(2));
    const nowIso = new Date().toISOString();

    try {
      let targetProductId = null;
      let targetName = intakeName.trim();

      if (intakeMode === "RESTOCK") {
        const existing = shopProducts.find(
          (p) => String(p.id) === String(selectedProductId),
        );
        if (!existing) {
          setIntakeStatus("Choose an existing product to restock.");
          return;
        }
        targetProductId = existing.id;
        targetName = existing.name;
      } else {
        if (!targetName) {
          setIntakeStatus("Enter a product name.");
          return;
        }
      }

      // FIXED: Uses `totalCost` to match db.js's purchases schema index
      const purchaseRecord = {
        shopId: currentShopId,
        purchaseId: `PUR-${Date.now()}`,
        productId: targetProductId,
        name: targetName,
        category: intakeCategory,
        quantity: parsedQty,
        buyPrice: parsedBuy,
        sellPrice: parsedSell,
        totalCost,
        timestamp: nowIso,
      };

      const tables = [db.products];
      if (db.purchases) tables.push(db.purchases);

      await db.transaction("rw", tables, async () => {
        if (intakeMode === "RESTOCK") {
          const current = await db.products.get(targetProductId);
          const nextStock = (current?.stock ?? 0) + parsedQty;
          await db.products.update(targetProductId, {
            stock: nextStock,
            buyPrice: parsedBuy,
            sellPrice: parsedSell,
            price: parsedSell,
          });
        } else {
          const catObj =
            CATEGORIES.find((c) => c.name === intakeCategory) ?? CATEGORIES[0];
          targetProductId = await db.products.add({
            shopId: currentShopId,
            productId: `PROD-${Date.now()}`,
            name: targetName,
            category: intakeCategory,
            color: catObj.color,
            buyPrice: parsedBuy,
            sellPrice: parsedSell,
            price: parsedSell,
            stock: parsedQty,
          });
          purchaseRecord.productId = targetProductId;
        }

        if (db.purchases) {
          await db.purchases.add(purchaseRecord);
        }
      });

      const [updatedProducts, updatedPurchases] = await Promise.all([
        db.products.toArray(),
        db.purchases ? db.purchases.toArray() : Promise.resolve(purchases),
      ]);
      setDbProducts(updatedProducts);
      setPurchases(updatedPurchases);

      setIntakeQty("");
      if (intakeMode === "NEW") setIntakeName("");
      setIntakeStatus(
        `Saved ${parsedQty} × ${targetName} (Spend: $${totalCost.toFixed(2)}).`,
      );
    } catch (err) {
      console.error("Intake save error:", err);
      setIntakeStatus("Could not save intake. Check Dexie schema.");
    }
  };

  // ---------------------------------------------------------------------------
  // PHASE 6.3: Monthly overhead expenses CRUD (add & remove in db.expenses)
  // ---------------------------------------------------------------------------
  const handleAddExpense = async (e) => {
    e.preventDefault();
    const amount = Number.parseFloat(expenseAmount);
    if (!expenseTitle.trim() || Number.isNaN(amount) || amount <= 0) return;

    const nowIso = new Date().toISOString();

    // FIXED: Includes `expenseId` and `month` to match db.js's expenses schema
    const record = {
      expenseId: `EXP-${Date.now()}`,
      shopId: currentShopId,
      month: getCurrentMonthKey(nowIso),
      title: expenseTitle.trim(),
      category: expenseCategory,
      amount,
      createdAt: nowIso,
    };

    if (db.expenses) {
      await db.expenses.add(record);
      const updated = await db.expenses.toArray();
      setExpenses(updated);
    } else {
      setExpenses((prev) => [...prev, { ...record, id: Date.now() }]);
    }

    setExpenseTitle("");
    setExpenseAmount("");
  };

  const handleDeleteExpense = async (expenseId) => {
    if (db.expenses) {
      await db.expenses.delete(expenseId);
      const updated = await db.expenses.toArray();
      setExpenses(updated);
    } else {
      setExpenses((prev) => prev.filter((item) => item.id !== expenseId));
    }
  };

  // ---------------------------------------------------------------------------
  // PHASE 6.4: Financial Balance calculations for Daily / Weekly / Monthly
  // ---------------------------------------------------------------------------
  const financialSummary = useMemo(() => {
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

    // Reads totalCost first, falling back to totalSpend for legacy local records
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
    };
  }, [balancePeriod, shopSales, shopPurchases, shopExpenses]);

  return (
    // h-dvh keeps bottom controls visible on Android/tablet when browser bars move
    <div className="h-dvh w-screen overflow-hidden bg-slate-900 text-slate-100 flex flex-col">
      {/* 1. HEADER BAR: Shared across Clerk Mode and Owner Mode */}
      <header className="h-12 bg-slate-800 border-b border-slate-700 flex items-center justify-between px-3 shrink-0 gap-2">
        <h1 className="font-bold text-sm sm:text-base tracking-wide shrink-0">
          Mydita POS
        </h1>
        <span className="text-[11px] text-slate-300 truncate max-w-[120px]">
          {activeShop?.name ?? "Loading..."}
        </span>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleModeToggle}
            className={`text-[10px] font-bold px-2.5 py-1 rounded transition-colors ${
              mode === "OWNER"
                ? "bg-amber-500 text-slate-950 hover:bg-amber-400"
                : "bg-slate-700 hover:bg-slate-600 text-slate-100"
            }`}
          >
            {mode === "OWNER" ? "Owner Mode" : "Clerk Mode"}
          </button>

          <button
            type="button"
            onClick={handleClearSales}
            className="text-[10px] px-2 py-1 rounded bg-slate-700 hover:bg-rose-700 text-slate-200 transition-colors"
          >
            Clear Sales
          </button>

          <button
            type="button"
            onClick={handleResetAllData}
            className="text-[10px] px-2 py-1 rounded bg-slate-700 hover:bg-amber-700 text-slate-200 transition-colors"
          >
            Reset Data
          </button>

          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
          <span className="text-[10px] text-slate-400 font-medium hidden sm:inline">
            Local Mode
          </span>
        </div>
      </header>

      {/* WORKSPACE SWITCH: Clerk 3x3 POS vs. PIN-gated Owner Console */}
      {mode === "CLERK" ? (
        <>
          {/* 2. CLERK WORKSPACE */}
          <main className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <section className="h-[10%] bg-slate-850 border-b border-slate-700 flex items-center justify-between px-4 py-1 shrink-0">
              <div className="flex flex-col">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  Last Item Added
                </span>
                <div className="text-sm font-bold text-slate-200">
                  {lastItemAdded ? (
                    <span>
                      {cart.find((item) => item.id === lastItemAdded.id)
                        ?.quantity || 1}{" "}
                      × {lastItemAdded.name}
                    </span>
                  ) : (
                    <span className="text-slate-500 italic font-normal">
                      Basket Empty
                    </span>
                  )}
                </div>
              </div>
              <div className="text-right flex flex-col items-end">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  Total Order
                </span>
                <span className="text-2xl font-black text-emerald-400 leading-tight">
                  ${cartTotal.toFixed(2)}
                </span>
              </div>
            </section>

            <section className="flex-1 min-h-0 bg-slate-900 flex flex-col justify-between p-3 overflow-hidden">
              <p className="text-xs font-bold text-slate-400 mb-1.5 uppercase tracking-wider shrink-0">
                {currentView === "CATEGORIES"
                  ? "Select Category"
                  : `Category: ${selectedCategory}`}
              </p>

              <div className="h-[65%] grid grid-cols-3 grid-rows-3 gap-2 mb-2 overflow-hidden">
                {(currentView === "CATEGORIES"
                  ? CATEGORIES
                  : shopProducts.filter(
                      (product) => product.category === selectedCategory,
                    )
                )
                  .slice(0, 9)
                  .map((item) => {
                    const qtyInCart =
                      cart.find((cartItem) => cartItem.id === item.id)
                        ?.quantity ?? 0;
                    const remainingStock =
                      typeof item.stock === "number"
                        ? item.stock - qtyInCart
                        : 0;
                    const isOutOfStock =
                      currentView === "PRODUCTS" && remainingStock <= 0;
                    const displayPrice = item.sellPrice ?? item.price ?? 0;

                    return (
                      <button
                        key={item.id}
                        disabled={isOutOfStock}
                        onClick={() => {
                          if (currentView === "CATEGORIES") {
                            setSelectedCategory(item.name);
                            setCurrentView("PRODUCTS");
                          } else {
                            addToCart(item);
                          }
                        }}
                        className={`${
                          isOutOfStock
                            ? "bg-slate-800 text-slate-500 opacity-60 cursor-not-allowed"
                            : item.color
                        } w-full h-full rounded-2xl p-3 flex flex-col justify-between items-start font-black text-sm sm:text-base shadow-lg active:scale-95 transition-transform`}
                      >
                        {currentView === "PRODUCTS" ? (
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              remainingStock <= 0
                                ? "bg-rose-950 text-rose-300"
                                : "bg-black/30 text-white"
                            }`}
                          >
                            {remainingStock <= 0
                              ? "Out of stock"
                              : `Stock: ${remainingStock}`}
                          </span>
                        ) : (
                          <span></span>
                        )}

                        <span className="leading-tight break-words text-left">
                          {item.name}
                          {currentView === "PRODUCTS" && (
                            <span className="block text-[11px] font-normal opacity-85 mt-0.5">
                              ${displayPrice.toFixed(2)}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
              </div>

              <div className="h-[13%] bg-slate-800 rounded-2xl flex items-center justify-between p-2 mb-2 border border-slate-700 shrink-0">
                <button
                  type="button"
                  onClick={() => setCount((c) => Math.max(0, c - 1))}
                  className="h-full w-24 font-black text-slate-200 bg-slate-700 rounded-xl flex items-center justify-center active:bg-slate-600 active:scale-95 transition-transform shadow-md"
                >
                  ←
                </button>
                <span className="text-sm font-black text-slate-300 tracking-wider uppercase">
                  Page 1 of 2
                </span>
                <button
                  type="button"
                  onClick={() => setCount((c) => c + 1)}
                  className="h-full w-24 font-black text-slate-200 bg-slate-700 rounded-xl flex items-center justify-center active:bg-slate-600 active:scale-95 transition-transform shadow-md"
                >
                  →
                </button>
              </div>

              <div className="h-[18%] grid grid-cols-3 gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsCartOpen(true)}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-2xl flex flex-col items-center justify-center gap-1 shadow-xl active:scale-95 transition-transform"
                >
                  <span className="text-base">Pay</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCurrentView("CATEGORIES");
                    setSelectedCategory(null);
                  }}
                  className="bg-slate-700 hover:bg-slate-600 text-slate-100 font-black rounded-2xl flex flex-col items-center justify-center gap-1 shadow-xl active:scale-95 transition-transform"
                >
                  <span className="text-base">Home</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (currentView === "PRODUCTS") {
                      setCurrentView("CATEGORIES");
                      setSelectedCategory(null);
                    }
                  }}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-black rounded-2xl flex flex-col items-center justify-center gap-1 border border-slate-700 shadow-xl active:scale-95 transition-transform"
                >
                  <span className="text-base">Back</span>
                </button>
              </div>
            </section>
          </main>

          {/* 3. BASKET REVIEW OVERLAY */}
          {isCartOpen && (
            <div className="absolute inset-0 bg-slate-900/95 backdrop-blur-md z-50 flex flex-col p-4 overflow-hidden">
              <div className="flex items-center justify-between pb-3 border-b border-slate-700 shrink-0">
                <h2 className="text-lg font-black tracking-wide text-slate-100">
                  Review Order (
                  {cart.reduce((sum, item) => sum + item.quantity, 0)} items)
                </h2>
                <button
                  type="button"
                  onClick={() => setIsCartOpen(false)}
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
                            onClick={() => removeFromCart(item.id)}
                            className="h-10 w-11 bg-rose-600/20 text-rose-400 font-black rounded-lg text-lg"
                          >
                            −
                          </button>
                          <span className="w-9 text-center font-black text-sm text-slate-200">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={
                              item.quantity >=
                              (typeof item.stock === "number" ? item.stock : 0)
                            }
                            onClick={() => addToCart(item)}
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
                  <span className="text-3xl font-black text-emerald-400">
                    ${cartTotal.toFixed(2)}
                  </span>
                </div>

                {/* ATOMIC CHECKOUT: Snapshots buyPrice/sellPrice & decrements stock */}
                <button
                  type="button"
                  disabled={cart.length === 0}
                  onClick={async () => {
                    const receiptItems = cart.map((item) => {
                      const sellPrice =
                        typeof item.sellPrice === "number"
                          ? item.sellPrice
                          : (item.price ?? 0);
                      const buyPrice =
                        typeof item.buyPrice === "number" ? item.buyPrice : 0;

                      return {
                        id: item.id,
                        productId: item.productId ?? null,
                        name: item.name,
                        category: item.category,
                        quantity: item.quantity,
                        buyPrice,
                        sellPrice,
                        lineTotal: sellPrice * item.quantity,
                      };
                    });

                    const receiptTotal = receiptItems.reduce(
                      (sum, line) => sum + line.lineTotal,
                      0,
                    );

                    const receipt = {
                      shopId: currentShopId,
                      transactionId: `TXN-${Date.now()}`,
                      items: receiptItems,
                      total: receiptTotal,
                      totalAmount: receiptTotal,
                      timestamp: new Date().toISOString(),
                    };

                    await db.transaction(
                      "rw",
                      db.sales,
                      db.products,
                      async () => {
                        await db.sales.add(receipt);

                        for (const soldItem of receiptItems) {
                          const productRecord =
                            soldItem.id !== undefined
                              ? await db.products.get(soldItem.id)
                              : await db.products
                                  .where("productId")
                                  .equals(soldItem.productId)
                                  .first();

                          if (productRecord) {
                            const currentStock =
                              typeof productRecord.stock === "number"
                                ? productRecord.stock
                                : 0;
                            const nextStock = Math.max(
                              0,
                              currentStock - soldItem.quantity,
                            );
                            await db.products.update(productRecord.id, {
                              stock: nextStock,
                            });
                          }
                        }
                      },
                    );

                    const updatedProducts = await db.products.toArray();
                    setDbProducts(updatedProducts);
                    setTransactions((prevReceipts) => [
                      ...prevReceipts,
                      receipt,
                    ]);

                    alert(
                      `Transaction ${receipt.transactionId} Confirmed! Total: $${receiptTotal.toFixed(2)}`,
                    );

                    setCart([]);
                    setLastItemAdded(null);
                    setIsCartOpen(false);
                  }}
                  className="w-full py-4 bg-emerald-600 disabled:bg-slate-800 disabled:text-slate-600 hover:bg-emerald-500 text-white font-black text-base uppercase tracking-wider rounded-2xl shadow-2xl"
                >
                  Confirm Transaction
                </button>
              </div>
            </div>
          )}
        </>
      ) : !isOwnerUnlocked ? (
        /* OWNER PIN GATE: Simple local guard before showing margins/expenses */
        <main className="flex-1 min-h-0 flex items-center justify-center p-4 bg-slate-900">
          <form
            onSubmit={handleUnlockOwner}
            className="w-full max-w-xs rounded-2xl bg-slate-800 border border-slate-700 p-5 flex flex-col gap-3"
          >
            <h2 className="text-base font-bold text-amber-400">
              Owner Mode PIN
            </h2>
            <p className="text-xs text-slate-400">
              Enter your shop PIN (default: {DEFAULT_OWNER_PIN}) to manage
              intake, overhead, and profit reports.
            </p>
            <input
              type="password"
              inputMode="numeric"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Enter PIN"
              className="rounded-xl bg-slate-900 border border-slate-600 px-3 py-2 text-sm text-slate-100"
            />
            {pinError && <p className="text-xs text-rose-400">{pinError}</p>}
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs"
              >
                Unlock
              </button>
              <button
                type="button"
                onClick={() => setMode("CLERK")}
                className="px-3 py-2 rounded-xl bg-slate-700 text-slate-200 text-xs font-semibold"
              >
                Cancel
              </button>
            </div>
          </form>
        </main>
      ) : (
        /* OWNER CONSOLE: Sub-Tasks 6.2 (Intake), 6.3 (Expenses), 6.4 (Balance) */
        <main className="flex-1 min-h-0 flex flex-col p-3 gap-3 overflow-y-auto bg-slate-900">
          <div className="rounded-xl bg-slate-800 border border-slate-700 p-3 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div>
              <h2 className="text-sm font-bold text-amber-400">
                Owner Console — {activeShop?.name ?? "Mydita Local Shop"}
              </h2>
              <p className="text-[11px] text-slate-400">
                {shopProducts.length} products in stock • {shopSales.length}{" "}
                receipts
              </p>
            </div>
            <div className="flex gap-1.5">
              {["INTAKE", "EXPENSES", "BALANCE"].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setOwnerTab(tab)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                    ownerTab === tab
                      ? "bg-amber-500 text-slate-950"
                      : "bg-slate-700 text-slate-200"
                  }`}
                >
                  {tab === "INTAKE"
                    ? "[ INTAKE ]"
                    : tab === "EXPENSES"
                      ? "Expenses"
                      : "Balance"}
                </button>
              ))}
              <button
                type="button"
                onClick={handleLockOwner}
                className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-600 text-xs font-semibold text-slate-300"
              >
                Lock
              </button>
            </div>
          </div>

          {ownerTab === "INTAKE" && (
            <section className="rounded-xl bg-slate-800 border border-slate-700 p-3 flex flex-col gap-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setIntakeMode("NEW")}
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
                  onClick={() => setIntakeMode("RESTOCK")}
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
                onSubmit={handleSaveIntake}
                className="grid grid-cols-1 sm:grid-cols-2 gap-2"
              >
                {intakeMode === "RESTOCK" ? (
                  <select
                    value={selectedProductId}
                    onChange={(e) => handleSelectRestockProduct(e.target.value)}
                    className="sm:col-span-2 rounded-lg bg-slate-900 border border-slate-600 px-3 py-2 text-xs"
                  >
                    <option value="">Select product to restock...</option>
                    {shopProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (Stock: {p.stock ?? 0})
                      </option>
                    ))}
                  </select>
                ) : (
                  <>
                    <input
                      type="text"
                      value={intakeName}
                      onChange={(e) => setIntakeName(e.target.value)}
                      placeholder="Product name (e.g., Mazoe 2L)"
                      className="rounded-lg bg-slate-900 border border-slate-600 px-3 py-2 text-xs"
                    />
                    <select
                      value={intakeCategory}
                      onChange={(e) => setIntakeCategory(e.target.value)}
                      className="rounded-lg bg-slate-900 border border-slate-600 px-3 py-2 text-xs"
                    >
                      {CATEGORIES.map((c) => (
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
                  onChange={(e) => setIntakeBuyPrice(e.target.value)}
                  placeholder="Buy price (cost)"
                  className="rounded-lg bg-slate-900 border border-slate-600 px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  step="0.01"
                  value={intakeSellPrice}
                  onChange={(e) => setIntakeSellPrice(e.target.value)}
                  placeholder="Sell price (retail)"
                  className="rounded-lg bg-slate-900 border border-slate-600 px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  value={intakeQty}
                  onChange={(e) => setIntakeQty(e.target.value)}
                  placeholder="Quantity incoming"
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
                    <strong className="text-amber-400">
                      {marginPct.toFixed(1)}%
                    </strong>
                  </span>
                </div>

                <button
                  type="submit"
                  className="sm:col-span-2 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold text-xs text-white"
                >
                  Save Intake (Spend: ${(parsedBuy * parsedQty).toFixed(2)})
                </button>
              </form>

              {intakeStatus && (
                <p className="text-xs text-emerald-300">{intakeStatus}</p>
              )}

              {/* Live stock table */}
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
                      <tr key={p.id} className="border-b border-slate-800">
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
            </section>
          )}

          {ownerTab === "EXPENSES" && (
            <section className="rounded-xl bg-slate-800 border border-slate-700 p-3 flex flex-col gap-3">
              <form
                onSubmit={handleAddExpense}
                className="grid grid-cols-1 sm:grid-cols-3 gap-2"
              >
                <input
                  type="text"
                  value={expenseTitle}
                  onChange={(e) => setExpenseTitle(e.target.value)}
                  placeholder="Bill (e.g., ZESA / Clerk pay)"
                  className="rounded-lg bg-slate-900 border border-slate-600 px-3 py-2 text-xs"
                />
                <select
                  value={expenseCategory}
                  onChange={(e) => setExpenseCategory(e.target.value)}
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
                    onChange={(e) => setExpenseAmount(e.target.value)}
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
                          onClick={() => handleDeleteExpense(exp.id)}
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
          )}

          {ownerTab === "BALANCE" && (
            <section className="rounded-xl bg-slate-800 border border-slate-700 p-3 flex flex-col gap-3">
              <div className="flex gap-2">
                {["DAILY", "WEEKLY", "MONTHLY"].map((period) => (
                  <button
                    key={period}
                    type="button"
                    onClick={() => setBalancePeriod(period)}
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
                    ${financialSummary.revenue.toFixed(2)}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-900 p-3 border border-slate-700">
                  <span className="text-slate-400">Stock Spend (Intake)</span>
                  <p className="text-lg font-black text-amber-400">
                    ${financialSummary.stockSpend.toFixed(2)}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-900 p-3 border border-slate-700">
                  <span className="text-slate-400">Gross Product Profit</span>
                  <p className="text-lg font-black text-slate-100">
                    ${financialSummary.grossProfit.toFixed(2)}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-900 p-3 border border-slate-700">
                  <span className="text-slate-400">
                    {balancePeriod === "MONTHLY"
                      ? `Net Balance (after $${financialSummary.monthlyOverhead.toFixed(2)} overhead)`
                      : "Period Profit"}
                  </span>
                  <p className="text-lg font-black text-emerald-300">
                    ${financialSummary.netBalance.toFixed(2)}
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-slate-900 p-3 border border-slate-700 text-xs">
                <h3 className="font-bold text-slate-300 mb-1.5">
                  Top Items Sold
                </h3>
                {financialSummary.topItems.length === 0 ? (
                  <p className="text-slate-500">No sales in this window.</p>
                ) : (
                  <ul className="space-y-1">
                    {financialSummary.topItems.map(([name, qty]) => (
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
          )}
        </main>
      )}
    </div>
  );
}

// Fixed 3x3-friendly tuck-shop categories and tile accent colors
const CATEGORIES = [
  { id: "cat1", name: "Drinks", color: "bg-blue-600" },
  { id: "cat2", name: "Snacks & Sweets", color: "bg-amber-600" },
  { id: "cat3", name: "Bakery", color: "bg-orange-600" },
  { id: "cat4", name: "Grains & Staples", color: "bg-emerald-600" },
  {
    id: "cat5",
    name: "Cooking & Dairy",
    color: "bg-yellow-600 text-slate-900",
  },
  { id: "cat6", name: "Canned Goods", color: "bg-teal-600" },
  { id: "cat7", name: "Prepared Food", color: "bg-rose-600" },
  { id: "cat8", name: "Meat & Fish", color: "bg-red-600" },
  { id: "cat9", name: "Home & Cleaning", color: "bg-purple-600" },
  { id: "cat10", name: "Personal Care", color: "bg-pink-600" },
];

export default App;
