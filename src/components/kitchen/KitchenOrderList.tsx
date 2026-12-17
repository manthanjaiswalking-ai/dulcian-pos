/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  ChefHat,
  CheckCircle2,
  Clock,
  Utensils,
  ShoppingBag,
  User,
  StickyNote,
  RotateCcw,
  Check,
  ArrowDownUp,
  History,
  X
} from 'lucide-react';
import { Invoice, KitchenOrderStatus } from '../../types';
import { posAudio } from '../../utils/audio';

interface KitchenOrderListProps {
  invoices: Invoice[];
  onUpdateKitchenStatus: (invoiceId: string, status: KitchenOrderStatus) => Promise<void>;
}

type OrderFilter = 'all' | 'dine_in' | 'takeaway';
type SortOrder = 'latest' | 'oldest';

function formatElapsed(isoDate: string, nowMs: number): { label: string; minutes: number } {
  const createdMs = new Date(isoDate).getTime();
  if (Number.isNaN(createdMs)) return { label: 'Now', minutes: 0 };
  const diffSec = Math.max(0, Math.floor((nowMs - createdMs) / 1000));
  const mins = Math.floor(diffSec / 60);
  if (mins < 1) return { label: 'Just now', minutes: 0 };
  if (mins < 60) return { label: `${mins}m ago`, minutes: mins };
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return { label: `${hrs}h ${remMins}m`, minutes: mins };
}

function formatClockTime(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
}

