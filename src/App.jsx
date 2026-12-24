import { useState, useMemo } from "react";
import "./App.css";
import { DEFAULT_OWNER_PIN, CATEGORIES, PAGE_SIZE } from "./config/constants";
import { getTodayDateKey } from "./utils/dates";
import { getDeviceLabel } from "./deviceMeta";
import { useShopData } from "./hooks/useShopData";
import { useFinancialSummary } from "./hooks/useFinancialSummary";
import { usePosActions } from "./hooks/usePosActions";
import Header from "./components/Header";
import MenuDrawer from "./components/MenuDrawer";
import ClerkPosView from "./components/clerk/ClerkPosView";
import ClerkIntakeModal from "./components/clerk/ClerkIntakeModal";
import CartModal from "./components/clerk/CartModal";
import OwnerPinGate from "./components/owner/OwnerPinGate";
import OwnerConsole from "./components/owner/OwnerConsole";
import Admin from "./Admin";

function PosApp() {
  const [count, setCount] = useState(0);
  const [currentView, setCurrentView] = useState("CATEGORIES");
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const [mode, setMode] = useState("CLERK");
  const [isOwnerUnlocked, setIsOwnerUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState("");
  const [menuPinInput, setMenuPinInput] = useState("");
  const [menuPinError, setMenuPinError] = useState("");
  const [ownerTab, setOwnerTab] = useState("BALANCE");
  const [balancePeriod, setBalancePeriod] = useState("DAILY");

  const todayKey = getTodayDateKey();
  const activeWriteMode = isOwnerUnlocked ? "OWNER" : "CLERK";

  const shopData = useShopData({
    todayKey,
    mode,
    isOwnerUnlocked,
    activeWriteMode,
    onAfterReset: () => {
      pos.resetCartState();
      setIsOwnerUnlocked(false);
      setIsMenuOpen(false);
      setMode("CLERK");
    },
  });

  const pos = usePosActions({
    currentShopId: shopData.currentShopId,
    todayKey,
    todayCashLog: shopData.todayCashLog,
    activeWriteMode,
    shopProducts: shopData.shopProducts,
    purchases: shopData.shopPurchases,
    setTransactions: shopData.setTransactions,
    setDbProducts: shopData.setDbProducts,
    setPurchases: shopData.setPurchases,
    setExpenses: shopData.setExpenses,
    setCashLogs: shopData.setCashLogs,
  });

  const financialSummary = useFinancialSummary({
    balancePeriod,
    shopSales: shopData.shopSales,
    shopPurchases: shopData.shopPurchases,
    shopExpenses: shopData.shopExpenses,
    todayCashLog: shopData.todayCashLog,
    todayKey,
  });

  const gridItems = useMemo(
    () =>
      currentView === "CATEGORIES"
        ? CATEGORIES
        : shopData.shopProducts.filter(
            (product) => product.category === selectedCategory,
          ),
    [currentView, shopData.shopProducts, selectedCategory],
  );
  const totalPages = Math.max(1, Math.ceil(gridItems.length / PAGE_SIZE));
  const safePage = Math.min(count, totalPages - 1);
  const visibleItems = useMemo(
    () =>
      gridItems.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE),
    [gridItems, safePage],
  );

  const verifyOwnerPin = (candidatePin) => {
    const expectedPin = shopData.activeShop?.ownerPin || DEFAULT_OWNER_PIN;
    return String(candidatePin || "").trim() === String(expectedPin);
  };

  const handleModeToggle = () => {
    setIsMenuOpen(false);
    pos.setIsClerkIntakeOpen(false);
    if (mode === "OWNER") {
      setMode("CLERK");
      return;
    }
    setPinInput("");
    setPinError("");
    setMode("OWNER");
  };

  const handleUnlockOwner = (e) => {
    e.preventDefault();
    if (verifyOwnerPin(pinInput)) {
      setIsOwnerUnlocked(true);
      setPinError("");
      setPinInput("");
    } else {
      setPinError("Incorrect PIN. Try again.");
    }
  };

  const handleUnlockFromMenu = (e) => {
    e.preventDefault();
    if (verifyOwnerPin(menuPinInput)) {
      setIsOwnerUnlocked(true);
      setMenuPinError("");
      setMenuPinInput("");
    } else {
      setMenuPinError("Incorrect PIN.");
    }
  };

  const handleLockOwner = () => {
    setIsOwnerUnlocked(false);
    setPinInput("");
    setPinError("");
    setMenuPinInput("");
    setMenuPinError("");
    setIsMenuOpen(false);
    setMode("CLERK");
  };

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-slate-900 text-slate-100 flex flex-col">
      <Header
        shopName={shopData.activeShop?.name}
        mode={mode}
        isSyncing={shopData.isSyncing}
        syncBadgeText={shopData.syncBadgeText}
        onModeToggle={handleModeToggle}
        onSyncNow={shopData.handleSyncNow}
        onToggleMenu={() => setIsMenuOpen((prev) => !prev)}
      />

      <MenuDrawer
        isOpen={isMenuOpen}
        shopName={shopData.activeShop?.name}
        currentShopId={shopData.currentShopId}
        deviceLabel={getDeviceLabel()}
        syncBadgeText={shopData.syncBadgeText}
        mode={mode}
        isOwnerUnlocked={isOwnerUnlocked}
        menuPinInput={menuPinInput}
        menuPinError={menuPinError}
        onClose={() => setIsMenuOpen(false)}
        onModeToggle={handleModeToggle}
        onLockOwner={handleLockOwner}
        onMenuPinChange={setMenuPinInput}
        onUnlockFromMenu={handleUnlockFromMenu}
        onClearSales={async () => {
          await shopData.handleClearSales();
          setIsMenuOpen(false);
        }}
        onResetAllData={shopData.handleResetAllData}
      />

      {mode === "CLERK" ? (
        <>
          <ClerkPosView
            currentView={currentView}
            selectedCategory={selectedCategory}
            cart={pos.cart}
            lastItemAdded={pos.lastItemAdded}
            cartTotal={pos.cartTotal}
            visibleItems={visibleItems}
            safePage={safePage}
            totalPages={totalPages}
            onSelectCategory={(categoryName) => {
              setSelectedCategory(categoryName);
              setCurrentView("PRODUCTS");
              setCount(0);
            }}
            onAddToCart={pos.addToCart}
            onPrevPage={() => setCount((c) => Math.max(0, c - 1))}
            onNextPage={() => setCount((c) => Math.min(totalPages - 1, c + 1))}
            onOpenCart={() => pos.setIsCartOpen(true)}
            onOpenIntake={() => {
              pos.setIntakeStatus("");
              pos.setCashLogStatus("");
              pos.setIsClerkIntakeOpen(true);
            }}
            onGoHome={() => {
              setCurrentView("CATEGORIES");
              setSelectedCategory(null);
              setCount(0);
            }}
            onGoBack={() => {
              if (currentView === "PRODUCTS") {
                setCurrentView("CATEGORIES");
                setSelectedCategory(null);
                setCount(0);
              }
            }}
          />

          <ClerkIntakeModal
            isOpen={pos.isClerkIntakeOpen}
            todayKey={todayKey}
            openingFloatInput={pos.openingFloatInput}
            cashLogStatus={pos.cashLogStatus}
            onOpeningFloatChange={pos.setOpeningFloatInput}
            onSaveOpeningFloat={() =>
              pos.handleSaveCashLog({ openingFloat: pos.openingFloatInput })
            }
            onClose={() => pos.setIsClerkIntakeOpen(false)}
            {...pos.intakeFormProps}
          />

          <CartModal
            isOpen={pos.isCartOpen}
            cart={pos.cart}
            cartTotal={pos.cartTotal}
            onClose={() => pos.setIsCartOpen(false)}
            onAddToCart={pos.addToCart}
            onRemoveFromCart={pos.removeFromCart}
            onConfirmTransaction={pos.handleConfirmTransaction}
          />
        </>
      ) : !isOwnerUnlocked ? (
        <OwnerPinGate
          defaultPin={DEFAULT_OWNER_PIN}
          pinInput={pinInput}
          pinError={pinError}
          onPinChange={setPinInput}
          onUnlock={handleUnlockOwner}
          onCancel={() => setMode("CLERK")}
        />
      ) : (
        <OwnerConsole
          shopName={shopData.activeShop?.name}
          currentShopId={shopData.currentShopId}
          productCount={shopData.shopProducts.length}
          receiptCount={shopData.shopSales.length}
          ownerTab={ownerTab}
          onOwnerTabChange={setOwnerTab}
          onLockOwner={handleLockOwner}
          balanceProps={{
            todayKey,
            financialSummary,
            todayCashLog: shopData.todayCashLog,
            openingFloatInput: pos.openingFloatInput,
            actualCashInput: pos.actualCashInput,
            cashLogStatus: pos.cashLogStatus,
            balancePeriod,
            onOpeningFloatChange: pos.setOpeningFloatInput,
            onActualCashChange: pos.setActualCashInput,
            onSaveCashLog: () =>
              pos.handleSaveCashLog({
                openingFloat: pos.openingFloatInput,
                actualCash: pos.actualCashInput,
              }),
            onBalancePeriodChange: setBalancePeriod,
          }}
          intakeProps={pos.intakeFormProps}
          expensesProps={{
            shopExpenses: shopData.shopExpenses,
            ...pos.expensesProps,
          }}
          shopProps={shopData.shopProps}
        />
      )}
    </div>
  );
}

export default function App() {
  const isAdminRoute =
    typeof window !== "undefined" &&
    window.location.pathname.startsWith("/admin");

  return isAdminRoute ? <Admin /> : <PosApp />;
}
