// Import Dexie so we can use browser IndexedDB like a clean filing cabinet
import Dexie from "dexie";

// Create (or open) the local database named "MyditaPOSDB"
export const db = new Dexie("MyditaPOSDB");

// Version 1 of our filing cabinet: defines the drawers ("tables") and indexed fields
// ++id = auto-incrementing number; other names = fast search/filter labels
db.version(1).stores({
  shops: "++id, shopId, name",
  products: "++id, shopId, category, name",
  sales: "++id, shopId, transactionId, timestamp"
});