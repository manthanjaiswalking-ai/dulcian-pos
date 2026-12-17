/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  onSnapshot,
  query,
  where,
  limit,
  serverTimestamp,
  deleteField,
  Unsubscribe
} from 'firebase/firestore';
import { firestoreDb, handleFirestoreError, OperationType } from '../firebase';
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
  StockAdjustment,
  BusinessSettings,
  Combo
} from '../types';
import { DEFAULT_SETTINGS } from './indexedDB';
import { DEFAULT_CATEGORIES, DEFAULT_PRODUCTS, OFFICIAL_MENU_VERSION } from './menuData';
import { DEFAULT_COMBOS, LEGACY_STARTER_COMBO_ID } from './comboSeed';
import { extractProductQuantitiesFromItems } from '../utils/comboUtils';

export interface StoreSnapshotPayload {
  products: Product[];
  categories: Category[];
  combos: Combo[];
  invoices: Invoice[];
  customers: Customer[];
  transactions: CustomerTransaction[];
  expenses: Expense[];
  suppliers: Supplier[];
  purchases: PurchaseOrder[];
  stockAdjustments: StockAdjustment[];
  settings: BusinessSettings;
}

export interface CloudSyncCallbacks {
  onSettings: (settings: BusinessSettings) => void;
  onCategories: (categories: Category[]) => void;
  onProducts: (products: Product[]) => void;
  onCombos: (combos: Combo[]) => void;
  onInvoices: (invoices: Invoice[]) => void;
  onCustomers: (customers: Customer[]) => void;
  onTransactions: (transactions: CustomerTransaction[]) => void;
  onExpenses: (expenses: Expense[]) => void;
  onSuppliers: (suppliers: Supplier[]) => void;
  onPurchases: (purchases: PurchaseOrder[]) => void;
  onStockAdjustments: (adjustments: StockAdjustment[]) => void;
}

