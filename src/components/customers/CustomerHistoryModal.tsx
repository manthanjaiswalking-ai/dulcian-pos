/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  X,
  Receipt,
  Clock,
  Search,
  Printer,
  Utensils,
  ShoppingBag,
  CheckCircle2,
  Award,
  Flame,
  ChevronDown,
  ChevronUp,
  Phone,
  MapPin
} from 'lucide-react';
import { Customer, Invoice, BusinessSettings, OrderType } from '../../types';
import {
  formatCurrency,
  formatDateTime,
  formatOrderTypeLabel,
  getCartItemPriceBreakdown
} from '../../utils/receiptGenerator';
import { InvoiceModal } from '../pos/InvoiceModal';
import { posAudio } from '../../utils/audio';

function normalizePhoneDigits(phone?: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

// Reliably match all invoices belonging to a customer (by ID, normalized phone, or fallback exact name)
export function getCustomerInvoices(customer: Customer, invoices: Invoice[]): Invoice[] {
  const custPhone = normalizePhoneDigits(customer.phone);
  const custNameLower = customer.name.trim().toLowerCase();

  return invoices
    .filter((inv) => {
      if (inv.customerId && inv.customerId === customer.id) return true;
      const invPhone = normalizePhoneDigits(inv.customerPhone);
      if (custPhone && invPhone && custPhone === invPhone) return true;
      if (!custPhone && !invPhone && inv.customerName?.trim().toLowerCase() === custNameLower) {
        return true;
      }
      return false;
    })
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

// Compute top most-ordered menu items for a customer
export function getCustomerTopItems(
  customerInvoices: Invoice[],
  limit: number = 4
): { name: string; qty: number; totalSpent: number }[] {
  const itemMap = new Map<string, { name: string; qty: number; totalSpent: number }>();

  customerInvoices.forEach((inv) => {
    inv.items.forEach((item) => {
      const key = item.productName.trim().toLowerCase();
      const existing = itemMap.get(key) || {
        name: item.productName,
        qty: 0,
        totalSpent: 0
      };
      existing.qty += item.quantity;
      existing.totalSpent += item.unitPrice * item.quantity;
      itemMap.set(key, existing);
    });
  });

  return Array.from(itemMap.values())
    .sort((a, b) => b.qty - a.qty || b.totalSpent - a.totalSpent)
    .slice(0, limit);
}

interface OrderHistoryCardProps {
  invoice: Invoice;
  settings: BusinessSettings;
  defaultExpanded?: boolean;
  onViewInvoice: (invoice: Invoice) => void;
}

export const OrderHistoryCard: React.FC<OrderHistoryCardProps> = ({
  invoice,
  settings,
  defaultExpanded = true,
  onViewInvoice
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const isTakeaway = invoice.orderType === 'takeaway';
  const totalQty = invoice.items.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <div className="bg-white border border-[#D9EDFC] rounded-xl overflow-hidden shadow-2xs transition-all">
      {/* Order Card Header */}
      <div
        onClick={() => {
          posAudio.playClick();
          setExpanded((prev) => !prev);
        }}
        className="p-3 bg-[#F2F9FF]/75 hover:bg-[#F2F9FF] transition-colors cursor-pointer flex items-start justify-between gap-2"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono-numbers font-extrabold text-xs text-[#55B5F0]">
              #{invoice.invoiceNumber}
            </span>
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-white text-[#18324A] border border-[#D9EDFC]">
              {isTakeaway ? (
                <ShoppingBag className="w-2.5 h-2.5 text-[#55B5F0]" />
              ) : (
                <Utensils className="w-2.5 h-2.5 text-[#55B5F0]" />
              )}
              {formatOrderTypeLabel(invoice.orderType)}
            </span>
            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-[#B9E3FF]/35 text-[#18324A] border border-[#78C7F7]/60 uppercase">
              {invoice.paymentMethod}
            </span>
            {invoice.paymentStatus === 'pending' ? (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-red-50 text-[#E85D5D] border border-red-200">
                <Clock className="w-2.5 h-2.5" />
                Pending
              </span>
            ) : (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-[#22A06B] border border-emerald-200">
                <CheckCircle2 className="w-2.5 h-2.5" />
                Paid
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-[#718096]">
            <span>{formatDateTime(invoice.date)}</span>
            <span>•</span>
            <span className="font-semibold text-[#18324A]">
              {totalQty} {totalQty === 1 ? 'item' : 'items'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="text-right">
            <span className="font-mono-numbers font-extrabold text-sm text-[#18324A] block">
              {formatCurrency(invoice.grandTotal, settings.currency)}
            </span>
            {(invoice.loyaltyPointsEarned || 0) > 0 && (
              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#22A06B]">
                <Award className="w-2.5 h-2.5" />+{(invoice.loyaltyPointsEarned || 0).toFixed(1)} pts
              </span>
            )}
          </div>
          <span className="p-1 rounded-lg text-[#718096] bg-white border border-[#D9EDFC]">
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </span>
        </div>
      </div>

      {/* Expanded Itemized Order Details */}
      {expanded && (
        <div className="p-3 bg-white border-t border-[#D9EDFC] space-y-2.5">
          {/* Line Items */}
          <div className="divide-y divide-[#D9EDFC]/60">
            {invoice.items.map((item, idx) => {
              const { baseUnitPrice, baseLineTotal } = getCartItemPriceBreakdown(item);
              const addons = item.selectedAddons || [];

              return (
                <div key={`${invoice.id}-item-${idx}`} className="py-1.5 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-bold text-[#18324A]">{item.productName}</span>
                      <span className="ml-1.5 font-mono-numbers text-[11px] font-bold text-[#55B5F0]">
                        ×{item.quantity}
                      </span>
                      {item.selectedVariant && (
                        <span className="block text-[10px] text-[#718096]">
                          Size: {item.selectedVariant.name}
                        </span>
                      )}
                      {item.note && (
                        <span className="block text-[10px] italic text-[#55B5F0]">
                          Note: {item.note}
                        </span>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-mono-numbers font-bold text-[#18324A] block">
                        {formatCurrency(baseLineTotal, settings.currency)}
                      </span>
                      {item.quantity > 1 && (
                        <span className="font-mono-numbers text-[10px] text-[#718096]">
                          {formatCurrency(baseUnitPrice, settings.currency)} each
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Separate Add-ons */}
                  {addons.length > 0 && (
                    <div className="mt-1 pl-3 space-y-0.5 border-l-2 border-[#B9E3FF]">
                      {addons.map((addon, aIdx) => (
                        <div
                          key={`${invoice.id}-item-${idx}-addon-${aIdx}`}
                          className="flex items-center justify-between gap-2 text-[11px] text-[#718096]"
                        >
                          <span className="truncate">
                            + Add-on: <span className="text-[#18324A] font-medium">{addon.name}</span>
                            {item.quantity > 1 ? ` ×${item.quantity}` : ''}
                          </span>
                          <span className="font-mono-numbers font-semibold text-[#18324A] shrink-0">
                            {formatCurrency(addon.price * item.quantity, settings.currency)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Totals & Reprint Footer */}
          <div className="pt-2 border-t border-dashed border-[#D9EDFC] flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#718096]">
              <span>
                Subtotal:{' '}
                <strong className="font-mono-numbers text-[#18324A]">
                  {formatCurrency(invoice.subtotal, settings.currency)}
                </strong>
              </span>
              {invoice.totalDiscount > 0 && (
                <span className="text-[#22A06B] font-semibold">
                  Discount: -{formatCurrency(invoice.totalDiscount, settings.currency)}
                </span>
              )}
              {(invoice.loyaltyDiscount || 0) > 0 && (
                <span className="text-[#22A06B] font-semibold">
                  Pts Used ({(invoice.loyaltyPointsRedeemed || 0).toFixed(1)}): -
                  {formatCurrency(invoice.loyaltyDiscount || 0, settings.currency)}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                posAudio.playClick();
                onViewInvoice(invoice);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#78C7F7] bg-[#F2F9FF] hover:bg-[#B9E3FF]/40 text-[#18324A] font-bold text-[11px] transition-colors cursor-pointer"
            >
              <Printer className="w-3 h-3 text-[#55B5F0]" />
              <span>View / Print Bill</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

interface CustomerHistoryModalProps {
  customer: Customer | null;
  invoices: Invoice[];
  settings: BusinessSettings;
  isOpen: boolean;
  onClose: () => void;
}

export const CustomerHistoryModal: React.FC<CustomerHistoryModalProps> = ({
  customer,
  invoices,
  settings,
  isOpen,
  onClose
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [orderTypeFilter, setOrderTypeFilter] = useState<'all' | OrderType>('all');
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);

  const customerInvoices = useMemo(() => {
    if (!customer) return [];
    return getCustomerInvoices(customer, invoices);
  }, [customer, invoices]);

  const topItems = useMemo(() => getCustomerTopItems(customerInvoices, 5), [customerInvoices]);

  const stats = useMemo(() => {
    let totalSpent = 0;
    let totalItemsOrdered = 0;
    let dineInCount = 0;
    let takeawayCount = 0;

    customerInvoices.forEach((inv) => {
      totalSpent += inv.grandTotal;
      totalItemsOrdered += inv.items.reduce((s, i) => s + i.quantity, 0);
      if (inv.orderType === 'takeaway') takeawayCount += 1;
      else dineInCount += 1;
    });

    const avgOrder = customerInvoices.length > 0 ? totalSpent / customerInvoices.length : 0;
    return {
      orderCount: customerInvoices.length,
      totalSpent,
      totalItemsOrdered,
      dineInCount,
      takeawayCount,
      avgOrder
    };
  }, [customerInvoices]);

  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customerInvoices.filter((inv) => {
      if (orderTypeFilter !== 'all' && (inv.orderType || 'dine_in') !== orderTypeFilter) {
        return false;
      }
      if (!q) return true;
      const matchBill = inv.invoiceNumber.toLowerCase().includes(q);
      const matchItem = inv.items.some(
        (item) =>
          item.productName.toLowerCase().includes(q) ||
          item.selectedVariant?.name.toLowerCase().includes(q) ||
          item.selectedAddons?.some((a) => a.name.toLowerCase().includes(q))
      );
      const matchPay = inv.paymentMethod.toLowerCase().includes(q);
      return matchBill || matchItem || matchPay;
    });
  }, [customerInvoices, searchQuery, orderTypeFilter]);

  if (!isOpen || !customer) return null;

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/55 backdrop-blur-xs animate-in fade-in duration-150">
        <div className="bg-white border border-[#D9EDFC] rounded-2xl max-w-4xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
          {/* Header */}
          <div className="px-5 sm:px-6 py-4 bg-[#F2F9FF] border-b border-[#D9EDFC] flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display font-extrabold text-lg sm:text-xl text-[#18324A] truncate">
                  {customer.name} — Order History
                </h3>
                <span className="text-[11px] font-bold bg-[#B9E3FF]/45 text-[#18324A] px-2.5 py-0.5 rounded-full border border-[#78C7F7]">
                  {stats.orderCount} {stats.orderCount === 1 ? 'Order' : 'Orders'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-[#718096] mt-1">
                {customer.phone && (
                  <span className="inline-flex items-center gap-1 font-mono-numbers">
                    <Phone className="w-3.5 h-3.5 text-[#55B5F0]" />
                    {customer.phone}
                  </span>
                )}
                {customer.address && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#55B5F0]" />
                    {customer.address}
                  </span>
                )}
                {customerInvoices[0] && (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-[#55B5F0]" />
                    Last Visit: {formatDateTime(customerInvoices[0].date)}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-[#718096] hover:text-[#18324A] hover:bg-white rounded-xl transition-colors cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Summary KPI Strip */}
          <div className="px-5 sm:px-6 py-3.5 bg-white border-b border-[#D9EDFC] grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-[#F2F9FF] border border-[#D9EDFC]">
              <span className="text-[10px] font-bold uppercase text-[#718096] block">
                Total Spent
              </span>
              <span className="font-mono-numbers text-lg font-extrabold text-[#18324A]">
                {formatCurrency(stats.totalSpent, settings.currency)}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#F2F9FF] border border-[#D9EDFC]">
              <span className="text-[10px] font-bold uppercase text-[#718096] block">
                Items Ordered
              </span>
              <span className="font-mono-numbers text-lg font-extrabold text-[#18324A]">
                {stats.totalItemsOrdered}
              </span>
              <span className="text-[10px] text-[#718096] block">
                Avg {formatCurrency(stats.avgOrder, settings.currency)} / bill
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#F2F9FF] border border-[#D9EDFC]">
              <span className="text-[10px] font-bold uppercase text-[#718096] block">
                Dine-In / Takeaway
              </span>
              <span className="font-mono-numbers text-lg font-extrabold text-[#55B5F0]">
                {stats.dineInCount} / {stats.takeawayCount}
              </span>
              <span className="text-[10px] text-[#718096] block">Order preference</span>
            </div>
            <div className="p-3 rounded-xl bg-[#F2F9FF] border border-[#D9EDFC]">
              <span className="text-[10px] font-bold uppercase text-[#718096] block">
                Royalty Points
              </span>
              <span className="font-mono-numbers text-lg font-extrabold text-[#22A06B]">
                {(customer.loyaltyPoints || 0).toFixed(2)} pts
              </span>
              <span className="text-[10px] text-[#718096] block">
                Credit Due: {formatCurrency(customer.balance || 0, settings.currency)}
              </span>
            </div>
          </div>

          {/* Most Ordered Items Strip */}
          {topItems.length > 0 && (
            <div className="px-5 sm:px-6 py-2.5 bg-[#F8FCFF] border-b border-[#D9EDFC] flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#18324A] mr-1">
                <Flame className="w-3.5 h-3.5 text-[#55B5F0]" />
                Frequently Ordered:
              </span>
              {topItems.map((item, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-[#D9EDFC] text-[11px] font-semibold text-[#18324A]"
                >
                  <span>{item.name}</span>
                  <span className="font-mono-numbers font-extrabold text-[#55B5F0]">
                    ×{item.qty}
                  </span>
                </span>
              ))}
            </div>
          )}

          {/* Filter & Search Bar */}
          <div className="px-5 sm:px-6 py-3 bg-white border-b border-[#D9EDFC] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by item name, add-on, bill #, or payment mode..."
                className="w-full pl-9 pr-8 py-2 text-xs bg-[#F2F9FF] border border-[#D9EDFC] rounded-xl text-[#18324A] placeholder:text-[#718096] focus:outline-none focus:bg-white focus:border-[#55B5F0]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#718096] hover:text-[#18324A] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="inline-flex items-center bg-[#F2F9FF] p-1 rounded-xl border border-[#D9EDFC] shrink-0">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'dine_in', label: 'Dine-In' },
                  { id: 'takeaway', label: 'Takeaway' }
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    posAudio.playClick();
                    setOrderTypeFilter(tab.id);
                  }}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    orderTypeFilter === tab.id
                      ? 'bg-white text-[#18324A] shadow-2xs border border-[#78C7F7]'
                      : 'text-[#718096] hover:text-[#18324A]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Orders List */}
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 bg-[#F8FCFF] space-y-3">
            {filteredInvoices.length === 0 ? (
              <div className="bg-white border border-[#D9EDFC] rounded-2xl p-10 text-center">
                <div className="w-12 h-12 mx-auto mb-2.5 rounded-2xl bg-[#F2F9FF] border border-[#D9EDFC] flex items-center justify-center text-[#55B5F0]">
                  <Receipt className="w-6 h-6" />
                </div>
                <p className="text-sm font-bold text-[#18324A]">
                  {customerInvoices.length === 0
                    ? 'No past orders recorded yet'
                    : 'No orders match your filter'}
                </p>
                <p className="text-xs text-[#718096] mt-1">
                  {customerInvoices.length === 0
                    ? 'Once this customer places an order in POS Billing, full itemized bill details will appear here.'
                    : 'Try clearing your search or switching order type filter.'}
                </p>
              </div>
            ) : (
              filteredInvoices.map((inv) => (
                <OrderHistoryCard
                  key={inv.id}
                  invoice={inv}
                  settings={settings}
                  defaultExpanded={true}
                  onViewInvoice={(selected) => setPreviewInvoice(selected)}
                />
              ))
            )}
          </div>

          {/* Footer */}
          <div className="px-5 sm:px-6 py-3.5 bg-[#F2F9FF] border-t border-[#D9EDFC] flex items-center justify-between">
            <span className="text-xs text-[#718096]">
              Showing <strong className="text-[#18324A]">{filteredInvoices.length}</strong> of{' '}
              <strong className="text-[#18324A]">{customerInvoices.length}</strong> orders
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-[#55B5F0] hover:bg-[#3FA6E8] text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>

      {/* Full Invoice Preview / Print Modal */}
      <InvoiceModal
        invoice={previewInvoice}
        settings={settings}
        isOpen={Boolean(previewInvoice)}
        onClose={() => setPreviewInvoice(null)}
      />
    </>
  );
};
