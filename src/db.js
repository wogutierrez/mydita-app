// Import Dexie so we can use browser IndexedDB like a clean filing cabinet
import Dexie from "dexie";

// Local-first IndexedDB database for Mydita POS (acts as the device's persistent filing cabinet)
export const db = new Dexie("MyditaPOSDB");

// Keep version 1 & 2 for backward compatibility if a user already has older schemas on disk
db.version(1).stores({
  shops: "++id, shopId, name",
  products: "++id, productId, shopId, name, category, price",
  sales: "++id, transactionId, shopId, timestamp, totalAmount",
});

db.version(2).stores({
  shops: "++id, shopId, name",
  products:
    "++id, productId, shopId, name, category, buyPrice, sellPrice, stock",
  sales: "++id, transactionId, shopId, timestamp, totalAmount",
  purchases: "++id, purchaseId, shopId, productId, timestamp, totalCost",
  expenses: "++id, expenseId, shopId, month, category, amount",
});

// Version 3: adds cashLogs for daily Opening Float and End-of-Day Reconciliation
db.version(3).stores({
  shops: "++id, shopId, name",
  products:
    "++id, productId, shopId, name, category, buyPrice, sellPrice, stock",
  sales: "++id, transactionId, shopId, timestamp, totalAmount",
  purchases: "++id, purchaseId, shopId, productId, timestamp, totalCost",
  expenses: "++id, expenseId, shopId, month, category, amount",
  cashLogs: "++id, cashLogId, shopId, dateKey",
});
```[cite: 2]

---

### 2. `src/sync.js`

```javascript
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { db } from "./db";
import { remoteDb } from "./firebase";

