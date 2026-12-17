/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Category {
  id: string;
  name: string;
  icon?: string;
  sortOrder: number;
  parentId?: string;
}

export interface ProductVariant {
  id: string;
  name: string;
  priceDelta: number; // additional or base price
}

export interface ProductAddon {
  id: string;
  name: string;
  price: number;
}

export interface Product {
  id: string;
  name: string;
  categoryId: string;
  price: number;
  costPrice: number;
  gstRate: number; // e.g. 5 for 5%
  trackStock: boolean;
  stockQty: number;
  minStockAlert: number;
  image?: string;
  description?: string;
  isAvailable: boolean;
  barcode?: string;
  variants?: ProductVariant[];
  addons?: ProductAddon[];
}

export interface ComboVariation {
  id: string;
  name: string;
  price: number;
}

export interface ComboOptionItem {
  id: string;
  productId: string;
  productName: string;
  extraCharge: number;
  isAvailable: boolean;
}

export interface ComboGroup {
  id: string;
  title: string;
  minSelect: number;
  maxSelect: number;
  allowSubstitution: boolean;
  items: ComboOptionItem[];
}

export interface Combo {
  id: string;
  name: string;
  description?: string;
  image?: string;
  basePrice: number;
  isActive: boolean;
  startDate?: string; // YYYY-MM-DD
  endDate?: string;   // YYYY-MM-DD
  startTime?: string; // HH:mm (24h)
  endTime?: string;   // HH:mm (24h)
  variations?: ComboVariation[];
  groups: ComboGroup[];
  createdAt?: string;
  updatedAt?: string;
}

export interface ComboCartSelection {
  groupId: string;
  groupTitle: string;
  productId: string;
  productName: string;
  categoryName: string;
  extraCharge: number;
  costPrice: number;
  quantity: number;
}

export interface CartItem {
  cartItemId: string; // unique for this cart row
  productId: string;
  productName: string;
  categoryName: string;
  unitPrice: number;
  costPrice: number;
  quantity: number;
  gstRate: number;
  selectedVariant?: ProductVariant;
  selectedAddons?: ProductAddon[];
  itemDiscount: number; // flat discount amount on this line
  note?: string;
  isCombo?: boolean;
  comboId?: string;
  comboBasePrice?: number;
  comboVariationId?: string;
  comboVariationName?: string;
  comboSelections?: ComboCartSelection[];
}

export type PaymentMethod = 'cash' | 'upi' | 'card' | 'split' | 'credit';

export type OrderType = 'dine_in' | 'takeaway';

export type KitchenOrderStatus = 'preparing' | 'done';

export interface SplitPaymentDetail {
  cash: number;
  upi: number;
  card: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  date: string; // ISO string
  orderType?: OrderType;
  kitchenStatus?: KitchenOrderStatus;
  kitchenCompletedAt?: string; // ISO string when chef clicks Done
  customerName?: string;
  customerPhone?: string;
  customerId?: string;
  items: CartItem[];
  subtotal: number;
  discountType: 'flat' | 'percentage';
  discountValue: number;
  totalDiscount: number;
  taxDetails: {
    cgst: number;
    sgst: number;
    totalTax: number;
  };
  grandTotal: number;
  roundOff: number;
  paymentMethod: PaymentMethod;
  splitDetails?: SplitPaymentDetail;
  paymentStatus: 'paid' | 'pending';
  amountReceived: number;
  changeDue: number;
  costTotal: number;
  profit: number;
  notes?: string;
  loyaltyPointsRedeemed?: number;
  loyaltyDiscount?: number;
  loyaltyPointsEarned?: number;
  loyaltyPointsBalanceAfter?: number;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  balance: number; // positive means customer owes business (credit/udhar)
  loyaltyPoints?: number; // redeemable royalty points (1 pt = ₹1)
  totalSpend: number;
  totalOrders: number;
  createdAt: string;
  lastVisitedAt: string;
}

export interface CustomerTransaction {
  id: string;
  customerId: string;
  date: string;
  type: 'invoice' | 'payment_received' | 'adjustment';
  amount: number;
  invoiceNumber?: string;
  note?: string;
}

export type ExpenseCategory =
  | 'raw_materials'
  | 'electricity'
  | 'rent'
  | 'salaries'
  | 'packaging'
  | 'delivery'
  | 'maintenance'
  | 'other';

export interface Expense {
  id: string;
  date: string;
  category: ExpenseCategory;
  categoryName: string;
  amount: number;
  paymentMethod: 'cash' | 'upi' | 'card' | 'bank_transfer';
  description: string;
  paidTo?: string;
}

export interface Supplier {
  id: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  companyName?: string;
  gstin?: string;
  outstandingBalance: number;
}

export interface PurchaseItem {
  productId?: string;
  productName: string;
  quantity: number;
  unitCost: number;
  total: number;
}

export interface PurchaseOrder {
  id: string;
  invoiceNumber: string;
  date: string;
  supplierId: string;
  supplierName: string;
  items: PurchaseItem[];
  totalAmount: number;
  paymentStatus: 'paid' | 'pending';
  paymentMethod?: string;
  notes?: string;
}

export interface BusinessSettings {
  businessName: string;
  tagline: string;
  address: string;
  city: string;
  phone: string;
  email: string;
  gstin: string;
  fssai: string;
  upiId: string;
  upiName: string;
  currency: string;
  invoicePrefix: string;
  invoiceStartNumber: number;
  taxInclusive: boolean;
  gstEnabled?: boolean; // Turn GST calculations & receipt tax lines ON or OFF
  defaultGstRate: number;
  printerFormat: '58mm' | '80mm' | 'a4';
  openingTime: string;
  closingTime: string;
  soundEffects: boolean;
  theme: 'light' | 'dark' | 'system';
  loyaltyEnabled?: boolean;
  loyaltyRatePercent?: number; // Default 5 (5% => 5.00 pts per ₹100)
  salesDeletePin?: string; // 6-digit secret code required to delete a sale or all sales
  menuCatalogVersion?: string;
}

export interface StockAdjustment {
  id: string;
  date: string;
  productId: string;
  productName: string;
  type: 'addition' | 'reduction' | 'wastage' | 'purchase';
  quantityChange: number;
  previousQty: number;
  newQty: number;
  reason: string;
}
