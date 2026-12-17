/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Plus,
  Minus,
  Trash2,
  Save,
  Printer,
  Search,
  Utensils,
  ShoppingBag,
  IndianRupee,
  QrCode,
  CreditCard,
  Split,
  Clock,
  CheckCircle2,
  AlertCircle,
  Edit3
} from 'lucide-react';
import {
  Invoice,
  CartItem,
  Product,
  Category,
  BusinessSettings,
  PaymentMethod,
  OrderType
} from '../../types';
import { formatCurrency } from '../../utils/receiptGenerator';
import { toDateTimeLocalValue } from '../../utils/dateFilter';
import { posAudio } from '../../utils/audio';

interface EditBillModalProps {
  invoice: Invoice | null;
  products: Product[];
  categories: Category[];
  settings: BusinessSettings;
  isOpen: boolean;
  onClose: () => void;
  onSave: (previousInvoice: Invoice, updatedInvoice: Invoice) => Promise<void>;
  onSaveAndPrint?: (updatedInvoice: Invoice) => void;
}

export const EditBillModal: React.FC<EditBillModalProps> = ({
  invoice,
  products,
  categories,
  settings,
  isOpen,
  onClose,
  onSave,
  onSaveAndPrint
}) => {
  const [items, setItems] = useState<CartItem[]>([]);
  const [orderType, setOrderType] = useState<OrderType>('dine_in');
  const [dateTimeLocal, setDateTimeLocal] = useState<string>('');
  const [customerName, setCustomerName] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [discountType, setDiscountType] = useState<'flat' | 'percentage'>('flat');
  const [discountValue, setDiscountValue] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'pending'>('paid');
  const [splitCash, setSplitCash] = useState<number>(0);
  const [splitUpi, setSplitUpi] = useState<number>(0);
  const [splitCard, setSplitCard] = useState<number>(0);
  const [amountReceived, setAmountReceived] = useState<number>(0);
  const [notes, setNotes] = useState<string>('');

  const [itemSearch, setItemSearch] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Hydrate modal form whenever an invoice is opened
  useEffect(() => {
    if (!invoice || !isOpen) return;
    setItems(invoice.items.map((item) => ({ ...item })));
    setOrderType(invoice.orderType === 'takeaway' ? 'takeaway' : 'dine_in');
    setDateTimeLocal(toDateTimeLocalValue(invoice.date));
    setCustomerName(invoice.customerName || '');
    setCustomerPhone(invoice.customerPhone || '');
    setDiscountType(invoice.discountType === 'percentage' ? 'percentage' : 'flat');
    setDiscountValue(Number(invoice.discountValue || 0));
    setPaymentMethod(invoice.paymentMethod || 'cash');
    setPaymentStatus(invoice.paymentStatus === 'pending' ? 'pending' : 'paid');
    setSplitCash(Number(invoice.splitDetails?.cash || 0));
    setSplitUpi(Number(invoice.splitDetails?.upi || 0));
    setSplitCard(Number(invoice.splitDetails?.card || 0));
    setAmountReceived(Number(invoice.amountReceived || invoice.grandTotal || 0));
    setNotes(invoice.notes || '');
    setItemSearch('');
    setErrorMsg(null);
  }, [invoice, isOpen]);

  const categoryNameById = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((c) => map.set(c.id, c.name));
    return map;
  }, [categories]);

  const searchableProducts = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter((p) => p.name.toLowerCase().includes(q) || (p.barcode || '').toLowerCase().includes(q))
      .slice(0, 8);
  }, [products, itemSearch]);

  // Live bill calculations (No GST per store configuration)
  const totals = useMemo(() => {
    const subtotal = items.reduce(
      (sum, item) => sum + Math.max(0, Number(item.unitPrice || 0)) * Math.max(1, Number(item.quantity || 1)),
      0
    );
    const itemDiscounts = items.reduce(
      (sum, item) => sum + Math.max(0, Number(item.itemDiscount || 0)),
      0
    );
    const manualDiscount =
      discountType === 'percentage'
        ? (subtotal * Math.min(100, Math.max(0, Number(discountValue || 0)))) / 100
        : Math.max(0, Number(discountValue || 0));
    const loyaltyDiscount = Math.max(0, Number(invoice?.loyaltyDiscount || 0));
    const totalDiscount = Math.min(subtotal, manualDiscount + itemDiscounts + loyaltyDiscount);
    const exactGrand = Math.max(0, subtotal - totalDiscount);
    const grandTotal = Math.round(exactGrand);
    const roundOff = Number((grandTotal - exactGrand).toFixed(2));
    const costTotal = items.reduce(
      (sum, item) => sum + Math.max(0, Number(item.costPrice || 0)) * Math.max(1, Number(item.quantity || 1)),
      0
    );
    const profit = Number((grandTotal - costTotal).toFixed(2));
    const effectiveReceived =
      paymentMethod === 'credit'
        ? 0
        : paymentMethod === 'split'
          ? Math.max(0, splitCash) + Math.max(0, splitUpi) + Math.max(0, splitCard)
          : paymentMethod === 'cash'
            ? Math.max(0, Number(amountReceived || 0))
            : grandTotal;
    const changeDue =
      paymentMethod === 'cash' ? Math.max(0, Number((effectiveReceived - grandTotal).toFixed(2))) : 0;

    return {
      subtotal: Number(subtotal.toFixed(2)),
      totalDiscount: Number(totalDiscount.toFixed(2)),
      loyaltyDiscount,
      grandTotal,
      roundOff,
      costTotal: Number(costTotal.toFixed(2)),
      profit,
      effectiveReceived: Number(effectiveReceived.toFixed(2)),
      changeDue
    };
  }, [items, discountType, discountValue, invoice?.loyaltyDiscount, paymentMethod, splitCash, splitUpi, splitCard, amountReceived]);

  if (!isOpen || !invoice) return null;

  const handleQtyChange = (cartItemId: string, delta: number) => {
    posAudio.playClick();
    setItems((prev) =>
      prev.map((it) =>
        it.cartItemId === cartItemId
          ? { ...it, quantity: Math.max(1, it.quantity + delta) }
          : it
      )
    );
  };

  const handlePriceChange = (cartItemId: string, nextPrice: number) => {
    setItems((prev) =>
      prev.map((it) =>
        it.cartItemId === cartItemId
          ? { ...it, unitPrice: Math.max(0, Number.isFinite(nextPrice) ? nextPrice : 0) }
          : it
      )
    );
  };

  const handleRemoveItem = (cartItemId: string) => {
    if (items.length <= 1) {
      setErrorMsg('A bill must have at least 1 item. To remove the entire bill, use Delete.');
      return;
    }
    posAudio.playClick();
    setErrorMsg(null);
    setItems((prev) => prev.filter((it) => it.cartItemId !== cartItemId));
  };

  const handleAddProduct = (prod: Product) => {
    posAudio.playClick();
    setErrorMsg(null);
    setItems((prev) => {
      const existing = prev.find(
        (it) =>
          it.productId === prod.id &&
          !it.selectedVariant &&
          (!it.selectedAddons || it.selectedAddons.length === 0) &&
          it.unitPrice === prod.price
      );
      if (existing) {
        return prev.map((it) =>
          it.cartItemId === existing.cartItemId ? { ...it, quantity: it.quantity + 1 } : it
        );
      }
      const newItem: CartItem = {
        cartItemId: `edit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId: prod.id,
        productName: prod.name,
        categoryName: categoryNameById.get(prod.categoryId) || 'Menu',
        unitPrice: prod.price,
        costPrice: prod.costPrice || 0,
        quantity: 1,
        gstRate: 0,
        itemDiscount: 0
      };
      return [...prev, newItem];
    });
    setItemSearch('');
  };

  const handlePaymentMethodSelect = (method: PaymentMethod) => {
    posAudio.playClick();
    setPaymentMethod(method);
    if (method === 'credit') {
      setPaymentStatus('pending');
      setAmountReceived(0);
    } else {
      setPaymentStatus('paid');
      if (method === 'split') {
        if (splitCash + splitUpi + splitCard === 0) {
          setSplitCash(totals.grandTotal);
          setSplitUpi(0);
          setSplitCard(0);
        }
      } else {
        setAmountReceived(totals.grandTotal);
      }
    }
  };

  const buildUpdatedInvoice = (): Invoice | null => {
    if (items.length === 0) {
      setErrorMsg('Add at least 1 item to save this bill.');
      return null;
    }

    if (paymentMethod === 'split') {
      const splitSum = Number((splitCash + splitUpi + splitCard).toFixed(2));
      if (Math.abs(splitSum - totals.grandTotal) > 1) {
        setErrorMsg(
          `Split amounts (${formatCurrency(splitSum, settings.currency)}) must match Grand Total (${formatCurrency(totals.grandTotal, settings.currency)}).`
        );
        return null;
      }
    }

    let isoDate = invoice.date;
    if (dateTimeLocal) {
      const parsed = new Date(dateTimeLocal);
      if (!Number.isNaN(parsed.getTime())) {
        isoDate = parsed.toISOString();
      }
    }

    const updated: Invoice = {
      ...invoice,
      date: isoDate,
      orderType,
      customerName: customerName.trim() || undefined,
      customerPhone: customerPhone.trim() || undefined,
      items: items.map((it) => ({ ...it })),
      subtotal: totals.subtotal,
      discountType,
      discountValue: Math.max(0, Number(discountValue || 0)),
      totalDiscount: totals.totalDiscount,
      taxDetails: { cgst: 0, sgst: 0, totalTax: 0 },
      grandTotal: totals.grandTotal,
      roundOff: totals.roundOff,
      paymentMethod,
      splitDetails:
        paymentMethod === 'split'
          ? {
              cash: Math.max(0, Number(splitCash || 0)),
              upi: Math.max(0, Number(splitUpi || 0)),
              card: Math.max(0, Number(splitCard || 0))
            }
          : undefined,
      paymentStatus,
      amountReceived:
        paymentMethod === 'cash'
          ? Math.max(totals.grandTotal, totals.effectiveReceived)
          : totals.effectiveReceived,
      changeDue: totals.changeDue,
      costTotal: totals.costTotal,
      profit: totals.profit,
      notes: notes.trim() || undefined
    };

    return updated;
  };

  const handleSubmit = async (alsoPrint: boolean) => {
    setErrorMsg(null);
    const updated = buildUpdatedInvoice();
    if (!updated) return;

    setSaving(true);
    try {
      await onSave(invoice, updated);
      posAudio.playCheckoutSuccess();
      onClose();
      if (alsoPrint && onSaveAndPrint) {
        onSaveAndPrint(updated);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save bill changes. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const totalChanged = Math.abs(totals.grandTotal - invoice.grandTotal) >= 0.01;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
      onClick={() => !saving && onClose()}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-2xl bg-white border border-[#D9EDFC] shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-[#F2F9FF] border-b border-[#D9EDFC] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#55B5F0] text-white flex items-center justify-center shadow-xs shrink-0">
              <Edit3 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display font-extrabold text-base text-[#18324A]">
                  Edit Bill #{invoice.invoiceNumber}
                </h3>
                {totalChanged && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 font-mono-numbers">
                    {formatCurrency(invoice.grandTotal, settings.currency)} →{' '}
                    {formatCurrency(totals.grandTotal, settings.currency)}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#718096]">
                Modify items, quantities, discount, customer, or payment mode — stock &amp; reports update automatically
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close edit bill modal"
            className="p-1.5 rounded-lg text-[#718096] hover:text-[#18324A] hover:bg-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 overflow-y-auto space-y-5 text-xs text-[#18324A]">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[#E85D5D] font-semibold flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Row 1: Order Type, Date/Time, Customer */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#718096] mb-1">Order Type</label>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F2F9FF] border border-[#D9EDFC]">
                <button
                  type="button"
                  onClick={() => {
                    posAudio.playClick();
                    setOrderType('dine_in');
                  }}
                  className={`flex items-center justify-center gap-1 py-1.5 rounded-lg font-bold text-[11px] cursor-pointer transition-all ${
                    orderType === 'dine_in'
                      ? 'bg-[#55B5F0] text-white shadow-2xs'
                      : 'text-[#18324A] hover:bg-white'
                  }`}
                >
                  <Utensils className="w-3 h-3" />
                  <span>Dine-In</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    posAudio.playClick();
                    setOrderType('takeaway');
                  }}
                  className={`flex items-center justify-center gap-1 py-1.5 rounded-lg font-bold text-[11px] cursor-pointer transition-all ${
                    orderType === 'takeaway'
                      ? 'bg-[#55B5F0] text-white shadow-2xs'
                      : 'text-[#18324A] hover:bg-white'
                  }`}
                >
                  <ShoppingBag className="w-3 h-3" />
                  <span>Takeaway</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#718096] mb-1">Bill Date &amp; Time</label>
              <input
                type="datetime-local"
                value={dateTimeLocal}
                onChange={(e) => setDateTimeLocal(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#D9EDFC] bg-[#F2F9FF] focus:bg-white focus:border-[#55B5F0] focus:outline-none text-xs font-mono-numbers text-[#18324A]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#718096] mb-1">Customer Name</label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Walk-in"
                className="w-full px-3 py-2 rounded-xl border border-[#D9EDFC] bg-[#F2F9FF] focus:bg-white focus:border-[#55B5F0] focus:outline-none text-xs font-semibold text-[#18324A]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#718096] mb-1">Customer Phone</label>
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="Optional phone"
                className="w-full px-3 py-2 rounded-xl border border-[#D9EDFC] bg-[#F2F9FF] focus:bg-white focus:border-[#55B5F0] focus:outline-none text-xs font-mono-numbers text-[#18324A]"
              />
            </div>
          </div>

          {/* Row 2: Items Editor + Quick Add Item */}
          <div className="border border-[#D9EDFC] rounded-2xl overflow-hidden">
            <div className="px-4 py-3 bg-[#F2F9FF] border-b border-[#D9EDFC] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="font-display font-bold text-sm text-[#18324A]">
                Bill Items ({items.reduce((s, i) => s + i.quantity, 0)} qty)
              </span>

              {/* Add Item Search */}
              <div className="relative w-full sm:w-72">
                <Search className="w-3.5 h-3.5 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={itemSearch}
                  onChange={(e) => setItemSearch(e.target.value)}
                  placeholder="Add menu item to this bill..."
                  className="w-full pl-8 pr-7 py-1.5 rounded-xl border border-[#78C7F7] bg-white text-xs text-[#18324A] placeholder:text-[#718096] focus:outline-none focus:border-[#55B5F0]"
                />
                {itemSearch && (
                  <button
                    type="button"
                    onClick={() => setItemSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#718096] hover:text-[#18324A] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}

                {searchableProducts.length > 0 && (
                  <div className="absolute left-0 right-0 mt-1 bg-white border border-[#78C7F7] rounded-xl shadow-xl z-20 max-h-52 overflow-y-auto divide-y divide-[#D9EDFC]/60">
                    {searchableProducts.map((prod) => (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => handleAddProduct(prod)}
                        className="w-full px-3 py-2 flex items-center justify-between hover:bg-[#F2F9FF] text-left cursor-pointer"
                      >
                        <div className="min-w-0 pr-2">
                          <p className="font-bold text-xs text-[#18324A] truncate">{prod.name}</p>
                          <p className="text-[10px] text-[#718096]">
                            {categoryNameById.get(prod.categoryId) || 'Menu'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="font-mono-numbers font-bold text-xs text-[#55B5F0]">
                            {formatCurrency(prod.price, settings.currency)}
                          </span>
                          <span className="px-1.5 py-0.5 rounded-md bg-[#55B5F0] text-white text-[10px] font-bold">
                            + Add
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="divide-y divide-[#D9EDFC]/60">
              {items.map((item) => {
                const lineTotal = item.unitPrice * item.quantity;
                return (
                  <div
                    key={item.cartItemId}
                    className="p-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 bg-white hover:bg-[#F8FCFF]"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-xs text-[#18324A] truncate">{item.productName}</p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                        {item.selectedVariant && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#F2F9FF] border border-[#D9EDFC] text-[#18324A] font-semibold">
                            {item.selectedVariant.name}
                          </span>
                        )}
                        {item.comboVariationName && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#F2F9FF] border border-[#D9EDFC] text-[#18324A] font-semibold">
                            {item.comboVariationName}
                          </span>
                        )}
                        {item.selectedAddons && item.selectedAddons.length > 0 && (
                          <span className="text-[10px] text-[#718096]">
                            + {item.selectedAddons.map((a) => a.name).join(', ')}
                          </span>
                        )}
                      </div>
                      {item.isCombo && item.comboSelections && item.comboSelections.length > 0 && (
                        <div className="mt-1 pl-2 border-l-2 border-[#D9EDFC] space-y-0.5">
                          {item.comboSelections.map((sel, sIdx) => (
                            <p
                              key={`${sel.groupId}-${sel.productId}-${sIdx}`}
                              className="text-[10px] text-[#475569] leading-snug"
                            >
                              • {sel.quantity > 1 ? `${sel.quantity}× ` : ''}
                              {sel.productName}
                              {sel.extraCharge > 0 ? ` (+₹${sel.extraCharge})` : ''}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Unit Price Input */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[11px] text-[#718096] font-semibold">Rate:</span>
                      <input
                        type="number"
                        min={0}
                        step="1"
                        value={item.unitPrice}
                        onChange={(e) =>
                          handlePriceChange(item.cartItemId, parseFloat(e.target.value))
                        }
                        aria-label={`Unit price for ${item.productName}`}
                        className="w-20 px-2 py-1 rounded-lg border border-[#D9EDFC] bg-[#F2F9FF] focus:bg-white focus:border-[#55B5F0] focus:outline-none text-xs font-mono-numbers font-bold text-right text-[#18324A]"
                      />
                    </div>

                    {/* Quantity Stepper */}
                    <div className="flex items-center gap-1 bg-[#F2F9FF] border border-[#D9EDFC] rounded-lg p-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleQtyChange(item.cartItemId, -1)}
                        className="w-7 h-7 rounded-md bg-white hover:bg-[#E1F3FF] text-[#18324A] flex items-center justify-center cursor-pointer border border-[#D9EDFC]"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-7 text-center font-mono-numbers font-extrabold text-xs text-[#18324A]">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleQtyChange(item.cartItemId, 1)}
                        className="w-7 h-7 rounded-md bg-[#55B5F0] hover:bg-[#3FA6E8] text-white flex items-center justify-center cursor-pointer"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Line Total & Remove */}
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="w-20 text-right font-mono-numbers font-extrabold text-xs text-[#18324A]">
                        {formatCurrency(lineTotal, settings.currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(item.cartItemId)}
                        disabled={items.length <= 1}
                        title={items.length <= 1 ? 'Bill needs at least 1 item' : 'Remove item'}
                        className="p-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-[#E85D5D] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Row 3: Discount, Payment Method, Status, Notes */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Left: Discount & Payment */}
            <div className="space-y-3 p-4 rounded-2xl bg-[#F2F9FF]/60 border border-[#D9EDFC]">
              {/* Discount */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-[#718096] mb-1">
                    Discount Type
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white border border-[#D9EDFC]">
                    <button
                      type="button"
                      onClick={() => setDiscountType('flat')}
                      className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        discountType === 'flat'
                          ? 'bg-[#55B5F0] text-white'
                          : 'text-[#718096] hover:text-[#18324A]'
                      }`}
                    >
                      Flat ({settings.currency})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiscountType('percentage')}
                      className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        discountType === 'percentage'
                          ? 'bg-[#55B5F0] text-white'
                          : 'text-[#718096] hover:text-[#18324A]'
                      }`}
                    >
                      Percent (%)
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#718096] mb-1">
                    Discount Value
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={discountValue}
                    onChange={(e) => setDiscountValue(Math.max(0, parseFloat(e.target.value) || 0))}
                    className="w-full px-3 py-2 rounded-xl border border-[#D9EDFC] bg-white text-xs font-mono-numbers font-bold text-[#18324A] focus:outline-none focus:border-[#55B5F0]"
                  />
                </div>
              </div>

              {/* Payment Method */}
              <div>
                <label className="block text-[11px] font-bold text-[#718096] mb-1.5">
                  Payment Method
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {(
                    [
                      { id: 'cash', label: 'Cash', icon: IndianRupee },
                      { id: 'upi', label: 'UPI', icon: QrCode },
                      { id: 'card', label: 'Card', icon: CreditCard },
                      { id: 'split', label: 'Split', icon: Split },
                      { id: 'credit', label: 'Udhar', icon: Clock }
                    ] as const
                  ).map((m) => {
                    const Icon = m.icon;
                    const active = paymentMethod === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handlePaymentMethodSelect(m.id)}
                        className={`flex flex-col items-center justify-center gap-1 py-2 rounded-xl border text-[11px] font-bold cursor-pointer transition-all ${
                          active
                            ? 'bg-[#55B5F0] text-white border-[#55B5F0] shadow-2xs'
                            : 'bg-white text-[#18324A] border-[#D9EDFC] hover:border-[#78C7F7]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Split Payment Inputs */}
              {paymentMethod === 'split' && (
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div>
                    <label className="block text-[10px] font-bold text-[#718096] mb-1">Cash</label>
                    <input
                      type="number"
                      min={0}
                      value={splitCash}
                      onChange={(e) => setSplitCash(Math.max(0, parseFloat(e.target.value) || 0))}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#D9EDFC] bg-white text-xs font-mono-numbers font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-[#718096] mb-1">UPI</label>
                    <input
                      type="number"
                      min={0}
                      value={splitUpi}
                      onChange={(e) => setSplitUpi(Math.max(0, parseFloat(e.target.value) || 0))}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#D9EDFC] bg-white text-xs font-mono-numbers font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-[#718096] mb-1">Card</label>
                    <input
                      type="number"
                      min={0}
                      value={splitCard}
                      onChange={(e) => setSplitCard(Math.max(0, parseFloat(e.target.value) || 0))}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#D9EDFC] bg-white text-xs font-mono-numbers font-bold"
                    />
                  </div>
                </div>
              )}

              {/* Cash Received & Payment Status */}
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                {paymentMethod === 'cash' && (
                  <div>
                    <label className="block text-[11px] font-bold text-[#718096] mb-1">
                      Cash Received
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={amountReceived}
                      onChange={(e) => setAmountReceived(Math.max(0, parseFloat(e.target.value) || 0))}
                      className="w-full px-3 py-1.5 rounded-xl border border-[#D9EDFC] bg-white text-xs font-mono-numbers font-bold"
                    />
                  </div>
                )}

                <div className={paymentMethod === 'cash' ? '' : 'col-span-2'}>
                  <label className="block text-[11px] font-bold text-[#718096] mb-1">
                    Payment Status
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPaymentStatus('paid')}
                      className={`flex items-center justify-center gap-1 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                        paymentStatus === 'paid'
                          ? 'bg-emerald-50 border-emerald-300 text-[#22A06B]'
                          : 'bg-white border-[#D9EDFC] text-[#718096]'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Paid</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentStatus('pending')}
                      className={`flex items-center justify-center gap-1 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                        paymentStatus === 'pending'
                          ? 'bg-red-50 border-red-300 text-[#E85D5D]'
                          : 'bg-white border-[#D9EDFC] text-[#718096]'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>Pending</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Bill Summary & Notes */}
            <div className="flex flex-col justify-between p-4 rounded-2xl bg-white border border-[#D9EDFC] space-y-3">
              <div className="space-y-2">
                <div className="flex justify-between text-xs text-[#718096]">
                  <span>Items Subtotal</span>
                  <span className="font-mono-numbers font-bold text-[#18324A]">
                    {formatCurrency(totals.subtotal, settings.currency)}
                  </span>
                </div>
                {totals.totalDiscount > 0 && (
                  <div className="flex justify-between text-xs text-[#22A06B]">
                    <span>Total Discount</span>
                    <span className="font-mono-numbers font-bold">
                      -{formatCurrency(totals.totalDiscount, settings.currency)}
                    </span>
                  </div>
                )}
                {totals.roundOff !== 0 && (
                  <div className="flex justify-between text-xs text-[#718096]">
                    <span>Round Off</span>
                    <span className="font-mono-numbers">
                      {totals.roundOff > 0 ? '+' : ''}
                      {totals.roundOff.toFixed(2)}
                    </span>
                  </div>
                )}
                <div className="pt-2 border-t border-[#D9EDFC] flex items-center justify-between">
                  <span className="font-display font-extrabold text-sm text-[#18324A]">
                    Updated Grand Total
                  </span>
                  <span className="font-mono-numbers font-extrabold text-xl text-[#55B5F0]">
                    {formatCurrency(totals.grandTotal, settings.currency)}
                  </span>
                </div>
                {paymentMethod === 'cash' && totals.changeDue > 0 && (
                  <div className="flex justify-between text-[11px] text-[#22A06B] font-bold">
                    <span>Change Due</span>
                    <span className="font-mono-numbers">
                      {formatCurrency(totals.changeDue, settings.currency)}
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#718096] mb-1">
                  Bill Notes (Optional)
                </label>
                <input
                  type="text"
                  maxLength={250}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Updated item quantity / table change"
                  className="w-full px-3 py-2 rounded-xl border border-[#D9EDFC] bg-[#F2F9FF] focus:bg-white focus:border-[#55B5F0] focus:outline-none text-xs text-[#18324A]"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3.5 bg-[#F2F9FF] border-t border-[#D9EDFC] flex flex-wrap items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-[#D9EDFC] bg-white hover:bg-[#F8FCFF] text-[#18324A] font-bold text-xs cursor-pointer"
          >
            Cancel
          </button>
          {onSaveAndPrint && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSubmit(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#78C7F7] bg-white hover:bg-[#E1F3FF] text-[#18324A] font-bold text-xs cursor-pointer disabled:opacity-60"
            >
              <Printer className="w-4 h-4 text-[#55B5F0]" />
              <span>{saving ? 'Saving...' : 'Save & Print'}</span>
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSubmit(false)}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#55B5F0] hover:bg-[#3FA6E8] text-white font-bold text-xs shadow-xs cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving Changes...' : 'Save Bill Changes'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
