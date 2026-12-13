/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Boxes,
  Plus,
  Minus,
  AlertTriangle,
  Truck,
  TrendingDown,
  FileText,
  Search,
  Filter,
  Download,
  CheckCircle2,
  X,
  History,
  Building2
} from 'lucide-react';
import {
  Product,
  Category,
  Supplier,
  PurchaseOrder,
  StockAdjustment,
  BusinessSettings
} from '../../types';
import { formatCurrency, formatDateTime } from '../../utils/receiptGenerator';
import { exportInventoryValuationCSV } from '../../utils/csvExport';
import { posAudio } from '../../utils/audio';

interface InventoryManagementProps {
  products: Product[];
  categories: Category[];
  suppliers: Supplier[];
  purchases: PurchaseOrder[];
  stockAdjustments: StockAdjustment[];
  settings: BusinessSettings;
  onAdjustStock: (
    productId: string,
    quantityChange: number,
    type: 'addition' | 'reduction' | 'wastage' | 'purchase',
    reason: string
  ) => Promise<void>;
  onSaveSupplier: (supplier: Supplier) => Promise<void>;
  onDeleteSupplier: (id: string) => Promise<void>;
  onCreatePurchaseOrder: (po: PurchaseOrder) => Promise<void>;
}

export const InventoryManagement: React.FC<InventoryManagementProps> = ({
  products,
  categories,
  suppliers,
  purchases,
  stockAdjustments,
  settings,
  onAdjustStock,
  onSaveSupplier,
  onDeleteSupplier,
  onCreatePurchaseOrder
}) => {
  const [activeTab, setActiveTab] = useState<'stock' | 'purchases' | 'suppliers' | 'logs'>('stock');
  const [search, setSearch] = useState('');
  const [filterLowStockOnly, setFilterLowStockOnly] = useState(false);

  // Modals
  const [adjustModalProduct, setAdjustModalProduct] = useState<Product | null>(null);
  const [isPurchaseModalOpen, setIsPurchaseModalOpen] = useState(false);
  const [isSupplierModalOpen, setIsSupplierModalOpen] = useState(false);

  // Filtered tracked products
  const trackedProducts = products.filter((p) => {
    if (!p.trackStock) return false;
    if (filterLowStockOnly && p.stockQty > p.minStockAlert) return false;
    if (search.trim()) {
      return (
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.description?.toLowerCase().includes(search.toLowerCase())
      );
    }
    return true;
  });

  // Inventory valuation totals
  const totalStockUnits = products
    .filter((p) => p.trackStock)
    .reduce((sum, p) => sum + (p.stockQty || 0), 0);

  const totalCostValuation = products
    .filter((p) => p.trackStock)
    .reduce((sum, p) => sum + (p.stockQty || 0) * (p.costPrice || 0), 0);

  const totalRetailValuation = products
    .filter((p) => p.trackStock)
    .reduce((sum, p) => sum + (p.stockQty || 0) * (p.price || 0), 0);

  const lowStockCount = products.filter(
    (p) => p.trackStock && p.stockQty <= p.minStockAlert
  ).length;

  return (
    <div className="max-w-[1700px] mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Top Banner & KPI Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-[#D9EDFC] rounded-2xl p-5 shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="font-display font-extrabold text-2xl text-[#18324A]">
              Inventory & Raw Stock Manager
            </h1>
            <span className="text-xs bg-[#B9E3FF]/40 text-[#18324A] font-bold px-2 py-0.5 rounded-full border border-[#78C7F7]/60">
              Auto-deducted on billing
            </span>
          </div>
          <p className="text-xs text-[#718096]">
            Track waffle batches, burger patties, shake syrup stocks, purchases & wastage.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => exportInventoryValuationCSV(products, categories)}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white hover:bg-[#F2F9FF] text-[#18324A] font-bold text-xs transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#55B5F0]" />
            <span>Export Valuation CSV</span>
          </button>

          <button
            onClick={() => {
              posAudio.playClick();
              setIsPurchaseModalOpen(true);
            }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#55B5F0] hover:bg-[#3FA6E8] text-white font-bold text-xs shadow-xs transition-all cursor-pointer active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" />
            <span>Record Stock Purchase</span>
          </button>
        </div>
      </div>

      {/* KPI Cards Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="bg-white border border-[#D9EDFC] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-[#718096] mb-2">
            <span className="text-xs font-semibold">Total Stock Units</span>
            <div className="p-1.5 bg-[#B9E3FF]/30 text-[#55B5F0] rounded-lg">
              <Boxes className="w-4 h-4" />
            </div>
          </div>
          <div className="font-mono-numbers text-2xl font-extrabold text-[#18324A]">
            {totalStockUnits} <span className="text-xs text-[#718096] font-normal">units</span>
          </div>
          <div className="text-[11px] text-[#718096] mt-1">Across all food items</div>
        </div>

        <div className="bg-white border border-[#D9EDFC] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-[#718096] mb-2">
            <span className="text-xs font-semibold">Stock Valuation (Cost)</span>
            <div className="p-1.5 bg-emerald-50 text-[#22A06B] rounded-lg">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <div className="font-mono-numbers text-2xl font-extrabold text-[#18324A]">
            {formatCurrency(totalCostValuation, settings.currency)}
          </div>
          <div className="text-[11px] text-[#22A06B] font-semibold mt-1">
            Total capital invested
          </div>
        </div>

        <div className="bg-white border border-[#D9EDFC] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-[#718096] mb-2">
            <span className="text-xs font-semibold">Potential Retail Value</span>
            <div className="p-1.5 bg-[#F2F9FF] text-[#55B5F0] rounded-lg border border-[#D9EDFC]">
              <FileText className="w-4 h-4" />
            </div>
          </div>
          <div className="font-mono-numbers text-2xl font-extrabold text-[#18324A]">
            {formatCurrency(totalRetailValuation, settings.currency)}
          </div>
          <div className="text-[11px] text-[#718096] mt-1">Revenue at menu price</div>
        </div>

        <div className="bg-white border border-[#D9EDFC] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-[#718096] mb-2">
            <span className="text-xs font-semibold">Low-Stock Warnings</span>
            <div className="p-1.5 bg-amber-50 text-amber-600 rounded-lg">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div
            className={`font-mono-numbers text-2xl font-extrabold ${
              lowStockCount > 0 ? 'text-[#E85D5D]' : 'text-[#18324A]'
            }`}
          >
            {lowStockCount} <span className="text-xs text-[#718096] font-normal">items</span>
          </div>
          <div className="text-[11px] text-[#718096] mt-1">Need immediate restock</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 bg-white border border-[#D9EDFC] p-1.5 rounded-2xl shadow-xs overflow-x-auto scrollbar-none">
        <button
          onClick={() => {
            posAudio.playClick();
            setActiveTab('stock');
          }}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'stock'
              ? 'bg-[#55B5F0] text-white shadow-2xs'
              : 'text-[#718096] hover:text-[#18324A] hover:bg-[#F2F9FF]'
          }`}
        >
          <Boxes className="w-4 h-4" />
          <span>Stock Overview ({trackedProducts.length})</span>
        </button>

        <button
          onClick={() => {
            posAudio.playClick();
            setActiveTab('purchases');
          }}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'purchases'
              ? 'bg-[#55B5F0] text-white shadow-2xs'
              : 'text-[#718096] hover:text-[#18324A] hover:bg-[#F2F9FF]'
          }`}
        >
          <Truck className="w-4 h-4" />
          <span>Purchase History ({purchases.length})</span>
        </button>

        <button
          onClick={() => {
            posAudio.playClick();
            setActiveTab('suppliers');
          }}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'suppliers'
              ? 'bg-[#55B5F0] text-white shadow-2xs'
              : 'text-[#718096] hover:text-[#18324A] hover:bg-[#F2F9FF]'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Suppliers ({suppliers.length})</span>
        </button>

        <button
          onClick={() => {
            posAudio.playClick();
            setActiveTab('logs');
          }}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'logs'
              ? 'bg-[#55B5F0] text-white shadow-2xs'
              : 'text-[#718096] hover:text-[#18324A] hover:bg-[#F2F9FF]'
          }`}
        >
          <History className="w-4 h-4" />
          <span>Adjustment Logs ({stockAdjustments.length})</span>
        </button>
      </div>

      {/* TAB 1: STOCK OVERVIEW */}
      {activeTab === 'stock' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white border border-[#D9EDFC] rounded-2xl p-3.5 shadow-xs">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#718096]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tracked food item..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#D9EDFC] bg-[#F2F9FF] text-xs text-[#18324A] focus:outline-none focus:border-[#78C7F7]"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-bold text-[#18324A] cursor-pointer bg-[#F2F9FF] px-3.5 py-2 rounded-xl border border-[#D9EDFC]">
              <input
                type="checkbox"
                checked={filterLowStockOnly}
                onChange={(e) => setFilterLowStockOnly(e.target.checked)}
                className="w-4 h-4 rounded text-[#55B5F0]"
              />
              <span>Show Low-Stock Alerts Only ({lowStockCount})</span>
            </label>
          </div>

          {/* Table */}
          <div className="bg-white border border-[#D9EDFC] rounded-2xl shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F2F9FF] border-b border-[#D9EDFC] text-[#718096] font-bold">
                    <th className="p-3.5 pl-5">Product Name</th>
                    <th className="p-3.5">Category</th>
                    <th className="p-3.5 text-center">In Stock</th>
                    <th className="p-3.5 text-center">Alert Limit</th>
                    <th className="p-3.5 text-right">Unit Cost</th>
                    <th className="p-3.5 text-right">Stock Valuation</th>
                    <th className="p-3.5 text-center">Status</th>
                    <th className="p-3.5 text-right pr-5">Quick Adjust</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D9EDFC]/60">
                  {trackedProducts.map((p) => {
                    const isLow = p.stockQty <= p.minStockAlert;
                    const cat = categories.find((c) => c.id === p.categoryId);
                    const val = (p.stockQty || 0) * (p.costPrice || 0);

                    return (
                      <tr key={p.id} className="hover:bg-[#F2F9FF]/40 transition-colors">
                        <td className="p-3.5 pl-5 font-bold text-[#18324A]">
                          {p.name}
                        </td>
                        <td className="p-3.5 text-[#718096]">{cat?.name || 'Food'}</td>
                        <td className="p-3.5 text-center font-mono-numbers font-extrabold text-sm text-[#18324A]">
                          {p.stockQty}
                        </td>
                        <td className="p-3.5 text-center font-mono-numbers text-[#718096]">
                          {p.minStockAlert}
                        </td>
                        <td className="p-3.5 text-right font-mono-numbers text-[#718096]">
                          {formatCurrency(p.costPrice, settings.currency)}
                        </td>
                        <td className="p-3.5 text-right font-mono-numbers font-bold text-[#18324A]">
                          {formatCurrency(val, settings.currency)}
                        </td>
                        <td className="p-3.5 text-center">
                          {isLow ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                              <AlertTriangle className="w-3 h-3 text-amber-500" />
                              Low Stock
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-[#22A06B] bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                              Sufficient
                            </span>
                          )}
                        </td>
                        <td className="p-3.5 text-right pr-5">
                          <button
                            onClick={() => {
                              posAudio.playClick();
                              setAdjustModalProduct(p);
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#78C7F7] bg-[#B9E3FF]/30 hover:bg-[#B9E3FF]/50 text-[#18324A] font-bold text-[11px] transition-colors cursor-pointer"
                          >
                            <span>+ / - Adjust</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PURCHASES HISTORY */}
      {activeTab === 'purchases' && (
        <div className="bg-white border border-[#D9EDFC] rounded-2xl shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 bg-white border-b border-[#D9EDFC] flex items-center justify-between">
            <h3 className="font-display font-bold text-base text-[#18324A]">
              Vendor & Supplier Invoices
            </h3>
            <span className="text-xs text-[#718096]">Total {purchases.length} Purchase Orders</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F2F9FF] border-b border-[#D9EDFC] text-[#718096] font-bold">
                  <th className="p-3.5 pl-5">PO / Invoice #</th>
                  <th className="p-3.5">Date</th>
                  <th className="p-3.5">Supplier</th>
                  <th className="p-3.5">Items Purchased</th>
                  <th className="p-3.5 text-right">Total Amount</th>
                  <th className="p-3.5 text-center pr-5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D9EDFC]/60">
                {purchases.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-[#718096]">
                      No purchase orders recorded yet. Click "Record Stock Purchase" above to add.
                    </td>
                  </tr>
                ) : (
                  purchases.map((po) => (
                    <tr key={po.id} className="hover:bg-[#F2F9FF]/40 transition-colors">
                      <td className="p-3.5 pl-5 font-mono-numbers font-bold text-[#55B5F0]">
                        #{po.invoiceNumber}
                      </td>
                      <td className="p-3.5 text-[#718096]">{formatDateTime(po.date)}</td>
                      <td className="p-3.5 font-bold text-[#18324A]">{po.supplierName}</td>
                      <td className="p-3.5 text-[#718096]">
                        {po.items.map((i) => `${i.productName} (x${i.quantity})`).join(', ')}
                      </td>
                      <td className="p-3.5 text-right font-mono-numbers font-extrabold text-[#18324A] text-sm">
                        {formatCurrency(po.totalAmount, settings.currency)}
                      </td>
                      <td className="p-3.5 text-center pr-5">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            po.paymentStatus === 'paid'
                              ? 'bg-emerald-50 text-[#22A06B] border border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {po.paymentStatus.toUpperCase()}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: SUPPLIERS */}
      {activeTab === 'suppliers' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center bg-white border border-[#D9EDFC] rounded-2xl p-4 shadow-xs">
            <div>
              <h3 className="font-display font-bold text-base text-[#18324A]">
                Supplier Directory
              </h3>
              <p className="text-xs text-[#718096]">
                Manage raw material flour, dairy, and chocolate vendors
              </p>
            </div>
            <button
              onClick={() => {
                posAudio.playClick();
                setIsSupplierModalOpen(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#55B5F0] hover:bg-[#3FA6E8] text-white font-bold text-xs shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Supplier</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {suppliers.map((sup) => (
              <div
                key={sup.id}
                className="bg-white border border-[#D9EDFC] rounded-2xl p-4 shadow-xs flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="font-bold text-sm text-[#18324A]">{sup.name}</h4>
                      {sup.companyName && (
                        <span className="text-xs text-[#55B5F0] font-semibold block">
                          {sup.companyName}
                        </span>
                      )}
                    </div>
                    <button
                      onClick={async () => {
                        if (confirm(`Delete supplier "${sup.name}"?`)) {
                          posAudio.playClick();
                          await onDeleteSupplier(sup.id);
                        }
                      }}
                      className="p-1 text-[#718096] hover:text-[#E85D5D]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="mt-3 space-y-1 text-xs text-[#718096]">
                    <div>Phone: <strong className="text-[#18324A]">{sup.phone}</strong></div>
                    {sup.email && <div>Email: {sup.email}</div>}
                    {sup.address && <div>Address: {sup.address}</div>}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-[#D9EDFC] flex items-center justify-between">
                  <span className="text-xs text-[#718096]">Outstanding Payable:</span>
                  <span
                    className={`font-mono-numbers font-extrabold text-sm ${
                      sup.outstandingBalance > 0 ? 'text-[#E85D5D]' : 'text-[#22A06B]'
                    }`}
                  >
                    {formatCurrency(sup.outstandingBalance, settings.currency)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: ADJUSTMENT LOGS */}
      {activeTab === 'logs' && (
        <div className="bg-white border border-[#D9EDFC] rounded-2xl shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 bg-white border-b border-[#D9EDFC]">
            <h3 className="font-display font-bold text-base text-[#18324A]">
              Real-Time Stock Audit Logs
            </h3>
            <p className="text-xs text-[#718096]">Every sale, manual adjustment, and wastage entry</p>
          </div>

          <div className="overflow-x-auto max-h-[500px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-[#F2F9FF] border-b border-[#D9EDFC] text-[#718096] font-bold">
                <tr>
                  <th className="p-3.5 pl-5">Date & Time</th>
                  <th className="p-3.5">Product</th>
                  <th className="p-3.5 text-center">Change</th>
                  <th className="p-3.5 text-center">Previous</th>
                  <th className="p-3.5 text-center">New Balance</th>
                  <th className="p-3.5">Reason / Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D9EDFC]/60">
                {stockAdjustments.map((log) => (
                  <tr key={log.id} className="hover:bg-[#F2F9FF]/40 transition-colors">
                    <td className="p-3.5 pl-5 text-[#718096]">{formatDateTime(log.date)}</td>
                    <td className="p-3.5 font-bold text-[#18324A]">{log.productName}</td>
                    <td className="p-3.5 text-center font-mono-numbers font-bold">
                      <span
                        className={
                          log.quantityChange > 0
                            ? 'text-[#22A06B]'
                            : 'text-[#E85D5D]'
                        }
                      >
                        {log.quantityChange > 0 ? `+${log.quantityChange}` : log.quantityChange}
                      </span>
                    </td>
                    <td className="p-3.5 text-center font-mono-numbers text-[#718096]">
                      {log.previousQty}
                    </td>
                    <td className="p-3.5 text-center font-mono-numbers font-bold text-[#18324A]">
                      {log.newQty}
                    </td>
                    <td className="p-3.5 text-[#718096]">{log.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Manual Stock Adjust Modal */}
      {adjustModalProduct && (
        <StockAdjustModal
          product={adjustModalProduct}
          onClose={() => setAdjustModalProduct(null)}
          onConfirm={async (qty, type, reason) => {
            posAudio.playClick();
            await onAdjustStock(adjustModalProduct.id, qty, type, reason);
            setAdjustModalProduct(null);
          }}
        />
      )}

      {/* Record Purchase Order Modal */}
      {isPurchaseModalOpen && (
        <PurchaseOrderModal
          products={products.filter((p) => p.trackStock)}
          suppliers={suppliers}
          settings={settings}
          onClose={() => setIsPurchaseModalOpen(false)}
          onSave={async (po) => {
            posAudio.playCheckoutSuccess();
            await onCreatePurchaseOrder(po);
            setIsPurchaseModalOpen(false);
          }}
        />
      )}

      {/* Add Supplier Modal */}
      {isSupplierModalOpen && (
        <AddSupplierModal
          onClose={() => setIsSupplierModalOpen(false)}
          onSave={async (sup) => {
            posAudio.playClick();
            await onSaveSupplier(sup);
            setIsSupplierModalOpen(false);
          }}
        />
      )}
    </div>
  );
};

// Sub-Component: Stock Adjust Modal
interface StockAdjustModalProps {
  product: Product;
  onClose: () => void;
  onConfirm: (
    qty: number,
    type: 'addition' | 'reduction' | 'wastage' | 'purchase',
    reason: string
  ) => Promise<void>;
}

const StockAdjustModal: React.FC<StockAdjustModalProps> = ({
  product,
  onClose,
  onConfirm
}) => {
  const [action, setAction] = useState<'add' | 'subtract' | 'wastage'>('add');
  const [amount, setAmount] = useState('10');
  const [reason, setReason] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = parseInt(amount, 10);
    if (isNaN(qty) || qty <= 0) return;

    if (action === 'add') {
      onConfirm(qty, 'addition', reason.trim() || 'Manual batch addition');
    } else if (action === 'wastage') {
      onConfirm(-qty, 'wastage', reason.trim() || 'Kitchen spoilage / wastage');
    } else {
      onConfirm(-qty, 'reduction', reason.trim() || 'Manual stock correction');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white border border-[#D9EDFC] rounded-2xl max-w-md w-full shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 bg-[#F2F9FF] border-b border-[#D9EDFC]">
          <div>
            <h3 className="font-display font-bold text-lg text-[#18324A]">Adjust Stock</h3>
            <p className="text-xs text-[#718096]">{product.name}</p>
          </div>
          <button onClick={onClose} className="p-1.5 text-[#718096] hover:text-[#18324A]">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="bg-[#F2F9FF] p-3 rounded-xl border border-[#D9EDFC] flex justify-between items-center text-xs">
            <span className="text-[#718096]">Current Balance:</span>
            <span className="font-mono-numbers font-extrabold text-base text-[#18324A]">
              {product.stockQty} units
            </span>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#18324A] mb-1.5">Action Type</label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setAction('add')}
                className={`py-2 rounded-xl text-xs font-bold border transition-colors ${
                  action === 'add'
                    ? 'bg-[#55B5F0] text-white border-[#55B5F0]'
                    : 'bg-white text-[#18324A] border-[#D9EDFC]'
                }`}
              >
                + Restock Add
              </button>
              <button
                type="button"
                onClick={() => setAction('subtract')}
                className={`py-2 rounded-xl text-xs font-bold border transition-colors ${
                  action === 'subtract'
                    ? 'bg-[#55B5F0] text-white border-[#55B5F0]'
                    : 'bg-white text-[#18324A] border-[#D9EDFC]'
                }`}
              >
                - Reduce
              </button>
              <button
                type="button"
                onClick={() => setAction('wastage')}
                className={`py-2 rounded-xl text-xs font-bold border transition-colors ${
                  action === 'wastage'
                    ? 'bg-[#E85D5D] text-white border-[#E85D5D]'
                    : 'bg-white text-[#E85D5D] border-red-200'
                }`}
              >
                Wastage
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#18324A] mb-1">Quantity Units</label>
            <input
              type="number"
              min="1"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] text-xs font-mono-numbers text-[#18324A]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#18324A] mb-1">Reason / Notes</label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Prepared 20 fresh batter cups"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] text-xs text-[#18324A]"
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
              className="px-5 py-2 bg-[#55B5F0] hover:bg-[#3FA6E8] text-white rounded-xl text-xs font-bold shadow-xs"
            >
              Confirm Adjustment
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// Sub-Component: Purchase Order Modal
interface PurchaseOrderModalProps {
  products: Product[];
  suppliers: Supplier[];
  settings: BusinessSettings;
  onClose: () => void;
  onSave: (po: PurchaseOrder) => Promise<void>;
}

const PurchaseOrderModal: React.FC<PurchaseOrderModalProps> = ({
  products,
  suppliers,
  settings,
  onClose,
  onSave
}) => {
  const [invoiceNumber, setInvoiceNumber] = useState(`PO-${Date.now().toString().slice(-5)}`);
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id || '');
  const [selectedProductId, setSelectedProductId] = useState(products[0]?.id || '');
  const [qty, setQty] = useState('20');
  const [unitCost, setUnitCost] = useState(products[0]?.costPrice?.toString() || '50');
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'pending'>('paid');
  const [notes, setNotes] = useState('');

  const selectedProduct = products.find((p) => p.id === selectedProductId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numQty = parseInt(qty, 10);
    const numCost = parseFloat(unitCost);
    if (isNaN(numQty) || isNaN(numCost) || numQty <= 0) return;

    const supplier = suppliers.find((s) => s.id === supplierId);
    const totalAmount = numQty * numCost;

    const po: PurchaseOrder = {
      id: `po-${Date.now()}`,
      invoiceNumber: invoiceNumber.trim(),
      date: new Date().toISOString(),
      supplierId: supplier?.id || 'direct',
      supplierName: supplier?.name || 'Local Market',
      items: [
        {
          productId: selectedProductId,
          productName: selectedProduct?.name || 'Raw Ingredient',
          quantity: numQty,
          unitCost: numCost,
          total: totalAmount
        }
      ],
      totalAmount,
      paymentStatus,
      notes: notes.trim() || undefined
    };

    onSave(po);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white border border-[#D9EDFC] rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-6 py-4 bg-[#F2F9FF] border-b border-[#D9EDFC]">
          <div>
            <h3 className="font-display font-bold text-lg text-[#18324A]">
              Record Stock Purchase
            </h3>
            <p className="text-xs text-[#718096]">Adds stock count and tracks supplier expenses</p>
          </div>
          <button onClick={onClose} className="p-1.5 text-[#718096] hover:text-[#18324A]">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#18324A] mb-1">PO / Invoice #</label>
              <input
                type="text"
                required
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#D9EDFC] text-xs font-mono-numbers"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#18324A] mb-1">Supplier</label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#D9EDFC] text-xs"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#18324A] mb-1">
              Food Item to Restock
            </label>
            <select
              value={selectedProductId}
              onChange={(e) => {
                setSelectedProductId(e.target.value);
                const p = products.find((prod) => prod.id === e.target.value);
                if (p) setUnitCost(p.costPrice.toString());
              }}
              className="w-full px-3 py-2 rounded-xl border border-[#D9EDFC] text-xs"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (Current: {p.stockQty})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#18324A] mb-1">
                Quantity Added
              </label>
              <input
                type="number"
                min="1"
                required
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#D9EDFC] text-xs font-mono-numbers"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#18324A] mb-1">
                Unit Purchase Cost ({settings.currency})
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#D9EDFC] text-xs font-mono-numbers"
              />
            </div>
          </div>

          <div className="bg-[#F2F9FF] p-3 rounded-xl border border-[#D9EDFC] flex justify-between items-center text-xs">
            <span className="font-bold text-[#18324A]">Total Purchase Value:</span>
            <span className="font-mono-numbers font-extrabold text-base text-[#55B5F0]">
              {formatCurrency(
                (parseInt(qty, 10) || 0) * (parseFloat(unitCost) || 0),
                settings.currency
              )}
            </span>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#18324A] mb-1">Payment Status</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPaymentStatus('paid')}
                className={`py-2 rounded-xl text-xs font-bold border transition-colors ${
                  paymentStatus === 'paid'
                    ? 'bg-[#22A06B] text-white border-[#22A06B]'
                    : 'bg-white text-[#18324A] border-[#D9EDFC]'
                }`}
              >
                Paid in Full
              </button>
              <button
                type="button"
                onClick={() => setPaymentStatus('pending')}
                className={`py-2 rounded-xl text-xs font-bold border transition-colors ${
                  paymentStatus === 'pending'
                    ? 'bg-amber-500 text-white border-amber-500'
                    : 'bg-white text-[#18324A] border-[#D9EDFC]'
                }`}
              >
                Pending (Pay Later)
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-[#D9EDFC] flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-[#D9EDFC] rounded-xl text-xs font-bold text-[#718096]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-6 py-2 bg-[#55B5F0] hover:bg-[#3FA6E8] text-white rounded-xl text-xs font-bold shadow-xs"
            >
              Save & Update Stock
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// Sub-Component: Add Supplier Modal
interface AddSupplierModalProps {
  onClose: () => void;
  onSave: (supplier: Supplier) => Promise<void>;
}

const AddSupplierModal: React.FC<AddSupplierModalProps> = ({ onClose, onSave }) => {
  const [name, setName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;

    onSave({
      id: `sup-${Date.now()}`,
      name: name.trim(),
      companyName: companyName.trim() || undefined,
      phone: phone.trim(),
      email: email.trim() || undefined,
      address: address.trim() || undefined,
      outstandingBalance: 0
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white border border-[#D9EDFC] rounded-2xl max-w-md w-full shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 bg-[#F2F9FF] border-b border-[#D9EDFC]">
          <div>
            <h3 className="font-display font-bold text-lg text-[#18324A]">Add Supplier</h3>
            <p className="text-xs text-[#718096]">Vendor contact & payment ledger</p>
          </div>
          <button onClick={onClose} className="p-1.5 text-[#718096] hover:text-[#18324A]">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-3">
          <div>
            <label className="block text-xs font-bold text-[#18324A] mb-1">Contact Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Ramesh Patel"
              className="w-full px-3 py-2 rounded-xl border border-[#D9EDFC] text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#18324A] mb-1">Company / Firm Name</label>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="e.g. Amrit Dairy Farms"
              className="w-full px-3 py-2 rounded-xl border border-[#D9EDFC] text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#18324A] mb-1">Phone Number *</label>
            <input
              type="text"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98200..."
              className="w-full px-3 py-2 rounded-xl border border-[#D9EDFC] text-xs font-mono-numbers"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#18324A] mb-1">Address / City</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="e.g. Andheri West, Mumbai"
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
              Save Supplier
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
