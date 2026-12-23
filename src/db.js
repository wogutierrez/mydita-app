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