function isSameLocalDay(isoDate?: string): boolean {
  if (!isoDate) return false;
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

export const KitchenOrderList: React.FC<KitchenOrderListProps> = ({
  invoices,
  onUpdateKitchenStatus
}) => {
  const [filter, setFilter] = useState<OrderFilter>('all');
  const [sortOrder, setSortOrder] = useState<SortOrder>('latest');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [busyIds, setBusyIds] = useState<Record<string, boolean>>({});
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [showCompletedDrawer, setShowCompletedDrawer] = useState<boolean>(false);
  const [lastCompleted, setLastCompleted] = useState<{
    id: string;
    invoiceNumber: string;
  } | null>(null);

  const seenPreparingIdsRef = useRef<Set<string> | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  // Live elapsed timer tick every 15 seconds
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  // Cleanup undo toast timer
  useEffect(() => {
    return () => {
      if (undoTimerRef.current) {
        window.clearTimeout(undoTimerRef.current);
      }
    };
  }, []);

  // All active preparing orders
  const allPreparingOrders = useMemo(() => {
    const active = invoices.filter((inv) => inv.kitchenStatus === 'preparing');
    return active.sort((a, b) => {
      const diff = new Date(b.date).getTime() - new Date(a.date).getTime();
      return sortOrder === 'latest' ? diff : -diff;
    });
  }, [invoices, sortOrder]);

  // Play chime when a brand new preparing order arrives in real time
  useEffect(() => {
    const currentIds = new Set(allPreparingOrders.map((o) => o.id));
    if (seenPreparingIdsRef.current === null) {
      seenPreparingIdsRef.current = currentIds;
      return;
    }

    let hasNewOrder = false;
    for (const id of currentIds) {
      if (!seenPreparingIdsRef.current.has(id)) {
        hasNewOrder = true;
        break;
      }
    }
    seenPreparingIdsRef.current = currentIds;

    if (hasNewOrder) {
      posAudio.playCheckoutSuccess();
    }
  }, [allPreparingOrders]);

  // Filtered preparing orders
  const visibleOrders = useMemo(() => {
    if (filter === 'all') return allPreparingOrders;
    return allPreparingOrders.filter((inv) => (inv.orderType || 'dine_in') === filter);
  }, [allPreparingOrders, filter]);

  // Counts per order type
  const counts = useMemo(() => {
    let dineIn = 0;
    let takeaway = 0;
    for (const inv of allPreparingOrders) {
      if (inv.orderType === 'takeaway') takeaway += 1;
      else dineIn += 1;
    }
    return {
      all: allPreparingOrders.length,
      dineIn,
      takeaway
    };
  }, [allPreparingOrders]);

  // Completed orders from today (hidden from main section; accessible only via History button for accidental Done undo)
  const completedToday = useMemo(() => {
    return invoices
      .filter(
        (inv) =>
          inv.kitchenStatus === 'done' &&
          (isSameLocalDay(inv.kitchenCompletedAt) || isSameLocalDay(inv.date))
      )
      .sort(
        (a, b) =>
          new Date(b.kitchenCompletedAt || b.date).getTime() -
          new Date(a.kitchenCompletedAt || a.date).getTime()
      );
  }, [invoices]);

  const toggleItemChecked = (orderId: string, itemKey: string) => {
    posAudio.playClick();
    const key = `${orderId}::${itemKey}`;
    setCheckedItems((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleMarkDone = async (order: Invoice) => {
    if (busyIds[order.id]) return;
    setBusyIds((prev) => ({ ...prev, [order.id]: true }));
    posAudio.playCheckoutSuccess();
    try {
      await onUpdateKitchenStatus(order.id, 'done');
      setLastCompleted({ id: order.id, invoiceNumber: order.invoiceNumber });
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = window.setTimeout(() => {
        setLastCompleted(null);
      }, 6000);
    } finally {
      setBusyIds((prev) => {
        const next = { ...prev };
        delete next[order.id];
        return next;
      });
    }
  };

  const handleRestorePreparing = async (orderId: string) => {
    if (busyIds[orderId]) return;
    setBusyIds((prev) => ({ ...prev, [orderId]: true }));
    posAudio.playClick();
    try {
      await onUpdateKitchenStatus(orderId, 'preparing');
      if (lastCompleted?.id === orderId) {
        setLastCompleted(null);
      }
    } finally {
      setBusyIds((prev) => {
        const next = { ...prev };
        delete next[orderId];
        return next;
      });
    }
  };

  return (
    <div className="max-w-[1700px] mx-auto p-3 sm:p-5 lg:p-6 space-y-5">
      {/* Top Bar: Title, Filters & Controls */}
      <div className="bg-white border border-[#D9EDFC] rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#EBF7FF] border border-[#78C7F7]/60 flex items-center justify-center text-[#55B5F0] shrink-0">
            <ChefHat className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#18324A] tracking-tight">
                Chef Order List
              </h1>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                {counts.all} Preparing
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#718096] mt-0.5">
              Live kitchen queue for Dine-In &amp; Takeaway orders. Tap <strong>Done</strong> once prepared to clear.
            </p>
          </div>
        </div>

        {/* Filter & Sort Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Order Type Filter */}
          <div className="inline-flex items-center bg-[#F2F9FF] p-1 rounded-xl border border-[#D9EDFC]">
            <button
              type="button"
              onClick={() => {
                posAudio.playClick();
                setFilter('all');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                filter === 'all'
                  ? 'bg-[#55B5F0] text-white shadow-xs'
                  : 'text-[#18324A] hover:bg-white'
              }`}
            >
              All ({counts.all})
            </button>
            <button
              type="button"
              onClick={() => {
                posAudio.playClick();
                setFilter('dine_in');
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                filter === 'dine_in'
                  ? 'bg-[#55B5F0] text-white shadow-xs'
                  : 'text-[#18324A] hover:bg-white'
              }`}
            >
              <Utensils className="w-3.5 h-3.5" />
              <span>Dine-In ({counts.dineIn})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                posAudio.playClick();
                setFilter('takeaway');
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                filter === 'takeaway'
                  ? 'bg-amber-500 text-white shadow-xs'
                  : 'text-[#18324A] hover:bg-white'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Takeaway ({counts.takeaway})</span>
            </button>
          </div>

          {/* Sort Toggle */}
          <button
            type="button"
            onClick={() => {
              posAudio.playClick();
              setSortOrder((prev) => (prev === 'latest' ? 'oldest' : 'latest'));
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#D9EDFC] bg-white hover:bg-[#F2F9FF] text-xs font-bold text-[#18324A] transition-colors cursor-pointer"
            title="Switch order sorting"
          >
            <ArrowDownUp className="w-3.5 h-3.5 text-[#55B5F0]" />
            <span>{sortOrder === 'latest' ? 'Latest First' : 'Oldest First'}</span>
          </button>

          {/* Completed Today History Button */}
          <button
            type="button"
            onClick={() => {
              posAudio.playClick();
              setShowCompletedDrawer(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#D9EDFC] bg-white hover:bg-[#F2F9FF] text-xs font-bold text-[#18324A] transition-colors cursor-pointer"
          >
            <History className="w-3.5 h-3.5 text-[#22A06B]" />
            <span>Done Today ({completedToday.length})</span>
          </button>
        </div>
      </div>

      {/* Active Preparing Orders Grid */}
      {visibleOrders.length === 0 ? (
        <div className="bg-white border border-[#D9EDFC] rounded-2xl p-10 sm:p-16 text-center shadow-xs">
          <div className="w-20 h-20 mx-auto rounded-3xl bg-[#F2F9FF] border border-[#D9EDFC] flex items-center justify-center text-[#22A06B] mb-4">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <h2 className="font-display text-xl font-extrabold text-[#18324A]">
            {counts.all === 0
              ? 'Kitchen is all caught up!'
              : `No ${filter === 'dine_in' ? 'Dine-In' : 'Takeaway'} orders preparing right now`}
          </h2>
          <p className="text-sm text-[#718096] max-w-md mx-auto mt-1.5">
            {counts.all === 0
              ? 'Every new Dine-In and Takeaway order billed on POS will appear here automatically with full item details.'
              : 'Switch the filter above to see the remaining active orders.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
          {visibleOrders.map((order) => {
            const isTakeaway = order.orderType === 'takeaway';
            const elapsed = formatElapsed(order.date, nowMs);
            const isUrgent = elapsed.minutes >= 15;
            const totalUnits = order.items.reduce((sum, it) => sum + (it.quantity || 1), 0);
            const isBusy = Boolean(busyIds[order.id]);

            return (
              <div
                key={order.id}
                className={`bg-white rounded-2xl border-2 shadow-sm flex flex-col overflow-hidden transition-all ${
                  isTakeaway ? 'border-amber-300' : 'border-[#78C7F7]'
                }`}
              >
                {/* Ticket Header: Dine-In vs Takeaway */}
                <div
                  className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${
                    isTakeaway
                      ? 'bg-amber-50 border-amber-200'
                      : 'bg-[#EBF7FF] border-[#D9EDFC]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-extrabold uppercase tracking-wider text-white shadow-2xs shrink-0 ${
                        isTakeaway ? 'bg-amber-500' : 'bg-[#55B5F0]'
                      }`}
                    >
                      {isTakeaway ? (
                        <ShoppingBag className="w-3.5 h-3.5" />
                      ) : (
                        <Utensils className="w-3.5 h-3.5" />
                      )}
                      {isTakeaway ? 'Takeaway' : 'Dine-In'}
                    </span>
                    <span className="font-mono-numbers font-extrabold text-base text-[#18324A] truncate">
                      #{order.invoiceNumber}
                    </span>
                  </div>

                  {/* Live Elapsed Time */}
                  <div
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold shrink-0 ${
                      isUrgent
                        ? 'bg-red-100 text-[#E85D5D] border border-red-200'
                        : 'bg-white text-[#18324A] border border-[#D9EDFC]'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span className="font-mono-numbers">{elapsed.label}</span>
                  </div>
                </div>

                {/* Status + Meta Bar */}
                <div className="px-4 py-2.5 bg-white border-b border-[#D9EDFC]/70 flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-bold bg-amber-50 text-amber-700 border border-amber-200">
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                    Preparing
                  </span>
                  <div className="flex items-center gap-2 text-[#718096] font-semibold">
                    <span>{formatClockTime(order.date)}</span>
                    <span>•</span>
                    <span className="text-[#18324A] font-bold">
                      {totalUnits} {totalUnits === 1 ? 'item' : 'items'}
                    </span>
                  </div>
                </div>

                {/* Customer Name & Kitchen Notes */}
                {(order.customerName || order.notes) && (
                  <div className="px-4 py-2.5 bg-[#F8FCFF] border-b border-[#D9EDFC]/70 space-y-1.5">
                    {order.customerName && (
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#18324A]">
                        <User className="w-3.5 h-3.5 text-[#55B5F0] shrink-0" />
                        <span className="truncate">{order.customerName}</span>
                      </div>
                    )}
                    {order.notes && (
                      <div className="flex items-start gap-1.5 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                        <StickyNote className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        <span className="break-words">{order.notes}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Order Items List */}
                <div className="flex-1 p-4 space-y-2.5 bg-white">
                  {order.items.map((item, idx) => {
                    const itemKey = item.cartItemId || `${item.productId}-${idx}`;
                    const isChecked = Boolean(checkedItems[`${order.id}::${itemKey}`]);
                    return (
                      <button
                        key={itemKey}
                        type="button"
                        onClick={() => toggleItemChecked(order.id, itemKey)}
                        className={`w-full text-left flex items-start gap-3 p-2.5 rounded-xl border transition-all cursor-pointer ${
                          isChecked
                            ? 'bg-emerald-50/70 border-emerald-200 opacity-75'
                            : 'bg-[#F8FCFF] border-[#D9EDFC] hover:border-[#78C7F7]'
                        }`}
                      >
                        {/* Quantity Box */}
                        <span
                          className={`min-w-9 h-9 px-2 rounded-lg font-mono-numbers font-extrabold text-sm flex items-center justify-center shrink-0 ${
                            isChecked
                              ? 'bg-[#22A06B] text-white'
                              : isTakeaway
                                ? 'bg-amber-500 text-white'
                                : 'bg-[#55B5F0] text-white'
                          }`}
                        >
                          {isChecked ? <Check className="w-4 h-4" /> : `${item.quantity}×`}
                        </span>

                        {/* Item Name, Variant, Add-ons, Note */}
                        <div className="flex-1 min-w-0">
                          <div
                            className={`font-bold text-sm sm:text-base leading-snug ${
                              isChecked ? 'line-through text-[#718096]' : 'text-[#18324A]'
                            }`}
                          >
                            {item.productName}
                          </div>

                          {(item.selectedVariant || item.comboVariationName) && (
                            <div className="mt-0.5 inline-block text-[11px] font-bold px-2 py-0.5 rounded-md bg-white border border-[#D9EDFC] text-[#18324A]">
                              {item.comboVariationName
                                ? `Plan: ${item.comboVariationName}`
                                : `Size: ${item.selectedVariant?.name}`}
                            </div>
                          )}

                          {item.isCombo && item.comboSelections && item.comboSelections.length > 0 && (
                            <div className="mt-1.5 space-y-0.5 pl-2 border-l-2 border-[#78C7F7]">
                              {item.comboSelections.map((sel, sIdx) => (
                                <div
                                  key={`${sel.groupId}-${sel.productId}-${sIdx}`}
                                  className={`text-xs font-semibold leading-snug ${
                                    isChecked ? 'line-through text-[#718096]' : 'text-[#18324A]'
                                  }`}
                                >
                                  • {sel.quantity > 1 ? `${sel.quantity}× ` : ''}
                                  {sel.productName}
                                </div>
                              ))}
                            </div>
                          )}

                          {item.selectedAddons && item.selectedAddons.length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {item.selectedAddons.map((addon) => (
                                <span
                                  key={addon.id}
                                  className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#EBF7FF] text-[#18324A] border border-[#B9E3FF]"
                                >
                                  + {addon.name}
                                </span>
                              ))}
                            </div>
                          )}

                          {item.note && (
                            <div className="mt-1 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-0.5">
                              Note: {item.note}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Card Footer: Done Button */}
                <div className="p-3.5 bg-[#F2F9FF] border-t border-[#D9EDFC]">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleMarkDone(order)}
                    className="w-full py-3 px-4 rounded-xl bg-[#22A06B] hover:bg-[#1B8558] active:scale-[0.98] disabled:opacity-60 text-white font-extrabold text-sm shadow-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <CheckCircle2 className="w-5 h-5" />
                    <span>{isBusy ? 'Marking Done...' : 'Done'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Undo Toast Banner (appears briefly after clicking Done) */}
      {lastCompleted && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 bg-[#18324A] text-white px-4 py-3 rounded-2xl shadow-xl border border-[#78C7F7]/40 flex items-center gap-3 animate-in fade-in slide-in-from-bottom-3 duration-200">
          <CheckCircle2 className="w-5 h-5 text-[#22A06B] shrink-0" />
          <span className="text-sm font-semibold">
            Order <strong className="font-mono-numbers">#{lastCompleted.invoiceNumber}</strong> marked Done
          </span>
          <button
            type="button"
            onClick={() => handleRestorePreparing(lastCompleted.id)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold text-white transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Undo</span>
          </button>
        </div>
      )}

      {/* Completed Today Drawer Modal (to review or restore an order accidentally marked Done) */}
      {showCompletedDrawer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white border border-[#D9EDFC] rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-5 py-4 bg-[#F2F9FF] border-b border-[#D9EDFC] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-[#22A06B]" />
                <div>
                  <h3 className="font-display font-bold text-base text-[#18324A]">
                    Completed Orders Today ({completedToday.length})
                  </h3>
                  <p className="text-xs text-[#718096]">
                    Cleared from the active chef board. Tap Restore if marked Done by mistake.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCompletedDrawer(false)}
                className="p-1.5 text-[#718096] hover:text-[#18324A] hover:bg-white rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {completedToday.length === 0 ? (
                <div className="py-10 text-center text-sm text-[#718096]">
                  No completed kitchen orders recorded today yet.
                </div>
              ) : (
                completedToday.map((order) => {
                  const isTakeaway = order.orderType === 'takeaway';
                  return (
                    <div
                      key={order.id}
                      className="p-3.5 rounded-xl border border-[#D9EDFC] bg-[#F8FCFF] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono-numbers font-extrabold text-sm text-[#18324A]">
                            #{order.invoiceNumber}
                          </span>
                          <span
                            className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md text-white ${
                              isTakeaway ? 'bg-amber-500' : 'bg-[#55B5F0]'
                            }`}
                          >
                            {isTakeaway ? 'Takeaway' : 'Dine-In'}
                          </span>
                          <span className="text-xs text-[#718096]">
                            Done at {formatClockTime(order.kitchenCompletedAt || order.date)}
                          </span>
                        </div>
                        <div className="text-xs text-[#18324A] font-medium truncate">
                          {order.items
                            .map((it) =>
                              it.isCombo && it.comboSelections?.length
                                ? `${it.quantity}× ${it.productName} (${it.comboSelections
                                    .map((s) => `${s.quantity > 1 ? `${s.quantity}× ` : ''}${s.productName}`)
                                    .join(', ')})`
                                : `${it.quantity}× ${it.productName}`
                            )
                            .join(', ')}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={Boolean(busyIds[order.id])}
                        onClick={() => handleRestorePreparing(order.id)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#78C7F7] bg-white hover:bg-[#EBF7FF] text-xs font-bold text-[#18324A] shrink-0 cursor-pointer transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-[#55B5F0]" />
                        <span>Restore</span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
