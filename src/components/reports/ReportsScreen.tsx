/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  BarChart3,
  Calendar,
  Download,
  Printer,
  TrendingUp,
  FileSpreadsheet,
  PieChart,
  DollarSign,
  Layers,
  ShoppingBag,
  CreditCard,
  QrCode,
  IndianRupee,
  Sparkles,
  Edit3,
  Trash2,
  X
} from 'lucide-react';
import {
  Invoice,
  Product,
  Category,
  Expense,
  BusinessSettings
} from '../../types';
import { formatCurrency, formatDateTime, formatOrderTypeLabel } from '../../utils/receiptGenerator';
import {
  toLocalDateKey,
  getTodayLocalDateKey,
  getDaysAgoLocalDateKey,
  isWithinDateRange,
  formatShortDateLabel
} from '../../utils/dateFilter';
import { exportSalesReportCSV } from '../../utils/csvExport';
import { expandInvoiceItemsForReporting } from '../../utils/comboUtils';
import { InvoiceModal } from '../pos/InvoiceModal';
import { EditBillModal } from '../dashboard/EditBillModal';
import { DeleteSalePinModal } from '../dashboard/DeleteSalePinModal';
import { posAudio } from '../../utils/audio';

interface ReportsScreenProps {
  invoices: Invoice[];
  products: Product[];
  categories: Category[];
  expenses: Expense[];
  settings: BusinessSettings;
  onUpdateInvoice: (previousInvoice: Invoice, updatedInvoice: Invoice) => Promise<void>;
  onDeleteInvoice: (id: string) => Promise<void>;
  onDeleteInvoices: (ids: string[]) => Promise<void>;
}

