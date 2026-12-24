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

// Quick diagnostic helper to verify local Dexie vs Firestore counts for a shop
export async function auditShopSync(shopId) {
  if (!shopId) throw new Error("Missing shopId for audit.");

  const [
    localProducts,
    localSales,
    localPurchases,
    localExpenses,
    localCashLogs,
  ] = await Promise.all([
    db.products.where("shopId").equals(shopId).toArray(),
    db.sales.where("shopId").equals(shopId).toArray(),
    db.purchases ? db.purchases.where("shopId").equals(shopId).toArray() : [],
    db.expenses ? db.expenses.where("shopId").equals(shopId).toArray() : [],
    db.cashLogs ? db.cashLogs.where("shopId").equals(shopId).toArray() : [],
  ]);

  const subcollections = [
    "products",
    "sales",
    "purchases",
    "expenses",
    "cashLogs",
  ];
  const remoteCounts = {};

  for (const name of subcollections) {
    const snap = await getDocs(collection(remoteDb, "shops", shopId, name));
    remoteCounts[name] = snap.size;
  }

  return {
    shopId,
    local: {
      products: localProducts.length,
      sales: localSales.length,
      purchases: localPurchases.length,
      expenses: localExpenses.length,
      cashLogs: localCashLogs.length,
    },
    remote: remoteCounts,
  };
}
