/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  Percent,
  Sparkles,
  ShoppingBag,
  User,
  Phone,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  History,
  Tag,
  ArrowRight,
  Award,
  Utensils,
  StickyNote
} from 'lucide-react';
import {
  Product,
  Category,
  CartItem,
  Customer,
  BusinessSettings,
  Invoice,
  OrderType,
  PaymentMethod,
  SplitPaymentDetail,
  Combo
} from '../../types';
import { formatCurrency, getCartItemPriceBreakdown } from '../../utils/receiptGenerator';
import { extractProductQuantitiesFromItems, isComboAvailableNow } from '../../utils/comboUtils';
import { posAudio } from '../../utils/audio';
import { CustomItemModal } from './CustomItemModal';
import { VariantModal } from './VariantModal';
import { ComboCustomizerModal } from './ComboCustomizerModal';
import { CheckoutModal } from './CheckoutModal';
import { InvoiceModal } from './InvoiceModal';
import { CustomerHistoryModal, getCustomerInvoices } from '../customers/CustomerHistoryModal';

interface POSScreenProps {
  products: Product[];
  categories: Category[];
  combos: Combo[];
  customers: Customer[];
  settings: BusinessSettings;
  invoices: Invoice[];
  newBillTrigger?: number;
  onSaveInvoice: (invoice: Invoice) => Promise<void>;
  onRefreshData: () => Promise<void>;
}

