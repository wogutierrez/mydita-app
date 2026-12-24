import { db } from "./db";
import { withDeviceStamp } from "./deviceMeta";

export async function seedDatabase() {
  const defaultShopId = "shop_local_01";

  const shopCount = await db.shops.count();
  if (shopCount === 0) {
    await db.shops.add({
      shopId: defaultShopId,
      name: "Mydita Tuck Shop",
      currency: "$",
      createdAt: new Date().toISOString(),
    });
  }

  const productCount = await db.products.count();
  if (productCount === 0) {
    const base = [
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
    ];

    await db.products.bulkAdd(
      base.map((p) => withDeviceStamp({ ...p, isDeleted: false }, "OWNER")),
    );
  }
}
