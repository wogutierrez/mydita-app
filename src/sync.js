import {
  collection,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
  writeBatch,
} from "firebase/firestore";
import { db } from "./db";
import { remoteDb } from "./firebase"; // adjust if your firebase export is named differently
import { getDeviceId, getDeviceLabel } from "./deviceMeta";

const SYNC_TARGETS = [
  { name: "products", table: db.products, keyField: "id" },
  { name: "sales", table: db.sales, keyField: "transactionId" },
  { name: "purchases", table: db.purchases, keyField: "purchaseId" },
  { name: "expenses", table: db.expenses, keyField: "expenseId" },
  { name: "cashLogs", table: db.cashLogs, keyField: "cashLogId" },
];

function toComparableTime(value) {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function normalizeRemoteDoc(raw, keyField, docId) {
  const data = { ...raw };
  if (!data[keyField]) data[keyField] = docId;
  if (data.serverSyncedAt && typeof data.serverSyncedAt.toDate === "function") {
    data.serverSyncedAt = data.serverSyncedAt.toDate().toISOString();
  }
  return data;
}

async function syncCollectionTwoWay(shopId, target, mode) {
  const { name, table, keyField } = target;
  if (!table) return { pushed: 0, pulled: 0, skipped: 0 };

  const localRows = await table.where("shopId").equals(shopId).toArray();
  const localById = new Map();
  for (const row of localRows) {
    const id = row[keyField];
    if (id) localById.set(id, row);
  }

  const colRef = collection(remoteDb, "shops", shopId, name);
  const remoteSnap = await getDocs(colRef);
  const remoteById = new Map();
  for (const snapDoc of remoteSnap.docs) {
    remoteById.set(
      snapDoc.id,
      normalizeRemoteDoc(snapDoc.data(), keyField, snapDoc.id),
    );
  }

  let pushed = 0;
  let pulled = 0;
  let skipped = 0;

  // 1. Push newer or remote-missing local records
  for (const [id, localRow] of localById.entries()) {
    const remoteRow = remoteById.get(id);
    const localTime = toComparableTime(localRow.updatedAt);
    const remoteTime = remoteRow ? toComparableTime(remoteRow.updatedAt) : -1;

    const shouldPush =
      !remoteRow ||
      localTime > remoteTime ||
      (localTime === remoteTime &&
        localRow.updatedByDeviceId &&
        localRow.updatedByDeviceId !== remoteRow.updatedByDeviceId &&
        localRow.updatedByDeviceId === getDeviceId());

    if (shouldPush) {
      const payload = {
        ...localRow,
        shopId,
        updatedAt: localRow.updatedAt || new Date().toISOString(),
        updatedByDeviceId: localRow.updatedByDeviceId || getDeviceId(),
        updatedByDeviceLabel: localRow.updatedByDeviceLabel || getDeviceLabel(),
        updatedByMode: localRow.updatedByMode || mode,
        serverSyncedAt: serverTimestamp(),
      };
      await setDoc(doc(remoteDb, "shops", shopId, name, id), payload, {
        merge: true,
      });
      pushed += 1;
    } else {
      skipped += 1;
    }
  }

  // 2. Pull newer or locally-missing remote records (never prunes missing local docs)
  const rowsToPutLocally = [];
  for (const [id, remoteRow] of remoteById.entries()) {
    const localRow = localById.get(id);
    const remoteTime = toComparableTime(remoteRow.updatedAt);
    const localTime = localRow ? toComparableTime(localRow.updatedAt) : -1;

    if (!localRow || remoteTime > localTime) {
      rowsToPutLocally.push({
        ...remoteRow,
        shopId,
      });
      pulled += 1;
    }
  }

  if (rowsToPutLocally.length > 0) {
    await table.bulkPut(rowsToPutLocally);
  }

  return { pushed, pulled, skipped };
}

export async function syncShopData(shopId, mode = "CLERK") {
  if (!shopId) throw new Error("Missing shopId for sync.");

  const normalizedMode = mode === "OWNER" ? "OWNER" : "CLERK";
  const summary = {
    shopId,
    mode: normalizedMode,
    syncedAt: new Date().toISOString(),
    deviceId: getDeviceId(),
    deviceLabel: getDeviceLabel(),
    pushed: 0,
    pulled: 0,
    byCollection: {},
  };

  for (const target of SYNC_TARGETS) {
    const result = await syncCollectionTwoWay(shopId, target, normalizedMode);
    summary.byCollection[target.name] = result;
    summary.pushed += result.pushed;
    summary.pulled += result.pulled;
  }

  // Record a lightweight sync-run audit entry for troubleshooting
  await logAuditEvent(shopId, {
    action: "SYNC_RUN",
    mode: normalizedMode,
    details: {
      pushed: summary.pushed,
      pulled: summary.pulled,
    },
  });

  return summary;
}

export async function logAuditEvent(
  shopId,
  { action, mode = "CLERK", details = {} },
) {
  if (!shopId || !action) return null;

  const now = new Date().toISOString();
  const auditId = `AUD-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const entry = {
    auditId,
    shopId,
    action,
    mode,
    deviceId: getDeviceId(),
    deviceLabel: getDeviceLabel(),
    createdAt: now,
    updatedAt: now,
    details,
  };

  if (db.auditLogs) {
    await db.auditLogs.put(entry);
  }

  try {
    await setDoc(doc(remoteDb, "shops", shopId, "auditLogs", auditId), {
      ...entry,
      serverSyncedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn("Audit log remote write deferred:", err);
  }

  return entry;
}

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
    "auditLogs",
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

export async function clearRemoteShopTestData(
  shopId,
  { includeProducts = false, includeAuditLogs = false } = {},
) {
  if (!shopId) throw new Error("Missing shopId to clear.");

  const collectionsToClear = ["sales", "purchases", "expenses", "cashLogs"];
  if (includeProducts) collectionsToClear.push("products");
  if (includeAuditLogs) collectionsToClear.push("auditLogs");

  let deletedCount = 0;

  for (const subcollectionName of collectionsToClear) {
    const snap = await getDocs(
      collection(remoteDb, "shops", shopId, subcollectionName),
    );
    if (snap.empty) continue;

    const docs = snap.docs;
    for (let i = 0; i < docs.length; i += 400) {
      const batch = writeBatch(remoteDb);
      const chunk = docs.slice(i, i + 400);
      for (const d of chunk) {
        batch.delete(d.ref);
        deletedCount += 1;
      }
      await batch.commit();
    }
  }

  return deletedCount;
}

export function formatSyncTimestamp(isoString) {
  if (!isoString) return "Never";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString();
}
