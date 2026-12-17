/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth, signOutFromCloud } from './firebase';
import { db, DEFAULT_SETTINGS } from './db/indexedDB';
import {
  ensureStoreInitialized,
  syncOfficialMenuCatalogIfNeeded,
  syncStarterComboIfEmpty,
  subscribeToStore,
  cloudCreateInvoice,
  cloudUpdateInvoice,
  cloudUpdateKitchenStatus,
  cloudDeleteInvoice,
  cloudDeleteInvoices,
  cloudDeleteAllInvoices,
  cloudUpsertProduct,
  cloudDeleteProduct,
  cloudDeleteProducts,
  cloudBulkUpsertProducts,
  cloudUpsertCombo,
  cloudDeleteCombo,
  cloudUpsertCategory,
  cloudDeleteCategory,
  cloudAdjustStock,
  cloudUpsertSupplier,
  cloudDeleteSupplier,
  cloudCreatePurchaseOrder,
  cloudUpsertCustomer,
  cloudDeleteCustomer,
  cloudDeleteCustomers,
  cloudDeleteAllCustomers,
  cloudRecordCustomerPayment,
  cloudUpsertExpense,
  cloudDeleteExpense,
  cloudDeleteExpenses,
  cloudDeleteAllExpenses,
  cloudSaveSettings,
  cloudReplaceStoreFromSnapshot,
  StoreSnapshotPayload
} from './db/cloudSync';
import {
  Product,
  Category,
  Combo,
  Invoice,
  KitchenOrderStatus,
  Customer,
  CustomerTransaction,
  Expense,
  Supplier,
  PurchaseOrder,
  StockAdjustment,
  BusinessSettings
} from './types';
import { Navbar, NavTab } from './components/layout/Navbar';
import { OfflineIndicator } from './components/layout/PWAInstallButton';
import { CloudAuthModal } from './components/layout/CloudAuthModal';
import { POSScreen } from './components/pos/POSScreen';
import { KitchenOrderList } from './components/kitchen/KitchenOrderList';
import { Dashboard } from './components/dashboard/Dashboard';
import { MenuManagement } from './components/menu/MenuManagement';
import { InventoryManagement } from './components/inventory/InventoryManagement';
import { CustomerManagement } from './components/customers/CustomerManagement';
import { WhatsAppBroadcast } from './components/whatsapp/WhatsAppBroadcast';
import { ExpenseManagement } from './components/expenses/ExpenseManagement';
import { ReportsScreen } from './components/reports/ReportsScreen';
import { SettingsScreen } from './components/settings/SettingsScreen';
import { posAudio } from './utils/audio';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('pos');
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Firebase Auth & Cloud Sync State
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncError, setSyncError] = useState<Error | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);

  // Core Database State
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [combos, setCombos] = useState<Combo[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [transactions, setTransactions] = useState<CustomerTransaction[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchases, setPurchases] = useState<PurchaseOrder[]>([]);
  const [stockAdjustments, setStockAdjustments] = useState<StockAdjustment[]>([]);
  const [settings, setSettings] = useState<BusinessSettings>(DEFAULT_SETTINGS);

  const localLoadedRef = useRef<boolean>(false);

  // Read complete local IndexedDB snapshot
  const readLocalSnapshot = useCallback(async (): Promise<StoreSnapshotPayload> => {
    await db.init();
    const [
      prods,
      cats,
      cmbs,
      invs,
      custs,
      txns,
      exps,
      sups,
      pos,
      adjs,
      sets
    ] = await Promise.all([
      db.getProducts(),
      db.getCategories(),
      db.getCombos(),
      db.getInvoices(),
      db.getCustomers(),
      db.getCustomerTransactions(),
      db.getExpenses(),
      db.getSuppliers(),
      db.getPurchases(),
      db.getStockAdjustments(),
      db.getSettings()
    ]);

    return {
      products: prods,
      categories: cats,
      combos: cmbs,
      invoices: invs,
      customers: custs,
      transactions: txns,
      expenses: exps,
      suppliers: sups,
      purchases: pos,
      stockAdjustments: adjs,
      settings: sets || DEFAULT_SETTINGS
    };
  }, []);

  // Load all data from IndexedDB (offline-first startup & local fallback)
  const loadData = useCallback(async () => {
    try {
      const snap = await readLocalSnapshot();
      setProducts(snap.products);
      setCategories(snap.categories);
      setCombos(snap.combos);
      setInvoices(snap.invoices);
      setCustomers(snap.customers);
      setTransactions(snap.transactions);
      setExpenses(snap.expenses);
      setSuppliers(snap.suppliers);
      setPurchases(snap.purchases);
      setStockAdjustments(snap.stockAdjustments);
      setSettings(snap.settings);
      posAudio.enabled = snap.settings.soundEffects ?? true;
      localLoadedRef.current = true;
    } catch (err) {
      console.error('Error loading DULCIAN database:', err);
    } finally {
      setIsLoading(false);
    }
  }, [readLocalSnapshot]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Auth Readiness Gate: Subscribe to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setCloudUser(firebaseUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Live Multi-Device Cloud Sync: Attach onSnapshot listeners ONLY when authReady && signed in
  const uid = cloudUser?.uid;
  const userEmail = cloudUser?.email || '';

  const [syncRetryTick, setSyncRetryTick] = useState<number>(0);

  // Automatically re-trigger cloud sync whenever a mobile device reconnects to internet
  useEffect(() => {
    const handleOnline = () => {
      setSyncRetryTick((n) => n + 1);
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, []);

  useEffect(() => {
    if (!authReady || !uid) {
      setIsSyncing(false);
      return;
    }

    let cancelled = false;
    let unsubscribeStore: (() => void) | null = null;

    const isFatalCloudError = (err: unknown): boolean => {
      const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
      return (
        msg.includes('quota exceeded') ||
        msg.includes('resource-exhausted') ||
        msg.includes('permission-denied') ||
        msg.includes('missing or insufficient permissions')
      );
    };

    const connectCloudSync = async () => {
      // If device is offline, keep working seamlessly on local IndexedDB cache until back online
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setIsSyncing(false);
        return;
      }

      setIsSyncing(true);
      try {
        const localSnap = await readLocalSnapshot();
        if (cancelled) return;

        const initResult = await ensureStoreInitialized(uid, userEmail, localSnap);
        if (cancelled) return;

        if (!initResult.createdNewStore) {
          await syncOfficialMenuCatalogIfNeeded(uid, userEmail);
          if (cancelled) return;
          await syncStarterComboIfEmpty(uid, localSnap.combos);
          if (cancelled) return;
        }

        unsubscribeStore = subscribeToStore(
          uid,
          {
            onSettings: (nextSettings) => {
              setSettings(nextSettings);
              posAudio.enabled = nextSettings.soundEffects ?? true;
              void db.saveSettings(nextSettings);
            },
            onCategories: (list) => {
              setCategories(list);
              void db.mirrorCollectionToCache('categories', list);
            },
            onProducts: (list) => {
              setProducts(list);
              void db.mirrorCollectionToCache('products', list);
            },
            onCombos: (list) => {
              setCombos(list);
              void db.mirrorCollectionToCache('combos', list);
            },
            onInvoices: (list) => {
              setInvoices(list);
              void db.mirrorCollectionToCache('invoices', list);
            },
            onCustomers: (list) => {
              setCustomers(list);
              void db.mirrorCollectionToCache('customers', list);
            },
            onTransactions: (list) => {
              setTransactions(list);
              void db.mirrorCollectionToCache('customer_transactions', list);
            },
            onExpenses: (list) => {
              setExpenses(list);
              void db.mirrorCollectionToCache('expenses', list);
            },
            onSuppliers: (list) => {
              setSuppliers(list);
              void db.mirrorCollectionToCache('suppliers', list);
            },
            onPurchases: (list) => {
              setPurchases(list);
              void db.mirrorCollectionToCache('purchases', list);
            },
            onStockAdjustments: (list) => {
              setStockAdjustments(list);
              void db.mirrorCollectionToCache('stock_adjustments', list);
            }
          },
          (err) => {
            if (!cancelled && isFatalCloudError(err)) {
              setSyncError(err);
            } else {
              console.warn('Transient cloud sync warning (continuing with local cache):', err);
            }
          }
        );
      } catch (err) {
        if (!cancelled && isFatalCloudError(err)) {
          setSyncError(err instanceof Error ? err : new Error(String(err)));
        } else {
          console.warn('Cloud sync paused while offline/reconnecting:', err);
        }
      } finally {
        if (!cancelled) setIsSyncing(false);
      }
    };

    void connectCloudSync();

    return () => {
      cancelled = true;
      if (unsubscribeStore) unsubscribeStore();
    };
  }, [authReady, uid, userEmail, readLocalSnapshot, syncRetryTick]);

  const handleCloudSignIn = async () => {
    setAuthModalOpen(true);
  };

  const handleCloudSignOut = async () => {
    await signOutFromCloud();
    await loadData();
  };

  const [newBillTrigger, setNewBillTrigger] = useState<number>(0);

  const handleNewBill = () => {
    setActiveTab('pos');
    setNewBillTrigger((prev) => prev + 1);
  };

  // Global Keyboard shortcuts (F1 = POS, F2 = Dashboard, F3 = New Bill)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F1') {
        e.preventDefault();
        setActiveTab('pos');
      } else if (e.key === 'F2') {
        e.preventDefault();
        setActiveTab('dashboard');
      } else if (e.key === 'F3') {
        e.preventDefault();
        handleNewBill();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Surface any Firestore permission/quota error cleanly to ErrorBoundary
  if (syncError) {
    throw syncError;
  }

  // Handlers for POS Billing
  const handleSaveInvoice = async (invoice: Invoice) => {
    if (uid) {
      await cloudCreateInvoice(uid, invoice, products, customers);
    } else {
      await db.createInvoice(invoice);
      await loadData();
    }
  };

  const handleUpdateInvoice = async (previousInvoice: Invoice, updatedInvoice: Invoice) => {
    if (uid) {
      await cloudUpdateInvoice(uid, previousInvoice, updatedInvoice, products, customers);
    } else {
      await db.updateInvoice(previousInvoice, updatedInvoice);
      await loadData();
    }
  };

  const handleUpdateKitchenStatus = async (invoiceId: string, status: KitchenOrderStatus) => {
    if (uid) {
      await cloudUpdateKitchenStatus(uid, invoiceId, status);
    } else {
      await db.updateInvoiceKitchenStatus(invoiceId, status);
      await loadData();
    }
  };

  const handleDeleteInvoice = async (id: string) => {
    if (uid) {
      await cloudDeleteInvoice(uid, id);
    } else {
      await db.deleteInvoice(id);
      await loadData();
    }
  };

  const handleDeleteInvoices = async (ids: string[]) => {
    if (ids.length === 0) return;
    if (uid) {
      await cloudDeleteInvoices(uid, ids);
    } else {
      await db.deleteInvoices(ids);
      await loadData();
    }
  };

  const handleDeleteAllInvoices = async () => {
    if (uid) {
      await cloudDeleteAllInvoices(uid);
    } else {
      await db.deleteAllInvoices();
      await loadData();
    }
  };

  // Handlers for Products & Categories
  const handleSaveProduct = async (product: Product) => {
    if (uid) {
      const exists = products.some((p) => p.id === product.id);
      await cloudUpsertProduct(uid, product, exists);
    } else {
      await db.saveProduct(product);
      await loadData();
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (uid) {
      await cloudDeleteProduct(uid, id);
    } else {
      await db.deleteProduct(id);
      await loadData();
    }
  };

  const handleDeleteProducts = async (ids: string[]) => {
    if (ids.length === 0) return;
    if (uid) {
      await cloudDeleteProducts(uid, ids);
    } else {
      await db.deleteProducts(ids);
      await loadData();
    }
  };

  const handleBulkImportProducts = async (imported: Product[]) => {
    if (uid) {
      const existingIds = new Set(products.map((p) => p.id));
      await cloudBulkUpsertProducts(uid, imported, existingIds);
    } else {
      for (const p of imported) {
        await db.saveProduct(p);
      }
      await loadData();
    }
  };

  const handleSaveCategory = async (cat: Category) => {
    if (uid) {
      const exists = categories.some((c) => c.id === cat.id);
      await cloudUpsertCategory(uid, cat, exists);
    } else {
      await db.saveCategory(cat);
      await loadData();
    }
  };

  const handleDeleteCategory = async (id: string) => {
    if (uid) {
      await cloudDeleteCategory(uid, id);
    } else {
      await db.deleteCategory(id);
      await loadData();
    }
  };

  // Handlers for Customisable Combo Meals
  const handleSaveCombo = async (combo: Combo) => {
    if (uid) {
      const exists = combos.some((c) => c.id === combo.id);
      await cloudUpsertCombo(uid, combo, exists);
    } else {
      await db.saveCombo(combo);
      await loadData();
    }
  };

  const handleDeleteCombo = async (id: string) => {
    if (uid) {
      await cloudDeleteCombo(uid, id);
    } else {
      await db.deleteCombo(id);
      await loadData();
    }
  };

  // Handlers for Inventory
  const handleAdjustStock = async (
    productId: string,
    quantityChange: number,
    type: 'addition' | 'reduction' | 'wastage' | 'purchase',
    reason: string
  ) => {
    if (uid) {
      const target = products.find((p) => p.id === productId);
      if (target) {
        await cloudAdjustStock(uid, target, quantityChange, type, reason);
      }
    } else {
      await db.adjustProductStock(productId, quantityChange, type, reason);
      await loadData();
    }
  };

  const handleSaveSupplier = async (supplier: Supplier) => {
    if (uid) {
      const exists = suppliers.some((s) => s.id === supplier.id);
      await cloudUpsertSupplier(uid, supplier, exists);
    } else {
      await db.saveSupplier(supplier);
      await loadData();
    }
  };

  const handleDeleteSupplier = async (id: string) => {
    if (uid) {
      await cloudDeleteSupplier(uid, id);
    } else {
      await db.deleteSupplier(id);
      await loadData();
    }
  };

  const handleCreatePurchaseOrder = async (po: PurchaseOrder) => {
    if (uid) {
      await cloudCreatePurchaseOrder(uid, po, products, suppliers);
    } else {
      await db.createPurchaseOrder(po);
      await loadData();
    }
  };

  // Handlers for Customers
  const handleSaveCustomer = async (cust: Customer) => {
    if (uid) {
      const exists = customers.some((c) => c.id === cust.id);
      await cloudUpsertCustomer(uid, cust, exists);
    } else {
      await db.saveCustomer(cust);
      await loadData();
    }
  };

  const handleDeleteCustomer = async (id: string) => {
    if (uid) {
      await cloudDeleteCustomer(uid, id);
    } else {
      await db.deleteCustomer(id);
      await loadData();
    }
  };

  const handleDeleteCustomers = async (ids: string[]) => {
    if (ids.length === 0) return;
    if (uid) {
      await cloudDeleteCustomers(uid, ids);
    } else {
      await db.deleteCustomers(ids);
      await loadData();
    }
  };

  const handleDeleteAllCustomers = async () => {
    if (uid) {
      await cloudDeleteAllCustomers(uid);
    } else {
      await db.deleteAllCustomers();
      await loadData();
    }
  };

  const handleRecordCustomerPayment = async (
    customerId: string,
    amount: number,
    note: string
  ) => {
    if (uid) {
      const customer = customers.find((c) => c.id === customerId);
      if (customer) {
        await cloudRecordCustomerPayment(uid, customer, amount, note);
      }
    } else {
      await db.recordCustomerPayment(customerId, amount, note);
      await loadData();
    }
  };

  // Handlers for Expenses
  const handleSaveExpense = async (expense: Expense) => {
    if (uid) {
      const exists = expenses.some((e) => e.id === expense.id);
      await cloudUpsertExpense(uid, expense, exists);
    } else {
      await db.saveExpense(expense);
      await loadData();
    }
  };

  const handleDeleteExpense = async (id: string) => {
    if (uid) {
      await cloudDeleteExpense(uid, id);
    } else {
      await db.deleteExpense(id);
      await loadData();
    }
  };

  const handleDeleteExpenses = async (ids: string[]) => {
    if (ids.length === 0) return;
    if (uid) {
      await cloudDeleteExpenses(uid, ids);
    } else {
      await db.deleteExpenses(ids);
      await loadData();
    }
  };

  const handleDeleteAllExpenses = async () => {
    if (uid) {
      await cloudDeleteAllExpenses(uid);
    } else {
      await db.deleteAllExpenses();
      await loadData();
    }
  };

  // Handlers for Settings & Database
  const handleSaveSettings = async (newSettings: BusinessSettings) => {
    if (uid) {
      await cloudSaveSettings(uid, userEmail, newSettings);
      await db.saveSettings(newSettings);
      setSettings(newSettings);
      posAudio.enabled = newSettings.soundEffects ?? true;
    } else {
      await db.saveSettings(newSettings);
      setSettings(newSettings);
      posAudio.enabled = newSettings.soundEffects ?? true;
    }
  };

  const handleExportDatabaseJSON = async () => {
    return await db.exportCompleteDatabaseJSON();
  };

  const handleImportDatabaseJSON = async (jsonString: string) => {
    const success = await db.importDatabaseJSON(jsonString);
    if (success) {
      const snap = await readLocalSnapshot();
      if (uid) {
        await cloudReplaceStoreFromSnapshot(uid, userEmail, snap);
      } else {
        await loadData();
      }
    }
    return success;
  };

  const handleResetDefaults = async () => {
    await db.resetToDefaults();
    const snap = await readLocalSnapshot();
    if (uid) {
      await cloudReplaceStoreFromSnapshot(uid, userEmail, snap);
    } else {
      await loadData();
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center text-[#18324A] p-4">
        <div className="w-20 h-20 rounded-2xl overflow-hidden bg-[#CFE6EE] border border-[#D9EDFC] flex items-center justify-center shadow-sm mb-3">
          <img
            src="./assets/aistudio/5DCD2C6B-07AB-4F4B-B5F6-E878CDF18A9D_da1dd657.WEBP"
            alt="DULCIAN Logo"
            className="w-full h-full object-cover"
          />
        </div>
        <h2 className="font-display font-extrabold text-xl tracking-tight text-[#18324A]">
          DULCIAN POS
        </h2>
        <p className="text-xs text-[#718096] mt-1">Starting store database...</p>
      </div>
    );
  }

  const preparingOrdersCount = invoices.filter((inv) => inv.kitchenStatus === 'preparing').length;

  return (
    <div className="min-h-screen bg-white text-[#18324A] flex flex-col font-sans selection:bg-[#B9E3FF] selection:text-[#18324A]">
      {/* Top Bar Contract Navigation */}
      <Navbar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onNewBill={handleNewBill}
        cartItemCount={0}
        preparingOrdersCount={preparingOrdersCount}
        cloudUser={cloudUser}
        authReady={authReady}
        isSyncing={isSyncing}
        onCloudSignIn={handleCloudSignIn}
        onCloudSignOut={handleCloudSignOut}
      />

      {/* Main Viewport Content */}
      <main className="flex-1 bg-[#F8FCFF]">
        {activeTab === 'pos' && (
          <POSScreen
            products={products}
            categories={categories}
            combos={combos}
            customers={customers}
            settings={settings}
            invoices={invoices}
            newBillTrigger={newBillTrigger}
            onSaveInvoice={handleSaveInvoice}
            onRefreshData={loadData}
          />
        )}

        {activeTab === 'orders' && (
          <KitchenOrderList
            invoices={invoices}
            onUpdateKitchenStatus={handleUpdateKitchenStatus}
          />
        )}

        {activeTab === 'dashboard' && (
          <Dashboard
            invoices={invoices}
            products={products}
            categories={categories}
            settings={settings}
            onNavigateToPOS={() => setActiveTab('pos')}
            onNavigateToInventory={() => setActiveTab('inventory')}
            onUpdateInvoice={handleUpdateInvoice}
            onDeleteInvoice={handleDeleteInvoice}
            onDeleteInvoices={handleDeleteInvoices}
            onDeleteAllInvoices={handleDeleteAllInvoices}
          />
        )}

        {activeTab === 'menu' && (
          <MenuManagement
            products={products}
            categories={categories}
            combos={combos}
            settings={settings}
            onSaveProduct={handleSaveProduct}
            onDeleteProduct={handleDeleteProduct}
            onDeleteProducts={handleDeleteProducts}
            onSaveCategory={handleSaveCategory}
            onDeleteCategory={handleDeleteCategory}
            onBulkImportProducts={handleBulkImportProducts}
            onSaveCombo={handleSaveCombo}
            onDeleteCombo={handleDeleteCombo}
          />
        )}

        {activeTab === 'inventory' && (
          <InventoryManagement
            products={products}
            categories={categories}
            suppliers={suppliers}
            purchases={purchases}
            stockAdjustments={stockAdjustments}
            settings={settings}
            onAdjustStock={handleAdjustStock}
            onSaveSupplier={handleSaveSupplier}
            onDeleteSupplier={handleDeleteSupplier}
            onCreatePurchaseOrder={handleCreatePurchaseOrder}
          />
        )}

        {activeTab === 'customers' && (
          <CustomerManagement
            customers={customers}
            invoices={invoices}
            transactions={transactions}
            settings={settings}
            onSaveCustomer={handleSaveCustomer}
            onDeleteCustomer={handleDeleteCustomer}
            onDeleteCustomers={handleDeleteCustomers}
            onDeleteAllCustomers={handleDeleteAllCustomers}
            onRecordPayment={handleRecordCustomerPayment}
          />
        )}

        {activeTab === 'whatsapp' && (
          <WhatsAppBroadcast
            customers={customers}
            settings={settings}
          />
        )}

        {activeTab === 'expenses' && (
          <ExpenseManagement
            expenses={expenses}
            settings={settings}
            onSaveExpense={handleSaveExpense}
            onDeleteExpense={handleDeleteExpense}
            onDeleteExpenses={handleDeleteExpenses}
            onDeleteAllExpenses={handleDeleteAllExpenses}
          />
        )}

        {activeTab === 'reports' && (
          <ReportsScreen
            invoices={invoices}
            products={products}
            categories={categories}
            expenses={expenses}
            settings={settings}
            onUpdateInvoice={handleUpdateInvoice}
            onDeleteInvoice={handleDeleteInvoice}
            onDeleteInvoices={handleDeleteInvoices}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsScreen
            settings={settings}
            invoicesCount={invoices.length}
            customersCount={customers.length}
            expensesCount={expenses.length}
            cloudUser={cloudUser}
            isSyncing={isSyncing}
            onCloudSignIn={handleCloudSignIn}
            onCloudSignOut={handleCloudSignOut}
            onSaveSettings={handleSaveSettings}
            onDeleteAllInvoices={handleDeleteAllInvoices}
            onDeleteAllCustomers={handleDeleteAllCustomers}
            onDeleteAllExpenses={handleDeleteAllExpenses}
            onExportDatabaseJSON={handleExportDatabaseJSON}
            onImportDatabaseJSON={handleImportDatabaseJSON}
            onResetDefaults={handleResetDefaults}
          />
        )}
      </main>
      <CloudAuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
      />
      <OfflineIndicator />
    </div>
  );
}