// Sanitize document ID to strictly satisfy ^[a-zA-Z0-9_\-]+$ (1..128 chars)
export function sanitizeDocId(rawId: string, prefix: string = 'doc'): string {
  const cleaned = String(rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  return cleaned.length > 0 ? cleaned : `${prefix}-${Date.now()}`;
}

function clampString(val: unknown, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function clampOptionalString(val: unknown, maxLen: number): string | undefined {
  if (val === undefined || val === null) return undefined;
  const s = String(val).trim().slice(0, maxLen);
  return s.length > 0 ? s : undefined;
}

function nonNegativeNumber(val: unknown, fallback: number = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return n;
}

function finiteNumber(val: unknown, fallback: number = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

// Recursively remove undefined keys so Firestore never rejects payloads
function stripUndefined<T>(obj: T): T {
  if (Array.isArray(obj)) {
    return obj.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (obj !== null && typeof obj === 'object') {
    const proto = Object.getPrototypeOf(obj);
    if (proto !== Object.prototype && proto !== null) {
      return obj;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return obj;
}

function buildCategoryDoc(uid: string, cat: Category, isUpdate: boolean) {
  const id = sanitizeDocId(cat.id, 'cat');
  const base: Record<string, unknown> = {
    name: clampString(cat.name || 'Category', 100),
    sortOrder: finiteNumber(cat.sortOrder, 0),
    updatedAt: serverTimestamp()
  };
  const icon = clampOptionalString(cat.icon, 16);
  if (icon) base.icon = icon;
  if (cat.parentId) base.parentId = sanitizeDocId(cat.parentId, 'cat');

  if (!isUpdate) {
    base.id = id;
    base.ownerId = uid;
    base.createdAt = serverTimestamp();
  }
  return { id, data: stripUndefined(base) };
}

function buildProductDoc(uid: string, prod: Product, isUpdate: boolean) {
  const id = sanitizeDocId(prod.id, 'prod');
  const base: Record<string, unknown> = {
    name: clampString(prod.name || 'Item', 160),
    categoryId: sanitizeDocId(prod.categoryId || 'cat-waffles', 'cat'),
    price: nonNegativeNumber(prod.price, 0),
    costPrice: nonNegativeNumber(prod.costPrice, 0),
    gstRate: Math.min(100, nonNegativeNumber(prod.gstRate, 5)),
    trackStock: Boolean(prod.trackStock),
    stockQty: nonNegativeNumber(prod.stockQty, 0),
    minStockAlert: nonNegativeNumber(prod.minStockAlert, 10),
    isAvailable: prod.isAvailable !== false,
    updatedAt: serverTimestamp()
  };
  const image = clampOptionalString(prod.image, 600);
  if (image) base.image = image;
  const description = clampOptionalString(prod.description, 400);
  if (description) base.description = description;
  const barcode = clampOptionalString(prod.barcode, 80);
  if (barcode) base.barcode = barcode;
  if (Array.isArray(prod.variants) && prod.variants.length > 0) {
    base.variants = prod.variants.slice(0, 20).map((v) => ({
      id: sanitizeDocId(v.id, 'v'),
      name: clampString(v.name, 80),
      priceDelta: finiteNumber(v.priceDelta, 0)
    }));
  }
  if (Array.isArray(prod.addons) && prod.addons.length > 0) {
    base.addons = prod.addons.slice(0, 50).map((a) => ({
      id: sanitizeDocId(a.id, 'a'),
      name: clampString(a.name, 80),
      price: nonNegativeNumber(a.price, 0)
    }));
  }

  if (!isUpdate) {
    base.id = id;
    base.ownerId = uid;
    base.createdAt = serverTimestamp();
  }
  return { id, data: stripUndefined(base) };
}

function buildComboDoc(uid: string, combo: Combo, isUpdate: boolean) {
  const id = sanitizeDocId(combo.id, 'combo');
  const base: Record<string, unknown> = {
    name: clampString(combo.name || 'Custom Combo', 160),
    basePrice: nonNegativeNumber(combo.basePrice, 0),
    isActive: combo.isActive !== false,
    groups: (combo.groups || []).slice(0, 30).map((g) => ({
      id: sanitizeDocId(g.id, 'cg'),
      title: clampString(g.title || 'Choose Item', 100),
      minSelect: Math.max(0, Math.floor(nonNegativeNumber(g.minSelect, 1))),
      maxSelect: Math.max(1, Math.floor(nonNegativeNumber(g.maxSelect, 1))),
      allowSubstitution: g.allowSubstitution !== false,
      items: (g.items || []).slice(0, 80).map((opt) => ({
        id: sanitizeDocId(opt.id, 'coi'),
        productId: sanitizeDocId(opt.productId, 'prod'),
        productName: clampString(opt.productName || 'Item', 160),
        extraCharge: nonNegativeNumber(opt.extraCharge, 0),
        isAvailable: opt.isAvailable !== false
      }))
    })),
    updatedAt: serverTimestamp()
  };

  const description = clampOptionalString(combo.description, 400);
  const image = clampOptionalString(combo.image, 600);
  const startDate = clampOptionalString(combo.startDate, 32);
  const endDate = clampOptionalString(combo.endDate, 32);
  const startTime = clampOptionalString(combo.startTime, 32);
  const endTime = clampOptionalString(combo.endTime, 32);
  const safeVariations =
    Array.isArray(combo.variations) && combo.variations.length > 0
      ? combo.variations.slice(0, 20).map((v) => ({
          id: sanitizeDocId(v.id, 'cv'),
          name: clampString(v.name || 'Regular', 80),
          price: nonNegativeNumber(v.price, 0)
        }))
      : undefined;

  if (isUpdate) {
    base.description = description ?? deleteField();
    base.image = image ?? deleteField();
    base.startDate = startDate ?? deleteField();
    base.endDate = endDate ?? deleteField();
    base.startTime = startTime ?? deleteField();
    base.endTime = endTime ?? deleteField();
    base.variations = safeVariations ?? deleteField();
  } else {
    if (description) base.description = description;
    if (image) base.image = image;
    if (startDate) base.startDate = startDate;
    if (endDate) base.endDate = endDate;
    if (startTime) base.startTime = startTime;
    if (endTime) base.endTime = endTime;
    if (safeVariations) base.variations = safeVariations;
    base.id = id;
    base.ownerId = uid;
    base.createdAt = serverTimestamp();
  }

  return { id, data: stripUndefined(base) };
}

function buildInvoiceDoc(uid: string, inv: Invoice) {
  const id = sanitizeDocId(inv.id, 'inv');
  const safeItems = (inv.items || []).slice(0, 100).map((item) => stripUndefined({ ...item }));
  const base: Record<string, unknown> = {
    id,
    ownerId: uid,
    invoiceNumber: clampString(inv.invoiceNumber || id, 64),
    date: clampString(inv.date || new Date().toISOString(), 64),
    orderType: inv.orderType === 'takeaway' ? 'takeaway' : 'dine_in',
    items: safeItems.length > 0 ? safeItems : [{ productName: 'Item', quantity: 1, unitPrice: 0 }],
    subtotal: nonNegativeNumber(inv.subtotal, 0),
    discountType: inv.discountType === 'percentage' ? 'percentage' : 'flat',
    discountValue: nonNegativeNumber(inv.discountValue, 0),
    totalDiscount: nonNegativeNumber(inv.totalDiscount, 0),
    taxDetails: {
      cgst: nonNegativeNumber(inv.taxDetails?.cgst, 0),
      sgst: nonNegativeNumber(inv.taxDetails?.sgst, 0),
      totalTax: nonNegativeNumber(inv.taxDetails?.totalTax, 0)
    },
    grandTotal: nonNegativeNumber(inv.grandTotal, 0),
    roundOff: finiteNumber(inv.roundOff, 0),
    paymentMethod: ['cash', 'upi', 'card', 'split', 'credit'].includes(inv.paymentMethod)
      ? inv.paymentMethod
      : 'cash',
    paymentStatus: inv.paymentStatus === 'pending' ? 'pending' : 'paid',
    amountReceived: nonNegativeNumber(inv.amountReceived, 0),
    changeDue: nonNegativeNumber(inv.changeDue, 0),
    costTotal: nonNegativeNumber(inv.costTotal, 0),
    profit: finiteNumber(inv.profit, 0),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  const customerName = clampOptionalString(inv.customerName, 120);
  if (customerName) base.customerName = customerName;
  const customerPhone = clampOptionalString(inv.customerPhone, 32);
  if (customerPhone) base.customerPhone = customerPhone;
  if (inv.customerId) base.customerId = sanitizeDocId(inv.customerId, 'cust');
  if (inv.splitDetails) {
    base.splitDetails = {
      cash: nonNegativeNumber(inv.splitDetails.cash, 0),
      upi: nonNegativeNumber(inv.splitDetails.upi, 0),
      card: nonNegativeNumber(inv.splitDetails.card, 0)
    };
  }
  const notes = clampOptionalString(inv.notes, 300);
  if (notes) base.notes = notes;
  if (inv.kitchenStatus === 'preparing' || inv.kitchenStatus === 'done') {
    base.kitchenStatus = inv.kitchenStatus;
  }
  const kitchenCompletedAt = clampOptionalString(inv.kitchenCompletedAt, 64);
  if (kitchenCompletedAt) base.kitchenCompletedAt = kitchenCompletedAt;
  if (inv.loyaltyPointsRedeemed !== undefined) {
    base.loyaltyPointsRedeemed = nonNegativeNumber(inv.loyaltyPointsRedeemed, 0);
  }
  if (inv.loyaltyDiscount !== undefined) {
    base.loyaltyDiscount = nonNegativeNumber(inv.loyaltyDiscount, 0);
  }
  if (inv.loyaltyPointsEarned !== undefined) {
    base.loyaltyPointsEarned = nonNegativeNumber(inv.loyaltyPointsEarned, 0);
  }
  if (inv.loyaltyPointsBalanceAfter !== undefined) {
    base.loyaltyPointsBalanceAfter = nonNegativeNumber(inv.loyaltyPointsBalanceAfter, 0);
  }

  return { id, data: stripUndefined(base) };
}

function buildInvoiceUpdateData(inv: Invoice): Record<string, unknown> {
  const safeItems = (inv.items || []).slice(0, 100).map((item) => stripUndefined({ ...item }));
  const data: Record<string, unknown> = {
    date: clampString(inv.date || new Date().toISOString(), 64),
    orderType: inv.orderType === 'takeaway' ? 'takeaway' : 'dine_in',
    items: safeItems.length > 0 ? safeItems : [{ productName: 'Item', quantity: 1, unitPrice: 0 }],
    subtotal: nonNegativeNumber(inv.subtotal, 0),
    discountType: inv.discountType === 'percentage' ? 'percentage' : 'flat',
    discountValue: nonNegativeNumber(inv.discountValue, 0),
    totalDiscount: nonNegativeNumber(inv.totalDiscount, 0),
    taxDetails: {
      cgst: nonNegativeNumber(inv.taxDetails?.cgst, 0),
      sgst: nonNegativeNumber(inv.taxDetails?.sgst, 0),
      totalTax: nonNegativeNumber(inv.taxDetails?.totalTax, 0)
    },
    grandTotal: nonNegativeNumber(inv.grandTotal, 0),
    roundOff: finiteNumber(inv.roundOff, 0),
    paymentMethod: ['cash', 'upi', 'card', 'split', 'credit'].includes(inv.paymentMethod)
      ? inv.paymentMethod
      : 'cash',
    paymentStatus: inv.paymentStatus === 'pending' ? 'pending' : 'paid',
    amountReceived: nonNegativeNumber(inv.amountReceived, 0),
    changeDue: nonNegativeNumber(inv.changeDue, 0),
    costTotal: nonNegativeNumber(inv.costTotal, 0),
    profit: finiteNumber(inv.profit, 0),
    updatedAt: serverTimestamp()
  };

  const customerName = clampOptionalString(inv.customerName, 120);
  data.customerName = customerName ?? deleteField();

  const customerPhone = clampOptionalString(inv.customerPhone, 32);
  data.customerPhone = customerPhone ?? deleteField();

  data.customerId = inv.customerId ? sanitizeDocId(inv.customerId, 'cust') : deleteField();

  if (inv.paymentMethod === 'split' && inv.splitDetails) {
    data.splitDetails = {
      cash: nonNegativeNumber(inv.splitDetails.cash, 0),
      upi: nonNegativeNumber(inv.splitDetails.upi, 0),
      card: nonNegativeNumber(inv.splitDetails.card, 0)
    };
  } else {
    data.splitDetails = deleteField();
  }

  const notes = clampOptionalString(inv.notes, 300);
  data.notes = notes ?? deleteField();

  data.kitchenStatus =
    inv.kitchenStatus === 'preparing' || inv.kitchenStatus === 'done'
      ? inv.kitchenStatus
      : deleteField();

  const kitchenCompletedAt = clampOptionalString(inv.kitchenCompletedAt, 64);
  data.kitchenCompletedAt = kitchenCompletedAt ?? deleteField();

  data.loyaltyPointsRedeemed =
    inv.loyaltyPointsRedeemed !== undefined
      ? nonNegativeNumber(inv.loyaltyPointsRedeemed, 0)
      : deleteField();
  data.loyaltyDiscount =
    inv.loyaltyDiscount !== undefined ? nonNegativeNumber(inv.loyaltyDiscount, 0) : deleteField();
  data.loyaltyPointsEarned =
    inv.loyaltyPointsEarned !== undefined
      ? nonNegativeNumber(inv.loyaltyPointsEarned, 0)
      : deleteField();
  data.loyaltyPointsBalanceAfter =
    inv.loyaltyPointsBalanceAfter !== undefined
      ? nonNegativeNumber(inv.loyaltyPointsBalanceAfter, 0)
      : deleteField();

  return data;
}

function buildCustomerDoc(uid: string, cust: Customer, isUpdate: boolean) {
  const id = sanitizeDocId(cust.id, 'cust');
  const nowIso = new Date().toISOString();
  const base: Record<string, unknown> = {
    name: clampString(cust.name || 'Customer', 120),
    phone: clampString(cust.phone || '0000000000', 32),
    balance: nonNegativeNumber(cust.balance, 0),
    totalSpend: nonNegativeNumber(cust.totalSpend, 0),
    totalOrders: nonNegativeNumber(cust.totalOrders, 0),
    lastVisitedAt: clampString(cust.lastVisitedAt || nowIso, 64),
    updatedAt: serverTimestamp()
  };
  const email = clampOptionalString(cust.email, 160);
  if (email) base.email = email;
  const address = clampOptionalString(cust.address, 300);
  if (address) base.address = address;
  if (cust.loyaltyPoints !== undefined) {
    base.loyaltyPoints = nonNegativeNumber(cust.loyaltyPoints, 0);
  }

  if (!isUpdate) {
    base.id = id;
    base.ownerId = uid;
    base.createdAtIso = clampString(cust.createdAt || nowIso, 64);
    base.createdAt = serverTimestamp();
  }
  return { id, data: stripUndefined(base) };
}

function buildCustomerTransactionDoc(uid: string, txn: CustomerTransaction) {
  const id = sanitizeDocId(txn.id, 'ctx');
  const base: Record<string, unknown> = {
    id,
    ownerId: uid,
    customerId: sanitizeDocId(txn.customerId, 'cust'),
    date: clampString(txn.date || new Date().toISOString(), 64),
    type: ['invoice', 'payment_received', 'adjustment'].includes(txn.type)
      ? txn.type
      : 'invoice',
    amount: nonNegativeNumber(txn.amount, 0),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };
  const invoiceNumber = clampOptionalString(txn.invoiceNumber, 64);
  if (invoiceNumber) base.invoiceNumber = invoiceNumber;
  const note = clampOptionalString(txn.note, 300);
  if (note) base.note = note;
  return { id, data: stripUndefined(base) };
}

function buildExpenseDoc(uid: string, exp: Expense, isUpdate: boolean) {
  const id = sanitizeDocId(exp.id, 'exp');
  const validCategories = [
    'raw_materials',
    'electricity',
    'rent',
    'salaries',
    'packaging',
    'delivery',
    'maintenance',
    'other'
  ];
  const validPayments = ['cash', 'upi', 'card', 'bank_transfer'];
  const base: Record<string, unknown> = {
    date: clampString(exp.date || new Date().toISOString(), 64),
    category: validCategories.includes(exp.category) ? exp.category : 'other',
    categoryName: clampString(exp.categoryName || 'Other', 80),
    amount: nonNegativeNumber(exp.amount, 0),
    paymentMethod: validPayments.includes(exp.paymentMethod) ? exp.paymentMethod : 'cash',
    description: clampString(exp.description || 'Expense', 300),
    updatedAt: serverTimestamp()
  };
  const paidTo = clampOptionalString(exp.paidTo, 120);
  if (paidTo) base.paidTo = paidTo;
  if (!isUpdate) {
    base.id = id;
    base.ownerId = uid;
    base.createdAt = serverTimestamp();
  }
  return { id, data: stripUndefined(base) };
}

function buildSupplierDoc(uid: string, sup: Supplier, isUpdate: boolean) {
  const id = sanitizeDocId(sup.id, 'sup');
  const base: Record<string, unknown> = {
    name: clampString(sup.name || 'Supplier', 120),
    phone: clampString(sup.phone || '0000000000', 32),
    outstandingBalance: nonNegativeNumber(sup.outstandingBalance, 0),
    updatedAt: serverTimestamp()
  };
  const email = clampOptionalString(sup.email, 160);
  if (email) base.email = email;
  const address = clampOptionalString(sup.address, 300);
  if (address) base.address = address;
  const companyName = clampOptionalString(sup.companyName, 160);
  if (companyName) base.companyName = companyName;
  const gstin = clampOptionalString(sup.gstin, 32);
  if (gstin) base.gstin = gstin;
  if (!isUpdate) {
    base.id = id;
    base.ownerId = uid;
    base.createdAt = serverTimestamp();
  }
  return { id, data: stripUndefined(base) };
}

function buildPurchaseOrderDoc(uid: string, po: PurchaseOrder) {
  const id = sanitizeDocId(po.id, 'po');
  const safeItems = (po.items || []).slice(0, 100).map((it) => stripUndefined({ ...it }));
  const base: Record<string, unknown> = {
    id,
    ownerId: uid,
    invoiceNumber: clampString(po.invoiceNumber || id, 64),
    date: clampString(po.date || new Date().toISOString(), 64),
    supplierId: sanitizeDocId(po.supplierId, 'sup'),
    supplierName: clampString(po.supplierName || 'Supplier', 160),
    items: safeItems.length > 0 ? safeItems : [{ productName: 'Stock', quantity: 1, unitCost: 0, total: 0 }],
    totalAmount: nonNegativeNumber(po.totalAmount, 0),
    paymentStatus: po.paymentStatus === 'pending' ? 'pending' : 'paid',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };
  const paymentMethod = clampOptionalString(po.paymentMethod, 40);
  if (paymentMethod) base.paymentMethod = paymentMethod;
  const notes = clampOptionalString(po.notes, 300);
  if (notes) base.notes = notes;
  return { id, data: stripUndefined(base) };
}

function buildStockAdjustmentDoc(uid: string, adj: StockAdjustment) {
  const id = sanitizeDocId(adj.id, 'adj');
  const validTypes = ['addition', 'reduction', 'wastage', 'purchase'];
  const base: Record<string, unknown> = {
    id,
    ownerId: uid,
    date: clampString(adj.date || new Date().toISOString(), 64),
    productId: sanitizeDocId(adj.productId, 'prod'),
    productName: clampString(adj.productName || 'Item', 160),
    type: validTypes.includes(adj.type) ? adj.type : 'addition',
    quantityChange: finiteNumber(adj.quantityChange, 0),
    previousQty: nonNegativeNumber(adj.previousQty, 0),
    newQty: nonNegativeNumber(adj.newQty, 0),
    reason: clampString(adj.reason || 'Stock adjustment', 300),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };
  return { id, data: stripUndefined(base) };
}

// Helper to commit an array of (ref, data) operations in chunks of 350
async function commitChunkedWrites(
  ops: Array<{ type: 'set' | 'update' | 'delete'; ref: ReturnType<typeof doc>; data?: Record<string, unknown> }>
): Promise<void> {
  const CHUNK_SIZE = 350;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const batch = writeBatch(firestoreDb);
    const slice = ops.slice(i, i + CHUNK_SIZE);
    for (const op of slice) {
      if (op.type === 'set' && op.data) {
        batch.set(op.ref, op.data);
      } else if (op.type === 'update' && op.data) {
        batch.update(op.ref, op.data);
      } else if (op.type === 'delete') {
        batch.delete(op.ref);
      }
    }
    await batch.commit();
  }
}

// Convert Firestore Customer doc back to local Customer interface
function mapCustomerFromDoc(raw: Record<string, unknown>): Customer {
  return {
    id: String(raw.id || ''),
    name: String(raw.name || ''),
    phone: String(raw.phone || ''),
    email: raw.email ? String(raw.email) : undefined,
    address: raw.address ? String(raw.address) : undefined,
    balance: Number(raw.balance || 0),
    loyaltyPoints: raw.loyaltyPoints !== undefined ? Number(raw.loyaltyPoints) : 0,
    totalSpend: Number(raw.totalSpend || 0),
    totalOrders: Number(raw.totalOrders || 0),
    createdAt: String(raw.createdAtIso || raw.lastVisitedAt || new Date().toISOString()),
    lastVisitedAt: String(raw.lastVisitedAt || new Date().toISOString())
  };
}

// First-time store bootstrap: uploads current local data ONLY if stores/{uid} does not yet exist
export async function ensureStoreInitialized(
  uid: string,
  email: string,
  localSnapshot: StoreSnapshotPayload
): Promise<{ createdNewStore: boolean }> {
  const storePath = `stores/${uid}`;
  const storeRef = doc(firestoreDb, 'stores', uid);
  try {
    const storeSnap = await getDoc(storeRef);
    if (storeSnap.exists()) {
      return { createdNewStore: false };
    }

    // Create root store document first
    await setDoc(storeRef, {
      ownerId: uid,
      ownerEmail: clampString(email || 'owner@dulcian.pos', 200),
      businessName: clampString(localSnapshot.settings.businessName || 'DULCIAN', 120),
      settings: stripUndefined({ ...DEFAULT_SETTINGS, ...localSnapshot.settings }),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    // Seed all current local collections to the new cloud store
    const ops: Array<{ type: 'set'; ref: ReturnType<typeof doc>; data: Record<string, unknown> }> = [];

    for (const cat of localSnapshot.categories) {
      const { id, data } = buildCategoryDoc(uid, cat, false);
      ops.push({ type: 'set', ref: doc(firestoreDb, 'stores', uid, 'categories', id), data });
    }
    for (const prod of localSnapshot.products) {
      const { id, data } = buildProductDoc(uid, prod, false);
      ops.push({ type: 'set', ref: doc(firestoreDb, 'stores', uid, 'products', id), data });
    }
    for (const combo of localSnapshot.combos || []) {
      const { id, data } = buildComboDoc(uid, combo, false);
      ops.push({ type: 'set', ref: doc(firestoreDb, 'stores', uid, 'combos', id), data });
    }
    for (const inv of localSnapshot.invoices) {
      const { id, data } = buildInvoiceDoc(uid, inv);
      ops.push({ type: 'set', ref: doc(firestoreDb, 'stores', uid, 'invoices', id), data });
    }
    for (const cust of localSnapshot.customers) {
      const { id, data } = buildCustomerDoc(uid, cust, false);
      ops.push({ type: 'set', ref: doc(firestoreDb, 'stores', uid, 'customers', id), data });
    }
    for (const txn of localSnapshot.transactions) {
      const { id, data } = buildCustomerTransactionDoc(uid, txn);
      ops.push({ type: 'set', ref: doc(firestoreDb, 'stores', uid, 'customer_transactions', id), data });
    }
    for (const exp of localSnapshot.expenses) {
      const { id, data } = buildExpenseDoc(uid, exp, false);
      ops.push({ type: 'set', ref: doc(firestoreDb, 'stores', uid, 'expenses', id), data });
    }
    for (const sup of localSnapshot.suppliers) {
      const { id, data } = buildSupplierDoc(uid, sup, false);
      ops.push({ type: 'set', ref: doc(firestoreDb, 'stores', uid, 'suppliers', id), data });
    }
    for (const po of localSnapshot.purchases) {
      const { id, data } = buildPurchaseOrderDoc(uid, po);
      ops.push({ type: 'set', ref: doc(firestoreDb, 'stores', uid, 'purchases', id), data });
    }
    for (const adj of localSnapshot.stockAdjustments) {
      const { id, data } = buildStockAdjustmentDoc(uid, adj);
      ops.push({ type: 'set', ref: doc(firestoreDb, 'stores', uid, 'stock_adjustments', id), data });
    }

    await commitChunkedWrites(ops);
    return { createdNewStore: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, storePath);
  }
}

// Synchronize existing cloud store menu with the official menu version:
// Adds new official categories/products, updates prices/variants/addons, preserves stock counts on kept items,
// and deletes discontinued menu categories/items no longer in the official menu.
export async function syncOfficialMenuCatalogIfNeeded(
  uid: string,
  email: string
): Promise<void> {
  const storePath = `stores/${uid}`;
  const storeRef = doc(firestoreDb, 'stores', uid);
  try {
    const storeSnap = await getDoc(storeRef);
    if (!storeSnap.exists()) return;

    const storeData = storeSnap.data() || {};
    const currentSettings =
      storeData.settings && typeof storeData.settings === 'object'
        ? (storeData.settings as BusinessSettings)
        : DEFAULT_SETTINGS;

    if (currentSettings.menuCatalogVersion === OFFICIAL_MENU_VERSION) {
      return;
    }

    const [catSnap, prodSnap] = await Promise.all([
      getDocs(
        query(collection(firestoreDb, 'stores', uid, 'categories'), where('ownerId', '==', uid), limit(150))
      ),
      getDocs(
        query(collection(firestoreDb, 'stores', uid, 'products'), where('ownerId', '==', uid), limit(500))
      )
    ]);

    const existingCatIds = new Set(catSnap.docs.map((d) => d.id));
    const existingProdMap = new Map<string, Record<string, unknown>>(
      prodSnap.docs.map((d) => [d.id, d.data() as Record<string, unknown>])
    );

    const officialCatIds = new Set(DEFAULT_CATEGORIES.map((c) => sanitizeDocId(c.id, 'cat')));
    const officialProdIds = new Set(DEFAULT_PRODUCTS.map((p) => sanitizeDocId(p.id, 'prod')));

    const ops: Array<{
      type: 'set' | 'update' | 'delete';
      ref: ReturnType<typeof doc>;
      data?: Record<string, unknown>;
    }> = [];

    // 1. Delete discontinued categories
    for (const d of catSnap.docs) {
      if (!officialCatIds.has(d.id)) {
        ops.push({ type: 'delete', ref: d.ref });
      }
    }

    // 2. Delete discontinued products (e.g., Kathi Roll, Sandwich, Blueberry Shake, Strawberry Mint Mocktail)
    for (const d of prodSnap.docs) {
      if (!officialProdIds.has(d.id)) {
        ops.push({ type: 'delete', ref: d.ref });
      }
    }

    // 3. Upsert official categories
    for (const cat of DEFAULT_CATEGORIES) {
      const docId = sanitizeDocId(cat.id, 'cat');
      const exists = existingCatIds.has(docId);
      const { id, data } = buildCategoryDoc(uid, cat, exists);
      ops.push({
        type: exists ? 'update' : 'set',
        ref: doc(firestoreDb, 'stores', uid, 'categories', id),
        data
      });
    }

    // 4. Upsert official products while preserving current stock/availability/image for retained items
    for (const prod of DEFAULT_PRODUCTS) {
      const docId = sanitizeDocId(prod.id, 'prod');
      const prev = existingProdMap.get(docId);
      const exists = Boolean(prev);
      const mergedProd: Product = prev
        ? {
            ...prod,
            trackStock: prev.trackStock !== undefined ? Boolean(prev.trackStock) : prod.trackStock,
            stockQty: prev.stockQty !== undefined ? nonNegativeNumber(prev.stockQty, prod.stockQty) : prod.stockQty,
            minStockAlert:
              prev.minStockAlert !== undefined
                ? nonNegativeNumber(prev.minStockAlert, prod.minStockAlert)
                : prod.minStockAlert,
            isAvailable: prev.isAvailable !== undefined ? Boolean(prev.isAvailable) : prod.isAvailable,
            image: prev.image ? String(prev.image) : prod.image,
            barcode: prev.barcode ? String(prev.barcode) : prod.barcode
          }
        : prod;

      const { id, data } = buildProductDoc(uid, mergedProd, exists);
      ops.push({
        type: exists ? 'update' : 'set',
        ref: doc(firestoreDb, 'stores', uid, 'products', id),
        data
      });
    }

    await commitChunkedWrites(ops);

    await updateDoc(storeRef, {
      businessName: clampString(currentSettings.businessName || storeData.businessName || 'DULCIAN', 120),
      ownerEmail: clampString(email || storeData.ownerEmail || 'owner@dulcian.pos', 200),
      settings: stripUndefined({
        ...DEFAULT_SETTINGS,
        ...currentSettings,
        menuCatalogVersion: OFFICIAL_MENU_VERSION
      }),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, storePath);
  }
}

// One-time seed/migration of the two editable Pizza & Burger starter combos for existing cloud stores
export async function syncStarterComboIfEmpty(
  uid: string,
  _fallbackCombos: Combo[] = DEFAULT_COMBOS
): Promise<void> {
  const seedKey = `dulcian_cloud_combo_seed_v2_${uid}`;
  if (typeof window !== 'undefined' && window.localStorage.getItem(seedKey)) {
    return;
  }
  const comboPath = `stores/${uid}/combos`;
  try {
    const snap = await getDocs(
      query(collection(firestoreDb, 'stores', uid, 'combos'), where('ownerId', '==', uid), limit(30))
    );
    const existingIds = new Set(snap.docs.map((d) => d.id));
    const ops: Array<{
      type: 'set' | 'delete';
      ref: ReturnType<typeof doc>;
      data?: Record<string, unknown>;
    }> = [];

    if (existingIds.has(LEGACY_STARTER_COMBO_ID)) {
      ops.push({
        type: 'delete',
        ref: doc(firestoreDb, 'stores', uid, 'combos', LEGACY_STARTER_COMBO_ID)
      });
    }

    for (const combo of DEFAULT_COMBOS) {
      const sanitizedId = sanitizeDocId(combo.id, 'combo');
      if (!existingIds.has(sanitizedId)) {
        const { id, data } = buildComboDoc(uid, combo, false);
        ops.push({
          type: 'set',
          ref: doc(firestoreDb, 'stores', uid, 'combos', id),
          data
        });
      }
    }

    if (ops.length > 0) {
      await commitChunkedWrites(ops);
    }
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(seedKey, 'true');
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, comboPath);
  }
}

// Attach real-time onSnapshot listeners across all store collections
export function subscribeToStore(
  uid: string,
  callbacks: CloudSyncCallbacks,
  onSyncError?: (error: Error) => void
): Unsubscribe {
  const unsubs: Unsubscribe[] = [];

  const wrapErr = (operation: OperationType, path: string) => (err: unknown) => {
    try {
      handleFirestoreError(err, operation, path);
    } catch (wrapped) {
      if (onSyncError && wrapped instanceof Error) {
        onSyncError(wrapped);
      }
    }
  };

  // 1. Store root (Settings)
  const storePath = `stores/${uid}`;
  unsubs.push(
    onSnapshot(
      doc(firestoreDb, 'stores', uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (data?.settings && typeof data.settings === 'object') {
            callbacks.onSettings({ ...DEFAULT_SETTINGS, ...(data.settings as BusinessSettings) });
          }
        }
      },
      wrapErr(OperationType.GET, storePath)
    )
  );

  // 2. Categories
  const catPath = `stores/${uid}/categories`;
  unsubs.push(
    onSnapshot(
      query(collection(firestoreDb, 'stores', uid, 'categories'), where('ownerId', '==', uid), limit(150)),
      (snap) => {
        const list: Category[] = snap.docs
          .map((d) => {
            const raw = d.data();
            return {
              id: String(raw.id || d.id),
              name: String(raw.name || ''),
              icon: raw.icon ? String(raw.icon) : undefined,
              sortOrder: Number(raw.sortOrder || 0),
              parentId: raw.parentId ? String(raw.parentId) : undefined
            };
          })
          .sort((a, b) => a.sortOrder - b.sortOrder);
        callbacks.onCategories(list);
      },
      wrapErr(OperationType.LIST, catPath)
    )
  );

  // 3. Products
  const prodPath = `stores/${uid}/products`;
  unsubs.push(
    onSnapshot(
      query(collection(firestoreDb, 'stores', uid, 'products'), where('ownerId', '==', uid), limit(500)),
      (snap) => {
        const list: Product[] = snap.docs.map((d) => {
          const raw = d.data();
          return {
            id: String(raw.id || d.id),
            name: String(raw.name || ''),
            categoryId: String(raw.categoryId || ''),
            price: Number(raw.price || 0),
            costPrice: Number(raw.costPrice || 0),
            gstRate: Number(raw.gstRate ?? 5),
            trackStock: Boolean(raw.trackStock),
            stockQty: Number(raw.stockQty || 0),
            minStockAlert: Number(raw.minStockAlert || 10),
            image: raw.image ? String(raw.image) : undefined,
            description: raw.description ? String(raw.description) : undefined,
            isAvailable: raw.isAvailable !== false,
            barcode: raw.barcode ? String(raw.barcode) : undefined,
            variants: Array.isArray(raw.variants) ? raw.variants : undefined,
            addons: Array.isArray(raw.addons) ? raw.addons : undefined
          };
        });
        callbacks.onProducts(list);
      },
      wrapErr(OperationType.LIST, prodPath)
    )
  );

  // 3b. Combos
  const comboPath = `stores/${uid}/combos`;
  unsubs.push(
    onSnapshot(
      query(collection(firestoreDb, 'stores', uid, 'combos'), where('ownerId', '==', uid), limit(150)),
      (snap) => {
        const list: Combo[] = snap.docs
          .map((d) => {
            const raw = d.data();
            return {
              id: String(raw.id || d.id),
              name: String(raw.name || ''),
              description: raw.description ? String(raw.description) : undefined,
              image: raw.image ? String(raw.image) : undefined,
              basePrice: Number(raw.basePrice || 0),
              isActive: raw.isActive !== false,
              startDate: raw.startDate ? String(raw.startDate) : undefined,
              endDate: raw.endDate ? String(raw.endDate) : undefined,
              startTime: raw.startTime ? String(raw.startTime) : undefined,
              endTime: raw.endTime ? String(raw.endTime) : undefined,
              variations: Array.isArray(raw.variations) ? raw.variations : undefined,
              groups: Array.isArray(raw.groups) ? raw.groups : []
            } as Combo;
          })
          .sort((a, b) => a.name.localeCompare(b.name));
        callbacks.onCombos(list);
      },
      wrapErr(OperationType.LIST, comboPath)
    )
  );

  // 4. Invoices
  const invPath = `stores/${uid}/invoices`;
  unsubs.push(
    onSnapshot(
      query(collection(firestoreDb, 'stores', uid, 'invoices'), where('ownerId', '==', uid), limit(500)),
      (snap) => {
        const list: Invoice[] = snap.docs
          .map((d) => {
            const raw = d.data();
            return {
              id: String(raw.id || d.id),
              invoiceNumber: String(raw.invoiceNumber || ''),
              date: String(raw.date || ''),
              orderType: raw.orderType === 'takeaway' ? 'takeaway' : 'dine_in',
              kitchenStatus:
                raw.kitchenStatus === 'preparing' || raw.kitchenStatus === 'done'
                  ? raw.kitchenStatus
                  : undefined,
              kitchenCompletedAt: raw.kitchenCompletedAt ? String(raw.kitchenCompletedAt) : undefined,
              customerName: raw.customerName ? String(raw.customerName) : undefined,
              customerPhone: raw.customerPhone ? String(raw.customerPhone) : undefined,
              customerId: raw.customerId ? String(raw.customerId) : undefined,
              items: Array.isArray(raw.items) ? raw.items : [],
              subtotal: Number(raw.subtotal || 0),
              discountType: raw.discountType === 'percentage' ? 'percentage' : 'flat',
              discountValue: Number(raw.discountValue || 0),
              totalDiscount: Number(raw.totalDiscount || 0),
              taxDetails: {
                cgst: Number(raw.taxDetails?.cgst || 0),
                sgst: Number(raw.taxDetails?.sgst || 0),
                totalTax: Number(raw.taxDetails?.totalTax || 0)
              },
              grandTotal: Number(raw.grandTotal || 0),
              roundOff: Number(raw.roundOff || 0),
              paymentMethod: raw.paymentMethod || 'cash',
              splitDetails: raw.splitDetails || undefined,
              paymentStatus: raw.paymentStatus === 'pending' ? 'pending' : 'paid',
              amountReceived: Number(raw.amountReceived || 0),
              changeDue: Number(raw.changeDue || 0),
              costTotal: Number(raw.costTotal || 0),
              profit: Number(raw.profit || 0),
              notes: raw.notes ? String(raw.notes) : undefined,
              loyaltyPointsRedeemed:
                raw.loyaltyPointsRedeemed !== undefined ? Number(raw.loyaltyPointsRedeemed) : undefined,
              loyaltyDiscount:
                raw.loyaltyDiscount !== undefined ? Number(raw.loyaltyDiscount) : undefined,
              loyaltyPointsEarned:
                raw.loyaltyPointsEarned !== undefined ? Number(raw.loyaltyPointsEarned) : undefined,
              loyaltyPointsBalanceAfter:
                raw.loyaltyPointsBalanceAfter !== undefined
                  ? Number(raw.loyaltyPointsBalanceAfter)
                  : undefined
            } as Invoice;
          })
          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        callbacks.onInvoices(list);
      },
      wrapErr(OperationType.LIST, invPath)
    )
  );

  // 5. Customers
  const custPath = `stores/${uid}/customers`;
  unsubs.push(
    onSnapshot(
      query(collection(firestoreDb, 'stores', uid, 'customers'), where('ownerId', '==', uid), limit(500)),
      (snap) => {
        const list: Customer[] = snap.docs.map((d) =>
          mapCustomerFromDoc({ id: d.id, ...d.data() })
        );
        callbacks.onCustomers(list);
      },
      wrapErr(OperationType.LIST, custPath)
    )
  );

  // 6. Customer Transactions
  const txnPath = `stores/${uid}/customer_transactions`;
  unsubs.push(
    onSnapshot(
      query(
        collection(firestoreDb, 'stores', uid, 'customer_transactions'),
        where('ownerId', '==', uid),
        limit(500)
      ),
      (snap) => {
        const list: CustomerTransaction[] = snap.docs
          .map((d) => {
            const raw = d.data();
            return {
              id: String(raw.id || d.id),
              customerId: String(raw.customerId || ''),
              date: String(raw.date || ''),
              type: raw.type || 'invoice',
              amount: Number(raw.amount || 0),
              invoiceNumber: raw.invoiceNumber ? String(raw.invoiceNumber) : undefined,
              note: raw.note ? String(raw.note) : undefined
            } as CustomerTransaction;
          })
          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        callbacks.onTransactions(list);
      },
      wrapErr(OperationType.LIST, txnPath)
    )
  );

  // 7. Expenses
  const expPath = `stores/${uid}/expenses`;
  unsubs.push(
    onSnapshot(
      query(collection(firestoreDb, 'stores', uid, 'expenses'), where('ownerId', '==', uid), limit(400)),
      (snap) => {
        const list: Expense[] = snap.docs
          .map((d) => {
            const raw = d.data();
            return {
              id: String(raw.id || d.id),
              date: String(raw.date || ''),
              category: raw.category || 'other',
              categoryName: String(raw.categoryName || 'Other'),
              amount: Number(raw.amount || 0),
              paymentMethod: raw.paymentMethod || 'cash',
              description: String(raw.description || ''),
              paidTo: raw.paidTo ? String(raw.paidTo) : undefined
            } as Expense;
          })
          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        callbacks.onExpenses(list);
      },
      wrapErr(OperationType.LIST, expPath)
    )
  );

  // 8. Suppliers
  const supPath = `stores/${uid}/suppliers`;
  unsubs.push(
    onSnapshot(
      query(collection(firestoreDb, 'stores', uid, 'suppliers'), where('ownerId', '==', uid), limit(150)),
      (snap) => {
        const list: Supplier[] = snap.docs.map((d) => {
          const raw = d.data();
          return {
            id: String(raw.id || d.id),
            name: String(raw.name || ''),
            phone: String(raw.phone || ''),
            email: raw.email ? String(raw.email) : undefined,
            address: raw.address ? String(raw.address) : undefined,
            companyName: raw.companyName ? String(raw.companyName) : undefined,
            gstin: raw.gstin ? String(raw.gstin) : undefined,
            outstandingBalance: Number(raw.outstandingBalance || 0)
          };
        });
        callbacks.onSuppliers(list);
      },
      wrapErr(OperationType.LIST, supPath)
    )
  );

  // 9. Purchase Orders
  const poPath = `stores/${uid}/purchases`;
  unsubs.push(
    onSnapshot(
      query(collection(firestoreDb, 'stores', uid, 'purchases'), where('ownerId', '==', uid), limit(300)),
      (snap) => {
        const list: PurchaseOrder[] = snap.docs
          .map((d) => {
            const raw = d.data();
            return {
              id: String(raw.id || d.id),
              invoiceNumber: String(raw.invoiceNumber || ''),
              date: String(raw.date || ''),
              supplierId: String(raw.supplierId || ''),
              supplierName: String(raw.supplierName || ''),
              items: Array.isArray(raw.items) ? raw.items : [],
              totalAmount: Number(raw.totalAmount || 0),
              paymentStatus: raw.paymentStatus === 'pending' ? 'pending' : 'paid',
              paymentMethod: raw.paymentMethod ? String(raw.paymentMethod) : undefined,
              notes: raw.notes ? String(raw.notes) : undefined
            } as PurchaseOrder;
          })
          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        callbacks.onPurchases(list);
      },
      wrapErr(OperationType.LIST, poPath)
    )
  );

  // 10. Stock Adjustments
  const adjPath = `stores/${uid}/stock_adjustments`;
  unsubs.push(
    onSnapshot(
      query(
        collection(firestoreDb, 'stores', uid, 'stock_adjustments'),
        where('ownerId', '==', uid),
        limit(500)
      ),
      (snap) => {
        const list: StockAdjustment[] = snap.docs
          .map((d) => {
            const raw = d.data();
            return {
              id: String(raw.id || d.id),
              date: String(raw.date || ''),
              productId: String(raw.productId || ''),
              productName: String(raw.productName || ''),
              type: raw.type || 'addition',
              quantityChange: Number(raw.quantityChange || 0),
              previousQty: Number(raw.previousQty || 0),
              newQty: Number(raw.newQty || 0),
              reason: String(raw.reason || '')
            } as StockAdjustment;
          })
          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        callbacks.onStockAdjustments(list);
      },
      wrapErr(OperationType.LIST, adjPath)
    )
  );

  return () => {
    unsubs.forEach((fn) => fn());
  };
}

// =========================================================================
// CLOUD MUTATIONS (Atomic & Schema-Validated)
// =========================================================================

export async function cloudCreateInvoice(
  uid: string,
  invoice: Invoice,
  currentProducts: Product[],
  currentCustomers: Customer[]
): Promise<void> {
  const path = `stores/${uid}/invoices/${invoice.id}`;
  try {
    const batch = writeBatch(firestoreDb);

    // 1. Save Invoice
    const { id: invId, data: invData } = buildInvoiceDoc(uid, invoice);
    batch.set(doc(firestoreDb, 'stores', uid, 'invoices', invId), invData);

    // 2. Deduct stock for tracked products (expands combo component items automatically)
    const qtyByProduct = extractProductQuantitiesFromItems(invoice.items);

    let adjIndex = 0;
    for (const [productId, deductedQty] of qtyByProduct.entries()) {
      const product = currentProducts.find((p) => p.id === productId);
      if (product && product.trackStock) {
        const previousQty = product.stockQty || 0;
        const newQty = Math.max(0, previousQty - deductedQty);
        const prodDocId = sanitizeDocId(product.id, 'prod');
        batch.update(doc(firestoreDb, 'stores', uid, 'products', prodDocId), {
          stockQty: newQty,
          updatedAt: serverTimestamp()
        });

        adjIndex += 1;
        const adj: StockAdjustment = {
          id: `adj-sale-${Date.now()}-${adjIndex}-${Math.random().toString(36).slice(2, 6)}`,
          date: invoice.date,
          productId: product.id,
          productName: product.name,
          type: 'reduction',
          quantityChange: -deductedQty,
          previousQty,
          newQty,
          reason: `Sale on Bill #${invoice.invoiceNumber}`
        };
        const { id: adjId, data: adjData } = buildStockAdjustmentDoc(uid, adj);
        batch.set(doc(firestoreDb, 'stores', uid, 'stock_adjustments', adjId), adjData);
      }
    }

    // 3. Update or Create Customer & Customer Transaction if phone provided
    if (invoice.customerPhone && invoice.customerPhone.trim().length > 0) {
      const phone = invoice.customerPhone.trim();
      const existingCustomer = currentCustomers.find((c) => c.phone.trim() === phone);
      const isCreditPending = invoice.paymentMethod === 'credit' || invoice.paymentStatus === 'pending';
      const pendingAmount = isCreditPending ? invoice.grandTotal : 0;
      const ptsRedeemed = Number(invoice.loyaltyPointsRedeemed || 0);
      const ptsEarned = Number(invoice.loyaltyPointsEarned || 0);

      let targetCustomerId = '';

      if (!existingCustomer) {
        const newCust: Customer = {
          id: `cust-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          name: invoice.customerName?.trim() || 'Walk-in Customer',
          phone,
          balance: pendingAmount,
          loyaltyPoints: Number(Math.max(0, ptsEarned - ptsRedeemed).toFixed(2)),
          totalSpend: invoice.grandTotal,
          totalOrders: 1,
          createdAt: invoice.date,
          lastVisitedAt: invoice.date
        };
        const { id: custId, data: custData } = buildCustomerDoc(uid, newCust, false);
        targetCustomerId = custId;
        batch.set(doc(firestoreDb, 'stores', uid, 'customers', custId), custData);
      } else {
        targetCustomerId = sanitizeDocId(existingCustomer.id, 'cust');
        const nextBalance = nonNegativeNumber((existingCustomer.balance || 0) + pendingAmount, 0);
        const nextPoints = Number(
          Math.max(0, (existingCustomer.loyaltyPoints || 0) - ptsRedeemed + ptsEarned).toFixed(2)
        );
        batch.update(doc(firestoreDb, 'stores', uid, 'customers', targetCustomerId), {
          name: clampString(invoice.customerName?.trim() || existingCustomer.name, 120),
          balance: nextBalance,
          loyaltyPoints: nextPoints,
          totalSpend: nonNegativeNumber((existingCustomer.totalSpend || 0) + invoice.grandTotal, 0),
          totalOrders: nonNegativeNumber((existingCustomer.totalOrders || 0) + 1, 1),
          lastVisitedAt: clampString(invoice.date, 64),
          updatedAt: serverTimestamp()
        });
      }

      const loyaltyNoteParts: string[] = [];
      if (ptsRedeemed > 0) loyaltyNoteParts.push(`Redeemed ${ptsRedeemed.toFixed(2)} pts`);
      if (ptsEarned > 0) loyaltyNoteParts.push(`Earned +${ptsEarned.toFixed(2)} pts`);
      const baseNote = isCreditPending
        ? 'Unpaid Credit Sale'
        : `Paid via ${invoice.paymentMethod.toUpperCase()}`;

      const txn: CustomerTransaction = {
        id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        customerId: targetCustomerId,
        date: invoice.date,
        type: 'invoice',
        amount: invoice.grandTotal,
        invoiceNumber: invoice.invoiceNumber,
        note: loyaltyNoteParts.length > 0 ? `${baseNote} · ${loyaltyNoteParts.join(', ')}` : baseNote
      };
      const { id: txnId, data: txnData } = buildCustomerTransactionDoc(uid, txn);
      batch.set(doc(firestoreDb, 'stores', uid, 'customer_transactions', txnId), txnData);
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function cloudUpdateInvoice(
  uid: string,
  previousInvoice: Invoice,
  updatedInvoice: Invoice,
  currentProducts: Product[],
  currentCustomers: Customer[]
): Promise<void> {
  const docId = sanitizeDocId(updatedInvoice.id, 'inv');
  const path = `stores/${uid}/invoices/${docId}`;
  try {
    const batch = writeBatch(firestoreDb);

    // 1. Update Invoice document
    const updateData = buildInvoiceUpdateData(updatedInvoice);
    batch.update(doc(firestoreDb, 'stores', uid, 'invoices', docId), updateData);

    // 2. Reconcile tracked product stock deltas (newQty - oldQty), including combo selections
    const oldQtyMap = extractProductQuantitiesFromItems(previousInvoice.items);
    const newQtyMap = extractProductQuantitiesFromItems(updatedInvoice.items);

    const touchedProductIds = new Set<string>([...oldQtyMap.keys(), ...newQtyMap.keys()]);
    let adjIndex = 0;
    for (const productId of touchedProductIds) {
      const delta = (newQtyMap.get(productId) || 0) - (oldQtyMap.get(productId) || 0);
      if (delta === 0) continue;
      const product = currentProducts.find((p) => p.id === productId);
      if (product && product.trackStock) {
        const previousQty = product.stockQty || 0;
        const newQty = Math.max(0, previousQty - delta);
        const prodDocId = sanitizeDocId(product.id, 'prod');
        batch.update(doc(firestoreDb, 'stores', uid, 'products', prodDocId), {
          stockQty: newQty,
          updatedAt: serverTimestamp()
        });

        adjIndex += 1;
        const adj: StockAdjustment = {
          id: `adj-edit-${Date.now()}-${adjIndex}-${Math.random().toString(36).slice(2, 6)}`,
          date: new Date().toISOString(),
          productId: product.id,
          productName: product.name,
          type: delta > 0 ? 'reduction' : 'addition',
          quantityChange: -delta,
          previousQty,
          newQty,
          reason: `Edited Bill #${updatedInvoice.invoiceNumber}`
        };
        const { id: adjId, data: adjData } = buildStockAdjustmentDoc(uid, adj);
        batch.set(doc(firestoreDb, 'stores', uid, 'stock_adjustments', adjId), adjData);
      }
    }

    // 3. Reconcile customer spend & pending balance if customer phone matches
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

    if (oldPhone && oldPhone === newPhone) {
      const cust = currentCustomers.find((c) => c.phone.trim() === newPhone);
      if (cust) {
        const custDocId = sanitizeDocId(cust.id, 'cust');
        const nextSpend = nonNegativeNumber(
          (cust.totalSpend || 0) + (updatedInvoice.grandTotal - previousInvoice.grandTotal),
          0
        );
        const nextBalance = nonNegativeNumber(
          (cust.balance || 0) + (newPending - oldPending),
          0
        );
        batch.update(doc(firestoreDb, 'stores', uid, 'customers', custDocId), {
          name: clampString(updatedInvoice.customerName?.trim() || cust.name, 120),
          totalSpend: nextSpend,
          balance: nextBalance,
          updatedAt: serverTimestamp()
        });
      }
    } else {
      if (oldPhone) {
        const oldCust = currentCustomers.find((c) => c.phone.trim() === oldPhone);
        if (oldCust) {
          const oldDocId = sanitizeDocId(oldCust.id, 'cust');
          batch.update(doc(firestoreDb, 'stores', uid, 'customers', oldDocId), {
            totalSpend: nonNegativeNumber(
              (oldCust.totalSpend || 0) - previousInvoice.grandTotal,
              0
            ),
            totalOrders: nonNegativeNumber((oldCust.totalOrders || 0) - 1, 0),
            balance: nonNegativeNumber((oldCust.balance || 0) - oldPending, 0),
            updatedAt: serverTimestamp()
          });
        }
      }
      if (newPhone) {
        const newCust = currentCustomers.find((c) => c.phone.trim() === newPhone);
        if (newCust) {
          const newDocId = sanitizeDocId(newCust.id, 'cust');
          batch.update(doc(firestoreDb, 'stores', uid, 'customers', newDocId), {
            name: clampString(updatedInvoice.customerName?.trim() || newCust.name, 120),
            totalSpend: nonNegativeNumber(
              (newCust.totalSpend || 0) + updatedInvoice.grandTotal,
              0
            ),
            totalOrders: nonNegativeNumber((newCust.totalOrders || 0) + 1, 1),
            balance: nonNegativeNumber((newCust.balance || 0) + newPending, 0),
            lastVisitedAt: clampString(updatedInvoice.date, 64),
            updatedAt: serverTimestamp()
          });
        } else {
          const createdCust: Customer = {
            id: `cust-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            name: updatedInvoice.customerName?.trim() || 'Walk-in Customer',
            phone: newPhone,
            balance: newPending,
            loyaltyPoints: 0,
            totalSpend: updatedInvoice.grandTotal,
            totalOrders: 1,
            createdAt: updatedInvoice.date,
            lastVisitedAt: updatedInvoice.date
          };
          const { id: custId, data: custData } = buildCustomerDoc(uid, createdCust, false);
          batch.set(doc(firestoreDb, 'stores', uid, 'customers', custId), custData);
        }
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudUpdateKitchenStatus(
  uid: string,
  invoiceId: string,
  status: KitchenOrderStatus
): Promise<void> {
  const docId = sanitizeDocId(invoiceId, 'inv');
  const path = `stores/${uid}/invoices/${docId}`;
  try {
    await updateDoc(doc(firestoreDb, 'stores', uid, 'invoices', docId), {
      kitchenStatus: status,
      kitchenCompletedAt: status === 'done' ? new Date().toISOString() : deleteField(),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudDeleteInvoice(uid: string, invoiceId: string): Promise<void> {
  const docId = sanitizeDocId(invoiceId, 'inv');
  const path = `stores/${uid}/invoices/${docId}`;
  try {
    await deleteDoc(doc(firestoreDb, 'stores', uid, 'invoices', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudDeleteInvoices(uid: string, invoiceIds: string[]): Promise<void> {
  if (invoiceIds.length === 0) return;
  const path = `stores/${uid}/invoices`;
  try {
    const ops = invoiceIds.map((id) => ({
      type: 'delete' as const,
      ref: doc(firestoreDb, 'stores', uid, 'invoices', sanitizeDocId(id, 'inv'))
    }));
    await commitChunkedWrites(ops);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudDeleteAllInvoices(uid: string): Promise<void> {
  const path = `stores/${uid}/invoices`;
  try {
    const q = query(
      collection(firestoreDb, 'stores', uid, 'invoices'),
      where('ownerId', '==', uid),
      limit(500)
    );
    const snap = await getDocs(q);
    if (snap.empty) return;
    const ops = snap.docs.map((d) => ({ type: 'delete' as const, ref: d.ref }));
    await commitChunkedWrites(ops);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudUpsertProduct(
  uid: string,
  product: Product,
  existsInCloud: boolean
): Promise<void> {
  const docId = sanitizeDocId(product.id, 'prod');
  const path = `stores/${uid}/products/${docId}`;
  const ref = doc(firestoreDb, 'stores', uid, 'products', docId);
  try {
    if (existsInCloud) {
      const { data } = buildProductDoc(uid, product, true);
      await updateDoc(ref, data);
    } else {
      const { data } = buildProductDoc(uid, product, false);
      await setDoc(ref, data);
    }
  } catch (error) {
    handleFirestoreError(error, existsInCloud ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function cloudDeleteProduct(uid: string, productId: string): Promise<void> {
  const docId = sanitizeDocId(productId, 'prod');
  const path = `stores/${uid}/products/${docId}`;
  try {
    await deleteDoc(doc(firestoreDb, 'stores', uid, 'products', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudDeleteProducts(uid: string, productIds: string[]): Promise<void> {
  if (productIds.length === 0) return;
  const path = `stores/${uid}/products`;
  try {
    const ops = productIds.map((id) => ({
      type: 'delete' as const,
      ref: doc(firestoreDb, 'stores', uid, 'products', sanitizeDocId(id, 'prod'))
    }));
    await commitChunkedWrites(ops);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudBulkUpsertProducts(
  uid: string,
  productsToSave: Product[],
  existingIds: Set<string>
): Promise<void> {
  const path = `stores/${uid}/products`;
  try {
    const ops = productsToSave.map((prod) => {
      const docId = sanitizeDocId(prod.id, 'prod');
      const exists = existingIds.has(docId);
      const { data } = buildProductDoc(uid, prod, exists);
      return {
        type: (exists ? 'update' : 'set') as 'set' | 'update',
        ref: doc(firestoreDb, 'stores', uid, 'products', docId),
        data
      };
    });
    await commitChunkedWrites(ops);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function cloudUpsertCombo(
  uid: string,
  combo: Combo,
  existsInCloud: boolean
): Promise<void> {
  const docId = sanitizeDocId(combo.id, 'combo');
  const path = `stores/${uid}/combos/${docId}`;
  const ref = doc(firestoreDb, 'stores', uid, 'combos', docId);
  try {
    if (existsInCloud) {
      const { data } = buildComboDoc(uid, combo, true);
      await updateDoc(ref, data);
    } else {
      const { data } = buildComboDoc(uid, combo, false);
      await setDoc(ref, data);
    }
  } catch (error) {
    handleFirestoreError(error, existsInCloud ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function cloudDeleteCombo(uid: string, comboId: string): Promise<void> {
  const docId = sanitizeDocId(comboId, 'combo');
  const path = `stores/${uid}/combos/${docId}`;
  try {
    await deleteDoc(doc(firestoreDb, 'stores', uid, 'combos', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudDeleteCombos(uid: string, comboIds: string[]): Promise<void> {
  if (comboIds.length === 0) return;
  const path = `stores/${uid}/combos`;
  try {
    const ops = comboIds.map((id) => ({
      type: 'delete' as const,
      ref: doc(firestoreDb, 'stores', uid, 'combos', sanitizeDocId(id, 'combo'))
    }));
    await commitChunkedWrites(ops);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudUpsertCategory(
  uid: string,
  category: Category,
  existsInCloud: boolean
): Promise<void> {
  const docId = sanitizeDocId(category.id, 'cat');
  const path = `stores/${uid}/categories/${docId}`;
  const ref = doc(firestoreDb, 'stores', uid, 'categories', docId);
  try {
    if (existsInCloud) {
      const { data } = buildCategoryDoc(uid, category, true);
      await updateDoc(ref, data);
    } else {
      const { data } = buildCategoryDoc(uid, category, false);
      await setDoc(ref, data);
    }
  } catch (error) {
    handleFirestoreError(error, existsInCloud ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function cloudDeleteCategory(uid: string, categoryId: string): Promise<void> {
  const docId = sanitizeDocId(categoryId, 'cat');
  const path = `stores/${uid}/categories/${docId}`;
  try {
    await deleteDoc(doc(firestoreDb, 'stores', uid, 'categories', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudAdjustStock(
  uid: string,
  product: Product,
  quantityChange: number,
  type: 'addition' | 'reduction' | 'wastage' | 'purchase',
  reason: string
): Promise<void> {
  const prodDocId = sanitizeDocId(product.id, 'prod');
  const path = `stores/${uid}/products/${prodDocId}`;
  try {
    const batch = writeBatch(firestoreDb);
    const previousQty = product.stockQty || 0;
    const newQty = Math.max(0, previousQty + quantityChange);

    batch.update(doc(firestoreDb, 'stores', uid, 'products', prodDocId), {
      stockQty: newQty,
      updatedAt: serverTimestamp()
    });

    const adj: StockAdjustment = {
      id: `adj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: new Date().toISOString(),
      productId: product.id,
      productName: product.name,
      type,
      quantityChange,
      previousQty,
      newQty,
      reason: reason || 'Manual Stock Update'
    };
    const { id: adjId, data: adjData } = buildStockAdjustmentDoc(uid, adj);
    batch.set(doc(firestoreDb, 'stores', uid, 'stock_adjustments', adjId), adjData);

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudUpsertSupplier(
  uid: string,
  supplier: Supplier,
  existsInCloud: boolean
): Promise<void> {
  const docId = sanitizeDocId(supplier.id, 'sup');
  const path = `stores/${uid}/suppliers/${docId}`;
  const ref = doc(firestoreDb, 'stores', uid, 'suppliers', docId);
  try {
    if (existsInCloud) {
      const { data } = buildSupplierDoc(uid, supplier, true);
      await updateDoc(ref, data);
    } else {
      const { data } = buildSupplierDoc(uid, supplier, false);
      await setDoc(ref, data);
    }
  } catch (error) {
    handleFirestoreError(error, existsInCloud ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function cloudDeleteSupplier(uid: string, supplierId: string): Promise<void> {
  const docId = sanitizeDocId(supplierId, 'sup');
  const path = `stores/${uid}/suppliers/${docId}`;
  try {
    await deleteDoc(doc(firestoreDb, 'stores', uid, 'suppliers', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudCreatePurchaseOrder(
  uid: string,
  po: PurchaseOrder,
  currentProducts: Product[],
  currentSuppliers: Supplier[]
): Promise<void> {
  const poDocId = sanitizeDocId(po.id, 'po');
  const path = `stores/${uid}/purchases/${poDocId}`;
  try {
    const batch = writeBatch(firestoreDb);

    const { id, data } = buildPurchaseOrderDoc(uid, po);
    batch.set(doc(firestoreDb, 'stores', uid, 'purchases', id), data);

    // Increase product stocks + log adjustments
    let idx = 0;
    for (const item of po.items) {
      if (item.productId) {
        const product = currentProducts.find((p) => p.id === item.productId);
        if (product) {
          const previousQty = product.stockQty || 0;
          const newQty = Math.max(0, previousQty + item.quantity);
          const prodDocId = sanitizeDocId(product.id, 'prod');
          batch.update(doc(firestoreDb, 'stores', uid, 'products', prodDocId), {
            stockQty: newQty,
            updatedAt: serverTimestamp()
          });

          idx += 1;
          const adj: StockAdjustment = {
            id: `adj-po-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
            date: new Date().toISOString(),
            productId: product.id,
            productName: product.name,
            type: 'purchase',
            quantityChange: item.quantity,
            previousQty,
            newQty,
            reason: `Purchase Order #${po.invoiceNumber} from ${po.supplierName}`
          };
          const { id: adjId, data: adjData } = buildStockAdjustmentDoc(uid, adj);
          batch.set(doc(firestoreDb, 'stores', uid, 'stock_adjustments', adjId), adjData);
        }
      }
    }

    if (po.paymentStatus === 'pending') {
      const sup = currentSuppliers.find((s) => s.id === po.supplierId);
      if (sup) {
        const supDocId = sanitizeDocId(sup.id, 'sup');
        batch.update(doc(firestoreDb, 'stores', uid, 'suppliers', supDocId), {
          outstandingBalance: nonNegativeNumber((sup.outstandingBalance || 0) + po.totalAmount, 0),
          updatedAt: serverTimestamp()
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function cloudUpsertCustomer(
  uid: string,
  customer: Customer,
  existsInCloud: boolean
): Promise<void> {
  const docId = sanitizeDocId(customer.id, 'cust');
  const path = `stores/${uid}/customers/${docId}`;
  const ref = doc(firestoreDb, 'stores', uid, 'customers', docId);
  try {
    if (existsInCloud) {
      const { data } = buildCustomerDoc(uid, customer, true);
      await updateDoc(ref, data);
    } else {
      const { data } = buildCustomerDoc(uid, customer, false);
      await setDoc(ref, data);
    }
  } catch (error) {
    handleFirestoreError(error, existsInCloud ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function cloudDeleteCustomer(uid: string, customerId: string): Promise<void> {
  const docId = sanitizeDocId(customerId, 'cust');
  const path = `stores/${uid}/customers/${docId}`;
  try {
    const txQuery = query(
      collection(firestoreDb, 'stores', uid, 'customer_transactions'),
      where('ownerId', '==', uid),
      where('customerId', '==', docId),
      limit(500)
    );
    const txSnap = await getDocs(txQuery);
    const ops: Array<{ type: 'delete'; ref: ReturnType<typeof doc> }> = [
      { type: 'delete', ref: doc(firestoreDb, 'stores', uid, 'customers', docId) },
      ...txSnap.docs.map((d) => ({ type: 'delete' as const, ref: d.ref }))
    ];
    await commitChunkedWrites(ops);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudDeleteCustomers(uid: string, customerIds: string[]): Promise<void> {
  if (customerIds.length === 0) return;
  const path = `stores/${uid}/customers`;
  try {
    const docIds = customerIds.map((id) => sanitizeDocId(id, 'cust'));
    const idSet = new Set(docIds);
    const txSnap = await getDocs(
      query(
        collection(firestoreDb, 'stores', uid, 'customer_transactions'),
        where('ownerId', '==', uid),
        limit(500)
      )
    );
    const ops: Array<{ type: 'delete'; ref: ReturnType<typeof doc> }> = [
      ...docIds.map((docId) => ({
        type: 'delete' as const,
        ref: doc(firestoreDb, 'stores', uid, 'customers', docId)
      })),
      ...txSnap.docs
        .filter((d) => idSet.has(String(d.data().customerId || '')))
        .map((d) => ({ type: 'delete' as const, ref: d.ref }))
    ];
    await commitChunkedWrites(ops);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudDeleteAllCustomers(uid: string): Promise<void> {
  const path = `stores/${uid}/customers`;
  try {
    const [custSnap, txSnap] = await Promise.all([
      getDocs(
        query(
          collection(firestoreDb, 'stores', uid, 'customers'),
          where('ownerId', '==', uid),
          limit(500)
        )
      ),
      getDocs(
        query(
          collection(firestoreDb, 'stores', uid, 'customer_transactions'),
          where('ownerId', '==', uid),
          limit(500)
        )
      )
    ]);
    const ops = [
      ...custSnap.docs.map((d) => ({ type: 'delete' as const, ref: d.ref })),
      ...txSnap.docs.map((d) => ({ type: 'delete' as const, ref: d.ref }))
    ];
    if (ops.length === 0) return;
    await commitChunkedWrites(ops);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudRecordCustomerPayment(
  uid: string,
  customer: Customer,
  amount: number,
  note: string
): Promise<void> {
  const custDocId = sanitizeDocId(customer.id, 'cust');
  const path = `stores/${uid}/customers/${custDocId}`;
  try {
    const batch = writeBatch(firestoreDb);
    const nextBalance = Math.max(0, (customer.balance || 0) - amount);

    batch.update(doc(firestoreDb, 'stores', uid, 'customers', custDocId), {
      balance: nextBalance,
      updatedAt: serverTimestamp()
    });

    const txn: CustomerTransaction = {
      id: `ctx-pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      customerId: custDocId,
      date: new Date().toISOString(),
      type: 'payment_received',
      amount,
      note: note || 'Payment Received towards balance'
    };
    const { id: txnId, data: txnData } = buildCustomerTransactionDoc(uid, txn);
    batch.set(doc(firestoreDb, 'stores', uid, 'customer_transactions', txnId), txnData);

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudUpsertExpense(
  uid: string,
  expense: Expense,
  existsInCloud: boolean
): Promise<void> {
  const docId = sanitizeDocId(expense.id, 'exp');
  const path = `stores/${uid}/expenses/${docId}`;
  const ref = doc(firestoreDb, 'stores', uid, 'expenses', docId);
  try {
    if (existsInCloud) {
      const { data } = buildExpenseDoc(uid, expense, true);
      await updateDoc(ref, data);
    } else {
      const { data } = buildExpenseDoc(uid, expense, false);
      await setDoc(ref, data);
    }
  } catch (error) {
    handleFirestoreError(error, existsInCloud ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function cloudDeleteExpense(uid: string, expenseId: string): Promise<void> {
  const docId = sanitizeDocId(expenseId, 'exp');
  const path = `stores/${uid}/expenses/${docId}`;
  try {
    await deleteDoc(doc(firestoreDb, 'stores', uid, 'expenses', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudDeleteExpenses(uid: string, expenseIds: string[]): Promise<void> {
  if (expenseIds.length === 0) return;
  const path = `stores/${uid}/expenses`;
  try {
    const ops = expenseIds.map((id) => ({
      type: 'delete' as const,
      ref: doc(firestoreDb, 'stores', uid, 'expenses', sanitizeDocId(id, 'exp'))
    }));
    await commitChunkedWrites(ops);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudDeleteAllExpenses(uid: string): Promise<void> {
  const path = `stores/${uid}/expenses`;
  try {
    const snap = await getDocs(
      query(
        collection(firestoreDb, 'stores', uid, 'expenses'),
        where('ownerId', '==', uid),
        limit(500)
      )
    );
    if (snap.empty) return;
    const ops = snap.docs.map((d) => ({ type: 'delete' as const, ref: d.ref }));
    await commitChunkedWrites(ops);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudSaveSettings(
  uid: string,
  email: string,
  settings: BusinessSettings
): Promise<void> {
  const path = `stores/${uid}`;
  const ref = doc(firestoreDb, 'stores', uid);
  try {
    await updateDoc(ref, {
      businessName: clampString(settings.businessName || 'DULCIAN', 120),
      ownerEmail: clampString(email || 'owner@dulcian.pos', 200),
      settings: stripUndefined({ ...DEFAULT_SETTINGS, ...settings }),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// Replace cloud store state with a full local snapshot (used on JSON restore / Reset to Defaults)
export async function cloudReplaceStoreFromSnapshot(
  uid: string,
  email: string,
  snapshot: StoreSnapshotPayload
): Promise<void> {
  const path = `stores/${uid}`;
  try {
    const subcollections = [
      'categories',
      'products',
      'combos',
      'invoices',
      'customers',
      'customer_transactions',
      'expenses',
      'suppliers',
      'purchases',
      'stock_adjustments'
    ] as const;

    const deleteOps: Array<{ type: 'delete'; ref: ReturnType<typeof doc> }> = [];
    for (const sub of subcollections) {
      const q = query(
        collection(firestoreDb, 'stores', uid, sub),
        where('ownerId', '==', uid),
        limit(500)
      );
      const snap = await getDocs(q);
      snap.docs.forEach((d) => {
        deleteOps.push({ type: 'delete', ref: d.ref });
      });
    }
    if (deleteOps.length > 0) {
      await commitChunkedWrites(deleteOps);
    }

    // Update store settings
    await updateDoc(doc(firestoreDb, 'stores', uid), {
      businessName: clampString(snapshot.settings.businessName || 'DULCIAN', 120),
      ownerEmail: clampString(email || 'owner@dulcian.pos', 200),
      settings: stripUndefined({ ...DEFAULT_SETTINGS, ...snapshot.settings }),
      updatedAt: serverTimestamp()
    });

    // Write fresh snapshot
    const setOps: Array<{ type: 'set'; ref: ReturnType<typeof doc>; data: Record<string, unknown> }> = [];
    for (const cat of snapshot.categories) {
      const { id, data } = buildCategoryDoc(uid, cat, false);
      setOps.push({ type: 'set', ref: doc(firestoreDb, 'stores', uid, 'categories', id), data });
    }
    for (const prod of snapshot.products) {
      const { id, data } = buildProductDoc(uid, prod, false);
      setOps.push({ type: 'set', ref: doc(firestoreDb, 'stores', uid, 'products', id), data });
    }
    for (const combo of snapshot.combos || []) {
      const { id, data } = buildComboDoc(uid, combo, false);
      setOps.push({ type: 'set', ref: doc(firestoreDb, 'stores', uid, 'combos', id), data });
    }
    for (const inv of snapshot.invoices) {
      const { id, data } = buildInvoiceDoc(uid, inv);
      setOps.push({ type: 'set', ref: doc(firestoreDb, 'stores', uid, 'invoices', id), data });
    }
    for (const cust of snapshot.customers) {
      const { id, data } = buildCustomerDoc(uid, cust, false);
      setOps.push({ type: 'set', ref: doc(firestoreDb, 'stores', uid, 'customers', id), data });
    }
    for (const txn of snapshot.transactions) {
      const { id, data } = buildCustomerTransactionDoc(uid, txn);
      setOps.push({ type: 'set', ref: doc(firestoreDb, 'stores', uid, 'customer_transactions', id), data });
    }
    for (const exp of snapshot.expenses) {
      const { id, data } = buildExpenseDoc(uid, exp, false);
      setOps.push({ type: 'set', ref: doc(firestoreDb, 'stores', uid, 'expenses', id), data });
    }
    for (const sup of snapshot.suppliers) {
      const { id, data } = buildSupplierDoc(uid, sup, false);
      setOps.push({ type: 'set', ref: doc(firestoreDb, 'stores', uid, 'suppliers', id), data });
    }
    for (const po of snapshot.purchases) {
      const { id, data } = buildPurchaseOrderDoc(uid, po);
      setOps.push({ type: 'set', ref: doc(firestoreDb, 'stores', uid, 'purchases', id), data });
    }
    for (const adj of snapshot.stockAdjustments) {
      const { id, data } = buildStockAdjustmentDoc(uid, adj);
      setOps.push({ type: 'set', ref: doc(firestoreDb, 'stores', uid, 'stock_adjustments', id), data });
    }

    await commitChunkedWrites(setOps);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
