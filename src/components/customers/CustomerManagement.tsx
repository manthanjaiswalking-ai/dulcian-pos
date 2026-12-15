/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  Users,
  Search,
  Plus,
  Phone,
  Mail,
  MapPin,
  Clock,
  IndianRupee,
  Receipt,
  CheckCircle2,
  X,
  CreditCard,
  FileText,
  Trash2,
  History,
  Flame,
  ExternalLink
} from 'lucide-react';
import { Customer, CustomerTransaction, Invoice, BusinessSettings } from '../../types';
import { formatCurrency, formatDateTime } from '../../utils/receiptGenerator';
import { posAudio } from '../../utils/audio';
import { DeleteSalePinModal } from '../dashboard/DeleteSalePinModal';
import { InvoiceModal } from '../pos/InvoiceModal';
import {
  CustomerHistoryModal,
  OrderHistoryCard,
  getCustomerInvoices,
  getCustomerTopItems
} from './CustomerHistoryModal';

interface CustomerManagementProps {
  customers: Customer[];
  invoices: Invoice[];
  transactions: CustomerTransaction[];
  settings: BusinessSettings;
  onSaveCustomer: (customer: Customer) => Promise<void>;
  onDeleteCustomer: (id: string) => Promise<void>;
  onDeleteCustomers: (ids: string[]) => Promise<void>;
  onDeleteAllCustomers: () => Promise<void>;
  onRecordPayment: (customerId: string, amount: number, note: string) => Promise<void>;
}