export const ReportsScreen: React.FC<ReportsScreenProps> = ({
  invoices,
  products,
  categories,
  expenses,
  settings,
  onUpdateInvoice,
  onDeleteInvoice,
  onDeleteInvoices
}) => {
  const todayStr = getTodayLocalDateKey();
  const [dateRange, setDateRange] = useState<'today' | 'week' | 'month' | 'all' | 'custom'>('today');
  const [fromDate, setFromDate] = useState<string>(todayStr);
  const [toDate, setToDate] = useState<string>(todayStr);
  const [activeReportTab, setActiveReportTab] = useState<
    'sales' | 'product_sales' | 'category_sales' | 'pnl' | 'payment_modes'
  >('sales');
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<
    | { mode: 'single'; invoice: Invoice }
    | { mode: 'multiple'; ids: string[]; totalAmount: number }
    | null
  >(null);

  const periodLabel = useMemo(() => {
    if (dateRange === 'today') return `Today (${formatShortDateLabel(todayStr)})`;
    if (dateRange === 'week') return 'Last 7 Days';
    if (dateRange === 'month') return 'Last 30 Days';
    if (dateRange === 'custom') {
      const start = fromDate ? formatShortDateLabel(fromDate) : 'Start';
      const end = toDate ? formatShortDateLabel(toDate) : 'Today';
      return `${start} to ${end}`;
    }
    return 'All Time';
  }, [dateRange, fromDate, toDate, todayStr]);

  // Filter invoices and expenses by date range (using local calendar date keys)
  const filteredData = useMemo(() => {
    const weekStartKey = getDaysAgoLocalDateKey(6);
    const monthStartKey = getDaysAgoLocalDateKey(29);

    const isInRange = (isoDate: string): boolean => {
      if (dateRange === 'all') return true;
      if (dateRange === 'today') return toLocalDateKey(isoDate) === todayStr;
      if (dateRange === 'week') return isWithinDateRange(isoDate, weekStartKey, todayStr);
      if (dateRange === 'month') return isWithinDateRange(isoDate, monthStartKey, todayStr);
      if (dateRange === 'custom') return isWithinDateRange(isoDate, fromDate, toDate);
      return true;
    };

    const rangeInvoices = invoices.filter((inv) => isInRange(inv.date));
    const rangeExpenses = expenses.filter((exp) => isInRange(exp.date));

    // Summary calculations
    let totalSales = 0;
    let totalCost = 0;
    let totalTax = 0;
    let totalDiscount = 0;

    rangeInvoices.forEach((inv) => {
      totalSales += inv.grandTotal;
      totalCost += inv.costTotal || 0;
      totalTax += inv.taxDetails.totalTax || 0;
      totalDiscount += inv.totalDiscount || 0;
    });

    const grossProfit = totalSales - totalCost;
    const totalExpenses = rangeExpenses.reduce((sum, e) => sum + e.amount, 0);
    const netProfit = grossProfit - totalExpenses;

    // Payment methods breakdown
    let cashTotal = 0;
    let upiTotal = 0;
    let cardTotal = 0;
    let creditTotal = 0;

    rangeInvoices.forEach((inv) => {
      if (inv.paymentMethod === 'cash') cashTotal += inv.grandTotal;
      else if (inv.paymentMethod === 'upi') upiTotal += inv.grandTotal;
      else if (inv.paymentMethod === 'card') cardTotal += inv.grandTotal;
      else if (inv.paymentMethod === 'credit') creditTotal += inv.grandTotal;
      else if (inv.paymentMethod === 'split' && inv.splitDetails) {
        cashTotal += inv.splitDetails.cash || 0;
        upiTotal += inv.splitDetails.upi || 0;
        cardTotal += inv.splitDetails.card || 0;
      }
    });

    // Product-wise sales (expanding combo meals into individual item sales)
    const prodMap = new Map<
      string,
      { name: string; category: string; qty: number; revenue: number; cost: number; profit: number }
    >();

    rangeInvoices.forEach((inv) => {
      expandInvoiceItemsForReporting(inv.items, products, categories).forEach((sold) => {
        const cur = prodMap.get(sold.productId) || {
          name: sold.productName,
          category: sold.categoryName,
          qty: 0,
          revenue: 0,
          cost: 0,
          profit: 0
        };
        cur.qty += sold.qty;
        cur.revenue += sold.revenue;
        cur.cost += sold.cost;
        cur.profit += sold.revenue - sold.cost;
        prodMap.set(sold.productId, cur);
      });
    });

    const productSales = Array.from(prodMap.values()).sort((a, b) => b.revenue - a.revenue);

    // Category-wise sales
    const catMap = new Map<string, { name: string; qty: number; revenue: number }>();
    productSales.forEach((p) => {
      const cur = catMap.get(p.category) || { name: p.category, qty: 0, revenue: 0 };
      cur.qty += p.qty;
      cur.revenue += p.revenue;
      catMap.set(p.category, cur);
    });

    const categorySales = Array.from(catMap.values()).sort((a, b) => b.revenue - a.revenue);

    return {
      invoices: rangeInvoices,
      expenses: rangeExpenses,
      totalSales,
      totalCost,
      totalTax,
      totalDiscount,
      grossProfit,
      totalExpenses,
      netProfit,
      cashTotal,
      upiTotal,
      cardTotal,
      creditTotal,
      productSales,
      categorySales
    };
  }, [invoices, expenses, products, categories, dateRange, fromDate, toDate, todayStr]);

  const visibleInvoiceIdSet = useMemo(
    () => new Set(filteredData.invoices.map((inv) => inv.id)),
    [filteredData.invoices]
  );
  const validSelectedIds = useMemo(
    () => selectedInvoiceIds.filter((id) => visibleInvoiceIdSet.has(id)),
    [selectedInvoiceIds, visibleInvoiceIdSet]
  );
  const selectedIdSet = useMemo(() => new Set(validSelectedIds), [validSelectedIds]);
  const selectedTotalAmount = useMemo(
    () =>
      filteredData.invoices.reduce(
        (sum, inv) => (selectedIdSet.has(inv.id) ? sum + inv.grandTotal : sum),
        0
      ),
    [filteredData.invoices, selectedIdSet]
  );
  const allVisibleSelected =
    filteredData.invoices.length > 0 &&
    filteredData.invoices.every((inv) => selectedIdSet.has(inv.id));

  const toggleSelectInvoice = (id: string) => {
    setSelectedInvoiceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedInvoiceIds([]);
    } else {
      setSelectedInvoiceIds(filteredData.invoices.map((inv) => inv.id));
    }
  };

  const handlePrint = () => {
    posAudio.playClick();
    window.print();
  };

  return (
    <div className="max-w-[1700px] mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Top Banner */}
      <div className="bg-white border border-[#D9EDFC] rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h1 className="font-display font-extrabold text-2xl text-[#18324A]">
                Sales & Financial Reports
              </h1>
              <span className="text-xs bg-[#B9E3FF]/40 text-[#18324A] font-bold px-2 py-0.5 rounded-full border border-[#78C7F7]/60">
                DULCIAN Business Analytics
              </span>
            </div>
            <p className="text-xs text-[#718096]">
              Audited daily, weekly, monthly, and custom date-to-date statements of revenue, COGS, and net profitability.
            </p>
          </div>

          {/* Quick Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => exportSalesReportCSV(filteredData.invoices)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#D9EDFC] bg-white hover:bg-[#F2F9FF] text-[#18324A] font-bold text-xs transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#55B5F0]" />
              <span>Export CSV</span>
            </button>

            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#55B5F0] hover:bg-[#3FA6E8] text-white font-bold text-xs shadow-xs transition-all cursor-pointer active:scale-[0.98]"
            >
              <Printer className="w-4 h-4" />
              <span>Print Report</span>
            </button>
          </div>
        </div>

        {/* Date Filter & Date-to-Date Range Row */}
        <div className="pt-3 border-t border-[#D9EDFC]/70 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Quick Presets */}
          <div className="flex flex-wrap items-center bg-[#F2F9FF] p-1 rounded-xl border border-[#D9EDFC] w-fit">
            {(['today', 'week', 'month', 'all', 'custom'] as const).map((r) => (
              <button
                key={r}
                onClick={() => {
                  posAudio.playClick();
                  setDateRange(r);
                  if (r === 'custom' && !fromDate && !toDate) {
                    setFromDate(todayStr);
                    setToDate(todayStr);
                  }
                }}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                  dateRange === r
                    ? 'bg-white text-[#18324A] shadow-2xs border border-[#78C7F7]'
                    : 'text-[#718096] hover:text-[#18324A]'
                }`}
              >
                {r === 'today'
                  ? 'Today'
                  : r === 'week'
                    ? '7 Days'
                    : r === 'month'
                      ? '30 Days'
                      : r === 'custom'
                        ? 'Date Range'
                        : 'All Time'}
              </button>
            ))}
          </div>

          {/* Inline Date-to-Date Inputs */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="inline-flex items-center gap-1.5 font-bold text-[#18324A]">
              <Calendar className="w-4 h-4 text-[#55B5F0]" />
              <span>From</span>
            </div>
            <input
              type="date"
              aria-label="Report start date"
              value={fromDate}
              max={toDate || undefined}
              onChange={(e) => {
                setFromDate(e.target.value);
                setDateRange('custom');
              }}
              className="px-2.5 py-1.5 rounded-xl border border-[#D9EDFC] bg-[#F2F9FF] focus:bg-white focus:border-[#55B5F0] focus:outline-none text-xs font-mono-numbers font-bold text-[#18324A]"
            />
            <span className="font-bold text-[#718096]">To</span>
            <input
              type="date"
              aria-label="Report end date"
              value={toDate}
              min={fromDate || undefined}
              onChange={(e) => {
                setToDate(e.target.value);
                setDateRange('custom');
              }}
              className="px-2.5 py-1.5 rounded-xl border border-[#D9EDFC] bg-[#F2F9FF] focus:bg-white focus:border-[#55B5F0] focus:outline-none text-xs font-mono-numbers font-bold text-[#18324A]"
            />
            {dateRange === 'custom' && (
              <button
                type="button"
                onClick={() => {
                  posAudio.playClick();
                  setDateRange('today');
                  setFromDate(todayStr);
                  setToDate(todayStr);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D9EDFC] bg-white hover:bg-[#F2F9FF] text-[11px] font-bold text-[#718096] hover:text-[#18324A] cursor-pointer"
              >
                <X className="w-3 h-3" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* KPI Cards Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="bg-white border border-[#D9EDFC] rounded-2xl p-4 shadow-xs">
          <span className="text-xs font-semibold text-[#718096] block mb-1">
            Total Sales Revenue
          </span>
          <div className="font-mono-numbers text-2xl font-extrabold text-[#18324A]">
            {formatCurrency(filteredData.totalSales, settings.currency)}
          </div>
          <span className="text-[11px] text-[#22A06B] font-semibold">
            {filteredData.invoices.length} Bills Processed
          </span>
        </div>

        <div className="bg-white border border-[#D9EDFC] rounded-2xl p-4 shadow-xs">
          <span className="text-xs font-semibold text-[#718096] block mb-1">
            Food Cost (COGS)
          </span>
          <div className="font-mono-numbers text-2xl font-extrabold text-[#718096]">
            {formatCurrency(filteredData.totalCost, settings.currency)}
          </div>
          <span className="text-[11px] text-[#718096]">Product cost prices</span>
        </div>

        <div className="bg-white border border-[#D9EDFC] rounded-2xl p-4 shadow-xs">
          <span className="text-xs font-semibold text-[#718096] block mb-1">
            Gross Sales Margin
          </span>
          <div className="font-mono-numbers text-2xl font-extrabold text-[#55B5F0]">
            {formatCurrency(filteredData.grossProfit, settings.currency)}
          </div>
          <span className="text-[11px] text-[#55B5F0] font-semibold">
            {filteredData.totalSales > 0
              ? `${Math.round((filteredData.grossProfit / filteredData.totalSales) * 100)}% margin`
              : '0%'}
          </span>
        </div>

        <div className="bg-white border border-[#D9EDFC] rounded-2xl p-4 shadow-xs">
          <span className="text-xs font-semibold text-[#718096] block mb-1">
            Net Business Profit
          </span>
          <div
            className={`font-mono-numbers text-2xl font-extrabold ${
              filteredData.netProfit >= 0 ? 'text-[#22A06B]' : 'text-[#E85D5D]'
            }`}
          >
            {formatCurrency(filteredData.netProfit, settings.currency)}
          </div>
          <span className="text-[11px] text-[#718096]">
            After {formatCurrency(filteredData.totalExpenses, settings.currency)} expenses
          </span>
        </div>
      </div>

      {/* Report View Tabs */}
      <div className="flex items-center gap-1.5 bg-white border border-[#D9EDFC] p-1.5 rounded-2xl shadow-xs overflow-x-auto scrollbar-none">
        {[
          { id: 'sales', label: 'All Invoices Log', icon: ShoppingBag },
          { id: 'product_sales', label: 'Product-wise Sales', icon: BarChart3 },
          { id: 'category_sales', label: 'Category-wise Sales', icon: Layers },
          { id: 'pnl', label: 'Profit & Loss Statement', icon: TrendingUp },
          { id: 'payment_modes', label: 'Payment Modes', icon: CreditCard }
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeReportTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => {
                posAudio.playClick();
                setActiveReportTab(tab.id as typeof activeReportTab);
              }}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-[#55B5F0] text-white shadow-2xs'
                  : 'text-[#718096] hover:text-[#18324A] hover:bg-[#F2F9FF]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* REPORT CONTENT 1: ALL INVOICES LOG */}
      {activeReportTab === 'sales' && (
        <div className="bg-white border border-[#D9EDFC] rounded-2xl shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 bg-white border-b border-[#D9EDFC] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-base text-[#18324A]">
                Detailed Invoice Register
              </h3>
              <p className="text-[11px] text-[#718096]">Showing: {periodLabel}</p>
            </div>
            <span className="text-xs font-semibold text-[#718096]">
              {filteredData.invoices.length} Bills in selected date window
            </span>
          </div>

          {/* Multi-Select Bulk Action Bar */}
          {validSelectedIds.length > 0 && (
            <div className="px-4 sm:px-5 py-3 bg-red-50/80 border-b border-red-200 flex flex-wrap items-center justify-between gap-2.5 no-print">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-white border border-red-200 font-bold text-[#18324A]">
                  {validSelectedIds.length} {validSelectedIds.length === 1 ? 'bill' : 'bills'} selected
                </span>
                <span className="font-mono-numbers font-extrabold text-[#18324A]">
                  Total: {formatCurrency(selectedTotalAmount, settings.currency)}
                </span>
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
                      totalAmount: selectedTotalAmount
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

          <div className="overflow-x-auto max-h-[600px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-[#F2F9FF] border-b border-[#D9EDFC] text-[#718096] font-bold">
                <tr>
                  <th className="p-3.5 pl-4 w-10 no-print">
                    <input
                      type="checkbox"
                      aria-label="Select all bills in report"
                      checked={allVisibleSelected}
                      disabled={filteredData.invoices.length === 0}
                      onChange={toggleSelectAllVisible}
                      className="w-4 h-4 rounded accent-[#55B5F0] cursor-pointer disabled:opacity-40"
                    />
                  </th>
                  <th className="p-3.5 pl-2">Invoice #</th>
                  <th className="p-3.5">Date & Time</th>
                  <th className="p-3.5">Order Type</th>
                  <th className="p-3.5">Customer</th>
                  <th className="p-3.5">Payment</th>
                  <th className="p-3.5 text-right">Subtotal</th>
                  <th className="p-3.5 text-right">Discount</th>
                  <th className="p-3.5 text-right">Grand Total</th>
                  <th className="p-3.5 text-right">Est. Profit</th>
                  <th className="p-3.5 text-right pr-5 no-print">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D9EDFC]/60">
                {filteredData.invoices.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="p-10 text-center text-[#718096]">
                      No bills found for <strong className="text-[#18324A]">{periodLabel}</strong>.
                    </td>
                  </tr>
                ) : (
                  filteredData.invoices.map((inv) => {
                    const isChecked = selectedIdSet.has(inv.id);
                    return (
                      <tr
                        key={inv.id}
                        className={`transition-colors ${
                          isChecked ? 'bg-red-50/40 hover:bg-red-50/60' : 'hover:bg-[#F2F9FF]/40'
                        }`}
                      >
                        <td className="p-3.5 pl-4 w-10 no-print">
                          <input
                            type="checkbox"
                            aria-label={`Select invoice ${inv.invoiceNumber}`}
                            checked={isChecked}
                            onChange={() => toggleSelectInvoice(inv.id)}
                            className="w-4 h-4 rounded accent-[#55B5F0] cursor-pointer"
                          />
                        </td>
                        <td className="p-3.5 pl-2 font-mono-numbers font-bold text-[#55B5F0] whitespace-nowrap">
                          {inv.invoiceNumber}
                        </td>
                        <td className="p-3.5 text-[#718096] whitespace-nowrap">{formatDateTime(inv.date)}</td>
                        <td className="p-3.5 whitespace-nowrap">
                          <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#F2F9FF] text-[#18324A] border border-[#D9EDFC]">
                            {formatOrderTypeLabel(inv.orderType)}
                          </span>
                        </td>
                        <td className="p-3.5 font-bold text-[#18324A]">
                          {inv.customerName || 'Walk-in'}
                        </td>
                        <td className="p-3.5 uppercase text-[10px] font-bold text-[#718096]">
                          {inv.paymentMethod}
                        </td>
                        <td className="p-3.5 text-right font-mono-numbers text-[#718096]">
                          {formatCurrency(inv.subtotal, settings.currency)}
                        </td>
                        <td className="p-3.5 text-right font-mono-numbers text-[#22A06B]">
                          {inv.totalDiscount > 0 ? `-${formatCurrency(inv.totalDiscount, settings.currency)}` : '—'}
                        </td>
                        <td className="p-3.5 text-right font-mono-numbers font-extrabold text-[#18324A] text-sm">
                          {formatCurrency(inv.grandTotal, settings.currency)}
                        </td>
                        <td className="p-3.5 text-right font-mono-numbers font-bold text-[#22A06B]">
                          {formatCurrency(inv.profit || 0, settings.currency)}
                        </td>
                        <td className="p-3.5 text-right pr-5 whitespace-nowrap no-print">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                posAudio.playClick();
                                setSelectedInvoice(inv);
                              }}
                              title="View & Print Bill"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#D9EDFC] bg-white hover:bg-[#F2F9FF] text-[#18324A] font-bold text-[11px] cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5 text-[#55B5F0]" />
                              <span>View</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                posAudio.playClick();
                                setEditingInvoice(inv);
                              }}
                              title="Edit Bill"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#78C7F7] bg-[#F2F9FF] hover:bg-[#E1F3FF] text-[#18324A] font-bold text-[11px] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5 text-[#55B5F0]" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                posAudio.playClick();
                                setDeleteTarget({ mode: 'single', invoice: inv });
                              }}
                              title="Remove Bill (6-Digit PIN)"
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
        </div>
      )}

      {/* REPORT CONTENT 2: PRODUCT-WISE SALES */}
      {activeReportTab === 'product_sales' && (
        <div className="bg-white border border-[#D9EDFC] rounded-2xl shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 bg-white border-b border-[#D9EDFC] flex items-center justify-between">
            <h3 className="font-display font-bold text-base text-[#18324A]">
              Item-Wise Volume & Profitability
            </h3>
            <span className="text-xs text-[#718096]">
              {filteredData.productSales.length} Menu Items Sold
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F2F9FF] border-b border-[#D9EDFC] text-[#718096] font-bold">
                  <th className="p-3.5 pl-5">Product Name</th>
                  <th className="p-3.5">Category</th>
                  <th className="p-3.5 text-center">Qty Sold</th>
                  <th className="p-3.5 text-right">Total Revenue</th>
                  <th className="p-3.5 text-right">Total Cost</th>
                  <th className="p-3.5 text-right pr-5">Gross Profit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D9EDFC]/60">
                {filteredData.productSales.map((p, idx) => (
                  <tr key={idx} className="hover:bg-[#F2F9FF]/40 transition-colors">
                    <td className="p-3.5 pl-5 font-bold text-[#18324A]">{p.name}</td>
                    <td className="p-3.5 text-[#718096]">{p.category}</td>
                    <td className="p-3.5 text-center font-mono-numbers font-extrabold text-[#18324A]">
                      {p.qty}
                    </td>
                    <td className="p-3.5 text-right font-mono-numbers font-extrabold text-[#18324A]">
                      {formatCurrency(p.revenue, settings.currency)}
                    </td>
                    <td className="p-3.5 text-right font-mono-numbers text-[#718096]">
                      {formatCurrency(p.cost, settings.currency)}
                    </td>
                    <td className="p-3.5 text-right pr-5 font-mono-numbers font-bold text-[#22A06B]">
                      {formatCurrency(p.profit, settings.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* REPORT CONTENT 3: CATEGORY-WISE SALES */}
      {activeReportTab === 'category_sales' && (
        <div className="bg-white border border-[#D9EDFC] rounded-2xl shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 bg-white border-b border-[#D9EDFC]">
            <h3 className="font-display font-bold text-base text-[#18324A]">
              Category Performance Analysis
            </h3>
            <p className="text-xs text-[#718096]">Revenue distribution across waffle and savory groups</p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F2F9FF] border-b border-[#D9EDFC] text-[#718096] font-bold">
                  <th className="p-3.5 pl-5">Category</th>
                  <th className="p-3.5 text-center">Items Sold</th>
                  <th className="p-3.5 text-right">Revenue</th>
                  <th className="p-3.5 text-right pr-5">% Share of Sales</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D9EDFC]/60">
                {filteredData.categorySales.map((c, i) => {
                  const share =
                    filteredData.totalSales > 0
                      ? Math.round((c.revenue / filteredData.totalSales) * 100)
                      : 0;
                  return (
                    <tr key={i} className="hover:bg-[#F2F9FF]/40 transition-colors">
                      <td className="p-3.5 pl-5 font-bold text-[#18324A]">{c.name}</td>
                      <td className="p-3.5 text-center font-mono-numbers font-bold text-[#18324A]">
                        {c.qty}
                      </td>
                      <td className="p-3.5 text-right font-mono-numbers font-extrabold text-[#18324A]">
                        {formatCurrency(c.revenue, settings.currency)}
                      </td>
                      <td className="p-3.5 text-right pr-5 font-mono-numbers font-bold text-[#55B5F0]">
                        {share}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* REPORT CONTENT 4: PROFIT & LOSS STATEMENT */}
      {activeReportTab === 'pnl' && (
        <div className="bg-white border border-[#D9EDFC] rounded-2xl shadow-xs p-6 max-w-3xl mx-auto space-y-6">
          <div className="text-center pb-4 border-b border-[#D9EDFC]">
            <h2 className="font-display font-extrabold text-2xl text-[#18324A]">
              PROFIT & LOSS STATEMENT
            </h2>
            <p className="text-xs text-[#718096] uppercase tracking-wider mt-1">
              DULCIAN · Period: {periodLabel}
            </p>
          </div>

          <div className="space-y-4 text-sm">
            {/* 1. Operating Revenue */}
            <div>
              <div className="flex justify-between font-bold text-[#18324A] pb-1 border-b border-neutral-200">
                <span>1. Operating Revenue (Gross Sales)</span>
                <span className="font-mono-numbers">
                  {formatCurrency(filteredData.totalSales, settings.currency)}
                </span>
              </div>
              <div className="pl-4 pt-1 space-y-1 text-xs text-[#718096]">
                <div className="flex justify-between">
                  <span>Gross Item Billing Value:</span>
                  <span className="font-mono-numbers">
                    {formatCurrency(filteredData.totalSales + filteredData.totalDiscount, settings.currency)}
                  </span>
                </div>
                {filteredData.totalDiscount > 0 && (
                  <div className="flex justify-between text-[#22A06B]">
                    <span>Less Discounts Offered:</span>
                    <span className="font-mono-numbers">
                      -{formatCurrency(filteredData.totalDiscount, settings.currency)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* 2. Cost of Goods Sold */}
            <div>
              <div className="flex justify-between font-bold text-[#18324A] pb-1 border-b border-neutral-200">
                <span>2. Cost of Goods Sold (Raw Ingredients & Materials)</span>
                <span className="font-mono-numbers text-[#E85D5D]">
                  -{formatCurrency(filteredData.totalCost, settings.currency)}
                </span>
              </div>
            </div>

            {/* 3. Gross Profit */}
            <div className="p-3 bg-[#F2F9FF] border border-[#D9EDFC] rounded-xl flex justify-between font-extrabold text-[#18324A]">
              <span>3. GROSS PROFIT</span>
              <span className="font-mono-numbers text-base text-[#55B5F0]">
                {formatCurrency(filteredData.grossProfit, settings.currency)}
              </span>
            </div>

            {/* 4. Operating Expenses */}
            <div>
              <div className="flex justify-between font-bold text-[#18324A] pb-1 border-b border-neutral-200">
                <span>4. Operating & Overhead Expenses</span>
                <span className="font-mono-numbers text-[#E85D5D]">
                  -{formatCurrency(filteredData.totalExpenses, settings.currency)}
                </span>
              </div>
              <div className="pl-4 pt-1 space-y-1 text-xs text-[#718096]">
                {filteredData.expenses.map((e) => (
                  <div key={e.id} className="flex justify-between">
                    <span>{e.categoryName} ({e.description}):</span>
                    <span className="font-mono-numbers">
                      {formatCurrency(e.amount, settings.currency)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* 5. Net Profit */}
            <div
              className={`p-4 rounded-xl border flex items-center justify-between font-display text-lg font-extrabold ${
                filteredData.netProfit >= 0
                  ? 'bg-emerald-50 border-emerald-300 text-[#22A06B]'
                  : 'bg-red-50 border-red-300 text-[#E85D5D]'
              }`}
            >
              <span>5. NET BUSINESS PROFIT</span>
              <span className="font-mono-numbers text-2xl">
                {formatCurrency(filteredData.netProfit, settings.currency)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* REPORT CONTENT 5: PAYMENT MODES BREAKDOWN */}
      {activeReportTab === 'payment_modes' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#D9EDFC] rounded-2xl p-5 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-bold text-[#18324A] mb-2">
              <IndianRupee className="w-5 h-5 text-[#55B5F0]" />
              <span>Cash Collections</span>
            </div>
            <div className="font-mono-numbers text-2xl font-extrabold text-[#18324A]">
              {formatCurrency(filteredData.cashTotal, settings.currency)}
            </div>
            <span className="text-[11px] text-[#718096]">Tendered cash in store</span>
          </div>

          <div className="bg-white border border-[#D9EDFC] rounded-2xl p-5 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-bold text-[#18324A] mb-2">
              <QrCode className="w-5 h-5 text-[#55B5F0]" />
              <span>UPI Payments</span>
            </div>
            <div className="font-mono-numbers text-2xl font-extrabold text-[#18324A]">
              {formatCurrency(filteredData.upiTotal, settings.currency)}
            </div>
            <span className="text-[11px] text-[#718096]">PhonePe / GPay / Paytm QR</span>
          </div>

          <div className="bg-white border border-[#D9EDFC] rounded-2xl p-5 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-bold text-[#18324A] mb-2">
              <CreditCard className="w-5 h-5 text-[#55B5F0]" />
              <span>Debit & Credit Cards</span>
            </div>
            <div className="font-mono-numbers text-2xl font-extrabold text-[#18324A]">
              {formatCurrency(filteredData.cardTotal, settings.currency)}
            </div>
            <span className="text-[11px] text-[#718096]">EDC terminal swiped</span>
          </div>

          <div className="bg-white border border-[#D9EDFC] rounded-2xl p-5 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-bold text-[#18324A] mb-2">
              <Calendar className="w-5 h-5 text-amber-500" />
              <span>Credit / Udhar</span>
            </div>
            <div className="font-mono-numbers text-2xl font-extrabold text-[#E85D5D]">
              {formatCurrency(filteredData.creditTotal, settings.currency)}
            </div>
            <span className="text-[11px] text-[#718096]">Pending customer receivables</span>
          </div>
        </div>
      )}
      <InvoiceModal
        invoice={selectedInvoice}
        settings={settings}
        isOpen={!!selectedInvoice}
        onClose={() => setSelectedInvoice(null)}
      />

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

      <DeleteSalePinModal
        isOpen={Boolean(deleteTarget)}
        mode={deleteTarget?.mode === 'multiple' ? 'multiple' : 'single'}
        selectedCount={deleteTarget?.mode === 'multiple' ? deleteTarget.ids.length : undefined}
        entitySingular="Bill"
        entityPlural="Bills"
        targetLabel={
          deleteTarget?.mode === 'multiple'
            ? `Remove ${deleteTarget.ids.length} Selected Bill${deleteTarget.ids.length === 1 ? '' : 's'} (${formatCurrency(
                deleteTarget.totalAmount,
                settings.currency
              )})`
            : deleteTarget?.mode === 'single'
              ? `Remove Bill #${deleteTarget.invoice.invoiceNumber} (${formatCurrency(
                  deleteTarget.invoice.grandTotal,
                  settings.currency
                )})`
              : ''
        }
        targetSubtext={
          deleteTarget?.mode === 'multiple'
            ? 'Selected bills will be permanently removed from this device and synced cloud devices.'
            : deleteTarget?.mode === 'single'
              ? `${deleteTarget.invoice.customerName || 'Walk-in Guest'} · ${formatDateTime(
                  deleteTarget.invoice.date
                )}`
              : undefined
        }
        expectedPin={settings.salesDeletePin || '123456'}
        onClose={() => setDeleteTarget(null)}
        onVerifiedConfirm={async () => {
          if (!deleteTarget) return;
          if (deleteTarget.mode === 'multiple') {
            await onDeleteInvoices(deleteTarget.ids);
            setSelectedInvoiceIds([]);
          } else {
            await onDeleteInvoice(deleteTarget.invoice.id);
            setSelectedInvoiceIds((prev) => prev.filter((id) => id !== deleteTarget.invoice.id));
          }
        }}
      />
    </div>
  );
};
