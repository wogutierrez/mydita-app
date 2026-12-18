import { useState, useEffect } from "react";
import "./App.css";
// Connect our local IndexedDB filing cabinet so App.jsx can read and save data later
import { db } from "./db";
import { seedDatabase } from "./seed";

function App() {
  // Run once when the app opens so Dexie creates/opens MyditaPOSDB in IndexedDB
  useEffect(() => {
    async function initLocalDb() {
      try {
        await db.open();
        await seedDatabase();

        const shopsFromDb = await db.shops.toArray();
        if (shopsFromDb.length > 0) {
          setActiveShop(shopsFromDb[0]);
        }

        const savedSales = await db.sales.toArray();
        setTransactions(savedSales);
        const productsFromDb = await db.products.toArray();
        setDbProducts(productsFromDb);

        console.log("IndexedDB ready and seeded");
      } catch (err) {
        console.error("IndexedDB init/seed error:", err);
      }
    }
    initLocalDb();
  }, []);

  // MAINTENANCE ESCAPE: Clears recorded sales from IndexedDB after confirmation
  const handleClearSales = async () => {
    const confirmed = window.confirm(
      "Clear all recorded sales from this device? Shop and product data will stay intact.",
    );
    if (!confirmed) return;

    await db.sales.clear();
    setTransactions([]);
    console.log("Cleared all records from db.sales");
  };

  // MAINTENANCE ESCAPE: Deletes the local database and re-seeds initial shop and product data
  const handleResetAllData = async () => {
    const confirmed = window.confirm(
      "Reset ALL local data (shops, products, and sales) and restore sample data?",
    );
    if (!confirmed) return;

    await db.delete();
    await db.open();
    await seedDatabase();

    const shopsFromDb = await db.shops.toArray();
    setActiveShop(shopsFromDb[0] ?? null);

    const productsFromDb = await db.products.toArray();
    setDbProducts(productsFromDb);

    setTransactions([]);
    setCart([]);
    setLastItemAdded(null);
    console.log("Reset database and re-seeded initial data");
  };

  const [count, setCount] = useState(0);
  // Our notepad that remembers if we see "CATEGORIES" or "PRODUCTS"
  const [currentView, setCurrentView] = useState("CATEGORIES");
  // Our notepad that remembers which category row was clicked
  const [selectedCategory, setSelectedCategory] = useState(null);
  // Our notepad basket that tracks our items array: starting perfectly empty []
  const [cart, setCart] = useState([]);
  // THE STICKY NOTE: Remembers the single last product clicked to show the clerk
  const [lastItemAdded, setLastItemAdded] = useState(null);
  // OUR ON/OFF SWITCH: Remembers whether the cart review drawer is open (true) or closed (false)
  const [isCartOpen, setIsCartOpen] = useState(false);
  // RECEIPT SPINDLE: Remembers completed sales during this session
  const [transactions, setTransactions] = useState([]);
  //ACTIVE SHOP FOLDER: Holds the current shop record read from idexedDB
  const [activeShop, setActiveShop] = useState(null);
  // PRODUCTS SHELF: Holds live products read from the "products" drawer in IndexedDB
  const [dbProducts, setDbProducts] = useState([]);
  // WORKSPACE MODE: Switches between the fast Clerk checkout grid and Owner Console
  const [mode, setMode] = useState("CLERK");

  // Filter products so we only show items belonging to the currently active shop
  const shopProducts = dbProducts.filter(
    (item) => item.shopId === (activeShop?.shopId ?? "shop_local_01"),
  );

  const addToCart = (product) => {
    // Check how many of this product are already sitting in the current basket
    const existingItem = cart.find((item) => item.id === product.id);
    const qtyInCart = existingItem ? existingItem.quantity : 0;

    // Default to 0 if stock is missing, so we never accidentally sell phantom inventory
    const availableStock =
      typeof product.stock === "number" ? product.stock : 0;

    // Block adding if out of stock or if the basket already holds every unit on the shelf
    if (availableStock <= 0 || qtyInCart >= availableStock) {
      alert(
        availableStock <= 0
          ? `${product.name} is out of stock (0 left).`
          : `Only ${availableStock} ${product.name} in stock—cannot add more.`,
      );
      return;
    }

    // Action 1: Write down the clicked product on our temporary sticky note memory
    setLastItemAdded(product);

    setCart((currentCart) => {
      if (existingItem) {
        // If it exists, loop through the list and add +1 to the quantity tag of ONLY that item
        return currentCart.map((item) =>
          item.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item,
        );
      } else {
        // If it's brand new, keep all existing items and add the new product with a starting quantity of 1
        return [...currentCart, { ...product, quantity: 1 }];
      }
    });
  };

  const cartTotal = cart.reduce(
    (total, item) => total + item.price * item.quantity,
    0,
  );

  // THE SMART SUBTRACTOR: Reduces item count by 1, or removes it completely if quantity hits 0
  const removeFromCart = (productId) => {
    setCart((currentCart) => {
      return (
        currentCart
          .map((item) => {
            if (item.id === productId) {
              // Subtract 1 from current quantity
              return { ...item, quantity: item.quantity - 1 };
            }
            return item;
          })
          // Keep only items whose quantity is greater than 0
          .filter((item) => item.quantity > 0)
      );
    });
  };

  return (
    <div className="h-screen w-screen overflow-hidden bg-slate-900 text-slate-100 flex flex-col">
      {/* 1. HEADER CONTROL LAYER: Fixed tight height */}
      <header className="h-12 bg-slate-800 border-b border-slate-700 flex items-center justify-between px-4 shrink-0">
        <h1 className="font-bold text-base tracking-wide">Mydita POS</h1>
        <span className="text-[11px] text-slate-300 truncate max-w-[140px]">
          {activeShop?.name ?? "Loading..."}
        </span>
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
          <span className="text-[10px] text-slate-400 font-medium">
            Local Mode
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setMode((prev) => (prev === "CLERK" ? "OWNER" : "CLERK"))
            }
            className={`text-[10px] font-bold px-2.5 py-0.5 rounded transition-colors ${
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
            className="text-[10px] px-2 py-0.5 rounded bg-slate-700 hover:bg-rose-700 text-slate-200 transition-colors"
          >
            Clear Sales
          </button>

          <button
            type="button"
            onClick={handleResetAllData}
            className="text-[10px] px-2 py-0.5 rounded bg-slate-700 hover:bg-amber-700 text-slate-200 transition-colors"
          >
            Reset Data
          </button>

          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
          <span className="text-[10px] text-slate-400 font-medium">
            Local Mode
          </span>
        </div>
      </header>

      {/* 2. THE MAIN WORKSPACE */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* TOP PANEL: Compressed Live Tape Monitor (~10% Height to maximize button sizes below) */}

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
            {/* This pulls from our running calculation above */}
            <span className="text-2xl font-black text-emerald-400 leading-tight">
              ${cartTotal.toFixed(2)}
            </span>
          </div>
        </section>

        {/* BOTTOM PANEL: Rebalanced, uniform touch environment */}
        <section className="flex-1 bg-slate-900 flex flex-col justify-between p-3 overflow-hidden">
          <p className="text-xs font-bold text-slate-400 mb-1.5 uppercase tracking-wider shrink-0">
            {currentView === "CATEGORIES"
              ? "Select Category"
              : `Category: ${selectedCategory}`}
          </p>

          {/* GRID LAYER: Shifted to take exactly 65% of the remaining layout space */}
          <div className="h-[65%] grid grid-cols-3 grid-rows-3 gap-2 mb-2 overflow-hidden">
            {/* {CATEGORIES.slice(0, 9).map((category) => ( */}

            {(currentView === "CATEGORIES"
              ? CATEGORIES
              : shopProducts.filter(
                  (product) => product.category === selectedCategory,
                )
            )
              .slice(0, 9)
              .map((item) => {
                // Count how many of this item are already sitting in the cart right now
                const qtyInCart =
                  cart.find((cartItem) => cartItem.id === item.id)?.quantity ??
                  0;

                // Show remaining available stock (shelf stock minus what is already in the cart)
                const remainingStock =
                  typeof item.stock === "number" ? item.stock - qtyInCart : 0;

                // True when viewing products and 0 units remain to be added
                const isOutOfStock =
                  currentView === "PRODUCTS" && remainingStock <= 0;

                return (
                  <button
                    key={item.id}
                    disabled={isOutOfStock}
                    onClick={() => {
                      if (currentView === "CATEGORIES") {
                        // 1. Save the clicked category name
                        setSelectedCategory(item.name);
                        // 2. Switch the grid view to show products in that category
                        setCurrentView("PRODUCTS");
                      } else {
                        // If we are in PRODUCTS view, add the clicked product to the basket
                        addToCart(item);
                      }
                    }}
                    className={`${
                      isOutOfStock
                        ? "bg-slate-800 text-slate-500 opacity-60 cursor-not-allowed"
                        : item.color
                    } w-full h-full rounded-2xl p-3 flex flex-col justify-between items-start font-black text-sm sm:text-base shadow-lg active:scale-95 transition-transform`}
                  >
                    {/* TOP BADGE: Live stock counter when viewing products */}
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

                    {/* BOTTOM LABEL: Category or Product Name and Price */}
                    <span className="leading-tight break-words text-left">
                      {item.name}

                      {currentView === "PRODUCTS" &&
                        item.price !== undefined && (
                          <span className="block text-[11px] font-normal opacity-85 mt-0.5">
                            ${item.price.toFixed(2)}
                          </span>
                        )}
                    </span>
                  </button>
                );
              })}
          </div>

          {/* PAGINATION ROW: Expanded into a thick, chunky row (~13% height) to match grid rows */}
          <div className="h-[13%] bg-slate-800 rounded-2xl flex items-center justify-between p-2 mb-2 border border-slate-700 shrink-0">
            <button className="h-full w-24 font-black text-slate-200 bg-slate-700 rounded-xl flex items-center justify-center active:bg-slate-600 active:scale-95 transition-transform shadow-md">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={3}
                stroke="currentColor"
                className="w-7 h-7"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18"
                />
              </svg>
            </button>
            <span className="text-sm font-black text-slate-300 tracking-wider uppercase">
              Page 1 of 2
            </span>
            <button className="h-full w-24 font-black text-slate-200 bg-slate-700 rounded-xl flex items-center justify-center active:bg-slate-600 active:scale-95 transition-transform shadow-md">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={3}
                stroke="currentColor"
                className="w-7 h-7"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3"
                />
              </svg>
            </button>
          </div>

          {/* PERSISTENT NAVIGATION BAR: Upgraded to a massive panel (~18% height) making the bottom keys as tall as the grid buttons */}
          <div className="h-[18%] grid grid-cols-3 gap-2 shrink-0">
            {/* Review & Pay Button (Shopping Cart + Checkmark) */}

            <button
              onClick={() => setIsCartOpen(true)}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-2xl flex flex-col items-center justify-center gap-1 shadow-xl active:scale-95 transition-transform"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2.5}
                stroke="currentColor"
                className="w-7 h-7"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25L5.106 5.272M6 20.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm12.75 0a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z"
                />
              </svg>
              <span className="text-[10px] uppercase tracking-wider">Pay</span>
            </button>

            {/* Home Menu Button (House Outline) */}
            <button className="bg-slate-700 hover:bg-slate-600 text-slate-100 font-black rounded-2xl flex flex-col items-center justify-center gap-1 shadow-xl active:scale-95 transition-transform">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2.5}
                stroke="currentColor"
                className="w-7 h-7"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="m2.25 12 8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25"
                />
              </svg>
              <span className="text-[10px] uppercase tracking-wider">Home</span>
            </button>

            {/* Back Button (Undo / Return Arrow) */}
            <button
              onClick={() => {
                if (currentView === "PRODUCTS") {
                  setCurrentView("CATEGORIES");
                  setSelectedCategory(null);
                }
              }}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-black rounded-2xl flex flex-col items-center justify-center gap-1 border border-slate-700 shadow-xl active:scale-95 transition-transform"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2.5}
                stroke="currentColor"
                className="w-7 h-7"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M9 15 3 9m0 0 6-6M3 9h12a6 6 0 0 1 0 12h-3"
                />
              </svg>
              <span className="text-[10px] uppercase tracking-wider">Back</span>
            </button>
          </div>
        </section>
      </main>

      {/* BASKET REVIEW OVERLAY: Takes over the full screen when open */}
      {isCartOpen && (
        <div className="absolute inset-0 bg-slate-900/95 backdrop-blur-md z-50 flex flex-col p-4 overflow-hidden">
          {/* OVERLAY HEADER */}
          <div className="flex items-center justify-between pb-3 border-b border-slate-700 shrink-0">
            <h2 className="text-lg font-black tracking-wide text-slate-100">
              Review Order ({cart.reduce((sum, item) => sum + item.quantity, 0)}{" "}
              items)
            </h2>
            <button
              onClick={() => setIsCartOpen(false)}
              className="px-3 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-xl font-bold text-xs text-slate-300 active:scale-95 transition-transform"
            >
              ✕ Close
            </button>
          </div>

          {/* ITEMIZED BASKET LIST */}
          <div className="flex-1 overflow-y-auto py-3 space-y-2">
            {cart.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-slate-500 italic">
                Basket is empty. Select items from the main screen!
              </div>
            ) : (
              cart.map((item) => (
                <div
                  key={item.id}
                  className="bg-slate-800 p-3 rounded-2xl flex items-center justify-between border border-slate-700 shadow-md"
                >
                  {/* LEFT SIDE: Product Name, Price, and Quantity breakdown */}
                  <div className="flex flex-col pr-2">
                    <span className="font-bold text-sm text-slate-100">
                      {item.name}
                    </span>
                    <span className="text-xs text-slate-400">
                      ${item.price.toFixed(2)} × {item.quantity} ={" "}
                      <strong className="text-emerald-400">
                        ${(item.price * item.quantity).toFixed(2)}
                      </strong>
                    </span>
                  </div>

                  {/* RIGHT SIDE: Unified Plus/Minus Control Block */}
                  <div className="flex items-center bg-slate-900/60 p-1 rounded-xl border border-slate-700 shrink-0">
                    {/* SUBTRACT 1 BUTTON */}
                    <button
                      onClick={() => removeFromCart(item.id)}
                      className="h-10 w-11 bg-rose-600/20 text-rose-400 font-black rounded-lg text-lg flex items-center justify-center active:bg-rose-600 active:text-white active:scale-95 transition-transform"
                    >
                      −
                    </button>

                    {/* QUANTITY DISPLAY PILL */}
                    <span className="w-9 text-center font-black text-sm text-slate-200">
                      {item.quantity}
                    </span>

                    {/* ADD 1 BUTTON */}
                    <button
                      disabled={
                        item.quantity >=
                        (typeof item.stock === "number" ? item.stock : 0)
                      }
                      onClick={() => addToCart(item)}
                      className="h-10 w-11 bg-emerald-600/20 text-emerald-400 font-black rounded-lg text-lg flex items-center justify-center active:bg-emerald-600 active:text-white active:scale-95 transition-transform"
                    >
                      +
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* OVERLAY FOOTER & CONFIRM ACTION */}
          <div className="pt-3 border-t border-slate-700 flex flex-col gap-2 shrink-0">
            <div className="flex justify-between items-center px-1">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Total Due:
              </span>
              <span className="text-3xl font-black text-emerald-400">
                ${cartTotal.toFixed(2)}
              </span>
            </div>

            <button
              disabled={cart.length === 0}
              onClick={async () => {
                // Lock in each item's buyPrice and sellPrice at checkout time
                // so future price edits in Owner Mode never change past sales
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
                  shopId: activeShop?.shopId ?? "shop_local_01",
                  transactionId: `TXN-${Date.now()}`,
                  items: receiptItems,
                  total: receiptTotal,
                  totalAmount: receiptTotal,
                  timestamp: new Date().toISOString(),
                };

                // Save the receipt permanently into the "sales" drawer in IndexedDB
                // Save the receipt AND subtract sold stock in one atomic Dexie transaction
                await db.transaction("rw", db.sales, db.products, async () => {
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
                });

                // Reload products from IndexedDB so React updates the grid badges right away
                const updatedProducts = await db.products.toArray();
                setDbProducts(updatedProducts);

                // Add the new receipt to the session receipt spindle and log it
                setTransactions((prevReceipts) => [...prevReceipts, receipt]);
                console.log("Saved Receipt to IndexedDB:", receipt);

                alert(
                  `Transaction ${receipt.transactionId} Confirmed! Total: $${cartTotal.toFixed(2)}`,
                );

                setCart([]);
                setLastItemAdded(null);
                setIsCartOpen(false);
              }}
              className="w-full py-4 bg-emerald-600 disabled:bg-slate-800 disabled:text-slate-600 hover:bg-emerald-500 text-white font-black text-base uppercase tracking-wider rounded-2xl shadow-2xl active:scale-95 transition-transform"
            >
              Confirm Transaction
            </button>
          </div>
        </div>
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

export default App;
