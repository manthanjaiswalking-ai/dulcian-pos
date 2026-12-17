/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  TrendingUp,
  Receipt,
  IndianRupee,
  CreditCard,
  QrCode,
  AlertTriangle,
  Flame,
  Printer,
  Clock,
  Sparkles,
  ShoppingBag,
  Search,
  X,
  CheckCircle2,
  Award,
  ChevronDown,
  ChevronUp,
  Trash2,
  Utensils,
  Edit3,
  Calendar
} from 'lucide-react';
import { Invoice, Product, Category, BusinessSettings, PaymentMethod, OrderType } from '../../types';
import { formatCurrency, formatDateTime, formatOrderTypeLabel } from '../../utils/receiptGenerator';
import {
  toLocalDateKey,
  getTodayLocalDateKey,
  isWithinDateRange,
  formatShortDateLabel
} from '../../utils/dateFilter';
import { InvoiceModal } from '../pos/InvoiceModal';
import { DeleteSalePinModal } from './DeleteSalePinModal';
import { EditBillModal } from './EditBillModal';
import { posAudio } from '../../utils/audio';
import { expandInvoiceItemsForReporting } from '../../utils/comboUtils';

interface DashboardProps {
  invoices: Invoice[];
  products: Product[];
  categories: Category[];
  settings: BusinessSettings;
  onNavigateToPOS: () => void;
  onNavigateToInventory: () => void;
  onUpdateInvoice: (previousInvoice: Invoice, updatedInvoice: Invoice) => Promise<void>;
  onDeleteInvoice: (id: string) => Promise<void>;
  onDeleteInvoices: (ids: string[]) => Promise<void>;
  onDeleteAllInvoices: () => Promise<void>;
}

