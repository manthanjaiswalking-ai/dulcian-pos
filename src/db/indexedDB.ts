/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Product,
  Category,
  Invoice,
  KitchenOrderStatus,
  Customer,
  CustomerTransaction,
  Expense,
  Supplier,
  PurchaseOrder,
  BusinessSettings,
  StockAdjustment,
  Combo
} from '../types';

import { DEFAULT_CATEGORIES, DEFAULT_PRODUCTS, OFFICIAL_MENU_VERSION } from './menuData';
import { DEFAULT_COMBOS, LEGACY_STARTER_COMBO_ID } from './comboSeed';
import { extractProductQuantitiesFromItems } from '../utils/comboUtils';
export { DEFAULT_CATEGORIES, DEFAULT_PRODUCTS, OFFICIAL_MENU_VERSION, DEFAULT_COMBOS };

const DB_NAME = 'dulcian_pos_db';
const DB_VERSION = 2;
const OFFICIAL_MENU_MIGRATION_KEY = 'dulcian_official_pdf_menu_v3';
const INITIAL_SEED_KEY = 'dulcian_initial_seed_v1';
const COMBO_SEED_KEY = 'dulcian_combo_seed_v2';

export const DEFAULT_SETTINGS: BusinessSettings = {
  businessName: 'DULCIAN',
  tagline: 'Waffles • Pancakes • Shakes & More',
  address: 'Shop Opp, B.D.D. Chawl No 18, Dr G M Bhosale Marg, Near Jambori Maidan, Worli',
  city: 'Mumbai - 400018',
  phone: '9625864519 / 9372897114',
  email: 'dulcianwaffles@gmail.com',
  gstin: '',
  fssai: '11521034000892',
  upiId: 'dulcian@upi',
  upiName: 'DULCIAN FOODS',
  currency: '₹',
  invoicePrefix: 'DUL-',
  invoiceStartNumber: 1001,
  taxInclusive: false,
  gstEnabled: false,
  defaultGstRate: 0,
  printerFormat: '80mm',
  openingTime: '11:00 AM',
  closingTime: '11:30 PM',
  soundEffects: true,
  theme: 'light',
  loyaltyEnabled: true,
  loyaltyRatePercent: 5,
  salesDeletePin: '123456',
  menuCatalogVersion: OFFICIAL_MENU_VERSION
};

export const DEFAULT_SUPPLIERS: Supplier[] = [
  {
    id: 'sup-1',
    name: 'Golden Harvest Waffle Supplies',
    companyName: 'Golden Harvest Flour Mills',
    phone: '+91 98200 11223',
    email: 'orders@goldenharvestflour.com',
    address: 'Andheri Industrial Area, Mumbai',
    gstin: '27AAECG1234F1Z8',
    outstandingBalance: 0
  },
  {
    id: 'sup-2',
    name: 'Belgian Chocolate Importers',
    companyName: 'ChocoWorld Gourmet Dist',
    phone: '+91 98211 44556',
    email: 'chocoworld@mumbai.com',
    address: 'Lower Parel, Mumbai',
    gstin: '27AAICM5678B1Z2',
    outstandingBalance: 4500
  },
  {
    id: 'sup-3',
    name: 'Fresh Dairy & Cheese Co.',
    companyName: 'Amrit Dairy Farms',
    phone: '+91 98333 77889',
    email: 'amritdairy@gmail.com',
    address: 'Bhiwandi Hub, Thane',
    gstin: '27AALPD9012K1Z5',
    outstandingBalance: 1200
  },
  {
    id: 'sup-4',
    name: 'EcoPack Packaging Solutions',
    companyName: 'EcoPack Containers Ltd',
    phone: '+91 98199 99881',
    email: 'support@ecopack.co.in',
    address: 'Vikhroli West, Mumbai',
    gstin: '27AAQPE3456L1Z4',
    outstandingBalance: 0
  }
];

