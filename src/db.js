import Dexie from "dexie";

export const db = new Dexie("MyditaPOS");

db.version(1).stores({
  products: "id, shopId, name, category",
  sales: "transactionId, shopId, date, paymentMethod",
  expenses: "expenseId, shopId, date",
});

db.version(2).stores({
  products: "id, shopId, name, category",
  sales: "transactionId, shopId, date, paymentMethod",
  purchases: "purchaseId, shopId, date, productId",
  expenses: "expenseId, shopId, date",
});

db.version(3).stores({
  products: "id, shopId, name, category",
  sales: "transactionId, shopId, date, paymentMethod",
  purchases: "purchaseId, shopId, date, productId",
  expenses: "expenseId, shopId, date",
  cashLogs: "cashLogId, shopId, dateKey",
});

db.version(4).stores({
  products: "id, shopId, name, category, isDeleted",
  sales: "transactionId, shopId, date, paymentMethod",
  purchases: "purchaseId, shopId, date, productId",
  expenses: "expenseId, shopId, date",
  cashLogs: "cashLogId, shopId, dateKey",
  auditLogs: "auditId, shopId, createdAt, action, deviceId",
});

db.version(5).stores({
  shops: "shopId, name",
  products: "id, shopId, name, category, isDeleted, updatedAt",
  sales: "transactionId, shopId, date, paymentMethod, isDeleted, updatedAt",
  purchases: "purchaseId, shopId, date, productId, isDeleted, updatedAt",
  expenses: "expenseId, shopId, date, isDeleted, updatedAt",
  cashLogs: "cashLogId, shopId, dateKey, isDeleted, updatedAt",
  auditLogs: "auditId, shopId, createdAt, action, deviceId",
});
