import { useState, useEffect } from "react";
import { db } from "../db";
import { CATEGORIES } from "../config/constants";
import { getCurrentMonthKey } from "../utils/dates";
import { withDeviceStamp } from "../deviceMeta";
import { logAuditEvent } from "../sync";

export function usePosActions({
  currentShopId,
  todayKey,
  todayCashLog,
  activeWriteMode,
  shopProducts,
  purchases,
  setTransactions,
  setDbProducts,
  setPurchases,
  setExpenses,
  setCashLogs,
}) {
  const [cart, setCart] = useState([]);
  const [lastItemAdded, setLastItemAdded] = useState(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isClerkIntakeOpen, setIsClerkIntakeOpen] = useState(false);

  const [intakeMode, setIntakeMode] = useState("NEW");
  const [selectedProductId, setSelectedProductId] = useState("");
  const [intakeName, setIntakeName] = useState("");
  const [intakeCategory, setIntakeCategory] = useState(CATEGORIES[0].name);
  const [intakeBuyPrice, setIntakeBuyPrice] = useState("");
  const [intakeSellPrice, setIntakeSellPrice] = useState("");
  const [intakeQty, setIntakeQty] = useState("");
  const [intakeStatus, setIntakeStatus] = useState("");

  const [openingFloatInput, setOpeningFloatInput] = useState("");
  const [actualCashInput, setActualCashInput] = useState("");
  const [cashLogStatus, setCashLogStatus] = useState("");

  const [expenseTitle, setExpenseTitle] = useState("");
  const [expenseCategory, setExpenseCategory] = useState("Clerk Salary");
  const [expenseAmount, setExpenseAmount] = useState("");

  useEffect(() => {
    setOpeningFloatInput(
      todayCashLog?.openingFloat !== undefined
        ? String(todayCashLog.openingFloat)
        : "",
    );
    setActualCashInput(
      todayCashLog?.actualCash !== undefined &&
        todayCashLog?.actualCash !== null
        ? String(todayCashLog.actualCash)
        : "",
    );
  }, [todayCashLog]);

  const resetCartState = () => {
    setCart([]);
    setLastItemAdded(null);
  };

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

  const handleConfirmTransaction = async () => {
    const receiptItems = cart.map((item) => {
      const sellPrice =
        typeof item.sellPrice === "number" ? item.sellPrice : (item.price ?? 0);
      const buyPrice = typeof item.buyPrice === "number" ? item.buyPrice : 0;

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

    const receipt = withDeviceStamp(
      {
        shopId: currentShopId,
        transactionId: `TXN-${Date.now()}`,
        items: receiptItems,
        total: receiptTotal,
        totalAmount: receiptTotal,
        timestamp: new Date().toISOString(),
        isDeleted: false,
      },
      activeWriteMode,
    );

    await db.transaction("rw", db.sales, db.products, async () => {
      await db.sales.add(receipt);

      for (const soldItem of receiptItems) {
        let productRecord = null;
        if (soldItem.id !== undefined && soldItem.id !== null) {
          productRecord = await db.products.get(soldItem.id);
        }
        if (!productRecord && soldItem.productId) {
          productRecord = await db.products
            .where("productId")
            .equals(soldItem.productId)
            .first();
        }

        if (productRecord) {
          const currentStock =
            typeof productRecord.stock === "number" ? productRecord.stock : 0;
          const nextStock = Math.max(0, currentStock - soldItem.quantity);
          await db.products.update(
            productRecord.id,
            withDeviceStamp({ stock: nextStock }, activeWriteMode),
          );
        }
      }
    });

    setDbProducts(await db.products.toArray());
    setTransactions((prevReceipts) => [...prevReceipts, receipt]);

    await logAuditEvent(currentShopId, {
      action: "SALE_COMPLETED",
      mode: activeWriteMode,
      details: {
        transactionId: receipt.transactionId,
        total: receiptTotal,
        itemCount: receiptItems.length,
      },
    });

    alert(
      `Transaction ${receipt.transactionId} Confirmed! Total: $${receiptTotal.toFixed(2)}`,
    );

    resetCartState();
    setIsCartOpen(false);
  };

  const handleSaveCashLog = async ({ openingFloat, actualCash }) => {
    setCashLogStatus("");
    const cashLogId = `${currentShopId}_${todayKey}`;
    const existing = await db.cashLogs
      .where("cashLogId")
      .equals(cashLogId)
      .first();

    const nextOpening =
      openingFloat !== undefined
        ? Number.parseFloat(openingFloat) || 0
        : (existing?.openingFloat ?? 0);
    const nextActual =
      actualCash !== undefined && actualCash !== ""
        ? Number.parseFloat(actualCash) || 0
        : actualCash === ""
          ? null
          : (existing?.actualCash ?? null);

    const record = withDeviceStamp(
      {
        cashLogId,
        shopId: currentShopId,
        dateKey: todayKey,
        openingFloat: nextOpening,
        actualCash: nextActual,
        isDeleted: false,
      },
      activeWriteMode,
    );

    if (existing) {
      await db.cashLogs.update(existing.id, record);
    } else {
      await db.cashLogs.add(record);
    }

    await logAuditEvent(currentShopId, {
      action: "OPENING_FLOAT_SAVED",
      mode: activeWriteMode,
      details: {
        dateKey: todayKey,
        openingFloat: nextOpening,
        actualCash: nextActual,
      },
    });

    setCashLogs(await db.cashLogs.toArray());
    setCashLogStatus("Saved daily cash drawer record.");
  };

  const parsedBuy = Number.parseFloat(intakeBuyPrice) || 0;
  const parsedSell = Number.parseFloat(intakeSellPrice) || 0;
  const parsedQty = Number.parseInt(intakeQty, 10) || 0;
  const unitProfit = parsedSell - parsedBuy;
  const marginPct = parsedSell > 0 ? (unitProfit / parsedSell) * 100 : 0;

  const handleSelectRestockProduct = (idStr) => {
    setSelectedProductId(idStr);
    const found = shopProducts.find(
      (p) =>
        String(p.id) === String(idStr) || String(p.productId) === String(idStr),
    );
    if (found) {
      setIntakeName(found.name);
      setIntakeCategory(found.category || CATEGORIES[0].name);
      setIntakeBuyPrice(String(found.buyPrice ?? 0));
      setIntakeSellPrice(String(found.sellPrice ?? found.price ?? 0));
    }
  };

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
      let targetProductKey = null;
      let targetName = intakeName.trim();

      if (intakeMode === "RESTOCK") {
        const existing = shopProducts.find(
          (p) =>
            String(p.id) === String(selectedProductId) ||
            String(p.productId) === String(selectedProductId),
        );
        if (!existing) {
          setIntakeStatus("Choose an existing product to restock.");
          return;
        }
        targetProductId = existing.id;
        targetProductKey = existing.productId ?? String(existing.id);
        targetName = existing.name;
      } else if (!targetName) {
        setIntakeStatus("Enter a product name.");
        return;
      }

      const purchaseRecord = withDeviceStamp(
        {
          shopId: currentShopId,
          purchaseId: `PUR-${Date.now()}`,
          productId: targetProductKey,
          name: targetName,
          category: intakeCategory,
          quantity: parsedQty,
          buyPrice: parsedBuy,
          sellPrice: parsedSell,
          totalCost,
          timestamp: nowIso,
          isDeleted: false,
        },
        activeWriteMode,
      );

      const tables = [db.products];
      if (db.purchases) tables.push(db.purchases);

      await db.transaction("rw", tables, async () => {
        if (intakeMode === "RESTOCK") {
          let productRow = null;
          if (targetProductId !== undefined && targetProductId !== null) {
            productRow = await db.products.get(targetProductId);
          }
          if (!productRow && targetProductKey) {
            productRow = await db.products
              .where("productId")
              .equals(targetProductKey)
              .first();
          }
          if (!productRow) {
            throw new Error("Product not found in local DB.");
          }
          const nextStock = (productRow.stock ?? 0) + parsedQty;
          await db.products.update(
            productRow.id,
            withDeviceStamp(
              {
                stock: nextStock,
                buyPrice: parsedBuy,
                sellPrice: parsedSell,
                price: parsedSell,
                isDeleted: false,
              },
              activeWriteMode,
            ),
          );
        } else {
          const catObj =
            CATEGORIES.find((c) => c.name === intakeCategory) ?? CATEGORIES[0];
          const generatedProductId = `PROD-${Date.now()}`;
          targetProductKey = generatedProductId;
          purchaseRecord.productId = generatedProductId;

          await db.products.add(
            withDeviceStamp(
              {
                id: generatedProductId,
                shopId: currentShopId,
                productId: generatedProductId,
                name: targetName,
                category: intakeCategory,
                color: catObj.color,
                buyPrice: parsedBuy,
                sellPrice: parsedSell,
                price: parsedSell,
                stock: parsedQty,
                isDeleted: false,
              },
              activeWriteMode,
            ),
          );
        }

        if (db.purchases) {
          await db.purchases.add(purchaseRecord);
        }
      });

      await logAuditEvent(currentShopId, {
        action:
          intakeMode === "RESTOCK" ? "STOCK_RESTOCKED" : "PRODUCT_CREATED",
        mode: activeWriteMode,
        details: {
          name: targetName,
          quantity: parsedQty,
          buyPrice: parsedBuy,
          sellPrice: parsedSell,
          totalCost,
        },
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
        `Saved ${parsedQty} × ${targetName} (Paid out: $${totalCost.toFixed(2)}).`,
      );
    } catch (err) {
      console.error("Intake save error:", err);
      setIntakeStatus(
        `Could not save intake: ${err?.message || "unknown error"}`,
      );
    }
  };

  const handleAddExpense = async (e) => {
    e.preventDefault();
    const amount = Number.parseFloat(expenseAmount);
    if (!expenseTitle.trim() || Number.isNaN(amount) || amount <= 0) return;

    const nowIso = new Date().toISOString();
    const record = withDeviceStamp(
      {
        expenseId: `EXP-${Date.now()}`,
        shopId: currentShopId,
        month: getCurrentMonthKey(nowIso),
        title: expenseTitle.trim(),
        category: expenseCategory,
        amount,
        createdAt: nowIso,
        isDeleted: false,
      },
      activeWriteMode,
    );

    if (db.expenses) {
      await db.expenses.add(record);
      setExpenses(await db.expenses.toArray());
    } else {
      setExpenses((prev) => [...prev, { ...record, id: Date.now() }]);
    }

    await logAuditEvent(currentShopId, {
      action: "EXPENSE_ADDED",
      mode: activeWriteMode,
      details: {
        expenseId: record.expenseId,
        title: record.title,
        category: record.category,
        amount,
      },
    });

    setExpenseTitle("");
    setExpenseAmount("");
  };

  const handleDeleteExpense = async (expenseId) => {
    if (db.expenses) {
      const existing = await db.expenses
        .where("expenseId")
        .equals(expenseId)
        .first();
      if (existing) {
        await db.expenses.update(
          existing.id,
          withDeviceStamp(
            { isDeleted: true, deletedAt: new Date().toISOString() },
            activeWriteMode,
          ),
        );
        setExpenses(await db.expenses.toArray());
      }
    }

    await logAuditEvent(currentShopId, {
      action: "EXPENSE_DELETED",
      mode: activeWriteMode,
      details: { expenseId },
    });
  };

  return {
    cart,
    lastItemAdded,
    isCartOpen,
    setIsCartOpen,
    isClerkIntakeOpen,
    setIsClerkIntakeOpen,
    resetCartState,
    addToCart,
    removeFromCart,
    cartTotal,
    handleConfirmTransaction,
    handleSaveCashLog,
    openingFloatInput,
    setOpeningFloatInput,
    actualCashInput,
    setActualCashInput,
    cashLogStatus,
    setCashLogStatus,
    intakeStatus,
    setIntakeStatus,
    intakeFormProps: {
      categories: CATEGORIES,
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
      onIntakeModeChange: setIntakeMode,
      onSelectRestockProduct: handleSelectRestockProduct,
      onIntakeNameChange: setIntakeName,
      onIntakeCategoryChange: setIntakeCategory,
      onIntakeBuyPriceChange: setIntakeBuyPrice,
      onIntakeSellPriceChange: setIntakeSellPrice,
      onIntakeQtyChange: setIntakeQty,
      onSaveIntake: handleSaveIntake,
    },
    expensesProps: {
      expenseTitle,
      expenseCategory,
      expenseAmount,
      onExpenseTitleChange: setExpenseTitle,
      onExpenseCategoryChange: setExpenseCategory,
      onExpenseAmountChange: setExpenseAmount,
      onAddExpense: handleAddExpense,
      onDeleteExpense: handleDeleteExpense,
    },
  };
}