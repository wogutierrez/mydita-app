import { useEffect, useState } from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { auth } from "./firebase";
import {
  buildShopId,
  clearRemoteShopTestData,
  createRemoteShop,
  formatSyncTimestamp,
  listAllShops,
  setShopActiveStatus,
  updateShopPin,
} from "./sync";

function generateShopCode() {
  return String(Math.floor(100 + Math.random() * 900));
}

export default function Admin() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);

  // Login state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");

  // Dashboard state
  const [shops, setShops] = useState([]);
  const [loadingShops, setLoadingShops] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");

  // Create shop form
  const [shopName, setShopName] = useState("");
  const [shopCode, setShopCode] = useState(() => generateShopCode());
  const [ownerPin, setOwnerPin] = useState("");

  // PIN reset inline input map: { [shopId]: newPin }
  const [pinDrafts, setPinDrafts] = useState({});

  // Track which shop is currently clearing cloud data
  const [clearingShopId, setClearingShopId] = useState("");

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const refreshShops = async () => {
    setLoadingShops(true);
    try {
      const list = await listAllShops();
      setShops(list);
    } catch (err) {
      console.error("Load shops error:", err);
      setStatusMsg(err.message || "Could not load shops.");
    } finally {
      setLoadingShops(false);
    }
  };

  useEffect(() => {
    if (user) {
      refreshShops();
    }
  }, [user]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError("");
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      setPassword("");
    } catch (err) {
      console.error("Admin login error:", err);
      setAuthError("Invalid admin email or password.");
    }
  };

  const handleCreateShop = async (e) => {
    e.preventDefault();
    setStatusMsg("");
    try {
      const created = await createRemoteShop({
        shopName,
        code: shopCode,
        ownerPin,
      });
      setStatusMsg(
        `Created "${created.name}" — ID: ${created.shopId} | PIN: ${created.ownerPin}`,
      );
      setShopName("");
      setShopCode(generateShopCode());
      setOwnerPin("");
      await refreshShops();
    } catch (err) {
      setStatusMsg(err.message || "Could not create shop.");
    }
  };

  const handleResetPin = async (shopId) => {
    const nextPin = (pinDrafts[shopId] || "").trim();
    if (!nextPin) {
      setStatusMsg("Enter a new PIN before clicking Reset PIN.");
      return;
    }
    try {
      await updateShopPin(shopId, nextPin);
      setPinDrafts((prev) => ({ ...prev, [shopId]: "" }));
      setStatusMsg(`Updated PIN for ${shopId}.`);
      await refreshShops();
    } catch (err) {
      setStatusMsg(err.message || "Could not update PIN.");
    }
  };

  const handleToggleActive = async (shop) => {
    const nextActive = shop.isActive === false;
    try {
      await setShopActiveStatus(shop.shopId, nextActive);
      setStatusMsg(
        `${shop.shopId} is now ${nextActive ? "ACTIVE" : "SUSPENDED"}.`,
      );
      await refreshShops();
    } catch (err) {
      setStatusMsg(err.message || "Could not update shop status.");
    }
  };

  const handleClearShopData = async (shop) => {
    const typedId = window.prompt(
      `DANGER: This will permanently delete cloud sales, purchases, expenses, and cashLogs for "${shop.name || shop.shopId}".\n\nType the exact Shop ID (${shop.shopId}) to confirm:`,
    );
    if (typedId !== shop.shopId) {
      setStatusMsg("Clear cancelled — Shop ID did not match.");
      return;
    }

    const includeProducts = window.confirm(
      "Also delete the PRODUCTS catalog for this shop?\n\nOK = Delete products too (full reset)\nCancel = Keep products, only wipe history",
    );

    const includeAuditLogs = window.confirm(
      "Also delete AUDIT LOGS for this shop?\n\nOK = Delete audit logs too\nCancel = Keep audit logs",
    );

    setClearingShopId(shop.shopId);
    setStatusMsg("");
    try {
      const deleted = await clearRemoteShopTestData(shop.shopId, {
        includeProducts,
        includeAuditLogs,
      });
      setStatusMsg(
        `Cleared ${deleted} cloud record(s) from ${shop.shopId} (${
          includeProducts ? "products deleted" : "products kept"
        }, ${
          includeAuditLogs ? "audit logs deleted" : "audit logs kept"
        }). Remember to reset local data on shop devices so stale rows do not re-push.`,
      );
      await refreshShops();
    } catch (err) {
      console.error("Clear shop data error:", err);
      setStatusMsg(err.message || "Could not clear shop data.");
    } finally {
      setClearingShopId("");
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-900 text-slate-300 flex items-center justify-center text-sm">
        Loading admin console...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-900 text-slate-100 flex items-center justify-center p-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm rounded-2xl bg-slate-800 border border-slate-700 p-6 flex flex-col gap-3"
        >
          <div>
            <h1 className="text-lg font-black text-amber-400">
              Mydita POS Admin
            </h1>
            <p className="text-xs text-slate-400">
              Escatega administrator sign-in
            </p>
          </div>

          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Admin email"
            required
            className="rounded-xl bg-slate-900 border border-slate-600 px-3 py-2 text-sm"
          />
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            required
            className="rounded-xl bg-slate-900 border border-slate-600 px-3 py-2 text-sm"
          />

          {authError && <p className="text-xs text-rose-400">{authError}</p>}

          <button
            type="submit"
            className="py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
          >
            Sign In
          </button>

          <a
            href="/"
            className="text-center text-xs text-slate-400 hover:text-slate-200 mt-1"
          >
            ← Back to Mydita POS
          </a>
        </form>
      </div>
    );
  }

  const previewId = shopName.trim() ? buildShopId(shopName, shopCode) : "";

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 p-4 sm:p-6">
      <div className="max-w-4xl mx-auto flex flex-col gap-4">
        <header className="rounded-2xl bg-slate-800 border border-slate-700 p-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-base sm:text-lg font-black text-amber-400">
              Mydita POS — Admin Control Panel
            </h1>
            <p className="text-xs text-slate-400">
              Signed in as {user.email} • {shops.length} total shops
            </p>
          </div>
          <div className="flex gap-2">
            <a
              href="/"
              className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-xs font-semibold"
            >
              Open POS
            </a>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-xs font-bold text-white"
            >
              Sign Out
            </button>
          </div>
        </header>

        {statusMsg && (
          <div className="rounded-xl bg-slate-800 border border-emerald-700/60 px-4 py-2.5 text-xs text-emerald-300">
            {statusMsg}
          </div>
        )}

        {/* Create New Shop */}
        <section className="rounded-2xl bg-slate-800 border border-slate-700 p-4 flex flex-col gap-3">
          <h2 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
            Provision New Client Shop
          </h2>
          <form
            onSubmit={handleCreateShop}
            className="grid grid-cols-1 sm:grid-cols-4 gap-2"
          >
            <input
              type="text"
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              placeholder="Shop name (e.g., Pulperia Conchita)"
              className="sm:col-span-2 rounded-lg bg-slate-900 border border-slate-600 px-3 py-2 text-xs"
            />
            <input
              type="text"
              inputMode="numeric"
              value={shopCode}
              onChange={(e) =>
                setShopCode(e.target.value.replace(/\D/g, "").slice(0, 4))
              }
              placeholder="Code (489)"
              className="rounded-lg bg-slate-900 border border-slate-600 px-3 py-2 text-xs font-mono"
            />
            <input
              type="text"
              inputMode="numeric"
              value={ownerPin}
              onChange={(e) => setOwnerPin(e.target.value)}
              placeholder="Initial Owner PIN"
              className="rounded-lg bg-slate-900 border border-slate-600 px-3 py-2 text-xs"
            />
            <div className="sm:col-span-3 flex items-center text-[11px] text-slate-400">
              {previewId ? (
                <span>
                  Shop ID:{" "}
                  <strong className="font-mono text-slate-200">
                    {previewId}
                  </strong>
                </span>
              ) : (
                <span>Enter a shop name to preview the generated ID.</span>
              )}
            </div>
            <button
              type="submit"
              className="py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white"
            >
              Create Shop
            </button>
          </form>
        </section>

        {/* Shops Table */}
        <section className="rounded-2xl bg-slate-800 border border-slate-700 p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold text-sky-400 uppercase tracking-wider">
              All Registered Shops
            </h2>
            <button
              type="button"
              onClick={refreshShops}
              disabled={loadingShops}
              className="px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-[11px] font-semibold"
            >
              {loadingShops ? "Refreshing..." : "Refresh"}
            </button>
          </div>

          {shops.length === 0 ? (
            <p className="text-xs text-slate-400">No shops registered yet.</p>
          ) : (
            <div className="space-y-2">
              {shops.map((shop) => {
                const isActive = shop.isActive !== false;
                const isClearing = clearingShopId === shop.shopId;
                return (
                  <div
                    key={shop.shopId}
                    className="rounded-xl bg-slate-900/80 border border-slate-700 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-100">
                          {shop.name || shop.shopId}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            isActive
                              ? "bg-emerald-950 text-emerald-300"
                              : "bg-rose-950 text-rose-300"
                          }`}
                        >
                          {isActive ? "Active" : "Suspended"}
                        </span>
                      </div>
                      <p className="text-slate-400 mt-0.5 font-mono text-[11px]">
                        ID: {shop.shopId} • PIN: {shop.ownerPin || "—"}
                      </p>
                      <p className="text-slate-500 text-[11px]">
                        Last sync:{" "}
                        {shop.lastUpdated
                          ? formatSyncTimestamp(shop.lastUpdated)
                          : "Never"}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={pinDrafts[shop.shopId] || ""}
                        onChange={(e) =>
                          setPinDrafts((prev) => ({
                            ...prev,
                            [shop.shopId]: e.target.value,
                          }))
                        }
                        placeholder="New PIN"
                        className="w-24 rounded-lg bg-slate-800 border border-slate-600 px-2 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleResetPin(shop.shopId)}
                        className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold"
                      >
                        Reset PIN
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(shop)}
                        className={`px-2.5 py-1.5 rounded-lg font-bold ${
                          isActive
                            ? "bg-rose-700 hover:bg-rose-600 text-white"
                            : "bg-emerald-600 hover:bg-emerald-500 text-white"
                        }`}
                      >
                        {isActive ? "Suspend" : "Activate"}
                      </button>
                      <button
                        type="button"
                        disabled={isClearing}
                        onClick={() => handleClearShopData(shop)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-900 border border-rose-700/70 text-rose-300 font-bold disabled:opacity-50"
                      >
                        {isClearing ? "Clearing..." : "Clear Data"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