// Formats a Date/ISO string as "YYYY-MM-DD HH:MM" for status badges
export function formatSyncTimestamp(date = new Date()) {
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return "Never";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}`;
}

// Turns "Pulperia Conchita" + "489" into "pulperia-conchita-489"
export function buildShopId(shopName, code) {
  const slug = shopName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const cleanCode = String(code || "")
    .replace(/\D/g, "")
    .slice(0, 4);
  return cleanCode ? `${slug}-${cleanCode}` : slug;
}

// ADMIN ONLY: Creates a new shop record in Firestore
export async function createRemoteShop({ shopName, code, ownerPin }) {
  const shopId = buildShopId(shopName, code);
  if (!shopName.trim() || !shopId) {
    throw new Error("Enter a valid shop name.");
  }
  if (!String(code || "").trim()) {
    throw new Error("Enter a 3- or 4-digit shop number.");
  }
  if (!String(ownerPin || "").trim()) {
    throw new Error("Enter an Owner PIN for this shop.");
  }

  const shopRef = doc(remoteDb, "shops", shopId);
  const existing = await getDoc(shopRef);

  if (existing.exists()) {
    throw new Error(`Shop ID "${shopId}" already exists. Try another number.`);
  }

  const nowIso = new Date().toISOString();
  const shopData = {
    shopId,
    name: shopName.trim(),
    code: String(code).trim(),
    ownerPin: String(ownerPin).trim(),
    isActive: true,
    createdAt: nowIso,
    lastUpdated: nowIso,
  };

  await setDoc(shopRef, shopData);
  return shopData;
}

// ADMIN ONLY: Lists all shops for the /admin dashboard
export async function listAllShops() {
  const snap = await getDocs(collection(remoteDb, "shops"));
  const shops = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  return shops.sort((a, b) =>
    String(b.lastUpdated || "").localeCompare(String(a.lastUpdated || "")),
  );
}

// ADMIN ONLY: Resets a shop's Owner PIN
export async function updateShopPin(shopId, newPin) {
  const cleanPin = String(newPin || "").trim();
  if (!cleanPin) throw new Error("Enter a valid PIN.");
  const shopRef = doc(remoteDb, "shops", shopId);
  await updateDoc(shopRef, { ownerPin: cleanPin });
}

// ADMIN ONLY: Activates or suspends a shop
export async function setShopActiveStatus(shopId, isActive) {
  const shopRef = doc(remoteDb, "shops", shopId);
  await updateDoc(shopRef, { isActive: Boolean(isActive) });
}

// Verifies a shop exists, is active, and matches the Owner PIN
export async function joinRemoteShop({ shopId, ownerPin }) {
  const normalizedId = String(shopId || "")
    .trim()
    .toLowerCase();
  if (!normalizedId) {
    throw new Error("Enter a Shop ID (e.g., pulperia-conchita-489).");
  }

  const shopRef = doc(remoteDb, "shops", normalizedId);
  const snap = await getDoc(shopRef);

  if (!snap.exists()) {
    throw new Error(`No shop found with ID "${normalizedId}".`);
  }

  const remoteShop = snap.data();
  if (remoteShop.isActive === false) {
    throw new Error(
      "This shop account is suspended. Contact Escatega support.",
    );
  }

  if (
    String(remoteShop.ownerPin ?? "").trim() !== String(ownerPin ?? "").trim()
  ) {
    throw new Error("Incorrect Owner PIN for this shop.");
  }

  return {
    ...remoteShop,
    shopId: remoteShop.shopId || snap.id,
    name: remoteShop.name || snap.id,
  };
}

// Helper: pushes local Dexie records into shops/{shopId}/{subcollection}
async function pushCollection(shopId, subcollectionName, rows, getDocId) {
  if (!rows.length) return 0;

  const batch = writeBatch(remoteDb);
  let count = 0;

  for (const row of rows) {
    const docId = getDocId(row);
    if (!docId) continue;

    const { id: _localId, ...cloudData } = row;
    const ref = doc(
      remoteDb,
      "shops",
      shopId,
      subcollectionName,
      String(docId),
    );
    batch.set(ref, { ...cloudData, shopId }, { merge: true });
    count += 1;
  }

  if (count > 0) {
    await batch.commit();
  }
  return count;
}

// Helper: pulls all docs from shops/{shopId}/{subcollection} and upserts locally
async function pullCollection(
  shopId,
  subcollectionName,
  table,
  idField,
  { pruneMissing = false } = {},
) {
  if (!table) return 0;
  const colRef = collection(remoteDb, "shops", shopId, subcollectionName);
  const snapshot = await getDocs(colRef);
  const remoteKeys = new Set();
  let pulled = 0;

  for (const snapDoc of snapshot.docs) {
    const raw = snapDoc.data();
    const keyVal = raw[idField] || snapDoc.id;
    if (!keyVal) continue;
    remoteKeys.add(String(keyVal));

    const data = {
      ...raw,
      shopId: raw.shopId || shopId,
      [idField]: keyVal,
    };

    const existing = await table.where(idField).equals(keyVal).first();
    if (existing) {
      await table.update(existing.id, data);
    } else {
      await table.add(data);
    }
    pulled += 1;
  }

  if (pruneMissing) {
    const localRows = await table.where("shopId").equals(shopId).toArray();
    for (const row of localRows) {
      const localKey = row[idField];
      if (localKey && !remoteKeys.has(String(localKey))) {
        await table.delete(row.id);
      }
    }
  }

  return pulled;
}

/**
 * Register-as-Source-of-Truth sync:
 * - CLERK (Register): Pushes daily operational data (products, sales, purchases, cashLogs)
 *   and pulls overhead expenses.
 * - OWNER (Auditor): Pushes expenses, and pulls products (exact mirror), sales,
 *   purchases, and cashLogs for reporting & end-of-day reconciliation.
 */
export async function syncShopData({ shopId, mode }) {
  if (!shopId) {
    throw new Error("Missing shopId for sync.");
  }

  const shopRef = doc(remoteDb, "shops", shopId);
  const shopSnap = await getDoc(shopRef);

  if (shopSnap.exists() && shopSnap.data().isActive === false) {
    throw new Error("Account paused — contact Escatega support.");
  }

  const nowIso = new Date().toISOString();
  let pushed = 0;
  let pulled = 0;

  if (mode === "CLERK") {
    const [localProducts, localSales, localPurchases, localCashLogs] =
      await Promise.all([
        db.products.where("shopId").equals(shopId).toArray(),
        db.sales.where("shopId").equals(shopId).toArray(),
        db.purchases.where("shopId").equals(shopId).toArray(),
        db.cashLogs.where("shopId").equals(shopId).toArray(),
      ]);

    pushed += await pushCollection(
      shopId,
      "products",
      localProducts,
      (p) => p.productId,
    );
    pushed += await pushCollection(
      shopId,
      "sales",
      localSales,
      (s) => s.transactionId,
    );
    pushed += await pushCollection(
      shopId,
      "purchases",
      localPurchases,
      (p) => p.purchaseId,
    );
    pushed += await pushCollection(
      shopId,
      "cashLogs",
      localCashLogs,
      (c) => c.cashLogId,
    );

    pulled += await pullCollection(
      shopId,
      "expenses",
      db.expenses,
      "expenseId",
    );
  } else {
    const localExpenses = await db.expenses
      .where("shopId")
      .equals(shopId)
      .toArray();

    pushed += await pushCollection(
      shopId,
      "expenses",
      localExpenses,
      (e) => e.expenseId,
    );

    pulled += await pullCollection(
      shopId,
      "products",
      db.products,
      "productId",
      { pruneMissing: true },
    );
    pulled += await pullCollection(shopId, "sales", db.sales, "transactionId");
    pulled += await pullCollection(
      shopId,
      "purchases",
      db.purchases,
      "purchaseId",
    );
    pulled += await pullCollection(
      shopId,
      "cashLogs",
      db.cashLogs,
      "cashLogId",
    );
  }

  await setDoc(shopRef, { shopId, lastUpdated: nowIso }, { merge: true });
  localStorage.setItem(`mydita_last_sync_${shopId}`, nowIso);

  return {
    pushed,
    pulled,
    lastUpdated: nowIso,
    formattedTime: formatSyncTimestamp(nowIso),
  };
}
```[cite: 9]