export const Dashboard: React.FC<DashboardProps> = ({
  invoices,
  products,
  categories,
  settings,
  onNavigateToPOS,
  onNavigateToInventory,
  onUpdateInvoice,
  onDeleteInvoice,
  onDeleteInvoices,
  onDeleteAllInvoices
}) => {
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<
    | { mode: 'single'; invoice: Invoice }
    | { mode: 'multiple'; ids: string[]; totalAmount: number }
    | { mode: 'all' }
    | null
  >(null);
  const [trendRange, setTrendRange] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [orderPeriod, setOrderPeriod] = useState<'all' | 'today' | 'week' | 'month' | 'custom'>('all');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [orderPaymentFilter, setOrderPaymentFilter] = useState<'all' | PaymentMethod>('all');
  const [orderTypeFilter, setOrderTypeFilter] = useState<'all' | OrderType>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [showAllOrders, setShowAllOrders] = useState(false);

  // Filter today's invoices using local calendar date
  const todayDateStr = getTodayLocalDateKey();

  const todayInvoices = useMemo(() => {
    return invoices.filter((inv) => toLocalDateKey(inv.date) === todayDateStr);
  }, [invoices, todayDateStr]);

  // Statistics
  const stats = useMemo(() => {
    let todaySales = 0;
    let todayProfit = 0;
    let cashSales = 0;
    let upiSales = 0;
    let cardSales = 0;
    let pendingSales = 0;

    todayInvoices.forEach((inv) => {
      todaySales += inv.grandTotal;
      todayProfit += inv.profit || 0;

      if (inv.paymentStatus === 'pending') {
        pendingSales += inv.grandTotal;
      }

      if (inv.paymentMethod === 'cash') {
        cashSales += inv.grandTotal;
      } else if (inv.paymentMethod === 'upi') {
        upiSales += inv.grandTotal;
      } else if (inv.paymentMethod === 'card') {
        cardSales += inv.grandTotal;
      } else if (inv.paymentMethod === 'split' && inv.splitDetails) {
        cashSales += inv.splitDetails.cash || 0;
        upiSales += inv.splitDetails.upi || 0;
        cardSales += inv.splitDetails.card || 0;
      }
    });

    // Low stock items
    const lowStockItems = products.filter(
      (p) => p.trackStock && p.stockQty <= p.minStockAlert
    );

    // Best-selling products (expanding combos so component item sales are counted accurately)
    const productSalesMap = new Map<string, { name: string; qty: number; revenue: number }>();
    invoices.forEach((inv) => {
      expandInvoiceItemsForReporting(inv.items, products, categories).forEach((sold) => {
        const cur = productSalesMap.get(sold.productId) || {
          name: sold.productName,
          qty: 0,
          revenue: 0
        };
        cur.qty += sold.qty;
        cur.revenue += sold.revenue;
        productSalesMap.set(sold.productId, cur);
      });
    });

    const bestSellers = Array.from(productSalesMap.values())
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);

    return {
      todaySales,
      todayProfit,
      billsCount: todayInvoices.length,
      cashSales,
      upiSales,
      cardSales,
      pendingSales,
      lowStockItems,
      bestSellers
    };
  }, [todayInvoices, products, categories, invoices]);

  // Sales Trend chart data
  const trendData = useMemo(() => {
    const points: { label: string; amount: number; count: number }[] = [];

    if (trendRange === 'daily') {
      // Last 7 days
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dateStr = toLocalDateKey(d);
        const dayInvs = invoices.filter((inv) => toLocalDateKey(inv.date) === dateStr);
        const amount = dayInvs.reduce((s, inv) => s + inv.grandTotal, 0);
        const dayName = i === 0 ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short' });
        points.push({ label: `${dayName} (${d.getDate()})`, amount, count: dayInvs.length });
      }
    } else if (trendRange === 'weekly') {
      // Last 4 weeks
      for (let w = 3; w >= 0; w--) {
        const start = new Date();
        start.setDate(start.getDate() - (w + 1) * 7);
        const end = new Date();
        end.setDate(end.getDate() - w * 7);

        const weekInvs = invoices.filter((inv) => {
          const invDate = new Date(inv.date);
          return invDate >= start && invDate < end;
        });
        const amount = weekInvs.reduce((s, inv) => s + inv.grandTotal, 0);
        points.push({
          label: w === 0 ? 'This Week' : `${w}w ago`,
          amount,
          count: weekInvs.length
        });
      }
    } else {
      // Last 6 months
      for (let m = 5; m >= 0; m--) {
        const d = new Date();
        d.setMonth(d.getMonth() - m);
        const monthYear = d.toLocaleDateString('en-US', { month: 'short' });
        const monthNum = d.getMonth();
        const yearNum = d.getFullYear();

        const monthInvs = invoices.filter((inv) => {
          const dt = new Date(inv.date);
          return dt.getMonth() === monthNum && dt.getFullYear() === yearNum;
        });
        const amount = monthInvs.reduce((s, inv) => s + inv.grandTotal, 0);
        points.push({ label: monthYear, amount, count: monthInvs.length });
      }
    }

    const maxAmount = Math.max(...points.map((p) => p.amount), 1);
    return { points, maxAmount };
  }, [invoices, trendRange]);

  // Total Orders overview metrics
  const orderStats = useMemo(() => {
    const now = new Date();
    const weekAgo = new Date(now);
    weekAgo.setDate(now.getDate() - 7);
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    let totalRevenue = 0;
    let totalItemsSold = 0;
    let todayItemsSold = 0;
    let weekOrders = 0;
    let monthOrders = 0;
    let paidOrders = 0;
    let pendingOrders = 0;
    let dineInOrders = 0;
    let takeawayOrders = 0;

    invoices.forEach((inv) => {
      totalRevenue += inv.grandTotal;
      const itemCount = inv.items.reduce((sum, item) => sum + item.quantity, 0);
      totalItemsSold += itemCount;

      if (toLocalDateKey(inv.date) === todayDateStr) {
        todayItemsSold += itemCount;
      }

      const invDate = new Date(inv.date);
      if (invDate >= weekAgo) {
        weekOrders += 1;
      }
      if (invDate.getMonth() === currentMonth && invDate.getFullYear() === currentYear) {
        monthOrders += 1;
      }

      if (inv.paymentStatus === 'pending') {
        pendingOrders += 1;
      } else {
        paidOrders += 1;
      }

      if (inv.orderType === 'takeaway') {
        takeawayOrders += 1;
      } else {
        dineInOrders += 1;
      }
    });

    const totalOrders = invoices.length;
    const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;

    return {
      totalOrders,
      totalRevenue,
      totalItemsSold,
      todayOrders: todayInvoices.length,
      todayItemsSold,
      weekOrders,
      monthOrders,
      paidOrders,
      pendingOrders,
      dineInOrders,
      takeawayOrders,
      avgOrderValue
    };
  }, [invoices, todayInvoices.length, todayDateStr]);

  // Filtered orders for Total Orders table (supports Date-to-Date range)
  const filteredOrders = useMemo(() => {
    const now = new Date();
    const weekAgo = new Date(now);
    weekAgo.setDate(now.getDate() - 7);
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    const q = orderSearch.trim().toLowerCase();

    return invoices.filter((inv) => {
      if (orderPeriod === 'today' && toLocalDateKey(inv.date) !== todayDateStr) {
        return false;
      }
      if (orderPeriod === 'week') {
        const dt = new Date(inv.date);
        if (dt < weekAgo) return false;
      }
      if (orderPeriod === 'month') {
        const dt = new Date(inv.date);
        if (dt.getMonth() !== currentMonth || dt.getFullYear() !== currentYear) return false;
      }
      if (orderPeriod === 'custom') {
        if (!isWithinDateRange(inv.date, fromDate, toDate)) return false;
      }

      if (orderPaymentFilter !== 'all' && inv.paymentMethod !== orderPaymentFilter) {
        return false;
      }

      if (orderTypeFilter !== 'all' && (inv.orderType || 'dine_in') !== orderTypeFilter) {
        return false;
      }

      if (q) {
        const matchBill = inv.invoiceNumber.toLowerCase().includes(q);
        const matchName = (inv.customerName || 'walk-in').toLowerCase().includes(q);
        const matchPhone = (inv.customerPhone || '').toLowerCase().includes(q);
        const matchOrderType = formatOrderTypeLabel(inv.orderType).toLowerCase().includes(q);
        const matchItem = inv.items.some((item) => item.productName.toLowerCase().includes(q));
        if (!matchBill && !matchName && !matchPhone && !matchOrderType && !matchItem) {
          return false;
        }
      }

      return true;
    });
  }, [invoices, orderPeriod, fromDate, toDate, orderPaymentFilter, orderTypeFilter, orderSearch, todayDateStr]);

  const filteredSummary = useMemo(() => {
    let totalSales = 0;
    let totalProfit = 0;
    let cash = 0;
    let upi = 0;
    let card = 0;
    let pending = 0;
    filteredOrders.forEach((inv) => {
      totalSales += inv.grandTotal;
      totalProfit += inv.profit || 0;
      if (inv.paymentStatus === 'pending') pending += inv.grandTotal;
      if (inv.paymentMethod === 'cash') cash += inv.grandTotal;
      else if (inv.paymentMethod === 'upi') upi += inv.grandTotal;
      else if (inv.paymentMethod === 'card') card += inv.grandTotal;
      else if (inv.paymentMethod === 'split' && inv.splitDetails) {
        cash += inv.splitDetails.cash || 0;
        upi += inv.splitDetails.upi || 0;
        card += inv.splitDetails.card || 0;
      }
    });
    return { totalSales, totalProfit, cash, upi, card, pending };
  }, [filteredOrders]);

  const filteredOrdersTotal = filteredSummary.totalSales;

  const displayedOrders = showAllOrders ? filteredOrders : filteredOrders.slice(0, 20);
  const hasActiveOrderFilters =
    orderPeriod !== 'all' ||
    Boolean(fromDate) ||
    Boolean(toDate) ||
    orderPaymentFilter !== 'all' ||
    orderTypeFilter !== 'all' ||
    orderSearch.trim().length > 0;

  // Multi-select state derived safely against existing invoices
  const existingInvoiceIdSet = useMemo(() => new Set(invoices.map((i) => i.id)), [invoices]);
  const validSelectedIds = useMemo(
    () => selectedInvoiceIds.filter((id) => existingInvoiceIdSet.has(id)),
    [selectedInvoiceIds, existingInvoiceIdSet]
  );
  const selectedIdSet = useMemo(() => new Set(validSelectedIds), [validSelectedIds]);

  const selectedOrdersTotal = useMemo(
    () =>
      invoices.reduce(
        (sum, inv) => (selectedIdSet.has(inv.id) ? sum + inv.grandTotal : sum),
        0
      ),
    [invoices, selectedIdSet]
  );

  const allDisplayedSelected =
    displayedOrders.length > 0 && displayedOrders.every((inv) => selectedIdSet.has(inv.id));

  const toggleSelectInvoice = (id: string) => {
    setSelectedInvoiceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllDisplayed = () => {
    const displayedIds = displayedOrders.map((inv) => inv.id);
    if (allDisplayedSelected) {
      const removeSet = new Set(displayedIds);
      setSelectedInvoiceIds((prev) => prev.filter((id) => !removeSet.has(id)));
    } else {
      setSelectedInvoiceIds((prev) => Array.from(new Set([...prev, ...displayedIds])));
    }
  };

  return (
    <div className="max-w-[1700px] mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Top Welcome & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-[#D9EDFC] rounded-2xl p-5 shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="font-display font-extrabold text-2xl text-[#18324A]">
              DULCIAN Overview
            </span>
            <span className="text-xs bg-[#B9E3FF]/40 text-[#18324A] font-bold px-2 py-0.5 rounded-full border border-[#78C7F7]/60">
              Live POS Dashboard
            </span>
          </div>
          <p className="text-xs text-[#718096]">
            Real-time food sales, live inventory health, and revenue diagnostics.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              posAudio.playClick();
              onNavigateToPOS();
            }}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#55B5F0] hover:bg-[#3FA6E8] text-white font-bold text-sm shadow-xs transition-all cursor-pointer active:scale-[0.98]"
          >
            <Receipt className="w-4 h-4" />
            <span>Open POS Billing</span>
          </button>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5 sm:gap-4">
        {/* Today's Total Sales */}
        <div className="bg-white border border-[#D9EDFC] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-[#718096] mb-2">
            <span className="text-xs font-semibold">Today's Sales</span>
            <div className="p-1.5 bg-[#B9E3FF]/30 text-[#55B5F0] rounded-lg">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="font-mono-numbers text-2xl font-extrabold text-[#18324A]">
            {formatCurrency(stats.todaySales, settings.currency)}
          </div>
          <div className="text-[11px] text-[#22A06B] font-semibold mt-1">
            {stats.billsCount} bills generated
          </div>
        </div>

        {/* Today's Estimated Profit */}
        <div className="bg-white border border-[#D9EDFC] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-[#718096] mb-2">
            <span className="text-xs font-semibold">Today's Profit</span>
            <div className="p-1.5 bg-emerald-50 text-[#22A06B] rounded-lg">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
          <div className="font-mono-numbers text-2xl font-extrabold text-[#22A06B]">
            {formatCurrency(stats.todayProfit, settings.currency)}
          </div>
          <div className="text-[11px] text-[#718096] mt-1">
            Net of food cost prices
          </div>
        </div>

        {/* Cash Sales */}
        <div className="bg-white border border-[#D9EDFC] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-[#718096] mb-2">
            <span className="text-xs font-semibold">Cash Sales</span>
            <div className="p-1.5 bg-[#F2F9FF] text-[#18324A] rounded-lg border border-[#D9EDFC]">
              <IndianRupee className="w-4 h-4 text-[#55B5F0]" />
            </div>
          </div>
          <div className="font-mono-numbers text-2xl font-extrabold text-[#18324A]">
            {formatCurrency(stats.cashSales, settings.currency)}
          </div>
          <div className="text-[11px] text-[#718096] mt-1">In cash drawer</div>
        </div>

        {/* UPI Sales */}
        <div className="bg-white border border-[#D9EDFC] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-[#718096] mb-2">
            <span className="text-xs font-semibold">UPI QR Sales</span>
            <div className="p-1.5 bg-[#B9E3FF]/30 text-[#55B5F0] rounded-lg">
              <QrCode className="w-4 h-4" />
            </div>
          </div>
          <div className="font-mono-numbers text-2xl font-extrabold text-[#18324A]">
            {formatCurrency(stats.upiSales, settings.currency)}
          </div>
          <div className="text-[11px] text-[#718096] mt-1">Direct bank credit</div>
        </div>

        {/* Card Sales */}
        <div className="bg-white border border-[#D9EDFC] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-[#718096] mb-2">
            <span className="text-xs font-semibold">Card Sales</span>
            <div className="p-1.5 bg-[#F2F9FF] text-[#55B5F0] rounded-lg border border-[#D9EDFC]">
              <CreditCard className="w-4 h-4" />
            </div>
          </div>
          <div className="font-mono-numbers text-2xl font-extrabold text-[#18324A]">
            {formatCurrency(stats.cardSales, settings.currency)}
          </div>
          <div className="text-[11px] text-[#718096] mt-1">POS terminal swipe</div>
        </div>

        {/* Pending / Credit Payments */}
        <div className="bg-white border border-[#D9EDFC] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-[#718096] mb-2">
            <span className="text-xs font-semibold">Pending (Udhar)</span>
            <div className="p-1.5 bg-amber-50 text-amber-600 rounded-lg">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div
            className={`font-mono-numbers text-2xl font-extrabold ${
              stats.pendingSales > 0 ? 'text-[#E85D5D]' : 'text-[#18324A]'
            }`}
          >
            {formatCurrency(stats.pendingSales, settings.currency)}
          </div>
          <div className="text-[11px] text-[#718096] mt-1">Customer credit balance</div>
        </div>
      </div>

      {/* Sales Trend Chart & Best Sellers */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Sales Performance Chart (2 cols) */}
        <div className="lg:col-span-2 bg-white border border-[#D9EDFC] rounded-2xl p-5 shadow-xs flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <div>
              <h3 className="font-display font-bold text-base text-[#18324A]">
                Sales Performance Trend
              </h3>
              <p className="text-xs text-[#718096]">Revenue over selected cadence</p>
            </div>

            {/* Cadence Tabs */}
            <div className="flex items-center bg-[#F2F9FF] p-1 rounded-xl border border-[#D9EDFC]">
              {(['daily', 'weekly', 'monthly'] as const).map((mode) => (
                <button
                  key={mode}
                  onClick={() => {
                    posAudio.playClick();
                    setTrendRange(mode);
                  }}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg capitalize transition-all cursor-pointer ${
                    trendRange === mode
                      ? 'bg-white text-[#18324A] shadow-2xs border border-[#78C7F7]'
                      : 'text-[#718096] hover:text-[#18324A]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          {/* Bar Chart Visualization */}
          <div className="h-56 flex items-end justify-between gap-2 pt-4 px-2 border-b border-[#D9EDFC]">
            {trendData.points.map((pt, idx) => {
              const heightPct = Math.max(6, Math.round((pt.amount / trendData.maxAmount) * 100));
              return (
                <div key={idx} className="flex-1 flex flex-col items-center gap-2 group h-full justify-end">
                  <div className="text-[10px] font-mono-numbers font-bold text-[#18324A] opacity-0 group-hover:opacity-100 transition-opacity">
                    {formatCurrency(pt.amount, settings.currency)}
                  </div>
                  <div
                    style={{ height: `${heightPct}%` }}
                    className="w-full max-w-[48px] bg-gradient-to-t from-[#55B5F0] to-[#78C7F7] rounded-t-lg transition-all duration-300 hover:brightness-105"
                  />
                  <span className="text-[11px] font-semibold text-[#718096] truncate max-w-full text-center">
                    {pt.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Best Selling Products */}
        <div className="bg-white border border-[#D9EDFC] rounded-2xl p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-[#B9E3FF]/30 text-[#55B5F0] rounded-lg">
                  <Flame className="w-4 h-4" />
                </div>
                <h3 className="font-display font-bold text-base text-[#18324A]">
                  Best Selling Items
                </h3>
              </div>
              <span className="text-xs text-[#718096]">Top 5</span>
            </div>

            <div className="space-y-3">
              {stats.bestSellers.length === 0 ? (
                <p className="text-xs text-[#718096] py-6 text-center">
                  Start billing to track top products!
                </p>
              ) : (
                stats.bestSellers.map((item, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-[#F2F9FF] border border-[#D9EDFC]"
                  >
                    <div className="flex items-center gap-2.5 truncate mr-2">
                      <span className="font-mono-numbers text-xs font-bold text-[#55B5F0] w-4">
                        0{i + 1}
                      </span>
                      <span className="font-bold text-xs text-[#18324A] truncate">
                        {item.name}
                      </span>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-mono-numbers font-bold text-xs text-[#18324A] block">
                        {item.qty} sold
                      </span>
                      <span className="font-mono-numbers text-[10px] text-[#718096]">
                        {formatCurrency(item.revenue, settings.currency)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Low Stock Warning Card */}
          {stats.lowStockItems.length > 0 && (
            <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="text-xs font-bold text-amber-900">
                  {stats.lowStockItems.length} products running low on stock
                </span>
              </div>
              <button
                onClick={() => {
                  posAudio.playClick();
                  onNavigateToInventory();
                }}
                className="text-xs font-bold text-amber-700 underline cursor-pointer"
              >
                Restock
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Total Orders Section */}
      <div className="bg-white border border-[#D9EDFC] rounded-2xl shadow-xs overflow-hidden">
        {/* Section Header */}
        <div className="p-4 sm:p-5 bg-white border-b border-[#D9EDFC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[#B9E3FF]/35 text-[#55B5F0] rounded-xl border border-[#D9EDFC]">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display font-bold text-base text-[#18324A]">
                Total Orders
              </h3>
              <p className="text-xs text-[#718096]">
                Complete order summary, status overview, and searchable bill history
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-3 py-1.5 rounded-xl bg-[#F2F9FF] border border-[#D9EDFC] font-semibold text-[#18324A]">
              <span className="font-mono-numbers font-extrabold text-[#55B5F0]">
                {filteredOrders.length}
              </span>{' '}
              {filteredOrders.length === 1 ? 'Order' : 'Orders'}
              {hasActiveOrderFilters && (
                <span className="text-[#718096]"> of {orderStats.totalOrders}</span>
              )}
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-[#F2F9FF] border border-[#D9EDFC] font-mono-numbers font-extrabold text-[#18324A]">
              {formatCurrency(filteredOrdersTotal, settings.currency)}
            </span>
            {invoices.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  posAudio.playClick();
                  setDeleteTarget({ mode: 'all' });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-[#E85D5D] font-bold text-xs transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear All Sales</span>
              </button>
            )}
          </div>
        </div>

        {/* Order Metrics Summary Strip */}
        <div className="p-4 sm:p-5 bg-[#F2F9FF]/50 border-b border-[#D9EDFC] grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white border border-[#D9EDFC] rounded-xl p-3.5">
            <span className="text-[11px] font-semibold text-[#718096] block">
              All-Time Total Orders
            </span>
            <div className="font-mono-numbers text-2xl font-extrabold text-[#18324A] mt-0.5">
              {orderStats.totalOrders}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] mt-0.5">
              <span className="font-mono-numbers text-[#55B5F0] font-bold">
                {formatCurrency(orderStats.totalRevenue, settings.currency)}
              </span>
              <span className="text-[#D9EDFC]">•</span>
              <span className="text-[#718096] font-semibold">
                {orderStats.dineInOrders} Dine-In / {orderStats.takeawayOrders} Takeaway
              </span>
            </div>
          </div>

          <div className="bg-white border border-[#D9EDFC] rounded-xl p-3.5">
            <span className="text-[11px] font-semibold text-[#718096] block">
              Today&apos;s Orders
            </span>
            <div className="font-mono-numbers text-2xl font-extrabold text-[#18324A] mt-0.5">
              {orderStats.todayOrders}
            </div>
            <span className="text-[11px] text-[#22A06B] font-semibold">
              {orderStats.todayItemsSold} items served today
            </span>
          </div>

          <div className="bg-white border border-[#D9EDFC] rounded-xl p-3.5">
            <span className="text-[11px] font-semibold text-[#718096] block">
              This Week / Month
            </span>
            <div className="font-mono-numbers text-2xl font-extrabold text-[#18324A] mt-0.5">
              {orderStats.weekOrders}
              <span className="text-sm font-semibold text-[#718096] ml-1.5">
                / {orderStats.monthOrders}
              </span>
            </div>
            <span className="text-[11px] text-[#718096]">
              7-day orders / current month
            </span>
          </div>

          <div className="bg-white border border-[#D9EDFC] rounded-xl p-3.5">
            <span className="text-[11px] font-semibold text-[#718096] block">
              Avg. Order Value
            </span>
            <div className="font-mono-numbers text-2xl font-extrabold text-[#18324A] mt-0.5">
              {formatCurrency(orderStats.avgOrderValue, settings.currency)}
            </div>
            <div className="flex items-center gap-2 text-[11px] mt-0.5">
              <span className="text-[#22A06B] font-semibold">
                {orderStats.paidOrders} Paid
              </span>
              <span className="text-[#D9EDFC]">•</span>
              <span
                className={
                  orderStats.pendingOrders > 0
                    ? 'text-[#E85D5D] font-semibold'
                    : 'text-[#718096]'
                }
              >
                {orderStats.pendingOrders} Pending
              </span>
            </div>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="p-4 sm:px-5 bg-white border-b border-[#D9EDFC] space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Date Period Tabs */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center bg-[#F2F9FF] p-1 rounded-xl border border-[#D9EDFC]">
                {(
                  [
                    { id: 'all', label: 'All Time' },
                    { id: 'today', label: 'Today' },
                    { id: 'week', label: '7 Days' },
                    { id: 'month', label: 'This Month' },
                    { id: 'custom', label: 'Date Range' }
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => {
                      posAudio.playClick();
                      setOrderPeriod(tab.id);
                      if (tab.id === 'custom' && !fromDate && !toDate) {
                        setFromDate(todayDateStr);
                        setToDate(todayDateStr);
                      } else if (tab.id !== 'custom') {
                        setFromDate('');
                        setToDate('');
                      }
                      setShowAllOrders(false);
                    }}
                    className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                      orderPeriod === tab.id
                        ? 'bg-white text-[#18324A] shadow-2xs border border-[#78C7F7]'
                        : 'text-[#718096] hover:text-[#18324A]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Order Type Dropdown */}
              <select
                value={orderTypeFilter}
                onChange={(e) => {
                  setOrderTypeFilter(e.target.value as 'all' | OrderType);
                  setShowAllOrders(false);
                }}
                aria-label="Filter orders by order type"
                className="px-3 py-2 text-xs font-bold text-[#18324A] bg-[#F2F9FF] border border-[#D9EDFC] rounded-xl focus:outline-none focus:border-[#55B5F0] cursor-pointer"
              >
                <option value="all">All Order Types</option>
                <option value="dine_in">Dine-In</option>
                <option value="takeaway">Takeaway</option>
              </select>

              {/* Payment Method Dropdown */}
              <select
                value={orderPaymentFilter}
                onChange={(e) => {
                  setOrderPaymentFilter(e.target.value as 'all' | PaymentMethod);
                  setShowAllOrders(false);
                }}
                aria-label="Filter orders by payment method"
                className="px-3 py-2 text-xs font-bold text-[#18324A] bg-[#F2F9FF] border border-[#D9EDFC] rounded-xl focus:outline-none focus:border-[#55B5F0] cursor-pointer"
              >
                <option value="all">All Payment Modes</option>
                <option value="cash">Cash</option>
                <option value="upi">UPI QR</option>
                <option value="card">Card</option>
                <option value="split">Split</option>
                <option value="credit">Credit (Udhar)</option>
              </select>
            </div>

            {/* Search Input */}
            <div className="relative w-full lg:w-80">
              <Search className="w-4 h-4 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={orderSearch}
                onChange={(e) => {
                  setOrderSearch(e.target.value);
                  setShowAllOrders(false);
                }}
                placeholder="Search bill no, customer, phone, or item..."
                className="w-full pl-9 pr-8 py-2 text-xs bg-[#F2F9FF] border border-[#D9EDFC] rounded-xl text-[#18324A] placeholder:text-[#718096] focus:outline-none focus:bg-white focus:border-[#55B5F0] transition-colors"
              />
              {orderSearch && (
                <button
                  onClick={() => setOrderSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#718096] hover:text-[#18324A] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Date-to-Date Picker Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[#D9EDFC]/70">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="inline-flex items-center gap-1.5 font-bold text-[#18324A]">
                <Calendar className="w-4 h-4 text-[#55B5F0]" />
                <span>Date-to-Date Sales:</span>
              </div>
              <div className="flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-[#718096]" htmlFor="dash-from-date">
                  From
                </label>
                <input
                  id="dash-from-date"
                  type="date"
                  value={fromDate}
                  max={toDate || undefined}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFromDate(val);
                    setOrderPeriod(val || toDate ? 'custom' : 'all');
                    setShowAllOrders(false);
                  }}
                  className="px-2.5 py-1.5 rounded-xl border border-[#D9EDFC] bg-[#F2F9FF] focus:bg-white focus:border-[#55B5F0] focus:outline-none text-xs font-mono-numbers font-bold text-[#18324A]"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-[#718096]" htmlFor="dash-to-date">
                  To
                </label>
                <input
                  id="dash-to-date"
                  type="date"
                  value={toDate}
                  min={fromDate || undefined}
                  onChange={(e) => {
                    const val = e.target.value;
                    setToDate(val);
                    setOrderPeriod(val || fromDate ? 'custom' : 'all');
                    setShowAllOrders(false);
                  }}
                  className="px-2.5 py-1.5 rounded-xl border border-[#D9EDFC] bg-[#F2F9FF] focus:bg-white focus:border-[#55B5F0] focus:outline-none text-xs font-mono-numbers font-bold text-[#18324A]"
                />
              </div>
              {(fromDate || toDate) && (
                <button
                  type="button"
                  onClick={() => {
                    posAudio.playClick();
                    setFromDate('');
                    setToDate('');
                    setOrderPeriod('all');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D9EDFC] bg-white hover:bg-[#F2F9FF] text-[11px] font-bold text-[#718096] hover:text-[#18324A] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                  <span>Clear Dates</span>
                </button>
              )}
            </div>

            {hasActiveOrderFilters && (
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                {orderPeriod === 'custom' && (fromDate || toDate) && (
                  <span className="px-2.5 py-1 rounded-lg bg-[#B9E3FF]/35 border border-[#78C7F7]/70 font-bold text-[#18324A]">
                    {fromDate ? formatShortDateLabel(fromDate) : 'Start'} →{' '}
                    {toDate ? formatShortDateLabel(toDate) : 'Today'}
                  </span>
                )}
                <span className="px-2.5 py-1 rounded-lg bg-[#F2F9FF] border border-[#D9EDFC] font-mono-numbers text-[#18324A]">
                  Cash: <strong>{formatCurrency(filteredSummary.cash, settings.currency)}</strong>
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-[#F2F9FF] border border-[#D9EDFC] font-mono-numbers text-[#18324A]">
                  UPI: <strong>{formatCurrency(filteredSummary.upi, settings.currency)}</strong>
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-[#F2F9FF] border border-[#D9EDFC] font-mono-numbers text-[#18324A]">
                  Card: <strong>{formatCurrency(filteredSummary.card, settings.currency)}</strong>
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 font-mono-numbers text-[#22A06B] font-bold">
                  Profit: {formatCurrency(filteredSummary.totalProfit, settings.currency)}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Multi-Select Bulk Action Bar */}
        {validSelectedIds.length > 0 && (
          <div className="px-4 sm:px-5 py-3 bg-red-50/80 border-b border-red-200 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-white border border-red-200 font-bold text-[#18324A]">
                {validSelectedIds.length} {validSelectedIds.length === 1 ? 'bill' : 'bills'} selected
              </span>
              <span className="font-mono-numbers font-extrabold text-[#18324A]">
                Total: {formatCurrency(selectedOrdersTotal, settings.currency)}
              </span>
              {filteredOrders.length > displayedOrders.length &&
                validSelectedIds.length < filteredOrders.length && (
                  <button
                    type="button"
                    onClick={() => {
                      posAudio.playClick();
                      setSelectedInvoiceIds(filteredOrders.map((inv) => inv.id));
                    }}
                    className="text-[#55B5F0] hover:text-[#18324A] font-bold underline cursor-pointer"
                  >
                    Select all {filteredOrders.length} filtered
                  </button>
                )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  posAudio.playClick();
                  setSelectedInvoiceIds([]);
                }}
                className="px-3 py-1.5 rounded-xl border border-[#D9EDFC] bg-white hover:bg-[#F2F9FF] text-[#718096] hover:text-[#18324A] font-bold text-xs cursor-pointer"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => {
                  posAudio.playClick();
                  setDeleteTarget({
                    mode: 'multiple',
                    ids: validSelectedIds,
                    totalAmount: selectedOrdersTotal
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#E85D5D] hover:bg-red-600 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Selected ({validSelectedIds.length})</span>
              </button>
            </div>
          </div>
        )}

        {/* Orders Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F2F9FF] border-b border-[#D9EDFC] text-[#718096] font-bold">
                <th className="p-3.5 pl-4 w-10">
                  <input
                    type="checkbox"
                    aria-label="Select all visible orders"
                    checked={allDisplayedSelected}
                    disabled={displayedOrders.length === 0}
                    onChange={toggleSelectAllDisplayed}
                    className="w-4 h-4 rounded accent-[#55B5F0] cursor-pointer disabled:opacity-40"
                  />
                </th>
                <th className="p-3.5 pl-2">Bill No</th>
                <th className="p-3.5">Date & Time</th>
                <th className="p-3.5">Customer</th>
                <th className="p-3.5">Items</th>
                <th className="p-3.5">Payment & Status</th>
                <th className="p-3.5 text-right">Amount</th>
                <th className="p-3.5 text-right pr-5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D9EDFC]/60">
              {displayedOrders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center">
                    <p className="text-sm font-bold text-[#18324A]">No matching orders found</p>
                    <p className="text-xs text-[#718096] mt-1">
                      {hasActiveOrderFilters
                        ? 'Try adjusting your date range, payment mode, or search query.'
                        : 'Orders placed in POS Billing will appear here automatically.'}
                    </p>
                    {hasActiveOrderFilters && (
                      <button
                        onClick={() => {
                          setOrderPeriod('all');
                          setFromDate('');
                          setToDate('');
                          setOrderPaymentFilter('all');
                          setOrderTypeFilter('all');
                          setOrderSearch('');
                        }}
                        className="mt-3 px-4 py-1.5 rounded-xl bg-[#55B5F0] hover:bg-[#3FA6E8] text-white font-bold text-xs cursor-pointer transition-colors"
                      >
                        Reset Filters
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                displayedOrders.map((inv) => {
                  const totalQty = inv.items.reduce((sum, i) => sum + i.quantity, 0);
                  const hasPhone = Boolean(inv.customerPhone && inv.customerPhone.trim());
                  const isTakeaway = inv.orderType === 'takeaway';
                  const isChecked = selectedIdSet.has(inv.id);
                  return (
                    <tr
                      key={inv.id}
                      className={`transition-colors ${
                        isChecked ? 'bg-red-50/40 hover:bg-red-50/60' : 'hover:bg-[#F2F9FF]/50'
                      }`}
                    >
                      <td className="p-3.5 pl-4 w-10">
                        <input
                          type="checkbox"
                          aria-label={`Select bill ${inv.invoiceNumber}`}
                          checked={isChecked}
                          onChange={() => toggleSelectInvoice(inv.id)}
                          className="w-4 h-4 rounded accent-[#55B5F0] cursor-pointer"
                        />
                      </td>
                      <td className="p-3.5 pl-2 whitespace-nowrap">
                        <span className="font-mono-numbers font-bold text-[#55B5F0] block">
                          {inv.invoiceNumber}
                        </span>
                        <span
                          className={`mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold border ${
                            isTakeaway
                              ? 'bg-[#F2F9FF] text-[#18324A] border-[#78C7F7]'
                              : 'bg-[#B9E3FF]/30 text-[#18324A] border-[#D9EDFC]'
                          }`}
                        >
                          {isTakeaway ? (
                            <ShoppingBag className="w-2.5 h-2.5 text-[#55B5F0]" />
                          ) : (
                            <Utensils className="w-2.5 h-2.5 text-[#55B5F0]" />
                          )}
                          {formatOrderTypeLabel(inv.orderType)}
                        </span>
                      </td>
                      <td className="p-3.5 text-[#718096] whitespace-nowrap">
                        {formatDateTime(inv.date)}
                      </td>
                      <td className="p-3.5">
                        <span className="font-bold text-[#18324A] block">
                          {inv.customerName || 'Walk-in'}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                          {hasPhone && (
                            <span className="font-mono-numbers text-[10px] text-[#718096]">
                              {inv.customerPhone}
                            </span>
                          )}
                          {hasPhone && (inv.loyaltyPointsEarned || 0) > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#22A06B] bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-md">
                              <Award className="w-2.5 h-2.5" />+
                              {(inv.loyaltyPointsEarned || 0).toFixed(1)} pts
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-3.5 text-[#718096] max-w-xs">
                        <span className="font-bold text-[#18324A] mr-1.5">
                          {totalQty} {totalQty === 1 ? 'item' : 'items'}:
                        </span>
                        <span className="line-clamp-2">
                          {inv.items.map((i) => `${i.productName} (x${i.quantity})`).join(', ')}
                        </span>
                      </td>
                      <td className="p-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#B9E3FF]/30 text-[#18324A] border border-[#78C7F7]/60 uppercase">
                            {inv.paymentMethod}
                          </span>
                          {inv.paymentStatus === 'pending' ? (
                            <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[10px] font-bold bg-red-50 text-[#E85D5D] border border-red-200">
                              <Clock className="w-2.5 h-2.5" />
                              Pending
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-[#22A06B] border border-emerald-200">
                              <CheckCircle2 className="w-2.5 h-2.5" />
                              Paid
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-3.5 text-right font-mono-numbers font-extrabold text-[#18324A] text-sm whitespace-nowrap">
                        {formatCurrency(inv.grandTotal, settings.currency)}
                      </td>
                      <td className="p-3.5 text-right pr-5 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              posAudio.playClick();
                              setSelectedInvoice(inv);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D9EDFC] bg-white hover:bg-[#F2F9FF] text-[#18324A] font-bold text-[11px] transition-colors cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5 text-[#55B5F0]" />
                            <span>View & Print</span>
                          </button>
                          <button
                            type="button"
                            title="Edit this bill"
                            onClick={() => {
                              posAudio.playClick();
                              setEditingInvoice(inv);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#78C7F7] bg-[#F2F9FF] hover:bg-[#E1F3FF] text-[#18324A] font-bold text-[11px] transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-[#55B5F0]" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            title="Remove this sale (6-digit PIN required)"
                            onClick={() => {
                              posAudio.playClick();
                              setDeleteTarget({ mode: 'single', invoice: inv });
                            }}
                            className="inline-flex items-center justify-center p-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-[#E85D5D] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Expand / Collapse Footer when more than 20 orders */}
        {filteredOrders.length > 20 && (
          <div className="p-3.5 bg-[#F2F9FF]/60 border-t border-[#D9EDFC] flex items-center justify-center">
            <button
              onClick={() => {
                posAudio.playClick();
                setShowAllOrders((prev) => !prev);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-white border border-[#D9EDFC] hover:border-[#78C7F7] text-xs font-bold text-[#18324A] cursor-pointer transition-colors"
            >
              {showAllOrders ? (
                <>
                  <ChevronUp className="w-4 h-4 text-[#55B5F0]" />
                  <span>Show Less</span>
                </>
              ) : (
                <>
                  <ChevronDown className="w-4 h-4 text-[#55B5F0]" />
                  <span>Show All {filteredOrders.length} Orders</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Invoice Modal for reprinting */}
      <InvoiceModal
        invoice={selectedInvoice}
        settings={settings}
        isOpen={!!selectedInvoice}
        onClose={() => setSelectedInvoice(null)}
      />

      {/* Edit Bill Modal */}
      <EditBillModal
        invoice={editingInvoice}
        products={products}
        categories={categories}
        settings={settings}
        isOpen={!!editingInvoice}
        onClose={() => setEditingInvoice(null)}
        onSave={onUpdateInvoice}
        onSaveAndPrint={(updated) => setSelectedInvoice(updated)}
      />

      {/* 6-Digit Secret Code Verification Modal for Deleting Sale(s) */}
      <DeleteSalePinModal
        isOpen={!!deleteTarget}
        mode={deleteTarget?.mode || 'single'}
        selectedCount={deleteTarget?.mode === 'multiple' ? deleteTarget.ids.length : undefined}
        entitySingular="Bill"
        entityPlural="Bills"
        targetLabel={
          deleteTarget?.mode === 'single'
            ? `Remove Bill #${deleteTarget.invoice.invoiceNumber} (${formatCurrency(
                deleteTarget.invoice.grandTotal,
                settings.currency
              )})`
            : deleteTarget?.mode === 'multiple'
              ? `Remove ${deleteTarget.ids.length} Selected Bill${deleteTarget.ids.length === 1 ? '' : 's'} (${formatCurrency(
                  deleteTarget.totalAmount,
                  settings.currency
                )})`
              : `Remove ALL ${invoices.length} Sales Bills (${formatCurrency(
                  orderStats.totalRevenue,
                  settings.currency
                )})`
        }
        targetSubtext={
          deleteTarget?.mode === 'single'
            ? `${deleteTarget.invoice.customerName || 'Walk-in Guest'} · ${formatDateTime(
                deleteTarget.invoice.date
              )}`
            : deleteTarget?.mode === 'multiple'
              ? 'Only the selected bills will be permanently removed from this device and synced devices.'
              : 'Every recorded order and sales entry will be permanently removed.'
        }
        expectedPin={settings.salesDeletePin || '123456'}
        onClose={() => setDeleteTarget(null)}
        onVerifiedConfirm={async () => {
          if (!deleteTarget) return;
          if (deleteTarget.mode === 'single') {
            await onDeleteInvoice(deleteTarget.invoice.id);
            setSelectedInvoiceIds((prev) => prev.filter((id) => id !== deleteTarget.invoice.id));
          } else if (deleteTarget.mode === 'multiple') {
            await onDeleteInvoices(deleteTarget.ids);
            setSelectedInvoiceIds([]);
          } else {
            await onDeleteAllInvoices();
            setSelectedInvoiceIds([]);
          }
        }}
      />
    </div>
  );
};