export const POSScreen: React.FC<POSScreenProps> = ({
  products,
  categories,
  combos,
  customers,
  settings,
  invoices,
  newBillTrigger,
  onSaveInvoice,
  onRefreshData
}) => {
  // State
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [selectedSubCategoryId, setSelectedSubCategoryId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [customerName, setCustomerName] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | undefined>();
  const [billDiscountType, setBillDiscountType] = useState<'flat' | 'percentage'>('percentage');
  const [billDiscountValue, setBillDiscountValue] = useState<number>(0);
  const [isDiscountModalOpen, setIsDiscountModalOpen] = useState<boolean>(false);
  const [redeemPointsInput, setRedeemPointsInput] = useState<number>(0);
  const [orderType, setOrderType] = useState<OrderType>('dine_in');
  const [orderNotes, setOrderNotes] = useState<string>('');
  const [nextInvoiceNo, setNextInvoiceNo] = useState<string>('');
  const [mobileTab, setMobileTab] = useState<'menu' | 'cart'>('menu');

  // Modals
  const [customItemModalOpen, setCustomItemModalOpen] = useState<boolean>(false);
  const [variantModalProduct, setVariantModalProduct] = useState<Product | null>(null);
  const [customizerCombo, setCustomizerCombo] = useState<Combo | null>(null);
  const [checkoutModalOpen, setCheckoutModalOpen] = useState<boolean>(false);
  const [viewInvoice, setViewInvoice] = useState<Invoice | null>(null);
  const [autoPrintInvoice, setAutoPrintInvoice] = useState<boolean>(false);
  const [showCustomerHistoryModal, setShowCustomerHistoryModal] = useState<boolean>(false);

  const searchInputRef = useRef<HTMLInputElement>(null);

  // Calculate next invoice number
  useEffect(() => {
    let maxNum = settings.invoiceStartNumber - 1;
    for (const inv of invoices) {
      if (inv.invoiceNumber && inv.invoiceNumber.startsWith(settings.invoicePrefix)) {
        const numPart = parseInt(inv.invoiceNumber.replace(settings.invoicePrefix, ''), 10);
        if (!isNaN(numPart) && numPart > maxNum) {
          maxNum = numPart;
        }
      }
    }
    setNextInvoiceNo(`${settings.invoicePrefix}${maxNum + 1}`);
  }, [invoices, settings]);

  // Matched returning customer for Royalty Points & History lookup
  const matchedCustomer = useMemo(() => {
    const clean = customerPhone.trim();
    if (!clean) return undefined;
    if (selectedCustomerId) {
      const byId = customers.find((c) => c.id === selectedCustomerId && c.phone.trim() === clean);
      if (byId) return byId;
    }
    return customers.find((c) => c.phone.trim() === clean);
  }, [customers, customerPhone, selectedCustomerId]);

  const matchedCustomerOrdersCount = useMemo(
    () => (matchedCustomer ? getCustomerInvoices(matchedCustomer, invoices).length : 0),
    [matchedCustomer, invoices]
  );

  // Customer phone autofill check
  const handlePhoneChange = (val: string) => {
    setCustomerPhone(val);
    const clean = val.trim();
    const exactMatch = customers.find((c) => c.phone.trim() === clean);
    if (exactMatch) {
      setCustomerName(exactMatch.name);
      setSelectedCustomerId(exactMatch.id);
    } else {
      setSelectedCustomerId(undefined);
      setRedeemPointsInput(0);
    }
  };

  // Main categories & active sub-categories
  const mainCategories = useMemo(
    () => categories.filter((c) => !c.parentId),
    [categories]
  );

  const activeSubCategories = useMemo(
    () =>
      selectedCategoryId === 'all'
        ? []
        : categories.filter((c) => c.parentId === selectedCategoryId),
    [categories, selectedCategoryId]
  );

  const selectedMainCategory = useMemo(
    () => mainCategories.find((c) => c.id === selectedCategoryId),
    [mainCategories, selectedCategoryId]
  );

  // Live Combos available now (active + within date/time window)
  const availableCombos = useMemo(
    () => combos.filter((c) => isComboAvailableNow(c).available),
    [combos]
  );

  const filteredCombos = useMemo(() => {
    if (selectedCategoryId !== 'all' && selectedCategoryId !== 'combos') {
      return [];
    }
    if (!searchQuery.trim()) return availableCombos;
    const q = searchQuery.toLowerCase().trim();
    return availableCombos.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.description || '').toLowerCase().includes(q)
    );
  }, [availableCombos, selectedCategoryId, searchQuery]);

  // Filtered Products
  const filteredProducts = useMemo(() => {
    if (selectedCategoryId === 'combos') return [];

    let result = products.filter((p) => p.isAvailable !== false);

    if (selectedCategoryId !== 'all') {
      if (activeSubCategories.length > 0) {
        if (selectedSubCategoryId !== 'all') {
          result = result.filter((p) => p.categoryId === selectedSubCategoryId);
        } else {
          const allowedIds = new Set<string>([
            selectedCategoryId,
            ...activeSubCategories.map((sub) => sub.id)
          ]);
          result = result.filter((p) => allowedIds.has(p.categoryId));
        }
      } else {
        result = result.filter((p) => p.categoryId === selectedCategoryId);
      }
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description?.toLowerCase().includes(q) ||
          p.barcode?.toLowerCase().includes(q)
      );
    }

    return result;
  }, [products, selectedCategoryId, selectedSubCategoryId, activeSubCategories, searchQuery]);

  // 1-Click Fast Billing: Instantly add item to cart with base / default options
  const handleProductClick = (product: Product) => {
    const cartUsage = extractProductQuantitiesFromItems(cart);
    const alreadyUsed = cartUsage.get(product.id) || 0;
    if (product.trackStock && product.stockQty - alreadyUsed <= 0) {
      posAudio.playAlert();
      return;
    }

    posAudio.playAddItem();
    setCart((prevCart) => {
      const defaultVariant =
        product.variants && product.variants.length > 0 ? product.variants[0] : undefined;
      const unitPrice = defaultVariant ? product.price + defaultVariant.priceDelta : product.price;

      const existingIdx = prevCart.findIndex(
        (item) =>
          item.productId === product.id &&
          (!item.selectedVariant || item.selectedVariant.id === defaultVariant?.id) &&
          (!item.selectedAddons || item.selectedAddons.length === 0)
      );

      if (existingIdx > -1) {
        const updated = [...prevCart];
        updated[existingIdx] = {
          ...updated[existingIdx],
          quantity: updated[existingIdx].quantity + 1
        };
        return updated;
      }

      const newItem: CartItem = {
        cartItemId: `${product.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId: product.id,
        productName: product.name,
        categoryName: categories.find((c) => c.id === product.categoryId)?.name || 'Food',
        unitPrice,
        costPrice: product.costPrice || Math.round(unitPrice * 0.4),
        quantity: 1,
        gstRate: product.gstRate,
        selectedVariant: defaultVariant,
        itemDiscount: 0
      };
      return [...prevCart, newItem];
    });
  };

  // Open customization modal (for choosing specific variants / toppings)
  const handleOpenCustomize = (e: React.MouseEvent, product: Product) => {
    e.stopPropagation();
    posAudio.playClick();
    setVariantModalProduct(product);
  };

  // Update item quantity (enforces tracked stock limits across both regular & combo items)
  const updateQuantity = (cartItemId: string, delta: number) => {
    if (delta > 0) {
      const target = cart.find((c) => c.cartItemId === cartItemId);
      if (target) {
        const cartUsage = extractProductQuantitiesFromItems(cart);
        const itemDemand = extractProductQuantitiesFromItems([{ ...target, quantity: delta }]);
        for (const [prodId, needed] of itemDemand.entries()) {
          const prod = products.find((p) => p.id === prodId);
          if (prod && prod.trackStock) {
            const used = cartUsage.get(prodId) || 0;
            if (used + needed > (prod.stockQty || 0)) {
              posAudio.playAlert();
              return;
            }
          }
        }
      }
    }

    posAudio.playClick();
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.cartItemId === cartItemId) {
            const newQ = item.quantity + delta;
            return newQ > 0 ? { ...item, quantity: newQ } : null;
          }
          return item;
        })
        .filter(Boolean) as CartItem[]
    );
  };

  // Remove item from cart
  const removeItem = (cartItemId: string) => {
    posAudio.playClick();
    setCart((prev) => prev.filter((item) => item.cartItemId !== cartItemId));
  };

  // Clear cart / Start a clean New Bill
  const clearCart = () => {
    posAudio.playClick();
    setCart([]);
    setCustomerName('');
    setCustomerPhone('');
    setSelectedCustomerId(undefined);
    setBillDiscountValue(0);
    setRedeemPointsInput(0);
    setOrderType('dine_in');
    setOrderNotes('');
    setMobileTab('menu');
  };

  // Listen to newBillTrigger from top navigation
  useEffect(() => {
    if (newBillTrigger && newBillTrigger > 0) {
      clearCart();
    }
  }, [newBillTrigger]);

  // Calculations
  const calculations = useMemo(() => {
    let subtotal = 0;
    let costTotal = 0;

    cart.forEach((item) => {
      const lineTotal = item.unitPrice * item.quantity - (item.itemDiscount || 0);
      subtotal += lineTotal;
      costTotal += (item.costPrice || 0) * item.quantity;
    });

    let totalDiscount = 0;
    if (billDiscountValue > 0) {
      if (billDiscountType === 'percentage') {
        totalDiscount = (subtotal * billDiscountValue) / 100;
      } else {
        totalDiscount = billDiscountValue;
      }
    }
    totalDiscount = Math.min(totalDiscount, subtotal);

    const discountedSubtotal = Math.max(0, subtotal - totalDiscount);

    const totalBeforePoints = Math.round(discountedSubtotal);
    const taxDetails = { cgst: 0, sgst: 0, totalTax: 0 };

    // Royalty / Loyalty Points (Default 5% => 5.00 pts per ₹100; 1 pt = ₹1)
    // Strictly awarded ONLY to registered customers who provide a mobile number
    const loyaltyEnabled = settings.loyaltyEnabled !== false;
    const loyaltyRate = settings.loyaltyRatePercent ?? 5;
    const cleanPhoneDigits = customerPhone.trim().replace(/\D/g, '');
    const isRegisteredForLoyalty = Boolean(matchedCustomer) || cleanPhoneDigits.length >= 7;
    const availablePoints = matchedCustomer ? Number((matchedCustomer.loyaltyPoints || 0).toFixed(2)) : 0;

    const maxRedeemable =
      loyaltyEnabled && isRegisteredForLoyalty
        ? Number(Math.min(availablePoints, totalBeforePoints).toFixed(2))
        : 0;
    const loyaltyPointsRedeemed =
      loyaltyEnabled && isRegisteredForLoyalty
        ? Number(Math.max(0, Math.min(redeemPointsInput || 0, maxRedeemable)).toFixed(2))
        : 0;
    const loyaltyDiscount = loyaltyPointsRedeemed;

    const grandTotal = Number(Math.max(0, totalBeforePoints - loyaltyDiscount).toFixed(2));
    const loyaltyPointsEarned =
      loyaltyEnabled && isRegisteredForLoyalty
        ? Number(((grandTotal * loyaltyRate) / 100).toFixed(2))
        : 0;
    const loyaltyPointsBalanceAfter = isRegisteredForLoyalty
      ? Number(Math.max(0, availablePoints - loyaltyPointsRedeemed + loyaltyPointsEarned).toFixed(2))
      : undefined;

    const profit = Math.max(0, grandTotal - costTotal);

    return {
      subtotal,
      totalDiscount,
      discountedSubtotal,
      taxDetails,
      grandTotal,
      costTotal,
      profit,
      loyaltyEnabled,
      loyaltyRate,
      isRegisteredForLoyalty,
      availablePoints,
      maxRedeemable,
      loyaltyPointsRedeemed,
      loyaltyDiscount,
      loyaltyPointsEarned,
      loyaltyPointsBalanceAfter
    };
  }, [cart, billDiscountType, billDiscountValue, settings, matchedCustomer, redeemPointsInput, customerPhone]);

  // Complete Payment & Save Bill
  const handleConfirmCheckout = async (details: {
    paymentMethod: PaymentMethod;
    amountReceived: number;
    changeDue: number;
    splitDetails?: SplitPaymentDetail;
    printImmediately: boolean;
    shareWhatsAppImmediately: boolean;
  }) => {
    if (cart.length === 0) return;

    const invoice: Invoice = {
      id: `inv-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      invoiceNumber: nextInvoiceNo,
      date: new Date().toISOString(),
      orderType,
      kitchenStatus: 'preparing',
      customerName: customerName.trim() || undefined,
      customerPhone: customerPhone.trim() || undefined,
      customerId: selectedCustomerId,
      items: [...cart],
      subtotal: calculations.subtotal,
      discountType: billDiscountType,
      discountValue: billDiscountValue,
      totalDiscount: calculations.totalDiscount,
      taxDetails: calculations.taxDetails,
      grandTotal: calculations.grandTotal,
      roundOff: 0,
      paymentMethod: details.paymentMethod,
      splitDetails: details.splitDetails,
      paymentStatus: details.paymentMethod === 'credit' ? 'pending' : 'paid',
      amountReceived: details.amountReceived,
      changeDue: details.changeDue,
      costTotal: calculations.costTotal,
      profit: calculations.profit,
      notes: orderNotes.trim() ? orderNotes.trim().slice(0, 300) : undefined,
      loyaltyPointsRedeemed: calculations.loyaltyPointsRedeemed,
      loyaltyDiscount: calculations.loyaltyDiscount,
      loyaltyPointsEarned: calculations.loyaltyPointsEarned,
      loyaltyPointsBalanceAfter: calculations.loyaltyPointsBalanceAfter
    };

    await onSaveInvoice(invoice);
    setCheckoutModalOpen(false);

    // Save and open invoice view (triggers clean iframe print if requested)
    setAutoPrintInvoice(details.printImmediately);
    setViewInvoice(invoice);

    // Clear current cart for next customer
    clearCart();
  };

  return (
    <div className="max-w-[1700px] mx-auto p-2.5 sm:p-4 lg:p-5 flex flex-col lg:flex-row gap-3 sm:gap-4 h-[calc(100vh-4.5rem)] select-none">
      {/* Mobile / Tablet View Switcher (Only visible on screens < lg) */}
      <div className="lg:hidden flex items-center bg-[#F2F9FF] p-1 rounded-xl border border-[#D9EDFC] shrink-0">
        <button
          type="button"
          onClick={() => setMobileTab('menu')}
          className={`flex-1 py-2 px-3 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            mobileTab === 'menu'
              ? 'bg-[#55B5F0] text-white shadow-xs'
              : 'text-[#18324A] hover:bg-white'
          }`}
        >
          <span>🍽️ Food Menu</span>
          <span className="text-[10px] opacity-80">({filteredProducts.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('cart')}
          className={`flex-1 py-2 px-3 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            mobileTab === 'cart'
              ? 'bg-[#55B5F0] text-white shadow-xs'
              : 'text-[#18324A] hover:bg-white'
          }`}
        >
          <span>🧾 Active Bill</span>
          {cart.length > 0 && (
            <span className="bg-white text-[#55B5F0] px-1.5 py-0.2 rounded-full text-[10px] font-extrabold shadow-2xs">
              {cart.reduce((s, i) => s + i.quantity, 0)}
            </span>
          )}
        </button>
      </div>

      {/* ============================================================== */}
      {/* LEFT SIDE: PRODUCTS, CATEGORIES & QUICK ADD                    */}
      {/* ============================================================== */}
      <div
        className={`${
          mobileTab === 'menu' ? 'flex' : 'hidden'
        } lg:flex flex-1 flex flex-col bg-white border border-[#D9EDFC] rounded-2xl shadow-xs overflow-hidden h-full min-w-0`}
      >
        {/* Top Control Bar: Search & Custom Item */}
        <div className="p-3 sm:p-4 bg-white border-b border-[#D9EDFC] flex items-center gap-2 sm:gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#718096]" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search waffle, burger, pizza, shake (or barcode)..."
              className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-[#D9EDFC] bg-[#F2F9FF] text-[#18324A] text-xs sm:text-sm focus:outline-none focus:border-[#78C7F7] focus:bg-white focus:ring-2 focus:ring-[#B9E3FF]/30 transition-all placeholder:text-[#718096]/70"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#718096] hover:text-[#18324A] cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              posAudio.playClick();
              setCustomItemModalOpen(true);
            }}
            className="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2.5 rounded-xl border border-[#78C7F7] bg-[#B9E3FF]/30 hover:bg-[#B9E3FF]/50 text-[#18324A] font-bold text-xs shadow-2xs transition-all cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#55B5F0]" />
            <span>+ Custom Item</span>
          </button>
        </div>

        {/* Categories Strip */}
        <div className="px-3 py-2 bg-[#F2F9FF] border-b border-[#D9EDFC] flex items-center gap-1.5 overflow-x-auto scrollbar-none">
          <button
            type="button"
            onClick={() => {
              posAudio.playClick();
              setSelectedCategoryId('all');
              setSelectedSubCategoryId('all');
            }}
            className={`px-3 py-1.5 sm:py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              selectedCategoryId === 'all'
                ? 'bg-[#55B5F0] text-white shadow-xs'
                : 'bg-white text-[#18324A] border border-[#D9EDFC] hover:bg-neutral-50'
            }`}
          >
            ✨ All Items ({products.filter((p) => p.isAvailable !== false).length + availableCombos.length})
          </button>

          {availableCombos.length > 0 && (
            <button
              type="button"
              onClick={() => {
                posAudio.playClick();
                setSelectedCategoryId('combos');
                setSelectedSubCategoryId('all');
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 sm:py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                selectedCategoryId === 'combos'
                  ? 'bg-[#55B5F0] text-white shadow-xs'
                  : 'bg-white text-[#18324A] border border-[#78C7F7] hover:bg-[#EBF7FF]'
              }`}
            >
              <span>🎁</span>
              <span>Combos</span>
              <span
                className={`text-[10px] ${
                  selectedCategoryId === 'combos' ? 'text-white/80' : 'text-[#55B5F0]'
                }`}
              >
                ({availableCombos.length})
              </span>
            </button>
          )}

          {mainCategories.map((cat) => {
            const subIds = new Set(
              categories.filter((c) => c.parentId === cat.id).map((c) => c.id)
            );
            const count = products.filter(
              (p) =>
                p.isAvailable !== false &&
                (p.categoryId === cat.id || subIds.has(p.categoryId))
            ).length;
            const isSelected = selectedCategoryId === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  posAudio.playClick();
                  setSelectedCategoryId(cat.id);
                  setSelectedSubCategoryId('all');
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 sm:py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  isSelected
                    ? 'bg-[#55B5F0] text-white shadow-xs'
                    : 'bg-white text-[#18324A] border border-[#D9EDFC] hover:bg-neutral-50'
                }`}
              >
                <span>{cat.icon || '🍽️'}</span>
                <span>{cat.name}</span>
                <span className={`text-[10px] ${isSelected ? 'text-white/80' : 'text-[#718096]'}`}>
                  ({count})
                </span>
              </button>
            );
          })}
        </div>

        {/* Sub-Categories Bar (shown when selected main category has sub-categories, e.g. Waffles -> Stick / Classic / Cake) */}
        {activeSubCategories.length > 0 && selectedMainCategory && (
          <div className="px-3 sm:px-4 py-2 bg-white border-b border-[#D9EDFC] flex items-center gap-1.5 overflow-x-auto scrollbar-none">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#718096] pr-1 shrink-0">
              {selectedMainCategory.name}:
            </span>
            <button
              type="button"
              onClick={() => {
                posAudio.playClick();
                setSelectedSubCategoryId('all');
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                selectedSubCategoryId === 'all'
                  ? 'bg-[#B9E3FF]/50 text-[#18324A] border border-[#78C7F7]'
                  : 'bg-[#F2F9FF] text-[#718096] border border-[#D9EDFC] hover:text-[#18324A]'
              }`}
            >
              All {selectedMainCategory.name}
            </button>
            {activeSubCategories.map((sub) => {
              const subCount = products.filter(
                (p) => p.isAvailable !== false && p.categoryId === sub.id
              ).length;
              const isSubSelected = selectedSubCategoryId === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => {
                    posAudio.playClick();
                    setSelectedSubCategoryId(sub.id);
                  }}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    isSubSelected
                      ? 'bg-[#55B5F0] text-white shadow-2xs'
                      : 'bg-[#F2F9FF] text-[#18324A] border border-[#D9EDFC] hover:border-[#78C7F7]'
                  }`}
                >
                  <span>{sub.icon || '🍽️'}</span>
                  <span>{sub.name}</span>
                  <span
                    className={`text-[10px] ${isSubSelected ? 'text-white/80' : 'text-[#718096]'}`}
                  >
                    ({subCount})
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Product & Combo Cards Grid */}
        <div className="flex-1 p-3 sm:p-4 overflow-y-auto bg-white space-y-4">
          {filteredCombos.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#55B5F0]">
                  Customisable Combo Meals
                </span>
                <span className="text-[11px] text-[#718096]">Tap to customise & add</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2.5 sm:gap-3">
                {filteredCombos.map((combo) => {
                  const comboCartQty = cart
                    .filter((ci) => ci.isCombo && ci.comboId === combo.id)
                    .reduce((sum, ci) => sum + ci.quantity, 0);

                  return (
                    <div
                      key={combo.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        posAudio.playClick();
                        setCustomizerCombo(combo);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          posAudio.playClick();
                          setCustomizerCombo(combo);
                        }
                      }}
                      className={`group relative text-left bg-[#F2F9FF] hover:bg-[#E6F4FE] border border-[#78C7F7] rounded-2xl p-2.5 sm:p-3 flex flex-col justify-between transition-all cursor-pointer shadow-xs active:scale-[0.98] select-none ${
                        comboCartQty > 0 ? 'ring-2 ring-[#55B5F0] bg-[#EBF7FF]' : ''
                      }`}
                    >
                      {comboCartQty > 0 && (
                        <div className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-[#55B5F0] text-white text-xs font-bold flex items-center justify-center shadow-xs z-10">
                          {comboCartQty}
                        </div>
                      )}

                      <div className="w-full h-22 sm:h-28 rounded-xl overflow-hidden bg-white border border-[#D9EDFC] mb-2 relative flex items-center justify-center">
                        {combo.image ? (
                          <img
                            src={combo.image}
                            alt={combo.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="text-3xl">🎁</div>
                        )}
                      </div>

                      <div className="flex-1 flex flex-col justify-between">
                        <div>
                          <h4 className="font-bold text-xs sm:text-sm text-[#18324A] line-clamp-2 leading-tight">
                            {combo.name}
                          </h4>
                          <span className="text-[10px] text-[#55B5F0] font-semibold mt-0.5 block">
                            {combo.groups.length} customisable choices
                          </span>
                        </div>

                        <div className="mt-2.5 flex items-center justify-between pt-1.5 border-t border-[#D9EDFC]/70">
                          <span className="font-mono-numbers font-extrabold text-xs sm:text-sm md:text-base text-[#18324A]">
                            {formatCurrency(combo.basePrice, settings.currency)}
                          </span>
                          <span className="text-xs font-bold text-white bg-[#55B5F0] group-hover:bg-[#3FA6E8] px-2.5 py-1 rounded-lg shadow-2xs">
                            Customise
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {filteredProducts.length === 0 && filteredCombos.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-8 text-[#718096]">
              <div className="w-16 h-16 rounded-2xl bg-[#F2F9FF] border border-[#D9EDFC] flex items-center justify-center text-[#55B5F0] mb-3">
                <Search className="w-8 h-8" />
              </div>
              <h4 className="font-bold text-base text-[#18324A]">No food items match</h4>
              <p className="text-xs text-[#718096] max-w-xs mt-1">
                Try searching for another keyword or check category filters.
              </p>
            </div>
          ) : filteredProducts.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2.5 sm:gap-3">
              {filteredProducts.map((product) => {
                const isLowStock = product.trackStock && product.stockQty <= product.minStockAlert;
                const isOutOfStock = product.trackStock && product.stockQty <= 0;
                const cartQty = cart
                  .filter((ci) => ci.productId === product.id)
                  .reduce((sum, ci) => sum + ci.quantity, 0);
                const hasOptions =
                  (product.variants && product.variants.length > 0) ||
                  (product.addons && product.addons.length > 0);

                return (
                  <div
                    key={product.id}
                    role="button"
                    tabIndex={isOutOfStock ? -1 : 0}
                    aria-disabled={isOutOfStock}
                    onClick={() => {
                      if (!isOutOfStock) handleProductClick(product);
                    }}
                    onKeyDown={(e) => {
                      if (!isOutOfStock && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        handleProductClick(product);
                      }
                    }}
                    className={`group relative text-left bg-[#F2F9FF] hover:bg-[#E6F4FE] border border-[#D9EDFC] hover:border-[#78C7F7] rounded-2xl p-2.5 sm:p-3 flex flex-col justify-between transition-all cursor-pointer shadow-xs active:scale-[0.98] select-none ${
                      isOutOfStock ? 'opacity-50 cursor-not-allowed pointer-events-none' : ''
                    } ${cartQty > 0 ? 'ring-2 ring-[#78C7F7] bg-[#EBF7FF]' : ''}`}
                  >
                    {/* Badge if item already in cart */}
                    {cartQty > 0 && (
                      <div className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-[#55B5F0] text-white text-xs font-bold flex items-center justify-center shadow-xs z-10 animate-in zoom-in-75 duration-100">
                        {cartQty}
                      </div>
                    )}

                    {/* Image / Fallback food graphic */}
                    <div className="w-full h-22 sm:h-28 rounded-xl overflow-hidden bg-white border border-[#D9EDFC] mb-2 relative flex items-center justify-center">
                      {product.image ? (
                        <img
                          src={product.image}
                          alt={product.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = 'none';
                          }}
                        />
                      ) : (
                        <div className="text-3xl opacity-85">
                          {categories.find((c) => c.id === product.categoryId)?.icon || '🍽️'}
                        </div>
                      )}

                      {/* Low Stock Badge */}
                      {product.trackStock && isLowStock && !isOutOfStock && (
                        <span className="absolute bottom-1 right-1 bg-amber-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-md shadow-2xs">
                          {product.stockQty} left
                        </span>
                      )}
                      {isOutOfStock && (
                        <span className="absolute inset-0 bg-slate-900/60 backdrop-blur-2xs flex items-center justify-center text-white text-xs font-bold">
                          Sold Out
                        </span>
                      )}
                    </div>

                    {/* Info */}
                    <div className="flex-1 flex flex-col justify-between">
                      <div>
                        <h4 className="font-bold text-xs sm:text-sm text-[#18324A] line-clamp-2 leading-tight">
                          {product.name}
                        </h4>
                        {product.variants && product.variants.length > 1 && product.description ? (
                          <span className="text-[10px] font-mono-numbers text-[#55B5F0] font-bold mt-0.5 block">
                            {product.description}
                          </span>
                        ) : hasOptions ? (
                          <span className="text-[10px] text-[#55B5F0] font-semibold mt-0.5 block">
                            Add-ons available
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-2.5 flex items-center justify-between pt-1.5 border-t border-[#D9EDFC]/70">
                        <span className="font-mono-numbers font-extrabold text-xs sm:text-sm md:text-base text-[#18324A]">
                          {formatCurrency(product.price, settings.currency)}
                        </span>

                        <div className="flex items-center gap-1.5">
                          {hasOptions && (
                            <button
                              type="button"
                              title="Choose size or toppings"
                              onClick={(e) => handleOpenCustomize(e, product)}
                              className="text-[10px] font-semibold text-[#718096] hover:text-[#18324A] bg-white hover:bg-neutral-100 px-1.5 py-1 rounded-lg border border-[#D9EDFC] cursor-pointer transition-colors"
                            >
                              ⚙️ Opts
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleProductClick(product);
                            }}
                            className="text-xs font-bold text-white bg-[#55B5F0] hover:bg-[#3FA6E8] px-2.5 py-1 rounded-lg shadow-2xs cursor-pointer transition-all active:scale-95"
                          >
                            + Add
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>

        {/* Mobile sticky cart pill when in menu view */}
        {cart.length > 0 && (
          <div className="lg:hidden p-2.5 bg-[#F2F9FF] border-t border-[#D9EDFC]">
            <button
              type="button"
              onClick={() => {
                posAudio.playClick();
                setMobileTab('cart');
              }}
              className="w-full bg-[#18324A] hover:bg-[#112435] text-white p-2.5 sm:p-3 rounded-xl shadow-md flex items-center justify-between cursor-pointer border border-[#78C7F7]/30 transition-all active:scale-[0.99]"
            >
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-lg bg-[#55B5F0] text-white flex items-center justify-center font-bold text-xs">
                  {cart.reduce((s, i) => s + i.quantity, 0)}
                </div>
                <div className="text-left">
                  <span className="font-mono-numbers font-bold text-sm text-white">
                    {formatCurrency(calculations.grandTotal, settings.currency)}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#78C7F7]">
                <span>View Bill & Pay</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </button>
          </div>
        )}
      </div>

      {/* ============================================================== */}
      {/* RIGHT SIDE: CURRENT BILL / CART & CHECKOUT                     */}
      {/* ============================================================== */}
      <div
        className={`${
          mobileTab === 'cart' ? 'flex' : 'hidden'
        } lg:flex w-full lg:w-[420px] xl:w-[460px] flex-col bg-white border border-[#D9EDFC] rounded-2xl shadow-xs overflow-hidden h-full shrink-0`}
      >
        {/* Bill Header */}
        <div className="p-3.5 sm:p-4 bg-[#F2F9FF] border-b border-[#D9EDFC] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-white rounded-xl text-[#55B5F0] border border-[#D9EDFC] shadow-2xs">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div>
              <span className="font-mono-numbers text-xs font-extrabold text-[#55B5F0] tracking-wide block">
                Bill No: {nextInvoiceNo}
              </span>
              <h3 className="font-display font-bold text-base text-[#18324A] leading-tight">
                Active Order
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={clearCart}
              title="Start a fresh new bill"
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-[#E6F4FE] text-[#18324A] text-xs font-bold rounded-xl border border-[#D9EDFC] hover:border-[#78C7F7] shadow-2xs transition-all cursor-pointer active:scale-95"
            >
              <Plus className="w-3.5 h-3.5 text-[#55B5F0]" />
              <span>+ New Bill</span>
            </button>
            {invoices.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  posAudio.playClick();
                  setViewInvoice(invoices[0]);
                }}
                title="Reprint previous bill"
                className="p-1.5 text-[#718096] hover:text-[#18324A] hover:bg-white rounded-lg border border-[#D9EDFC] cursor-pointer transition-colors"
              >
                <History className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Order Type Toggle: Dine-In / Takeaway */}
        <div className="px-3 pt-2.5 pb-1 bg-white">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F2F9FF] border border-[#D9EDFC]">
            <button
              type="button"
              onClick={() => {
                posAudio.playClick();
                setOrderType('dine_in');
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                orderType === 'dine_in'
                  ? 'bg-[#55B5F0] text-white shadow-xs'
                  : 'text-[#18324A] hover:bg-white'
              }`}
            >
              <Utensils className="w-3.5 h-3.5" />
              <span>Dine-In</span>
            </button>
            <button
              type="button"
              onClick={() => {
                posAudio.playClick();
                setOrderType('takeaway');
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                orderType === 'takeaway'
                  ? 'bg-[#55B5F0] text-white shadow-xs'
                  : 'text-[#18324A] hover:bg-white'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Takeaway</span>
            </button>
          </div>
        </div>

        {/* Customer Information (Optional Quick Billing) */}
        <div className="p-3 pt-2 bg-white border-b border-[#D9EDFC] space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div className="relative">
              <User className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#718096]" />
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Customer Name (Optional)"
                className="w-full pl-7 pr-2.5 py-1.5 rounded-lg border border-[#D9EDFC] bg-[#F2F9FF] text-xs text-[#18324A] focus:outline-none focus:border-[#78C7F7] focus:bg-white transition-all placeholder:text-[#718096]/70"
              />
            </div>
            <div className="relative">
              <Phone className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#718096]" />
              <input
                type="tel"
                list="dulcian-customer-phones"
                value={customerPhone}
                onChange={(e) => handlePhoneChange(e.target.value)}
                placeholder="Phone Number (Optional)"
                className="w-full pl-7 pr-2.5 py-1.5 rounded-lg border border-[#D9EDFC] bg-[#F2F9FF] text-xs text-[#18324A] font-mono-numbers focus:outline-none focus:border-[#78C7F7] focus:bg-white transition-all placeholder:text-[#718096]/70"
              />
              <datalist id="dulcian-customer-phones">
                {customers.map((c) => (
                  <option key={c.id} value={c.phone}>
                    {c.name} ({(c.loyaltyPoints || 0).toFixed(2)} pts)
                  </option>
                ))}
              </datalist>
            </div>
          </div>

          {/* Optional Table / Kitchen Note for Chef */}
          <div className="relative">
            <StickyNote className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#718096]" />
            <input
              type="text"
              maxLength={300}
              value={orderNotes}
              onChange={(e) => setOrderNotes(e.target.value)}
              placeholder={
                orderType === 'dine_in'
                  ? 'Table No. / Chef Note (e.g. Table 4, less sweet)...'
                  : 'Takeaway / Chef Note (e.g. pack separately, no nuts)...'
              }
              className="w-full pl-7 pr-2.5 py-1.5 rounded-lg border border-[#D9EDFC] bg-[#F2F9FF] text-xs text-[#18324A] focus:outline-none focus:border-[#78C7F7] focus:bg-white transition-all placeholder:text-[#718096]/70"
            />
          </div>

          {/* Returning Customer Royalty Points & Order History Strip */}
          {matchedCustomer && (
            <div className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#F2F9FF] border border-[#D9EDFC] text-[11px]">
              <div className="flex items-center gap-1.5 text-[#18324A] font-semibold min-w-0">
                <Award className="w-3.5 h-3.5 text-[#55B5F0] shrink-0" />
                {calculations.loyaltyEnabled ? (
                  <span className="truncate">
                    Royalty:{' '}
                    <strong className="font-mono-numbers text-[#18324A]">
                      {calculations.availablePoints.toFixed(2)} pts
                    </strong>{' '}
                    <span className="text-[#718096]">
                      ({formatCurrency(calculations.availablePoints, settings.currency)})
                    </span>
                  </span>
                ) : (
                  <span className="truncate font-bold">{matchedCustomer.name}</span>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    posAudio.playClick();
                    setShowCustomerHistoryModal(true);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold text-[10px] bg-white hover:bg-[#B9E3FF]/35 text-[#18324A] border border-[#78C7F7] transition-colors cursor-pointer"
                >
                  <History className="w-3 h-3 text-[#55B5F0]" />
                  <span>History ({matchedCustomerOrdersCount})</span>
                </button>
                {calculations.loyaltyEnabled && calculations.availablePoints > 0 && cart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      posAudio.playClick();
                      setRedeemPointsInput((prev) =>
                        prev > 0 ? 0 : calculations.maxRedeemable
                      );
                    }}
                    className={`px-2 py-0.5 rounded-md font-bold text-[10px] transition-colors cursor-pointer ${
                      calculations.loyaltyPointsRedeemed > 0
                        ? 'bg-red-50 text-[#E85D5D] border border-red-200'
                        : 'bg-[#55B5F0] hover:bg-[#3FA6E8] text-white'
                    }`}
                  >
                    {calculations.loyaltyPointsRedeemed > 0 ? 'Remove Pts' : 'Redeem All'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Cart Items List */}
        <div className="flex-1 overflow-y-auto p-3 divide-y divide-[#D9EDFC]/70 bg-white">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-[#718096]">
              <div className="w-14 h-14 rounded-2xl bg-[#F2F9FF] border border-[#D9EDFC] flex items-center justify-center text-[#55B5F0] mb-2.5">
                <ShoppingBag className="w-7 h-7" />
              </div>
              <h4 className="font-bold text-sm text-[#18324A]">Bill is currently empty</h4>
              <p className="text-xs text-[#718096] max-w-[200px] mt-1">
                Tap food cards on the left to add items to this invoice.
              </p>
            </div>
          ) : (
            cart.map((item) => {
              const { baseUnitPrice, baseLineTotal, hasAddons } = getCartItemPriceBreakdown(item);
              const addons = item.selectedAddons || [];
              return (
                <div key={item.cartItemId} className="py-2.5 first:pt-0 last:pb-0 flex items-start gap-2.5">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs sm:text-sm text-[#18324A] truncate">
                        {item.productName}
                      </span>
                      <span className="font-mono-numbers font-bold text-xs sm:text-sm text-[#18324A] shrink-0">
                        {formatCurrency(baseLineTotal, settings.currency)}
                      </span>
                    </div>

                    {/* Variant detail */}
                    {item.selectedVariant && (
                      <div className="text-[11px] text-[#718096] mt-0.5">
                        • Size: {item.selectedVariant.name}
                      </div>
                    )}

                    {/* Combo Variation & Selected Component Items */}
                    {item.isCombo && (
                      <div className="mt-1 space-y-0.5 pl-2 border-l-2 border-[#78C7F7]">
                        {item.comboVariationName && (
                          <div className="text-[11px] font-bold text-[#55B5F0]">
                            Plan: {item.comboVariationName}
                          </div>
                        )}
                        {(item.comboSelections || []).map((sel, sIdx) => (
                          <div
                            key={`${sel.groupId}-${sel.productId}-${sIdx}`}
                            className="flex items-center justify-between gap-2 text-[11px] text-[#18324A]"
                          >
                            <span className="truncate">
                              • {sel.quantity > 1 ? `${sel.quantity}× ` : ''}
                              {sel.productName}
                            </span>
                            {sel.extraCharge > 0 && (
                              <span className="font-mono-numbers text-[10px] font-semibold text-[#55B5F0] shrink-0">
                                +{formatCurrency(sel.extraCharge * sel.quantity, settings.currency)}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Separate Add-on price rows */}
                    {hasAddons && (
                      <div className="mt-1 space-y-0.5 pl-2 border-l-2 border-[#B9E3FF]">
                        {addons.map((addon) => (
                          <div
                            key={addon.id}
                            className="flex items-center justify-between gap-2 text-[11px] text-[#718096]"
                          >
                            <span className="truncate">+ {addon.name}</span>
                            <span className="font-mono-numbers font-semibold text-[#18324A] shrink-0">
                              +{formatCurrency(addon.price * item.quantity, settings.currency)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {item.note && (
                      <p className="text-[10px] text-[#55B5F0] italic mt-0.5">Note: {item.note}</p>
                    )}

                    {/* Quantity Stepper and Remove */}
                    <div className="flex items-center justify-between mt-2">
                      <span className="text-[11px] text-[#718096] font-mono-numbers">
                        {hasAddons
                          ? `${formatCurrency(baseUnitPrice, settings.currency)} + add-ons (${formatCurrency(
                              item.unitPrice,
                              settings.currency
                            )}/ea)`
                          : `${formatCurrency(item.unitPrice, settings.currency)} each`}
                      </span>

                      <div className="flex items-center gap-1.5">
                        <div className="flex items-center bg-[#F2F9FF] border border-[#D9EDFC] rounded-lg">
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.cartItemId, -1)}
                            className="w-7 h-7 flex items-center justify-center text-[#18324A] hover:bg-[#B9E3FF]/40 rounded-l-lg transition-colors cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="font-mono-numbers font-bold text-xs text-[#18324A] w-7 text-center">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.cartItemId, 1)}
                            className="w-7 h-7 flex items-center justify-center text-[#18324A] hover:bg-[#B9E3FF]/40 rounded-r-lg transition-colors cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeItem(item.cartItemId)}
                          className="p-1.5 text-[#718096] hover:text-[#E85D5D] hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Bill Summary & Calculations */}
        <div className="p-3.5 sm:p-4 bg-[#F2F9FF] border-t border-[#D9EDFC] space-y-2 text-xs">
          {/* Subtotal */}
          <div className="flex items-center justify-between text-[#718096]">
            <span>Subtotal ({cart.reduce((sum, i) => sum + i.quantity, 0)} items)</span>
            <span className="font-mono-numbers font-semibold text-[#18324A]">
              {formatCurrency(calculations.subtotal, settings.currency)}
            </span>
          </div>

          {/* Discount Trigger */}
          <div className="flex items-center justify-between text-[#718096]">
            <button
              type="button"
              onClick={() => setIsDiscountModalOpen(!isDiscountModalOpen)}
              className="flex items-center gap-1 text-[#55B5F0] hover:text-[#3FA6E8] font-bold cursor-pointer"
            >
              <Percent className="w-3 h-3" />
              <span>
                {calculations.totalDiscount > 0
                  ? `Discount (${billDiscountValue}${billDiscountType === 'percentage' ? '%' : ' flat'})`
                  : '+ Apply Discount'}
              </span>
            </button>
            <span
              className={`font-mono-numbers font-semibold ${
                calculations.totalDiscount > 0 ? 'text-[#22A06B]' : 'text-[#718096]'
              }`}
            >
              -{formatCurrency(calculations.totalDiscount, settings.currency)}
            </span>
          </div>

          {/* Discount inputs toggle */}
          {isDiscountModalOpen && (
            <div className="p-2.5 bg-white rounded-xl border border-[#D9EDFC] flex items-center gap-2">
              <input
                type="number"
                min="0"
                max={billDiscountType === 'percentage' ? 100 : calculations.subtotal}
                value={billDiscountValue || ''}
                placeholder="Discount"
                onChange={(e) => setBillDiscountValue(parseFloat(e.target.value) || 0)}
                className="w-24 px-2 py-1 border border-[#D9EDFC] rounded-lg text-xs font-mono-numbers text-[#18324A]"
              />
              <div className="flex items-center bg-[#F2F9FF] rounded-lg p-0.5 border border-[#D9EDFC]">
                <button
                  type="button"
                  onClick={() => setBillDiscountType('percentage')}
                  className={`px-2 py-0.5 text-[11px] font-bold rounded-md ${
                    billDiscountType === 'percentage' ? 'bg-[#55B5F0] text-white' : 'text-[#718096]'
                  }`}
                >
                  %
                </button>
                <button
                  type="button"
                  onClick={() => setBillDiscountType('flat')}
                  className={`px-2 py-0.5 text-[11px] font-bold rounded-md ${
                    billDiscountType === 'flat' ? 'bg-[#55B5F0] text-white' : 'text-[#718096]'
                  }`}
                >
                  {settings.currency}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setBillDiscountValue(0)}
                className="text-[11px] text-[#E85D5D] hover:underline ml-auto"
              >
                Remove
              </button>
            </div>
          )}

          {/* Royalty Points Redemption Row (when customer has points) */}
          {calculations.loyaltyEnabled && calculations.availablePoints > 0 && cart.length > 0 && (
            <div className="flex items-center justify-between gap-2 text-[#18324A]">
              <div className="flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-[#55B5F0]" />
                <span className="font-semibold">Redeem Pts:</span>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={calculations.maxRedeemable}
                  value={redeemPointsInput || ''}
                  placeholder="0.00"
                  onChange={(e) => {
                    const val = parseFloat(e.target.value) || 0;
                    setRedeemPointsInput(Math.max(0, Math.min(val, calculations.maxRedeemable)));
                  }}
                  className="w-16 px-1.5 py-0.5 rounded-md border border-[#D9EDFC] bg-white font-mono-numbers text-xs text-[#18324A]"
                />
              </div>
              <span
                className={`font-mono-numbers font-semibold ${
                  calculations.loyaltyDiscount > 0 ? 'text-[#22A06B]' : 'text-[#718096]'
                }`}
              >
                -{formatCurrency(calculations.loyaltyDiscount, settings.currency)}
              </span>
            </div>
          )}

          {/* Royalty Points Earned Indicator */}
          {calculations.loyaltyEnabled && cart.length > 0 && (
            <div className="flex items-center justify-between text-[11px] bg-white px-2.5 py-1.5 rounded-lg border border-[#D9EDFC]">
              <span className="flex items-center gap-1 font-semibold text-[#18324A]">
                <Award className="w-3.5 h-3.5 text-[#55B5F0]" />
                <span>Royalty Points ({calculations.loyaltyRate}%):</span>
              </span>
              {calculations.isRegisteredForLoyalty ? (
                <span className="font-mono-numbers font-bold text-[#22A06B]">
                  +{calculations.loyaltyPointsEarned.toFixed(2)} pts
                </span>
              ) : (
                <span className="text-[10px] font-semibold text-[#718096]">
                  Enter mobile no. to earn
                </span>
              )}
            </div>
          )}

          {/* Grand Total Hero Display */}
          <div className="pt-2 border-t border-[#D9EDFC] flex items-baseline justify-between">
            <span className="font-display font-extrabold text-sm text-[#18324A] uppercase tracking-wide">
              Grand Total
            </span>
            <span className="font-mono-numbers font-extrabold text-2xl text-[#18324A]">
              {formatCurrency(calculations.grandTotal, settings.currency)}
            </span>
          </div>

          {/* Large Tactile Checkout Button */}
          <button
            type="button"
            disabled={cart.length === 0}
            onClick={() => {
              posAudio.playClick();
              setCheckoutModalOpen(true);
            }}
            className={`w-full py-3.5 rounded-xl font-display font-bold text-base flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer active:scale-[0.98] ${
              cart.length > 0
                ? 'bg-[#55B5F0] hover:bg-[#3FA6E8] text-white shadow-[#55B5F0]/20'
                : 'bg-neutral-200 text-neutral-400 cursor-not-allowed'
            }`}
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>CHECKOUT · {formatCurrency(calculations.grandTotal, settings.currency)}</span>
          </button>
        </div>
      </div>

      {/* ============================================================== */}
      {/* MODALS: CUSTOM ITEM, VARIANT/ADDON, CHECKOUT & INVOICE         */}
      {/* ============================================================== */}
      <CustomItemModal
        isOpen={customItemModalOpen}
        onClose={() => setCustomItemModalOpen(false)}
        currency={settings.currency}
        onAdd={(item) => setCart((prev) => [...prev, item])}
      />

      {variantModalProduct && (
        <VariantModal
          key={variantModalProduct.id}
          product={variantModalProduct}
          isOpen={true}
          onClose={() => setVariantModalProduct(null)}
          currency={settings.currency}
          onConfirm={(item) => setCart((prev) => [...prev, item])}
        />
      )}

      {customizerCombo && (
        <ComboCustomizerModal
          key={customizerCombo.id}
          combo={customizerCombo}
          products={products}
          categories={categories}
          cart={cart}
          currency={settings.currency}
          isOpen={true}
          onClose={() => setCustomizerCombo(null)}
          onConfirm={(item) => setCart((prev) => [...prev, item])}
        />
      )}

      <CheckoutModal
        isOpen={checkoutModalOpen}
        onClose={() => setCheckoutModalOpen(false)}
        grandTotal={calculations.grandTotal}
        subtotal={calculations.subtotal}
        discount={calculations.totalDiscount}
        tax={calculations.taxDetails.totalTax}
        settings={settings}
        orderType={orderType}
        onOrderTypeChange={setOrderType}
        customerName={customerName}
        customerPhone={customerPhone}
        loyaltyDiscount={calculations.loyaltyDiscount}
        loyaltyPointsRedeemed={calculations.loyaltyPointsRedeemed}
        loyaltyPointsEarned={calculations.loyaltyPointsEarned}
        loyaltyPointsBalanceAfter={calculations.loyaltyPointsBalanceAfter}
        onConfirmPayment={handleConfirmCheckout}
      />

      <InvoiceModal
        invoice={viewInvoice}
        settings={settings}
        isOpen={!!viewInvoice}
        autoPrint={autoPrintInvoice}
        onClose={() => {
          setViewInvoice(null);
          setAutoPrintInvoice(false);
        }}
      />

      <CustomerHistoryModal
        customer={matchedCustomer || null}
        invoices={invoices}
        settings={settings}
        isOpen={showCustomerHistoryModal && Boolean(matchedCustomer)}
        onClose={() => setShowCustomerHistoryModal(false)}
      />
    </div>
  );
};
