// Import our Dexie database instance so we can stock its drawers
import { db } from "./db";

// Stock initial shop info and sample items ONLY when the tables are empty
export async function seedDatabase() {
  // Default shop ID used for multi-shop isolation
  const defaultShopId = "shop_local_01";

  // 1. Check if we already have at least one shop saved
  const shopCount = await db.shops.count();
  if (shopCount === 0) {
    // .add() puts a brand-new record into the "shops" drawer
    await db.shops.add({
      shopId: defaultShopId,
      name: "Mydita Tuck Shop",
      currency: "$",
      createdAt: new Date().toISOString(),
    });
  }

  // 2. Check if the "products" drawer is still empty so we don't add duplicates on refresh
  const productCount = await db.products.count();
  if (productCount === 0) {
    // .bulkAdd() inserts a list of several items in one fast batch
    // buyPrice = cost paid to supplier; sellPrice = retail price charged to customer
    await db.products.bulkAdd([
      {
        productId: "prod_01",
        shopId: defaultShopId,
        name: "Water Bottle",
        buyPrice: 0.5,
        sellPrice: 1.0,
        price: 1.0,
        category: "Drinks",
        color: "bg-blue-600",
        stock: 25,
      },
      {
        productId: "prod_02",
        shopId: defaultShopId,
        name: "Coca-Cola",
        buyPrice: 0.9,
        sellPrice: 1.5,
        price: 1.5,
        category: "Drinks",
        color: "bg-red-600",
        stock: 20,
      },
      {
        productId: "prod_03",
        shopId: defaultShopId,
        name: "Tennis Biscuits",
        buyPrice: 0.8,
        sellPrice: 1.25,
        price: 1.25,
        category: "Snacks & Sweets",
        color: "bg-amber-600",
        stock: 18,
      },
      {
        productId: "prod_04",
        shopId: defaultShopId,
        name: "Chocolate Bar",
        buyPrice: 1.5,
        sellPrice: 2.5,
        price: 2.5,
        category: "Snacks & Sweets",
        color: "bg-yellow-600 text-slate-900",
        stock: 15,
      },
    ]);
  }
}