export const DEFAULT_CUSTOMERS: Customer[] = [
  {
    id: 'cust-1',
    name: 'Rohan Sharma',
    phone: '9820123456',
    email: 'rohan.s@gmail.com',
    address: 'Bandra West, Mumbai',
    balance: 0,
    loyaltyPoints: 71,
    totalSpend: 1420,
    totalOrders: 6,
    createdAt: new Date(Date.now() - 30 * 86400000).toISOString(),
    lastVisitedAt: new Date(Date.now() - 2 * 86400000).toISOString()
  },
  {
    id: 'cust-2',
    name: 'Priya Mehra',
    phone: '9819234567',
    email: 'priyamehra@outlook.com',
    address: 'Khar West, Mumbai',
    balance: 240, // Has small credit balance
    loyaltyPoints: 107.5,
    totalSpend: 2150,
    totalOrders: 9,
    createdAt: new Date(Date.now() - 45 * 86400000).toISOString(),
    lastVisitedAt: new Date(Date.now() - 1 * 86400000).toISOString()
  },
  {
    id: 'cust-3',
    name: 'Aarav Patel',
    phone: '9870345678',
    email: 'aarav.patel@gmail.com',
    address: 'Santacruz, Mumbai',
    balance: 0,
    loyaltyPoints: 44.5,
    totalSpend: 890,
    totalOrders: 3,
    createdAt: new Date(Date.now() - 15 * 86400000).toISOString(),
    lastVisitedAt: new Date().toISOString()
  }
];