---

### 3. `src/App.jsx`

```jsx
import { useState, useEffect, useMemo } from "react";
import "./App.css";
import { db } from "./db";
import { seedDatabase } from "./seed";
import Admin from "./Admin";
import { syncShopData, formatSyncTimestamp, joinRemoteShop } from "./sync";

const DEFAULT_OWNER_PIN = "1234";

function getCurrentMonthKey(isoOrDate = new Date()) {
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return "1970-01";
  const month = String(d.getMonth() + 1).padStart(2, "0");
  return `${d.getFullYear()}-${month}`;
}

function getTodayDateKey(isoOrDate = new Date()) {
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return "1970-01-01";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function PosApp() {
  useEffect(() => {
    async function initLocalDb() {
      try {
        await db.open();
        await seedDatabase();

        const shopsFromDb = await db.shops.toArray();
        const savedShopId = localStorage.getItem("mydita_active_shop_id");
        const matchedShop = savedShopId
          ? shopsFromDb.find((s) => s.shopId === savedShopId)
          : null;

        if (matchedShop) {
          setActiveShop(matchedShop);
        } else if (shopsFromDb.length > 0) {
          setActiveShop(shopsFromDb[0]);
        }

        const [
          savedSales,
          productsFromDb,
          savedPurchases,
          savedExpenses,
          savedCashLogs,
        ] = await Promise.all([
          db.sales.toArray(),
          db.products.toArray(),
          db.purchases ? db.purchases.toArray() : Promise.resolve([]),
          db.expenses ? db.expenses.toArray() : Promise.resolve([]),
          db.cashLogs ? db.cashLogs.toArray() : Promise.resolve([]),
        ]);

        setTransactions(savedSales);
        setDbProducts(productsFromDb);
        setPurchases(savedPurchases);
        setExpenses(savedExpenses);
        setCashLogs(savedCashLogs);
      } catch (err) {
        console.error("IndexedDB init/seed error:", err);
      }
    }
    initLocalDb();
  }, []);

  const [count, setCount] = useState(0);
  const [currentView, setCurrentView] = useState("CATEGORIES");
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [cart, setCart] = useState([]);
  const [lastItemAdded, setLastItemAdded] = useState(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isClerkIntakeOpen, setIsClerkIntakeOpen] = useState(false);

  const [transactions, setTransactions] = useState([]);
  const [activeShop, setActiveShop] = useState(null);
  const [dbProducts, setDbProducts] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [cashLogs, setCashLogs] = useState([]);

  const [mode, setMode] = useState("CLERK");
  const [isOwnerUnlocked, setIsOwnerUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState("");
  const [menuPinInput, setMenuPinInput] = useState("");
  const [menuPinError, setMenuPinError] = useState("");
  const [ownerTab, setOwnerTab] = useState("BALANCE"); // "BALANCE" | "INTAKE" | "EXPENSES" | "SHOP"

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

  const [balancePeriod, setBalancePeriod] = useState("DAILY");

  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [syncMessage, setSyncMessage] = useState("");

  // Client-only: Join Existing Shop (provisioned by Admin at /admin)
  const [joinShopId, setJoinShopId] = useState("");
  const [joinShopPin, setJoinShopPin] = useState("");
  const [shopStatus, setShopStatus] = useState("");
  const [isUpdatingShop, setIsUpdatingShop] = useState(false);

  const currentShopId = activeShop?.shopId ?? "shop_local_01";
  const todayKey = getTodayDateKey();

  useEffect(() => {
    const stored = localStorage.getItem(`mydita_last_sync_${currentShopId}`);
    setLastSyncedAt(stored || null);
    setSyncMessage("");
  }, [currentShopId]);

  const verifyOwnerPin = (candidatePin) => {
    const expectedPin = activeShop?.ownerPin || DEFAULT_OWNER_PIN;
    return String(candidatePin || "").trim() === String(expectedPin);
  };

  const handleClearSales = async () => {
    if (!isOwnerUnlocked) return;
    const confirmed = window.confirm(
      "Clear all recorded sales from this device? Shop and product data will stay intact.",
    );
    if (!confirmed) return;

    await db.sales.clear();
    setTransactions([]);
    setIsMenuOpen(false);
  };

  const handleResetAllData = async () => {
    if (!isOwnerUnlocked) return;
    const confirmed = window.confirm(
      "Reset ALL local data (shops, products, sales, purchases, expenses, cash logs) and restore sample data?",
    );
    if (!confirmed) return;

    await db.delete();
    await db.open();
    await seedDatabase();

    localStorage.removeItem("mydita_active_shop_id");

    const shopsFromDb = await db.shops.toArray();
    setActiveShop(shopsFromDb[0] ?? null);

    const productsFromDb = await db.products.toArray();
    setDbProducts(productsFromDb);

    setTransactions([]);
    setPurchases([]);
    setExpenses([]);
    setCashLogs([]);
    setCart([]);
    setLastItemAdded(null);
    setIsOwnerUnlocked(false);
    setIsMenuOpen(false);
    setMode("CLERK");
  };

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
  const shopCashLogs = useMemo(
    () => cashLogs.filter((row) => row.shopId === currentShopId),
    [cashLogs, currentShopId],
  );

  const todayCashLog = useMemo(
    () => shopCashLogs.find((c) => c.dateKey === todayKey) ?? null,
    [shopCashLogs, todayKey],
  );

  useEffect(() => {
    setOpeningFloatInput(
      todayCashLog?.openingFloat !== undefined
        ? String(todayCashLog.openingFloat)
        : "",
    );
    setActualCashInput(
      todayCashLog?.actualCash !== undefined && todayCashLog?.actualCash !== null
        ? String(todayCashLog.actualCash)
        : "",
    );
  }, [todayCashLog]);

  const PAGE_SIZE = 9;
  const gridItems = useMemo(
    () =>
      currentView === "CATEGORIES"
        ? CATEGORIES
        : shopProducts.filter(
            (product) => product.category === selectedCategory,
          ),
    [currentView, shopProducts, selectedCategory],
  );
  const totalPages = Math.max(1, Math.ceil(gridItems.length / PAGE_SIZE));
  const safePage = Math.min(count, totalPages - 1);
  const visibleItems = useMemo(
    () =>
      gridItems.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE),
    [gridItems, safePage],
  );

  const handleModeToggle = () => {
    setIsMenuOpen(false);
    setIsClerkIntakeOpen(false);
    if (mode === "OWNER") {
      setMode("CLERK");
      return;
    }
    setPinInput("");
    setPinError("");
    setMode("OWNER");
  };

  const handleUnlockOwner = (e) => {
    e.preventDefault();
    if (verifyOwnerPin(pinInput)) {
      setIsOwnerUnlocked(true);
      setPinError("");
      setPinInput("");
    } else {
      setPinError("Incorrect PIN. Try again.");
    }
  };

  const handleUnlockFromMenu = (e) => {
    e.preventDefault();
    if (verifyOwnerPin(menuPinInput)) {
      setIsOwnerUnlocked(true);
      setMenuPinError("");
      setMenuPinInput("");
    } else {
      setMenuPinError("Incorrect PIN.");
    }
  };

  const handleLockOwner = () => {
    setIsOwnerUnlocked(false);
    setPinInput("");
    setPinError("");
    setMenuPinInput("");
    setMenuPinError("");
    setIsMenuOpen(false);
    setMode("CLERK");
  };

  const runSyncForShop = async (shopIdToSync, syncMode) => {
    if (isSyncing) return;
    setIsSyncing(true);
    setSyncMessage("Syncing...");

    try {
      const result = await syncShopData({
        shopId: shopIdToSync,
        mode: syncMode,
      });

      const [
        savedSales,
        productsFromDb,
        savedPurchases,
        savedExpenses,
        savedCashLogs,
      ] = await Promise.all([
        db.sales.toArray(),
        db.products.toArray(),
        db.purchases ? db.purchases.toArray() : Promise.resolve([]),
        db.expenses ? db.expenses.toArray() : Promise.resolve([]),
        db.cashLogs ? db.cashLogs.toArray() : Promise.resolve([]),
      ]);

      setTransactions(savedSales);
      setDbProducts(productsFromDb);
      setPurchases(savedPurchases);
      setExpenses(savedExpenses);
      setCashLogs(savedCashLogs);
      setLastSyncedAt(result.lastUpdated);
      setSyncMessage(`Synced (${result.pushed}↑ / ${result.pulled}↓)`);
    } catch (err) {
      console.error("Sync failed:", err);
      setSyncMessage(err.message || "Sync failed — check internet");
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSyncNow = async () => {
    const effectiveMode = mode === "OWNER" && isOwnerUnlocked ? "OWNER" : "CLERK";
    await runSyncForShop(currentShopId, effectiveMode);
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

    let savedRecord = normalizedShop;
    if (existing) {
      await db.shops.update(existing.id, normalizedShop);
      savedRecord = { ...existing, ...normalizedShop };
    } else {
      const newId = await db.shops.add(normalizedShop);
      savedRecord = { ...normalizedShop, id: newId };
    }

    localStorage.setItem("mydita_active_shop_id", savedRecord.shopId);
    setActiveShop(savedRecord);
    setCart([]);
    setLastItemAdded(null);
    return savedRecord.shopId;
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

  const handleSaveCashLog = async ({ openingFloat, actualCash }) => {
    setCashLogStatus("");
    const cashLogId = `${currentShopId}_${todayKey}`;
    const existing = await db.cashLogs
      .where("cashLogId")
      .equals(cashLogId)
      .first();

    const record = {
      cashLogId,
      shopId: currentShopId,
      dateKey: todayKey,
      openingFloat:
        openingFloat !== undefined
          ? Number.parseFloat(openingFloat) || 0
          : (existing?.openingFloat ?? 0),
      actualCash:
        actualCash !== undefined && actualCash !== ""
          ? Number.parseFloat(actualCash) || 0
          : actualCash === ""
            ? null
            : (existing?.actualCash ?? null),
      updatedAt: new Date().toISOString(),
    };

    if (existing) {
      await db.cashLogs.update(existing.id, record);
    } else {
      await db.cashLogs.add(record);
    }

    const updated = await db.cashLogs.toArray();
    setCashLogs(updated);
    setCashLogStatus("Saved daily cash drawer record.");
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
          (p) => String(p.id) === String(selectedProductId),
        );
        if (!existing) {
          setIntakeStatus("Choose an existing product to restock.");
          return;
        }
        targetProductId = existing.id;
        targetProductKey = existing.productId ?? String(existing.id);
        targetName = existing.name;
      } else {
        if (!targetName) {
          setIntakeStatus("Enter a product name.");
          return;
        }
      }

      const purchaseRecord = {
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
          const generatedProductId = `PROD-${Date.now()}`;
          targetProductKey = generatedProductId;
          purchaseRecord.productId = generatedProductId;

          await db.products.add({
            shopId: currentShopId,
            productId: generatedProductId,
            name: targetName,
            category: intakeCategory,
            color: catObj.color,
            buyPrice: parsedBuy,
            sellPrice: parsedSell,
            price: parsedSell,
            stock: parsedQty,
          });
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
        `Saved ${parsedQty} × ${targetName} (Paid out: $${totalCost.toFixed(2)}).`,
      );
    } catch (err) {
      console.error("Intake save error:", err);
      setIntakeStatus("Could not save intake. Check Dexie schema.");
    }
  };

  const handleAddExpense = async (e) => {
    e.preventDefault();
    const amount = Number.parseFloat(expenseAmount);
    if (!expenseTitle.trim() || Number.isNaN(amount) || amount <= 0) return;

    const nowIso = new Date().toISOString();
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

    // Today's exact cash drawer reconciliation (always calendar day)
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
      todayCashLog?.actualCash !== undefined && todayCashLog?.actualCash !== null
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

  const syncBadgeText =
    syncMessage ||
    (lastSyncedAt
      ? `Last: ${formatSyncTimestamp(lastSyncedAt)}`
      : "Local Mode");

  // Reusable Stock Intake / Supplier Payout Form (used in both Clerk Mode and Owner Mode)
  const renderIntakeForm = (showTable = true) => (
    <div className="flex flex-col gap-3">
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
          placeholder="Buy price (supplier cost)"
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
          placeholder="Quantity received"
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
            <strong className="text-amber-400">{marginPct.toFixed(1)}%</strong>
          </span>
        </div>

        <button
          type="submit"
          className="sm:col-span-2 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold text-xs text-white"
        >
          Save Stock &amp; Cash Payout (${(parsedBuy * parsedQty).toFixed(2)})
        </button>
      </form>

      {intakeStatus && (
        <p className="text-xs text-emerald-300">{intakeStatus}</p>
      )}

      {showTable && (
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
      )}
    </div>
  );

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-slate-900 text-slate-100 flex flex-col">
      <header className="h-12 bg-slate-800 border-b border-slate-700 flex items-center justify-between px-2.5 sm:px-3 shrink-0 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="font-bold text-xs sm:text-base tracking-wide shrink-0">
            Mydita POS
          </h1>
          <span className="text-[11px] sm:text-xs text-amber-300/90 font-medium truncate">
            {activeShop?.name ?? "Loading..."}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleModeToggle}
            className={`text-[10px] font-bold px-2 py-1 rounded transition-colors ${
              mode === "OWNER"
                ? "bg-amber-500 text-slate-950 hover:bg-amber-400"
                : "bg-slate-700 hover:bg-slate-600 text-slate-100"
            }`}
          >
            {mode === "OWNER" ? "Owner" : "Clerk"}
          </button>

          <button
            type="button"
            onClick={handleSyncNow}
            disabled={isSyncing}
            className="text-[10px] font-bold px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white transition-colors"
          >
            {isSyncing ? "..." : "Sync"}
          </button>

          <span
            title={syncBadgeText}
            className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse hidden sm:inline-block"
          />
          <span className="text-[10px] text-slate-400 font-medium hidden lg:inline">
            {syncBadgeText}
          </span>

          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setIsMenuOpen((prev) => !prev)}
            className="h-7 w-7 rounded bg-slate-700 hover:bg-slate-600 text-slate-100 font-black text-sm flex items-center justify-center"
          >
            ⋮
          </button>
        </div>
      </header>

      {isMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex justify-end"
          onClick={() => setIsMenuOpen(false)}
        >
          <aside
            className="w-72 max-w-[85vw] h-full bg-slate-900 border-l border-slate-700 p-4 flex flex-col gap-4 overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h2 className="text-sm font-black text-slate-100">Menu</h2>
                <p className="text-[11px] text-slate-400 truncate">
                  {activeShop?.name ?? "Mydita Local Shop"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsMenuOpen(false)}
                className="px-2.5 py-1 rounded-lg bg-slate-800 text-xs font-bold text-slate-300"
              >
                ✕
              </button>
            </div>

            <div className="rounded-xl bg-slate-800/80 border border-slate-700 p-3 text-xs space-y-1">
              <div className="text-slate-400">
                Shop ID:{" "}
                <span className="font-mono text-amber-400">
                  {currentShopId}
                </span>
              </div>
              <div className="text-slate-400">Sync: {syncBadgeText}</div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={handleModeToggle}
                className="w-full py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-left text-xs font-bold text-slate-100"
              >
                Switch to {mode === "OWNER" ? "Clerk Mode" : "Owner Mode"}
              </button>
              {isOwnerUnlocked && (
                <button
                  type="button"
                  onClick={handleLockOwner}
                  className="w-full py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-left text-xs font-bold text-amber-300"
                >
                  Lock Owner PIN
                </button>
              )}
            </div>

            <div className="border-t border-slate-800 pt-3 flex flex-col gap-2.5">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-rose-400">
                Protected Actions
              </h3>

              {!isOwnerUnlocked ? (
                <form
                  onSubmit={handleUnlockFromMenu}
                  className="rounded-xl bg-slate-800/80 border border-slate-700 p-3 flex flex-col gap-2"
                >
                  <p className="text-[11px] text-slate-400">
                    Enter Owner PIN to unlock destructive actions.
                  </p>
                  <input
                    type="password"
                    inputMode="numeric"
                    value={menuPinInput}
                    onChange={(e) => setMenuPinInput(e.target.value)}
                    placeholder="Owner PIN"
                    className="rounded-lg bg-slate-900 border border-slate-600 px-2.5 py-1.5 text-xs"
                  />
                  {menuPinError && (
                    <p className="text-[11px] text-rose-400">{menuPinError}</p>
                  )}
                  <button
                    type="submit"
                    className="py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs"
                  >
                    Unlock Actions
                  </button>
                </form>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleClearSales}
                    className="w-full py-2.5 px-3 rounded-xl bg-rose-950/70 hover:bg-rose-900 border border-rose-800 text-left text-xs font-bold text-rose-200"
                  >
                    Clear Sales (Device Only)
                  </button>
                  <button
                    type="button"
                    onClick={handleResetAllData}
                    className="w-full py-2.5 px-3 rounded-xl bg-amber-950/70 hover:bg-amber-900 border border-amber-800 text-left text-xs font-bold text-amber-200"
                  >
                    Reset All Local Data
                  </button>
                </>
              )}
            </div>
          </aside>
        </div>
      )}

      {mode === "CLERK" ? (
        <>
          <main className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <section className="h-[11%] min-h-[52px] bg-slate-850 border-b border-slate-700 flex items-center justify-between px-3 sm:px-4 py-1 shrink-0">
              <div className="flex flex-col min-w-0 pr-2">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  Last Item Added
                </span>
                <div className="text-xs sm:text-sm font-bold text-slate-200 truncate">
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
                    cart.find((cartItem) => cartItem.id === item.id)
                      ?.quantity ?? 0;
                  const remainingStock =
                    typeof item.stock === "number" ? item.stock - qtyInCart : 0;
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
                          setCount(0);
                        } else {
                          addToCart(item);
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
                          {remainingStock <= 0
                            ? "Out"
                            : `Stock: ${remainingStock}`}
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
                  onClick={() => setCount((c) => Math.max(0, c - 1))}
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
                  onClick={() =>
                    setCount((c) => Math.min(totalPages - 1, c + 1))
                  }
                  className="h-full w-16 sm:w-24 font-black text-slate-200 bg-slate-700 rounded-lg sm:rounded-xl flex items-center justify-center active:bg-slate-600 active:scale-95 transition-transform shadow-md disabled:opacity-40"
                >
                  →
                </button>
              </div>

              <div className="h-[18%] min-h-[54px] grid grid-cols-4 gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsCartOpen(true)}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-xl sm:rounded-2xl flex flex-col items-center justify-center gap-1 shadow-xl active:scale-95 transition-transform"
                >
                  <span className="text-xs sm:text-sm">Pay</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIntakeStatus("");
                    setCashLogStatus("");
                    setIsClerkIntakeOpen(true);
                  }}
                  className="bg-amber-600 hover:bg-amber-500 text-white font-black rounded-xl sm:rounded-2xl flex flex-col items-center justify-center gap-1 shadow-xl active:scale-95 transition-transform"
                >
                  <span className="text-xs sm:text-sm">+ Stock</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCurrentView("CATEGORIES");
                    setSelectedCategory(null);
                    setCount(0);
                  }}
                  className="bg-slate-700 hover:bg-slate-600 text-slate-100 font-black rounded-xl sm:rounded-2xl flex flex-col items-center justify-center gap-1 shadow-xl active:scale-95 transition-transform"
                >
                  <span className="text-xs sm:text-sm">Home</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (currentView === "PRODUCTS") {
                      setCurrentView("CATEGORIES");
                      setSelectedCategory(null);
                      setCount(0);
                    }
                  }}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-black rounded-xl sm:rounded-2xl flex flex-col items-center justify-center gap-1 border border-slate-700 shadow-xl active:scale-95 transition-transform"
                >
                  <span className="text-xs sm:text-sm">Back</span>
                </button>
              </div>
            </section>
          </main>

          {isClerkIntakeOpen && (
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
                  onClick={() => setIsClerkIntakeOpen(false)}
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
                    onChange={(e) => setOpeningFloatInput(e.target.value)}
                    placeholder="Cash in till at start of day ($)"
                    className="flex-1 rounded-lg bg-slate-900 border border-slate-600 px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      handleSaveCashLog({ openingFloat: openingFloatInput })
                    }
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
                {renderIntakeForm(false)}
              </div>
            </div>
          )}

          {isCartOpen && (
            <div className="absolute inset-0 bg-slate-900/95 backdrop-blur-md z-50 flex flex-col p-3 sm:p-4 overflow-hidden">
              <div className="flex items-center justify-between pb-3 border-b border-slate-700 shrink-0">
                <h2 className="text-base sm:text-lg font-black tracking-wide text-slate-100">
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
                  <span className="text-2xl sm:text-3xl font-black text-emerald-400">
                    ${cartTotal.toFixed(2)}
                  </span>
                </div>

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
                  className="w-full py-3.5 sm:py-4 bg-emerald-600 disabled:bg-slate-800 disabled:text-slate-600 hover:bg-emerald-500 text-white font-black text-sm sm:text-base uppercase tracking-wider rounded-2xl shadow-2xl"
                >
                  Confirm Transaction
                </button>
              </div>
            </div>
          )}
        </>
      ) : !isOwnerUnlocked ? (
        <main className="flex-1 min-h-0 flex items-center justify-center p-4 bg-slate-900">
          <form
            onSubmit={handleUnlockOwner}
            className="w-full max-w-xs rounded-2xl bg-slate-800 border border-slate-700 p-5 flex flex-col gap-3"
          >
            <h2 className="text-base font-bold text-amber-400">
              Owner Mode PIN
            </h2>
            <p className="text-xs text-slate-400">
              Enter your shop PIN (default: {DEFAULT_OWNER_PIN}) to view cash
              reconciliation, profit reports, expenses, and Shop ID.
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
        <main className="flex-1 min-h-0 flex flex-col p-3 gap-3 overflow-y-auto bg-slate-900">
          <div className="rounded-xl bg-slate-800 border border-slate-700 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-amber-400 truncate">
                Owner Console — {activeShop?.name ?? "Mydita Local Shop"}
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                ID:{" "}
                <span className="font-mono text-slate-200">
                  {currentShopId}
                </span>{" "}
                • {shopProducts.length} products • {shopSales.length} receipts
              </p>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 shrink-0">
              {["BALANCE", "INTAKE", "EXPENSES", "SHOP"].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setOwnerTab(tab)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap ${
                    ownerTab === tab
                      ? "bg-amber-500 text-slate-950"
                      : "bg-slate-700 text-slate-200"
                  }`}
                >
                  {tab === "BALANCE"
                    ? "Cash & Balance"
                    : tab === "INTAKE"
                      ? "Stock"
                      : tab === "EXPENSES"
                        ? "Expenses"
                        : "Shop"}
                </button>
              ))}
              <button
                type="button"
                onClick={handleLockOwner}
                className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-600 text-xs font-semibold text-slate-300 whitespace-nowrap"
              >
                Lock
              </button>
            </div>
          </div>

          {ownerTab === "BALANCE" && (
            <section className="rounded-xl bg-slate-800 border border-slate-700 p-3 flex flex-col gap-3">
              {/* End-of-Day Cash Reconciliation */}
              <div className="rounded-xl bg-slate-900/90 border border-sky-700/50 p-3 flex flex-col gap-2 text-xs">
                <h3 className="font-bold text-sky-400 uppercase tracking-wider">
                  End-of-Day Cash Reconciliation ({todayKey})
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="rounded-lg bg-slate-800/80 p-2">
                    <span className="text-slate-400 block">Opening Float</span>
                    <strong className="text-sm text-slate-100">
                      ${financialSummary.openingFloat.toFixed(2)}
                    </strong>
                  </div>
                  <div className="rounded-lg bg-slate-800/80 p-2">
                    <span className="text-slate-400 block">+ Cash Sales</span>
                    <strong className="text-sm text-emerald-400">
                      ${financialSummary.todayCashSales.toFixed(2)}
                    </strong>
                  </div>
                  <div className="rounded-lg bg-slate-800/80 p-2">
                    <span className="text-slate-400 block">− Stock Paid</span>
                    <strong className="text-sm text-amber-400">
                      ${financialSummary.todaySupplierPayouts.toFixed(2)}
                    </strong>
                  </div>
                  <div className="rounded-lg bg-sky-950/60 border border-sky-800 p-2">
                    <span className="text-sky-300 block">Expected Cash</span>
                    <strong className="text-sm text-sky-200">
                      ${financialSummary.expectedCash.toFixed(2)}
                    </strong>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="number"
                    step="0.01"
                    value={openingFloatInput}
                    onChange={(e) => setOpeningFloatInput(e.target.value)}
                    placeholder="Opening float $"
                    className="w-32 rounded-lg bg-slate-800 border border-slate-600 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={actualCashInput}
                    onChange={(e) => setActualCashInput(e.target.value)}
                    placeholder="Actual cash counted $"
                    className="flex-1 min-w-[140px] rounded-lg bg-slate-800 border border-slate-600 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      handleSaveCashLog({
                        openingFloat: openingFloatInput,
                        actualCash: actualCashInput,
                      })
                    }
                    className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs"
                  >
                    Save Count
                  </button>
                </div>

                {financialSummary.cashDifference !== null && (
                  <p
                    className={`text-xs font-bold ${
                      financialSummary.cashDifference === 0
                        ? "text-emerald-400"
                        : financialSummary.cashDifference > 0
                          ? "text-sky-300"
                          : "text-rose-400"
                    }`}
                  >
                    {financialSummary.cashDifference === 0
                      ? "✓ Drawer balanced exactly ($0.00 difference)."
                      : financialSummary.cashDifference > 0
                        ? `Over by +$${financialSummary.cashDifference.toFixed(2)}`
                        : `Short by -$${Math.abs(financialSummary.cashDifference).toFixed(2)}`}
                  </p>
                )}
                {cashLogStatus && (
                  <p className="text-[11px] text-emerald-300">{cashLogStatus}</p>
                )}
              </div>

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

          {ownerTab === "INTAKE" && (
            <section className="rounded-xl bg-slate-800 border border-slate-700 p-3">
              {renderIntakeForm(true)}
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

          {ownerTab === "SHOP" && (
            <section className="rounded-xl bg-slate-800 border border-slate-700 p-3 flex flex-col gap-4">
              <div className="rounded-lg bg-slate-900/80 border border-slate-700 p-3 text-xs">
                <p className="text-slate-400">Active Shop</p>
                <p className="text-sm font-bold text-slate-100">
                  {activeShop?.name ?? "Mydita Local Shop"}
                </p>
                <p className="text-slate-400 mt-1">
                  Shop ID:{" "}
                  <span className="font-mono text-amber-400">
                    {currentShopId}
                  </span>
                </p>
              </div>

              {shopStatus && (
                <p className="text-xs text-emerald-300 bg-slate-900/80 border border-slate-700 rounded-lg px-3 py-2">
                  {shopStatus}
                </p>
              )}

              <form
                onSubmit={handleJoinShop}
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
                    onChange={(e) => setJoinShopId(e.target.value)}
                    placeholder="Shop ID (e.g., pulperia-conchita-489)"
                    className="rounded-lg bg-slate-900 border border-slate-600 px-3 py-2 text-xs font-mono"
                  />
                  <input
                    type="password"
                    inputMode="numeric"
                    value={joinShopPin}
                    onChange={(e) => setJoinShopPin(e.target.value)}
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
          )}
        </main>
      )}
    </div>
  );
}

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

export default function App() {
  const isAdminRoute =
    typeof window !== "undefined" &&
    window.location.pathname.startsWith("/admin");

  return isAdminRoute ? <Admin /> : <PosApp />;
}