export const CustomerManagement: React.FC<CustomerManagementProps> = ({
  customers,
  invoices,
  transactions,
  settings,
  onSaveCustomer,
  onDeleteCustomer,
  onDeleteCustomers,
  onDeleteAllCustomers,
  onRecordPayment
}) => {
  const [search, setSearch] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<string[]>([]);
  const [detailTab, setDetailTab] = useState<'orders' | 'ledger'>('orders');
  const [isFullHistoryOpen, setIsFullHistoryOpen] = useState(false);
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<
    | { mode: 'single'; customer: Customer }
    | { mode: 'multiple'; ids: string[] }
    | { mode: 'all' }
    | null
  >(null);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) || null,
    [customers, selectedCustomerId]
  );

  // Search filter
  const filteredCustomers = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.phone.includes(search) ||
      c.email?.toLowerCase().includes(search.toLowerCase())
  );

  // Multi-select state derived safely against existing customers
  const existingCustomerIdSet = useMemo(() => new Set(customers.map((c) => c.id)), [customers]);
  const validSelectedIds = useMemo(
    () => selectedCustomerIds.filter((id) => existingCustomerIdSet.has(id)),
    [selectedCustomerIds, existingCustomerIdSet]
  );
  const selectedIdSet = useMemo(() => new Set(validSelectedIds), [validSelectedIds]);

  const allFilteredSelected =
    filteredCustomers.length > 0 &&
    filteredCustomers.every((cust) => selectedIdSet.has(cust.id));

  const toggleSelectCustomer = (id: string) => {
    setSelectedCustomerIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllFiltered = () => {
    const visibleIds = filteredCustomers.map((c) => c.id);
    if (allFilteredSelected) {
      const removeSet = new Set(visibleIds);
      setSelectedCustomerIds((prev) => prev.filter((id) => !removeSet.has(id)));
    } else {
      setSelectedCustomerIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const totalOutstanding = customers.reduce((sum, c) => sum + (c.balance || 0), 0);
  const totalCustomerSpend = customers.reduce((sum, c) => sum + (c.totalSpend || 0), 0);

  // Transactions for selected customer
  const customerTxns = useMemo(
    () =>
      selectedCustomer
        ? transactions
            .filter((t) => t.customerId === selectedCustomer.id)
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        : [],
    [selectedCustomer, transactions]
  );

  // Complete matched order invoices for selected customer (sorted newest first)
  const customerInvoices = useMemo(
    () => (selectedCustomer ? getCustomerInvoices(selectedCustomer, invoices) : []),
    [selectedCustomer, invoices]
  );

  // Top ordered items for selected customer
  const customerTopItems = useMemo(
    () => getCustomerTopItems(customerInvoices, 3),
    [customerInvoices]
  );

  return (
    <div className="max-w-[1700px] mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-[#D9EDFC] rounded-2xl p-5 shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="font-display font-extrabold text-2xl text-[#18324A]">
              Customer Directory & Credit Ledger
            </h1>
            <span className="text-xs bg-[#B9E3FF]/40 text-[#18324A] font-bold px-2 py-0.5 rounded-full border border-[#78C7F7]/60">
              {customers.length} Guests Saved
            </span>
          </div>
          <p className="text-xs text-[#718096]">
            Track frequent waffle lovers, order frequency, and pending credit balances (udhar).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {customers.length > 0 && (
            <button
              type="button"
              onClick={() => {
                posAudio.playClick();
                setDeleteTarget({ mode: 'all' });
              }}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-red-200 bg-red-50/70 hover:bg-red-100 text-[#E85D5D] font-bold text-xs transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Clear All Customers</span>
            </button>
          )}

          <button
            onClick={() => {
              posAudio.playClick();
              setIsAddModalOpen(true);
            }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#55B5F0] hover:bg-[#3FA6E8] text-white font-bold text-xs shadow-xs transition-all cursor-pointer active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Customer</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#D9EDFC] rounded-2xl p-4 shadow-xs">
          <span className="text-xs font-semibold text-[#718096] block mb-1">Registered Guests</span>
          <div className="font-mono-numbers text-2xl font-extrabold text-[#18324A]">
            {customers.length}
          </div>
          <span className="text-[11px] text-[#718096]">Saved contact profiles</span>
        </div>

        <div className="bg-white border border-[#D9EDFC] rounded-2xl p-4 shadow-xs">
          <span className="text-xs font-semibold text-[#718096] block mb-1">
            Total Customer Lifetime Sales
          </span>
          <div className="font-mono-numbers text-2xl font-extrabold text-[#22A06B]">
            {formatCurrency(totalCustomerSpend, settings.currency)}
          </div>
          <span className="text-[11px] text-[#718096]">Revenue from identified guests</span>
        </div>

        <div className="bg-white border border-[#D9EDFC] rounded-2xl p-4 shadow-xs">
          <span className="text-xs font-semibold text-[#718096] block mb-1">
            Total Outstanding Credit (Udhar)
          </span>
          <div
            className={`font-mono-numbers text-2xl font-extrabold ${
              totalOutstanding > 0 ? 'text-[#E85D5D]' : 'text-[#18324A]'
            }`}
          >
            {formatCurrency(totalOutstanding, settings.currency)}
          </div>
          <span className="text-[11px] text-[#718096]">Pending customer settlements</span>
        </div>
      </div>

      {/* Main Content Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Customer List (1 or 2 cols) */}
        <div className="lg:col-span-2 bg-white border border-[#D9EDFC] rounded-2xl shadow-xs overflow-hidden flex flex-col">
          <div className="p-4 border-b border-[#D9EDFC] flex items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#718096]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer by name or phone..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#D9EDFC] bg-[#F2F9FF] text-xs text-[#18324A] focus:outline-none focus:border-[#78C7F7]"
              />
            </div>
            <span className="text-xs text-[#718096] shrink-0">
              Showing {filteredCustomers.length}
            </span>
          </div>

          {/* Multi-Select Bulk Action Bar */}
          {validSelectedIds.length > 0 && (
            <div className="px-4 py-2.5 bg-red-50/80 border-b border-red-200 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-white border border-red-200 font-bold text-xs text-[#18324A]">
                {validSelectedIds.length} {validSelectedIds.length === 1 ? 'customer' : 'customers'} selected
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    posAudio.playClick();
                    setSelectedCustomerIds([]);
                  }}
                  className="px-3 py-1.5 rounded-xl border border-[#D9EDFC] bg-white hover:bg-[#F2F9FF] text-[#718096] hover:text-[#18324A] font-bold text-xs cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => {
                    posAudio.playClick();
                    setDeleteTarget({ mode: 'multiple', ids: validSelectedIds });
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#E85D5D] hover:bg-red-600 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Selected ({validSelectedIds.length})</span>
                </button>
              </div>
            </div>
          )}

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F2F9FF] border-b border-[#D9EDFC] text-[#718096] font-bold">
                  <th className="p-3.5 pl-4 w-10">
                    <input
                      type="checkbox"
                      aria-label="Select all customers"
                      checked={allFilteredSelected}
                      disabled={filteredCustomers.length === 0}
                      onChange={toggleSelectAllFiltered}
                      className="w-4 h-4 rounded accent-[#55B5F0] cursor-pointer disabled:opacity-40"
                    />
                  </th>
                  <th className="p-3.5 pl-2">Customer Name</th>
                  <th className="p-3.5">Mobile Phone</th>
                  <th className="p-3.5 text-center">Orders</th>
                  <th className="p-3.5 text-right">Total Spent</th>
                  <th className="p-3.5 text-right">Royalty Pts</th>
                  <th className="p-3.5 text-right">Credit Balance</th>
                  <th className="p-3.5 text-right pr-5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D9EDFC]/60">
                {filteredCustomers.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-[#718096]">
                      No customers found matching "{search}".
                    </td>
                  </tr>
                ) : (
                  filteredCustomers.map((cust) => {
                    const isSelected = selectedCustomer?.id === cust.id;
                    const isChecked = selectedIdSet.has(cust.id);
                    const matchedInvCount = getCustomerInvoices(cust, invoices).length;
                    const displayOrders = Math.max(cust.totalOrders || 0, matchedInvCount);
                    return (
                      <tr
                        key={cust.id}
                        onClick={() => {
                          posAudio.playClick();
                          setSelectedCustomerId(cust.id);
                          setDetailTab('orders');
                        }}
                        className={`transition-colors cursor-pointer ${
                          isChecked
                            ? 'bg-red-50/40 hover:bg-red-50/60'
                            : isSelected
                              ? 'bg-[#B9E3FF]/30 font-semibold'
                              : 'hover:bg-[#F2F9FF]/40'
                        }`}
                      >
                        <td
                          className="p-3.5 pl-4 w-10"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            aria-label={`Select customer ${cust.name}`}
                            checked={isChecked}
                            onClick={(e) => e.stopPropagation()}
                            onChange={() => toggleSelectCustomer(cust.id)}
                            className="w-4 h-4 rounded accent-[#55B5F0] cursor-pointer"
                          />
                        </td>
                        <td className="p-3.5 pl-2">
                          <span className="font-bold text-[#18324A] block">{cust.name}</span>
                          {cust.lastVisitedAt && (
                            <span className="text-[10px] text-[#718096]">
                              Last visit: {formatDateTime(cust.lastVisitedAt)}
                            </span>
                          )}
                        </td>
                        <td className="p-3.5 font-mono-numbers text-[#18324A]">
                          {cust.phone}
                        </td>
                        <td className="p-3.5 text-center font-mono-numbers font-bold">
                          {displayOrders}
                        </td>
                        <td className="p-3.5 text-right font-mono-numbers font-bold text-[#18324A]">
                          {formatCurrency(cust.totalSpend, settings.currency)}
                        </td>
                        <td className="p-3.5 text-right font-mono-numbers font-bold text-[#55B5F0]">
                          {(cust.loyaltyPoints || 0).toFixed(2)} pts
                        </td>
                        <td className="p-3.5 text-right font-mono-numbers font-extrabold">
                          {cust.balance > 0 ? (
                            <span className="text-[#E85D5D] bg-red-50 px-2 py-0.5 rounded-md border border-red-200">
                              {formatCurrency(cust.balance, settings.currency)}
                            </span>
                          ) : (
                            <span className="text-[#22A06B]">Settled</span>
                          )}
                        </td>
                        <td className="p-3.5 text-right pr-5">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                posAudio.playClick();
                                setSelectedCustomerId(cust.id);
                                setDetailTab('orders');
                                setIsFullHistoryOpen(true);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#78C7F7] bg-[#B9E3FF]/30 hover:bg-[#B9E3FF]/55 text-[#18324A] font-bold text-[11px] transition-colors cursor-pointer"
                            >
                              <History className="w-3 h-3 text-[#55B5F0]" />
                              <span>History</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                posAudio.playClick();
                                setDeleteTarget({ mode: 'single', customer: cust });
                              }}
                              title="Remove Customer (6-Digit PIN)"
                              className="p-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-[#E85D5D] transition-colors cursor-pointer"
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

        {/* Customer Detail & Ledger Drawer */}
        <div className="bg-white border border-[#D9EDFC] rounded-2xl shadow-xs p-5 flex flex-col justify-between">
          {selectedCustomer ? (
            <div className="space-y-5">
              <div className="flex items-start justify-between pb-3 border-b border-[#D9EDFC]">
                <div>
                  <h3 className="font-display font-extrabold text-lg text-[#18324A]">
                    {selectedCustomer.name}
                  </h3>
                  <div className="flex items-center gap-1.5 text-xs text-[#718096] mt-0.5">
                    <Phone className="w-3.5 h-3.5 text-[#55B5F0]" />
                    <span className="font-mono-numbers">{selectedCustomer.phone}</span>
                  </div>
                  {selectedCustomer.address && (
                    <div className="flex items-center gap-1.5 text-xs text-[#718096] mt-0.5">
                      <MapPin className="w-3.5 h-3.5 text-[#55B5F0]" />
                      <span>{selectedCustomer.address}</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {selectedCustomer.balance > 0 && (
                    <button
                      onClick={() => {
                        posAudio.playClick();
                        setIsPaymentModalOpen(true);
                      }}
                      className="px-3 py-1.5 bg-[#22A06B] hover:bg-[#1b8357] text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
                    >
                      Receive Pay
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      posAudio.playClick();
                      setDeleteTarget({ mode: 'single', customer: selectedCustomer });
                    }}
                    title="Remove Customer (6-Digit PIN)"
                    className="p-1.5 rounded-xl border border-red-200 bg-red-50/70 hover:bg-red-100 text-[#E85D5D] transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Outstanding Balance Banner */}
              <div
                className={`p-3.5 rounded-xl border flex items-center justify-between ${
                  selectedCustomer.balance > 0
                    ? 'bg-red-50 border-red-200 text-[#E85D5D]'
                    : 'bg-emerald-50 border-emerald-200 text-[#22A06B]'
                }`}
              >
                <div>
                  <span className="text-xs font-bold block">
                    {selectedCustomer.balance > 0
                      ? 'Pending Credit Balance'
                      : 'Account Fully Clear'}
                  </span>
                  <span className="text-[11px] opacity-80">
                    {selectedCustomer.totalOrders} past visits recorded
                  </span>
                </div>
                <span className="font-mono-numbers text-xl font-extrabold">
                  {formatCurrency(selectedCustomer.balance, settings.currency)}
                </span>
              </div>

              {/* Royalty Points Balance Card */}
              <div className="p-3.5 rounded-xl bg-[#F2F9FF] border border-[#78C7F7] flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-[#18324A] block">
                    ★ Redeemable Royalty Points
                  </span>
                  <span className="text-[11px] text-[#718096]">
                    Earned at {settings.loyaltyRatePercent ?? 5}% · Worth{' '}
                    {formatCurrency(selectedCustomer.loyaltyPoints || 0, settings.currency)} on next order
                  </span>
                </div>
                <span className="font-mono-numbers text-xl font-extrabold text-[#55B5F0]">
                  {(selectedCustomer.loyaltyPoints || 0).toFixed(2)} pts
                </span>
              </div>

              {/* Favourite Items Summary */}
              {customerTopItems.length > 0 && (
                <div className="p-3 rounded-xl bg-[#F8FCFF] border border-[#D9EDFC] space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#18324A]">
                    <Flame className="w-3.5 h-3.5 text-[#55B5F0]" />
                    <span>Most Ordered Items</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {customerTopItems.map((item, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-[#D9EDFC] text-[11px] font-semibold text-[#18324A]"
                      >
                        <span>{item.name}</span>
                        <span className="font-mono-numbers font-extrabold text-[#55B5F0]">
                          ×{item.qty}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Order History & Ledger Tabs */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="inline-flex items-center bg-[#F2F9FF] p-1 rounded-xl border border-[#D9EDFC]">
                    <button
                      type="button"
                      onClick={() => {
                        posAudio.playClick();
                        setDetailTab('orders');
                      }}
                      className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
                        detailTab === 'orders'
                          ? 'bg-white text-[#18324A] shadow-2xs border border-[#78C7F7]'
                          : 'text-[#718096] hover:text-[#18324A]'
                      }`}
                    >
                      Order History ({customerInvoices.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        posAudio.playClick();
                        setDetailTab('ledger');
                      }}
                      className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
                        detailTab === 'ledger'
                          ? 'bg-white text-[#18324A] shadow-2xs border border-[#78C7F7]'
                          : 'text-[#718096] hover:text-[#18324A]'
                      }`}
                    >
                      Credit Ledger ({customerTxns.length})
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      posAudio.playClick();
                      setIsFullHistoryOpen(true);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#55B5F0] hover:text-[#18324A] transition-colors cursor-pointer"
                  >
                    <span>Full View</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                </div>

                {detailTab === 'orders' ? (
                  <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-0.5">
                    {customerInvoices.length === 0 ? (
                      <div className="p-6 text-center bg-[#F2F9FF]/60 border border-[#D9EDFC] rounded-xl">
                        <Receipt className="w-6 h-6 mx-auto text-[#55B5F0] mb-1.5" />
                        <p className="text-xs font-bold text-[#18324A]">No order history yet</p>
                        <p className="text-[11px] text-[#718096] mt-0.5">
                          Bills created with this customer&apos;s phone will show full item details here.
                        </p>
                      </div>
                    ) : (
                      customerInvoices.map((inv, idx) => (
                        <OrderHistoryCard
                          key={inv.id}
                          invoice={inv}
                          settings={settings}
                          defaultExpanded={idx < 3}
                          onViewInvoice={(selected) => setPreviewInvoice(selected)}
                        />
                      ))
                    )}
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[460px] overflow-y-auto pr-0.5">
                    {customerTxns.length === 0 ? (
                      <p className="text-xs text-[#718096] text-center py-4">
                        No ledger transactions found.
                      </p>
                    ) : (
                      customerTxns.map((t) => (
                        <div
                          key={t.id}
                          className="p-2.5 bg-[#F2F9FF] border border-[#D9EDFC] rounded-xl flex items-center justify-between text-xs"
                        >
                          <div>
                            <span className="font-bold text-[#18324A] block">
                              {t.type === 'invoice'
                                ? `Bill #${t.invoiceNumber || 'Sale'}`
                                : 'Payment Received'}
                            </span>
                            <span className="text-[10px] text-[#718096]">
                              {formatDateTime(t.date)} {t.note ? `· ${t.note}` : ''}
                            </span>
                          </div>
                          <span
                            className={`font-mono-numbers font-bold ${
                              t.type === 'payment_received'
                                ? 'text-[#22A06B]'
                                : 'text-[#18324A]'
                            }`}
                          >
                            {t.type === 'payment_received' ? '-' : '+'}
                            {formatCurrency(t.amount, settings.currency)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center p-8 text-[#718096]">
              <div className="w-14 h-14 rounded-2xl bg-[#F2F9FF] border border-[#D9EDFC] flex items-center justify-center text-[#55B5F0] mb-2">
                <Users className="w-7 h-7" />
              </div>
              <h4 className="font-bold text-sm text-[#18324A]">Select a Customer</h4>
              <p className="text-xs text-[#718096] max-w-xs mt-1">
                Click any customer on the left to inspect their complete itemized order history, favourite items, and credit ledger.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Add Customer Modal */}
      {isAddModalOpen && (
        <AddCustomerModal
          onClose={() => setIsAddModalOpen(false)}
          onSave={async (cust) => {
            posAudio.playClick();
            await onSaveCustomer(cust);
            setIsAddModalOpen(false);
          }}
        />
      )}

      {/* Record Repayment Modal */}
      {isPaymentModalOpen && selectedCustomer && (
        <RecordPaymentModal
          customer={selectedCustomer}
          settings={settings}
          onClose={() => setIsPaymentModalOpen(false)}
          onConfirm={async (amount, note) => {
            posAudio.playCheckoutSuccess();
            await onRecordPayment(selectedCustomer.id, amount, note);
            setIsPaymentModalOpen(false);
          }}
        />
      )}

      {/* 6-Digit PIN Protected Delete Customer Modal */}
      <DeleteSalePinModal
        isOpen={Boolean(deleteTarget)}
        mode={deleteTarget?.mode || 'single'}
        selectedCount={deleteTarget?.mode === 'multiple' ? deleteTarget.ids.length : undefined}
        entitySingular="Customer"
        entityPlural="Customers"
        targetLabel={
          deleteTarget?.mode === 'all'
            ? `All ${customers.length} Saved Customer${customers.length === 1 ? '' : 's'}`
            : deleteTarget?.mode === 'multiple'
              ? `${deleteTarget.ids.length} Selected Customer${deleteTarget.ids.length === 1 ? '' : 's'}`
              : deleteTarget?.mode === 'single'
                ? `${deleteTarget.customer.name} (${deleteTarget.customer.phone})`
                : ''
        }
        targetSubtext={
          deleteTarget?.mode === 'all'
            ? 'Permanently removes all customer profiles and their ledger transactions.'
            : deleteTarget?.mode === 'multiple'
              ? 'Permanently removes the selected customer profiles and their ledger transactions.'
              : deleteTarget?.mode === 'single'
                ? `Orders: ${deleteTarget.customer.totalOrders || 0} · Spent: ${formatCurrency(deleteTarget.customer.totalSpend || 0, settings.currency)}`
                : undefined
        }
        expectedPin={settings.salesDeletePin || '123456'}
        onClose={() => setDeleteTarget(null)}
        onVerifiedConfirm={async () => {
          if (!deleteTarget) return;
          if (deleteTarget.mode === 'all') {
            await onDeleteAllCustomers();
            setSelectedCustomerId(null);
            setSelectedCustomerIds([]);
          } else if (deleteTarget.mode === 'multiple') {
            await onDeleteCustomers(deleteTarget.ids);
            if (selectedCustomerId && deleteTarget.ids.includes(selectedCustomerId)) {
              setSelectedCustomerId(null);
            }
            setSelectedCustomerIds([]);
          } else {
            await onDeleteCustomer(deleteTarget.customer.id);
            if (selectedCustomer?.id === deleteTarget.customer.id) {
              setSelectedCustomerId(null);
            }
            setSelectedCustomerIds((prev) => prev.filter((id) => id !== deleteTarget.customer.id));
          }
        }}
      />

      {/* Wide Customer Order History Modal */}
      <CustomerHistoryModal
        customer={selectedCustomer}
        invoices={invoices}
        settings={settings}
        isOpen={isFullHistoryOpen && Boolean(selectedCustomer)}
        onClose={() => setIsFullHistoryOpen(false)}
      />

      {/* Invoice Preview / Reprint Modal */}
      <InvoiceModal
        invoice={previewInvoice}
        settings={settings}
        isOpen={Boolean(previewInvoice)}
        onClose={() => setPreviewInvoice(null)}
      />
    </div>
  );
};

// Sub-Component: Add Customer Modal
interface AddCustomerModalProps {
  onClose: () => void;
  onSave: (cust: Customer) => Promise<void>;
}

const AddCustomerModal: React.FC<AddCustomerModalProps> = ({ onClose, onSave }) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;

    onSave({
      id: `cust-${Date.now()}`,
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim() || undefined,
      address: address.trim() || undefined,
      balance: 0,
      totalSpend: 0,
      totalOrders: 0,
      createdAt: new Date().toISOString(),
      lastVisitedAt: new Date().toISOString()
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white border border-[#D9EDFC] rounded-2xl max-w-md w-full shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 bg-[#F2F9FF] border-b border-[#D9EDFC]">
          <div>
            <h3 className="font-display font-bold text-lg text-[#18324A]">New Customer</h3>
            <p className="text-xs text-[#718096]">Save guest details for quick billing</p>
          </div>
          <button onClick={onClose} className="p-1.5 text-[#718096] hover:text-[#18324A]">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-3">
          <div>
            <label className="block text-xs font-bold text-[#18324A] mb-1">Guest Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Ananya Roy"
              className="w-full px-3 py-2 rounded-xl border border-[#D9EDFC] text-xs text-[#18324A]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#18324A] mb-1">Mobile Phone *</label>
            <input
              type="text"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="9820..."
              className="w-full px-3 py-2 rounded-xl border border-[#D9EDFC] text-xs font-mono-numbers text-[#18324A]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#18324A] mb-1">Email Address</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ananya@gmail.com"
              className="w-full px-3 py-2 rounded-xl border border-[#D9EDFC] text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#18324A] mb-1">Address / Landmark</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Bandra West, Mumbai"
              className="w-full px-3 py-2 rounded-xl border border-[#D9EDFC] text-xs"
            />
          </div>

          <div className="pt-3 flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-[#D9EDFC] rounded-xl text-xs font-bold text-[#718096]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-[#55B5F0] hover:bg-[#3FA6E8] text-white rounded-xl text-xs font-bold shadow-xs"
            >
              Save Customer
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// Sub-Component: Record Customer Balance Repayment Modal
interface RecordPaymentModalProps {
  customer: Customer;
  settings: BusinessSettings;
  onClose: () => void;
  onConfirm: (amount: number, note: string) => Promise<void>;
}

const RecordPaymentModal: React.FC<RecordPaymentModalProps> = ({
  customer,
  settings,
  onClose,
  onConfirm
}) => {
  const [amount, setAmount] = useState(customer.balance.toString());
  const [note, setNote] = useState('Payment towards outstanding bill balance');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(amount);
    if (isNaN(num) || num <= 0) return;
    onConfirm(num, note);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white border border-[#D9EDFC] rounded-2xl max-w-md w-full shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 bg-[#F2F9FF] border-b border-[#D9EDFC]">
          <div>
            <h3 className="font-display font-bold text-lg text-[#18324A]">Receive Payment</h3>
            <p className="text-xs text-[#718096]">{customer.name} (Balance: {formatCurrency(customer.balance, settings.currency)})</p>
          </div>
          <button onClick={onClose} className="p-1.5 text-[#718096] hover:text-[#18324A]">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#18324A] mb-1">Amount Received ({settings.currency})</label>
            <input
              type="number"
              step="0.01"
              min="1"
              max={customer.balance}
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#D9EDFC] text-sm font-mono-numbers font-bold text-[#18324A]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#18324A] mb-1">Receipt Note</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#D9EDFC] text-xs text-[#18324A]"
            />
          </div>

          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-[#D9EDFC] rounded-xl text-xs font-bold text-[#718096]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-[#22A06B] hover:bg-[#1b8357] text-white rounded-xl text-xs font-bold shadow-xs"
            >
              Record Payment
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