// Helper to open IndexedDB
function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB not supported in this browser environment'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;

      // Create Object Stores if they do not exist
      if (!db.objectStoreNames.contains('products')) {
        db.createObjectStore('products', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('categories')) {
        db.createObjectStore('categories', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('invoices')) {
        const invStore = db.createObjectStore('invoices', { keyPath: 'id' });
        invStore.createIndex('invoiceNumber', 'invoiceNumber', { unique: true });
        invStore.createIndex('date', 'date', { unique: false });
        invStore.createIndex('customerId', 'customerId', { unique: false });
      }
      if (!db.objectStoreNames.contains('customers')) {
        const custStore = db.createObjectStore('customers', { keyPath: 'id' });
        custStore.createIndex('phone', 'phone', { unique: false });
      }
      if (!db.objectStoreNames.contains('customer_transactions')) {
        db.createObjectStore('customer_transactions', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('expenses')) {
        db.createObjectStore('expenses', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('suppliers')) {
        db.createObjectStore('suppliers', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('purchases')) {
        db.createObjectStore('purchases', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('stock_adjustments')) {
        db.createObjectStore('stock_adjustments', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('combos')) {
        db.createObjectStore('combos', { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Generic transaction helpers
async function getAllFromStore<T>(storeName: string): Promise<T[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function putInStore<T>(storeName: string, item: T): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.put(item);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function deleteFromStore(storeName: string, key: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function bulkPutInStore<T>(storeName: string, items: T[]): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    items.forEach((item) => store.put(item));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function clearStore(storeName: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

// Database Service Class
export class POSDatabase {
  private initialized = false;

  public async init(): Promise<void> {
    if (this.initialized) return;
    try {
      const needsOfficialMenuMigration =
        typeof window !== 'undefined' &&
        !window.localStorage.getItem(OFFICIAL_MENU_MIGRATION_KEY);

      if (needsOfficialMenuMigration) {
        const existingProducts = await getAllFromStore<Product>('products');
        const existingById = new Map(existingProducts.map((p) => [p.id, p]));
        const migratedProducts = DEFAULT_PRODUCTS.map((prod) => {
          const prev = existingById.get(prod.id);
          if (!prev) return prod;
          return {
            ...prod,
            trackStock: prev.trackStock,
            stockQty: prev.stockQty,
            minStockAlert: prev.minStockAlert,
            isAvailable: prev.isAvailable,
            image: prev.image,
            barcode: prev.barcode
          };
        });

        await clearStore('categories');
        await bulkPutInStore('categories', DEFAULT_CATEGORIES);
        await clearStore('products');
        await bulkPutInStore('products', migratedProducts);
        window.localStorage.setItem(OFFICIAL_MENU_MIGRATION_KEY, 'true');
      } else {
        const existingCategories = await getAllFromStore<Category>('categories');
        if (existingCategories.length === 0) {
          await bulkPutInStore('categories', DEFAULT_CATEGORIES);
        }

        const existingProducts = await getAllFromStore<Product>('products');
        if (existingProducts.length === 0) {
          await bulkPutInStore('products', DEFAULT_PRODUCTS);
        }
      }

      const initialSeedDone =
        typeof window !== 'undefined' &&
        Boolean(window.localStorage.getItem(INITIAL_SEED_KEY));

      if (!initialSeedDone) {
        const existingSuppliers = await getAllFromStore<Supplier>('suppliers');
        if (existingSuppliers.length === 0) {
          await bulkPutInStore('suppliers', DEFAULT_SUPPLIERS);
        }

        const existingCustomers = await getAllFromStore<Customer>('customers');
        if (existingCustomers.length === 0) {
          await bulkPutInStore('customers', DEFAULT_CUSTOMERS);
        }
      }

      const existingSettings = await this.getSettings();
      if (!existingSettings) {
        await this.saveSettings(DEFAULT_SETTINGS);
      } else if (needsOfficialMenuMigration) {
        const isLegacyAddress =
          existingSettings.address === 'Shop 4, Ground Floor, Food Galleria, High Street';
        await this.saveSettings({
          ...existingSettings,
          ...(isLegacyAddress
            ? {
                tagline: DEFAULT_SETTINGS.tagline,
                address: DEFAULT_SETTINGS.address,
                city: DEFAULT_SETTINGS.city,
                phone: DEFAULT_SETTINGS.phone
              }
            : {}),
          menuCatalogVersion: OFFICIAL_MENU_VERSION
        });
      }

      // Seed sample past invoices only on first launch so cleared records stay cleared
      if (!initialSeedDone) {
        const existingInvoices = await getAllFromStore<Invoice>('invoices');
        if (existingInvoices.length === 0) {
          await this.seedSampleTransactions();
        }
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(INITIAL_SEED_KEY, 'true');
        }
      }

      // Seed editable Pizza & Burger starter combos once (replacing v1 generic combo if present)
      const comboSeedDone =
        typeof window !== 'undefined' &&
        Boolean(window.localStorage.getItem(COMBO_SEED_KEY));
      if (!comboSeedDone) {
        await deleteFromStore('combos', LEGACY_STARTER_COMBO_ID);
        const existingCombos = await getAllFromStore<Combo>('combos');
        const existingComboIds = new Set(existingCombos.map((c) => c.id));
        const toSeed = DEFAULT_COMBOS.filter((c) => !existingComboIds.has(c.id));
        if (toSeed.length > 0) {
          await bulkPutInStore('combos', toSeed);
        }
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(COMBO_SEED_KEY, 'true');
        }
      }

      this.initialized = true;
    } catch (err) {
      console.error('Failed to initialize DULCIAN database:', err);
    }
  }

  // Seed initial realistic sales and expenses for today and past days
  private async seedSampleTransactions() {
    const now = new Date();
    const sampleInvoices: Invoice[] = [
      {
        id: 'inv-seed-1',
        invoiceNumber: 'DUL-1001',
        date: new Date(now.getTime() - 2.5 * 3600000).toISOString(),
        customerName: 'Aarav Patel',
        customerPhone: '9870345678',
        customerId: 'cust-3',
        items: [
          {
            cartItemId: 'item-1',
            productId: 'prod-waf-4',
            productName: 'Oreo Waffle',
            categoryName: 'Waffle',
            unitPrice: 130,
            costPrice: 52,
            quantity: 2,
            gstRate: 0,
            itemDiscount: 0
          },
          {
            cartItemId: 'item-2',
            productId: 'prod-shk-3',
            productName: 'Oreo Shake',
            categoryName: 'Shakes',
            unitPrice: 70,
            costPrice: 28,
            quantity: 1,
            gstRate: 0,
            itemDiscount: 0
          }
        ],
        subtotal: 330,
        discountType: 'flat',
        discountValue: 0,
        totalDiscount: 0,
        taxDetails: { cgst: 0, sgst: 0, totalTax: 0 },
        grandTotal: 330,
        roundOff: 0,
        paymentMethod: 'upi',
        paymentStatus: 'paid',
        amountReceived: 330,
        changeDue: 0,
        costTotal: 132,
        profit: 198
      },
      {
        id: 'inv-seed-2',
        invoiceNumber: 'DUL-1002',
        date: new Date(now.getTime() - 1.2 * 3600000).toISOString(),
        customerName: 'Priya Mehra',
        customerPhone: '9819234567',
        customerId: 'cust-2',
        items: [
          {
            cartItemId: 'item-3',
            productId: 'prod-cb-5',
            productName: 'Oreo Chocolate Bowl',
            categoryName: 'Chocolate Bowl',
            unitPrice: 130,
            costPrice: 52,
            quantity: 1,
            gstRate: 0,
            selectedVariant: { id: 'v-full', name: 'Full', priceDelta: 50 },
            itemDiscount: 0
          },
          {
            cartItemId: 'item-4',
            productId: 'prod-fry-2',
            productName: 'Periperi French Fries',
            categoryName: 'French Fries',
            unitPrice: 60,
            costPrice: 24,
            quantity: 1,
            gstRate: 0,
            itemDiscount: 0
          }
        ],
        subtotal: 190,
        discountType: 'flat',
        discountValue: 0,
        totalDiscount: 0,
        taxDetails: { cgst: 0, sgst: 0, totalTax: 0 },
        grandTotal: 190,
        roundOff: 0,
        paymentMethod: 'cash',
        paymentStatus: 'paid',
        amountReceived: 200,
        changeDue: 10,
        costTotal: 76,
        profit: 114
      },
      {
        id: 'inv-seed-3',
        invoiceNumber: 'DUL-1003',
        date: new Date(now.getTime() - 40 * 60000).toISOString(),
        customerName: 'Rohan Sharma',
        customerPhone: '9820123456',
        customerId: 'cust-1',
        items: [
          {
            cartItemId: 'item-5',
            productId: 'prod-piz-3',
            productName: 'Paneer Pizza',
            categoryName: 'Pizza',
            unitPrice: 130,
            costPrice: 52,
            quantity: 1,
            gstRate: 0,
            itemDiscount: 0
          },
          {
            cartItemId: 'item-6',
            productId: 'prod-mck-1',
            productName: 'Mint Mocktail',
            categoryName: 'Mocktail',
            unitPrice: 60,
            costPrice: 24,
            quantity: 2,
            gstRate: 0,
            itemDiscount: 0
          }
        ],
        subtotal: 250,
        discountType: 'percentage',
        discountValue: 10,
        totalDiscount: 25,
        taxDetails: { cgst: 0, sgst: 0, totalTax: 0 },
        grandTotal: 225,
        roundOff: 0,
        paymentMethod: 'card',
        paymentStatus: 'paid',
        amountReceived: 225,
        changeDue: 0,
        costTotal: 100,
        profit: 125
      }
    ];

    await bulkPutInStore('invoices', sampleInvoices);

    // Sample expenses
    const sampleExpenses: Expense[] = [
      {
        id: 'exp-seed-1',
        date: new Date(now.getTime() - 4 * 3600000).toISOString(),
        category: 'raw_materials',
        categoryName: 'Raw Materials & Milk',
        amount: 850,
        paymentMethod: 'upi',
        description: 'Fresh milk, cream, and baking butter for daily batch',
        paidTo: 'Amrit Dairy'
      },
      {
        id: 'exp-seed-2',
        date: new Date(now.getTime() - 8 * 3600000).toISOString(),
        category: 'packaging',
        categoryName: 'Packaging & Boxes',
        amount: 420,
        paymentMethod: 'cash',
        description: 'Waffle take-away boxes and carry bags bundle',
        paidTo: 'EcoPack'
      }
    ];

    await bulkPutInStore('expenses', sampleExpenses);
  }

  // --- PRODUCTS ---
  public async getProducts(): Promise<Product[]> {
    return getAllFromStore<Product>('products');
  }

  public async saveProduct(product: Product): Promise<void> {
    await putInStore('products', product);
  }

  public async deleteProduct(id: string): Promise<void> {
    await deleteFromStore('products', id);
  }

  public async deleteProducts(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('products', 'readwrite');
      const store = tx.objectStore('products');
      ids.forEach((id) => store.delete(id));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  public async adjustProductStock(
    productId: string,
    quantityChange: number,
    type: 'addition' | 'reduction' | 'wastage' | 'purchase',
    reason: string
  ): Promise<void> {
    const products = await this.getProducts();
    const product = products.find((p) => p.id === productId);
    if (!product) return;

    const previousQty = product.stockQty || 0;
    const newQty = Math.max(0, previousQty + quantityChange);
    product.stockQty = newQty;
    await putInStore('products', product);

    // Record adjustment log
    const adjustment: StockAdjustment = {
      id: `adj-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      date: new Date().toISOString(),
      productId,
      productName: product.name,
      type,
      quantityChange,
      previousQty,
      newQty,
      reason
    };
    await putInStore('stock_adjustments', adjustment);
  }

  // --- CATEGORIES ---
  public async getCategories(): Promise<Category[]> {
    const cats = await getAllFromStore<Category>('categories');
    return cats.sort((a, b) => a.sortOrder - b.sortOrder);
  }

  public async saveCategory(cat: Category): Promise<void> {
    await putInStore('categories', cat);
  }

  public async deleteCategory(id: string): Promise<void> {
    await deleteFromStore('categories', id);
  }

  // --- COMBO MEALS ---
  public async getCombos(): Promise<Combo[]> {
    const list = await getAllFromStore<Combo>('combos');
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }

  public async saveCombo(combo: Combo): Promise<void> {
    await putInStore('combos', combo);
  }

  public async deleteCombo(id: string): Promise<void> {
    await deleteFromStore('combos', id);
  }

  public async deleteCombos(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('combos', 'readwrite');
      const store = tx.objectStore('combos');
      ids.forEach((id) => store.delete(id));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  // --- INVOICES & BILLING ---
  public async getInvoices(): Promise<Invoice[]> {
    const list = await getAllFromStore<Invoice>('invoices');
    return list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }

  public async getNextInvoiceNumber(): Promise<string> {
    const settings = (await this.getSettings()) || DEFAULT_SETTINGS;
    const invoices = await this.getInvoices();
    if (invoices.length === 0) {
      return `${settings.invoicePrefix}${settings.invoiceStartNumber}`;
    }
    // Extract highest number with prefix
    let maxNum = settings.invoiceStartNumber - 1;
    for (const inv of invoices) {
      if (inv.invoiceNumber && inv.invoiceNumber.startsWith(settings.invoicePrefix)) {
        const numPart = parseInt(inv.invoiceNumber.replace(settings.invoicePrefix, ''), 10);
        if (!isNaN(numPart) && numPart > maxNum) {
          maxNum = numPart;
        }
      }
    }
    return `${settings.invoicePrefix}${maxNum + 1}`;
  }

  public async createInvoice(invoice: Invoice): Promise<void> {
    await putInStore('invoices', invoice);

    // Deduct stock for all items (including component items inside combos) that track stock
    const qtyByProduct = extractProductQuantitiesFromItems(invoice.items);
    const products = await this.getProducts();
    for (const [productId, deductedQty] of qtyByProduct.entries()) {
      const product = products.find((p) => p.id === productId);
      if (product && product.trackStock) {
        const previousQty = product.stockQty || 0;
        const newQty = Math.max(0, previousQty - deductedQty);
        product.stockQty = newQty;
        await putInStore('products', product);

        // Record stock log
        const adjustment: StockAdjustment = {
          id: `adj-sale-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
          date: invoice.date,
          productId: product.id,
          productName: product.name,
          type: 'reduction',
          quantityChange: -deductedQty,
          previousQty,
          newQty,
          reason: `Sale on Bill #${invoice.invoiceNumber}`
        };
        await putInStore('stock_adjustments', adjustment);
      }
    }

    // Update customer stats if customer provided
    if (invoice.customerPhone) {
      await this.recordCustomerSale(invoice);
    }
  }

  public async updateInvoice(previousInvoice: Invoice, updatedInvoice: Invoice): Promise<void> {
    await putInStore('invoices', updatedInvoice);

    // Reconcile tracked stock deltas (newQty - oldQty), including combo selections
    const oldQtyMap = extractProductQuantitiesFromItems(previousInvoice.items);
    const newQtyMap = extractProductQuantitiesFromItems(updatedInvoice.items);

    const touchedProductIds = new Set<string>([...oldQtyMap.keys(), ...newQtyMap.keys()]);
    const products = await this.getProducts();
    for (const productId of touchedProductIds) {
      const delta = (newQtyMap.get(productId) || 0) - (oldQtyMap.get(productId) || 0);
      if (delta === 0) continue;
      const product = products.find((p) => p.id === productId);
      if (product && product.trackStock) {
        const previousQty = product.stockQty || 0;
        const newQty = Math.max(0, previousQty - delta);
        product.stockQty = newQty;
        await putInStore('products', product);

        const adjustment: StockAdjustment = {
          id: `adj-edit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          date: new Date().toISOString(),
          productId: product.id,
          productName: product.name,
          type: delta > 0 ? 'reduction' : 'addition',
          quantityChange: -delta,
          previousQty,
          newQty,
          reason: `Edited Bill #${updatedInvoice.invoiceNumber}`
        };
        await putInStore('stock_adjustments', adjustment);
      }
    }

    // Reconcile customer totalSpend and pending credit balance if phone linked
    const oldPhone = (previousInvoice.customerPhone || '').trim();
    const newPhone = (updatedInvoice.customerPhone || '').trim();
    const oldPending =
      previousInvoice.paymentMethod === 'credit' || previousInvoice.paymentStatus === 'pending'
        ? previousInvoice.grandTotal
        : 0;
    const newPending =
      updatedInvoice.paymentMethod === 'credit' || updatedInvoice.paymentStatus === 'pending'
        ? updatedInvoice.grandTotal
        : 0;

    if (oldPhone || newPhone) {
      const customers = await this.getCustomers();
      if (oldPhone && oldPhone === newPhone) {
        const cust = customers.find((c) => c.phone.trim() === newPhone);
        if (cust) {
          const spendDiff = updatedInvoice.grandTotal - previousInvoice.grandTotal;
          const balanceDiff = newPending - oldPending;
          cust.name = updatedInvoice.customerName?.trim() || cust.name;
          cust.totalSpend = Math.max(0, (cust.totalSpend || 0) + spendDiff);
          cust.balance = Math.max(0, (cust.balance || 0) + balanceDiff);
          await putInStore('customers', cust);
        }
      } else {
        if (oldPhone) {
          const oldCust = customers.find((c) => c.phone.trim() === oldPhone);
          if (oldCust) {
            oldCust.totalSpend = Math.max(0, (oldCust.totalSpend || 0) - previousInvoice.grandTotal);
            oldCust.totalOrders = Math.max(0, (oldCust.totalOrders || 0) - 1);
            oldCust.balance = Math.max(0, (oldCust.balance || 0) - oldPending);
            await putInStore('customers', oldCust);
          }
        }
        if (newPhone) {
          await this.recordCustomerSale(updatedInvoice);
        }
      }
    }
  }

  public async updateInvoiceKitchenStatus(
    invoiceId: string,
    status: KitchenOrderStatus
  ): Promise<void> {
    const invoices = await getAllFromStore<Invoice>('invoices');
    const target = invoices.find((inv) => inv.id === invoiceId);
    if (!target) return;

    const updated: Invoice = {
      ...target,
      kitchenStatus: status,
      kitchenCompletedAt: status === 'done' ? new Date().toISOString() : undefined
    };
    await putInStore('invoices', updated);
  }

  public async deleteInvoice(id: string): Promise<void> {
    await deleteFromStore('invoices', id);
  }

  public async deleteInvoices(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('invoices', 'readwrite');
      const store = tx.objectStore('invoices');
      ids.forEach((id) => store.delete(id));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  public async deleteAllInvoices(): Promise<void> {
    await clearStore('invoices');
  }

  private async recordCustomerSale(invoice: Invoice) {
    if (!invoice.customerPhone) return;
    const phone = invoice.customerPhone.trim();
    const customers = await this.getCustomers();
    let customer = customers.find((c) => c.phone.trim() === phone);

    const isCreditPending = invoice.paymentMethod === 'credit' || invoice.paymentStatus === 'pending';
    const pendingAmount = isCreditPending ? invoice.grandTotal : 0;
    const ptsRedeemed = Number(invoice.loyaltyPointsRedeemed || 0);
    const ptsEarned = Number(invoice.loyaltyPointsEarned || 0);

    if (!customer) {
      const initialPoints = Number(Math.max(0, ptsEarned - ptsRedeemed).toFixed(2));
      customer = {
        id: `cust-${Date.now()}`,
        name: invoice.customerName?.trim() || 'Walk-in Customer',
        phone,
        balance: pendingAmount,
        loyaltyPoints: initialPoints,
        totalSpend: invoice.grandTotal,
        totalOrders: 1,
        createdAt: invoice.date,
        lastVisitedAt: invoice.date
      };
      await putInStore('customers', customer);
    } else {
      customer.name = invoice.customerName?.trim() || customer.name;
      customer.totalSpend = (customer.totalSpend || 0) + invoice.grandTotal;
      customer.totalOrders = (customer.totalOrders || 0) + 1;
      customer.lastVisitedAt = invoice.date;
      if (pendingAmount > 0) {
        customer.balance = (customer.balance || 0) + pendingAmount;
      }
      const prevPts = customer.loyaltyPoints || 0;
      customer.loyaltyPoints = Number(Math.max(0, prevPts - ptsRedeemed + ptsEarned).toFixed(2));
      await putInStore('customers', customer);
    }

    const loyaltyNoteParts: string[] = [];
    if (ptsRedeemed > 0) loyaltyNoteParts.push(`Redeemed ${ptsRedeemed.toFixed(2)} pts`);
    if (ptsEarned > 0) loyaltyNoteParts.push(`Earned +${ptsEarned.toFixed(2)} pts`);
    const baseNote = isCreditPending
      ? 'Unpaid Credit Sale'
      : `Paid via ${invoice.paymentMethod.toUpperCase()}`;

    // Record customer ledger entry
    const transaction: CustomerTransaction = {
      id: `ctx-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      customerId: customer.id,
      date: invoice.date,
      type: 'invoice',
      amount: invoice.grandTotal,
      invoiceNumber: invoice.invoiceNumber,
      note: loyaltyNoteParts.length > 0 ? `${baseNote} · ${loyaltyNoteParts.join(', ')}` : baseNote
    };
    await putInStore('customer_transactions', transaction);
  }

  // --- CUSTOMERS ---
  public async getCustomers(): Promise<Customer[]> {
    return getAllFromStore<Customer>('customers');
  }

  public async saveCustomer(cust: Customer): Promise<void> {
    await putInStore('customers', cust);
  }

  public async deleteCustomer(id: string): Promise<void> {
    await deleteFromStore('customers', id);
    const txns = await getAllFromStore<CustomerTransaction>('customer_transactions');
    for (const t of txns) {
      if (t.customerId === id) {
        await deleteFromStore('customer_transactions', t.id);
      }
    }
  }

  public async deleteCustomers(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const txns = await getAllFromStore<CustomerTransaction>('customer_transactions');
    const matchingTxnIds = txns.filter((t) => idSet.has(t.customerId)).map((t) => t.id);

    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['customers', 'customer_transactions'], 'readwrite');
      const custStore = tx.objectStore('customers');
      const txnStore = tx.objectStore('customer_transactions');
      ids.forEach((id) => custStore.delete(id));
      matchingTxnIds.forEach((txnId) => txnStore.delete(txnId));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  public async deleteAllCustomers(): Promise<void> {
    await clearStore('customers');
    await clearStore('customer_transactions');
  }

  public async recordCustomerPayment(
    customerId: string,
    amount: number,
    note: string
  ): Promise<void> {
    const customers = await this.getCustomers();
    const customer = customers.find((c) => c.id === customerId);
    if (!customer) return;

    customer.balance = Math.max(0, (customer.balance || 0) - amount);
    await putInStore('customers', customer);

    const transaction: CustomerTransaction = {
      id: `ctx-pay-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      customerId,
      date: new Date().toISOString(),
      type: 'payment_received',
      amount,
      note: note || 'Payment Received towards balance'
    };
    await putInStore('customer_transactions', transaction);
  }

  public async getCustomerTransactions(customerId?: string): Promise<CustomerTransaction[]> {
    const list = await getAllFromStore<CustomerTransaction>('customer_transactions');
    if (customerId) {
      return list
        .filter((t) => t.customerId === customerId)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }
    return list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }

  // --- EXPENSES ---
  public async getExpenses(): Promise<Expense[]> {
    const list = await getAllFromStore<Expense>('expenses');
    return list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }

  public async saveExpense(expense: Expense): Promise<void> {
    await putInStore('expenses', expense);
  }

  public async deleteExpense(id: string): Promise<void> {
    await deleteFromStore('expenses', id);
  }

  public async deleteExpenses(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('expenses', 'readwrite');
      const store = tx.objectStore('expenses');
      ids.forEach((id) => store.delete(id));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  public async deleteAllExpenses(): Promise<void> {
    await clearStore('expenses');
  }

  // --- SUPPLIERS & PURCHASES ---
  public async getSuppliers(): Promise<Supplier[]> {
    return getAllFromStore<Supplier>('suppliers');
  }

  public async saveSupplier(supplier: Supplier): Promise<void> {
    await putInStore('suppliers', supplier);
  }

  public async deleteSupplier(id: string): Promise<void> {
    await deleteFromStore('suppliers', id);
  }

  public async getPurchases(): Promise<PurchaseOrder[]> {
    const list = await getAllFromStore<PurchaseOrder>('purchases');
    return list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }

  public async createPurchaseOrder(po: PurchaseOrder): Promise<void> {
    await putInStore('purchases', po);

    // Increase stock for purchased items
    for (const item of po.items) {
      if (item.productId) {
        await this.adjustProductStock(
          item.productId,
          item.quantity,
          'purchase',
          `Purchase Order #${po.invoiceNumber} from ${po.supplierName}`
        );
      }
    }

    // Update supplier balance if pending
    if (po.paymentStatus === 'pending') {
      const suppliers = await this.getSuppliers();
      const sup = suppliers.find((s) => s.id === po.supplierId);
      if (sup) {
        sup.outstandingBalance = (sup.outstandingBalance || 0) + po.totalAmount;
        await putInStore('suppliers', sup);
      }
    }
  }

  // --- STOCK ADJUSTMENT LOGS ---
  public async getStockAdjustments(): Promise<StockAdjustment[]> {
    const list = await getAllFromStore<StockAdjustment>('stock_adjustments');
    return list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }

  // --- SETTINGS ---
  public async getSettings(): Promise<BusinessSettings | null> {
    const list = await getAllFromStore<{ id: string; settings: BusinessSettings }>('settings');
    if (list.length > 0 && list[0].settings) {
      const merged: BusinessSettings = { ...DEFAULT_SETTINGS, ...list[0].settings };
      if (
        typeof window !== 'undefined' &&
        merged.loyaltyRatePercent === 0.5 &&
        !window.localStorage.getItem('dulcian_loyalty_rate_5_migrated')
      ) {
        merged.loyaltyRatePercent = 5;
        await this.saveSettings(merged);
        window.localStorage.setItem('dulcian_loyalty_rate_5_migrated', 'true');
      }
      return merged;
    }
    return DEFAULT_SETTINGS;
  }

  public async saveSettings(settings: BusinessSettings): Promise<void> {
    await putInStore('settings', { id: 'main_settings', settings });
  }

  // --- BACKUP & RESTORE ---
  public async exportCompleteDatabaseJSON(): Promise<string> {
    const [products, categories, combos, invoices, customers, customerTransactions, expenses, suppliers, purchases, stockAdjustments, settings] =
      await Promise.all([
        this.getProducts(),
        this.getCategories(),
        this.getCombos(),
        this.getInvoices(),
        this.getCustomers(),
        this.getCustomerTransactions(),
        this.getExpenses(),
        this.getSuppliers(),
        this.getPurchases(),
        this.getStockAdjustments(),
        this.getSettings()
      ]);

    const backupPayload = {
      app: 'DULCIAN POS',
      version: '1.0',
      exportedAt: new Date().toISOString(),
      data: {
        products,
        categories,
        combos,
        invoices,
        customers,
        customerTransactions,
        expenses,
        suppliers,
        purchases,
        stockAdjustments,
        settings
      }
    };

    return JSON.stringify(backupPayload, null, 2);
  }

  public async importDatabaseJSON(jsonString: string): Promise<boolean> {
    try {
      const parsed = JSON.parse(jsonString);
      if (!parsed.data) throw new Error('Invalid backup file format');

      const { data } = parsed;
      if (Array.isArray(data.products)) {
        await clearStore('products');
        await bulkPutInStore('products', data.products);
      }
      if (Array.isArray(data.categories)) {
        await clearStore('categories');
        await bulkPutInStore('categories', data.categories);
      }
      if (Array.isArray(data.combos)) {
        await clearStore('combos');
        await bulkPutInStore('combos', data.combos);
      }
      if (Array.isArray(data.invoices)) {
        await clearStore('invoices');
        await bulkPutInStore('invoices', data.invoices);
      }
      if (Array.isArray(data.customers)) {
        await clearStore('customers');
        await bulkPutInStore('customers', data.customers);
      }
      if (Array.isArray(data.customerTransactions)) {
        await clearStore('customer_transactions');
        await bulkPutInStore('customer_transactions', data.customerTransactions);
      }
      if (Array.isArray(data.expenses)) {
        await clearStore('expenses');
        await bulkPutInStore('expenses', data.expenses);
      }
      if (Array.isArray(data.suppliers)) {
        await clearStore('suppliers');
        await bulkPutInStore('suppliers', data.suppliers);
      }
      if (Array.isArray(data.purchases)) {
        await clearStore('purchases');
        await bulkPutInStore('purchases', data.purchases);
      }
      if (Array.isArray(data.stockAdjustments)) {
        await clearStore('stock_adjustments');
        await bulkPutInStore('stock_adjustments', data.stockAdjustments);
      }
      if (data.settings) {
        await this.saveSettings(data.settings);
      }

      return true;
    } catch (e) {
      console.error('Failed to import database JSON:', e);
      return false;
    }
  }

  // Mirror live cloud snapshots into local IndexedDB cache for offline resilience
  public async mirrorCollectionToCache<T>(storeName: string, items: T[]): Promise<void> {
    try {
      await clearStore(storeName);
      if (items.length > 0) {
        await bulkPutInStore(storeName, items);
      }
    } catch (err) {
      console.error(`Failed to mirror ${storeName} to local cache:`, err);
    }
  }

  // Reset to initial factory defaults
  public async resetToDefaults(): Promise<void> {
    await clearStore('products');
    await clearStore('categories');
    await clearStore('combos');
    await clearStore('invoices');
    await clearStore('customers');
    await clearStore('customer_transactions');
    await clearStore('expenses');
    await clearStore('suppliers');
    await clearStore('purchases');
    await clearStore('stock_adjustments');
    await clearStore('settings');

    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(INITIAL_SEED_KEY);
      window.localStorage.removeItem(COMBO_SEED_KEY);
    }

    this.initialized = false;
    await this.init();
  }
}

export const db = new POSDatabase();
