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

export async function seedDatabase(shopId = "shop_local_01") {
  const existingCount = await db.products
    .where("shopId")
    .equals(shopId)
    .count();
  if (existingCount > 0) return;

  const now = new Date().toISOString();
  const sampleProducts = [
    {
      id: "prod_water",
      shopId,
      name: "Water Bottle",
      category: "Drinks",
      buyPrice: 0.35,
      sellPrice: 0.75,
      stock: 24,
      isDeleted: false,
      updatedAt: now,
      updatedByDeviceId: "seed",
      updatedByDeviceLabel: "Initial Seed",
      updatedByMode: "CLERK",
    },
    {
      id: "prod_coke",
      shopId,
      name: "Coca-Cola",
      category: "Drinks",
      buyPrice: 0.5,
      sellPrice: 1.0,
      stock: 24,
      isDeleted: false,
      updatedAt: now,
      updatedByDeviceId: "seed",
      updatedByDeviceLabel: "Initial Seed",
      updatedByMode: "CLERK",
    },
    {
      id: "prod_tennis",
      shopId,
      name: "Tennis Biscuits",
      category: "Snacks",
      buyPrice: 0.4,
      sellPrice: 0.8,
      stock: 15,
      isDeleted: false,
      updatedAt: now,
      updatedByDeviceId: "seed",
      updatedByDeviceLabel: "Initial Seed",
      updatedByMode: "CLERK",
    },
    {
      id: "prod_choc",
      shopId,
      name: "Chocolate Bar",
      category: "Snacks",
      buyPrice: 0.6,
      sellPrice: 1.2,
      stock: 12,
      isDeleted: false,
      updatedAt: now,
      updatedByDeviceId: "seed",
      updatedByDeviceLabel: "Initial Seed",
      updatedByMode: "CLERK",
    },
  ];

  await db.products.bulkPut(sampleProducts);
}
