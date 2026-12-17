/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useMemo } from 'react';
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  Upload,
  Download,
  FileSpreadsheet,
  Check,
  X,
  Layers,
  Sparkles,
  AlertCircle
} from 'lucide-react';
import { Product, Category, ProductVariant, ProductAddon, BusinessSettings, Combo } from '../../types';
import { formatCurrency } from '../../utils/receiptGenerator';
import { exportProductsCSV, parseProductsCSV } from '../../utils/csvExport';
import { posAudio } from '../../utils/audio';
import { DeleteSalePinModal } from '../dashboard/DeleteSalePinModal';
import { ComboManagement } from './ComboManagement';

interface MenuManagementProps {
  products: Product[];
  categories: Category[];
  combos: Combo[];
  settings: BusinessSettings;
  onSaveProduct: (product: Product) => Promise<void>;
  onDeleteProduct: (id: string) => Promise<void>;
  onDeleteProducts: (ids: string[]) => Promise<void>;
  onSaveCategory: (cat: Category) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
  onBulkImportProducts: (imported: Product[]) => Promise<void>;
  onSaveCombo: (combo: Combo) => Promise<void>;
  onDeleteCombo: (id: string) => Promise<void>;
}

export const MenuManagement: React.FC<MenuManagementProps> = ({
  products,
  categories,
  combos,
  settings,
  onSaveProduct,
  onDeleteProduct,
  onDeleteProducts,
  onSaveCategory,
  onDeleteCategory,
  onBulkImportProducts,
  onSaveCombo,
  onDeleteCombo
}) => {
  const [activeSection, setActiveSection] = useState<'items' | 'combos'>('items');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedSubCategory, setSelectedSubCategory] = useState<string>('all');
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isAddProductModalOpen, setIsAddProductModalOpen] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [csvStatusMessage, setCsvStatusMessage] = useState<string | null>(null);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<
    | { mode: 'single'; product: Product }
    | { mode: 'multiple'; ids: string[] }
    | null
  >(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const mainCategories = categories.filter((c) => !c.parentId);
  const activeSubCategories =
    selectedCategory === 'all'
      ? []
      : categories.filter((c) => c.parentId === selectedCategory);
  const selectedMainCat = mainCategories.find((c) => c.id === selectedCategory);

  const getCategoryPath = (catId: string): { main?: Category; sub?: Category } => {
    const found = categories.find((c) => c.id === catId);
    if (!found) return {};
    if (found.parentId) {
      const parent = categories.find((c) => c.id === found.parentId);
      return { main: parent, sub: found };
    }
    return { main: found };
  };

  // Filtered products
  const filteredProducts = products.filter((p) => {
    let matchesCat = true;
    if (selectedCategory !== 'all') {
      if (activeSubCategories.length > 0) {
        if (selectedSubCategory !== 'all') {
          matchesCat = p.categoryId === selectedSubCategory;
        } else {
          const allowed = new Set<string>([
            selectedCategory,
            ...activeSubCategories.map((s) => s.id)
          ]);
          matchesCat = allowed.has(p.categoryId);
        }
      } else {
        matchesCat = p.categoryId === selectedCategory;
      }
    }
    const matchesSearch =
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.description?.toLowerCase().includes(search.toLowerCase());
    return matchesCat && matchesSearch;
  });

  // Multi-select state derived safely against existing products
  const existingProductIdSet = useMemo(() => new Set(products.map((p) => p.id)), [products]);
  const validSelectedIds = useMemo(
    () => selectedProductIds.filter((id) => existingProductIdSet.has(id)),
    [selectedProductIds, existingProductIdSet]
  );
  const selectedIdSet = useMemo(() => new Set(validSelectedIds), [validSelectedIds]);

  const allFilteredSelected =
    filteredProducts.length > 0 &&
    filteredProducts.every((p) => selectedIdSet.has(p.id));

  const toggleSelectProduct = (id: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllFiltered = () => {
    const visibleIds = filteredProducts.map((p) => p.id);
    if (allFilteredSelected) {
      const removeSet = new Set(visibleIds);
      setSelectedProductIds((prev) => prev.filter((id) => !removeSet.has(id)));
    } else {
      setSelectedProductIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  // Handle CSV Import
  const handleCSVUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      const text = evt.target?.result as string;
      const { valid, errors } = parseProductsCSV(text, categories);

      if (valid.length > 0) {
        await onBulkImportProducts(valid);
        posAudio.playCheckoutSuccess();
        setCsvStatusMessage(
          `Successfully imported ${valid.length} food items!${
            errors.length > 0 ? ` (${errors.length} warnings/skipped)` : ''
          }`
        );
      } else {
        setCsvStatusMessage(`Import failed: ${errors.join(', ')}`);
      }

      if (fileInputRef.current) fileInputRef.current.value = '';
      setTimeout(() => setCsvStatusMessage(null), 6000);
    };
    reader.readAsText(file);
  };

  return (
    <div className="max-w-[1700px] mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-[#D9EDFC] rounded-2xl p-5 shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="font-display font-extrabold text-2xl text-[#18324A]">
              Menu & Product Management
            </h1>
            <span className="text-xs bg-[#B9E3FF]/40 text-[#18324A] font-bold px-2 py-0.5 rounded-full border border-[#78C7F7]/60">
              {products.length} Items Total
            </span>
          </div>
          <p className="text-xs text-[#718096]">
            Configure food items, pricing, add-ons, and customisable combo meal offers.
          </p>
        </div>

        {/* Section Switcher & Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center bg-[#F2F9FF] p-1 rounded-xl border border-[#D9EDFC]">
            <button
              type="button"
              onClick={() => {
                posAudio.playClick();
                setActiveSection('items');
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                activeSection === 'items'
                  ? 'bg-[#55B5F0] text-white'
                  : 'text-[#18324A] hover:bg-white'
              }`}
            >
              Food Items ({products.length})
            </button>
            <button
              type="button"
              onClick={() => {
                posAudio.playClick();
                setActiveSection('combos');
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                activeSection === 'combos'
                  ? 'bg-[#55B5F0] text-white'
                  : 'text-[#18324A] hover:bg-white'
              }`}
            >
              Combo Meals ({combos.length})
            </button>
          </div>

          {activeSection === 'items' && (
            <>
              {/* CSV Import Hidden Input */}
              <input
                type="file"
                ref={fileInputRef}
                accept=".csv"
                onChange={handleCSVUpload}
                className="hidden"
              />

              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white hover:bg-[#F2F9FF] text-[#18324A] font-bold text-xs transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4 text-[#55B5F0]" />
                <span>Import CSV</span>
              </button>

              <button
                onClick={() => exportProductsCSV(products, categories)}
                className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white hover:bg-[#F2F9FF] text-[#18324A] font-bold text-xs transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4 text-[#55B5F0]" />
                <span>Export CSV</span>
              </button>

              <button
                onClick={() => {
                  posAudio.playClick();
                  setIsCategoryModalOpen(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#78C7F7] bg-[#B9E3FF]/30 hover:bg-[#B9E3FF]/50 text-[#18324A] font-bold text-xs transition-colors cursor-pointer"
              >
                <Layers className="w-4 h-4 text-[#55B5F0]" />
                <span>Categories ({categories.length})</span>
              </button>

              <button
                onClick={() => {
                  posAudio.playClick();
                  setEditingProduct(null);
                  setIsAddProductModalOpen(true);
                }}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#55B5F0] hover:bg-[#3FA6E8] text-white font-bold text-xs shadow-xs transition-all cursor-pointer active:scale-[0.98]"
              >
                <Plus className="w-4 h-4" />
                <span>Add New Food Item</span>
              </button>
            </>
          )}
        </div>
      </div>

      {activeSection === 'combos' ? (
        <ComboManagement
          combos={combos}
          products={products}
          categories={categories}
          settings={settings}
          onSaveCombo={onSaveCombo}
          onDeleteCombo={onDeleteCombo}
        />
      ) : (
        <>
      {/* CSV Status Alert Banner */}
      {csvStatusMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-[#22A06B] rounded-xl text-xs font-semibold flex items-center justify-between">
          <span>{csvStatusMessage}</span>
          <button onClick={() => setCsvStatusMessage(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="bg-white border border-[#D9EDFC] rounded-2xl p-3.5 shadow-xs space-y-2.5">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#718096]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search food by name..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#D9EDFC] bg-[#F2F9FF] text-xs text-[#18324A] focus:outline-none focus:border-[#78C7F7]"
            />
          </div>

          {/* Main Category Pills Slider */}
          <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0 scrollbar-none">
            <button
              onClick={() => {
                setSelectedCategory('all');
                setSelectedSubCategory('all');
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                selectedCategory === 'all'
                  ? 'bg-[#55B5F0] text-white shadow-2xs'
                  : 'bg-[#F2F9FF] text-[#18324A] hover:bg-neutral-100 border border-[#D9EDFC]'
              }`}
            >
              All Categories ({products.length})
            </button>
            {mainCategories.map((c) => {
              const subIds = new Set(
                categories.filter((s) => s.parentId === c.id).map((s) => s.id)
              );
              const count = products.filter(
                (p) => p.categoryId === c.id || subIds.has(p.categoryId)
              ).length;
              return (
                <button
                  key={c.id}
                  onClick={() => {
                    posAudio.playClick();
                    setSelectedCategory(c.id);
                    setSelectedSubCategory('all');
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    selectedCategory === c.id
                      ? 'bg-[#55B5F0] text-white shadow-2xs'
                      : 'bg-[#F2F9FF] text-[#18324A] hover:bg-neutral-100 border border-[#D9EDFC]'
                  }`}
                >
                  <span>{c.icon || '🍽️'} </span>
                  {c.name}{' '}
                  <span
                    className={`text-[10px] ${
                      selectedCategory === c.id ? 'text-white/80' : 'text-[#718096]'
                    }`}
                  >
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sub-Categories Row when active */}
        {activeSubCategories.length > 0 && selectedMainCat && (
          <div className="pt-2.5 border-t border-[#D9EDFC] flex items-center gap-1.5 overflow-x-auto scrollbar-none">
            <span className="text-[11px] font-bold text-[#718096] pr-1 whitespace-nowrap">
              {selectedMainCat.name} Varieties:
            </span>
            <button
              onClick={() => {
                posAudio.playClick();
                setSelectedSubCategory('all');
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                selectedSubCategory === 'all'
                  ? 'bg-[#B9E3FF]/50 text-[#18324A] border border-[#78C7F7]'
                  : 'bg-[#F2F9FF] text-[#718096] border border-[#D9EDFC] hover:text-[#18324A]'
              }`}
            >
              All {selectedMainCat.name}
            </button>
            {activeSubCategories.map((sub) => {
              const subCount = products.filter((p) => p.categoryId === sub.id).length;
              return (
                <button
                  key={sub.id}
                  onClick={() => {
                    posAudio.playClick();
                    setSelectedSubCategory(sub.id);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    selectedSubCategory === sub.id
                      ? 'bg-[#55B5F0] text-white shadow-2xs'
                      : 'bg-[#F2F9FF] text-[#18324A] border border-[#D9EDFC] hover:border-[#78C7F7]'
                  }`}
                >
                  <span>{sub.icon || '🍽️'} </span>
                  {sub.name}{' '}
                  <span
                    className={`text-[10px] ${
                      selectedSubCategory === sub.id ? 'text-white/80' : 'text-[#718096]'
                    }`}
                  >
                    ({subCount})
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Products Table */}
      <div className="bg-white border border-[#D9EDFC] rounded-2xl shadow-xs overflow-hidden">
        {/* Multi-Select Bulk Action Bar */}
        {validSelectedIds.length > 0 && (
          <div className="px-4 sm:px-5 py-3 bg-red-50/80 border-b border-red-200 flex flex-wrap items-center justify-between gap-2.5">
            <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-white border border-red-200 font-bold text-xs text-[#18324A]">
              {validSelectedIds.length} {validSelectedIds.length === 1 ? 'food item' : 'food items'} selected
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  posAudio.playClick();
                  setSelectedProductIds([]);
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

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F2F9FF] border-b border-[#D9EDFC] text-[#718096] font-bold">
                <th className="p-3.5 pl-4 w-10">
                  <input
                    type="checkbox"
                    aria-label="Select all food items"
                    checked={allFilteredSelected}
                    disabled={filteredProducts.length === 0}
                    onChange={toggleSelectAllFiltered}
                    className="w-4 h-4 rounded accent-[#55B5F0] cursor-pointer disabled:opacity-40"
                  />
                </th>
                <th className="p-3.5 pl-2">Food Item</th>
                <th className="p-3.5">Category</th>
                <th className="p-3.5 text-right">Selling Price</th>
                <th className="p-3.5 text-right">Cost Price</th>
                <th className="p-3.5 text-center">Stock Track</th>
                <th className="p-3.5 text-center">Stock Qty</th>
                <th className="p-3.5 text-center">Available</th>
                <th className="p-3.5 text-right pr-5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D9EDFC]/60">
              {filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-[#718096]">
                    No products found matching your search.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((p) => {
                  const cat = categories.find((c) => c.id === p.categoryId);
                  const { main, sub } = getCategoryPath(p.categoryId);
                  const isLow = p.trackStock && p.stockQty <= p.minStockAlert;
                  const isChecked = selectedIdSet.has(p.id);
                  return (
                    <tr
                      key={p.id}
                      className={`transition-colors ${
                        isChecked ? 'bg-red-50/40 hover:bg-red-50/60' : 'hover:bg-[#F2F9FF]/40'
                      }`}
                    >
                      <td className="p-3.5 pl-4 w-10">
                        <input
                          type="checkbox"
                          aria-label={`Select food item ${p.name}`}
                          checked={isChecked}
                          onChange={() => toggleSelectProduct(p.id)}
                          className="w-4 h-4 rounded accent-[#55B5F0] cursor-pointer"
                        />
                      </td>
                      <td className="p-3.5 pl-2">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl overflow-hidden bg-[#F2F9FF] border border-[#D9EDFC] shrink-0 flex items-center justify-center">
                            {p.image ? (
                              <img
                                src={p.image}
                                alt={p.name}
                                className="w-full h-full object-cover"
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  (e.target as HTMLElement).style.display = 'none';
                                }}
                              />
                            ) : (
                              <span className="text-lg">{cat?.icon || '🍽️'}</span>
                            )}
                          </div>
                          <div>
                            <span className="font-bold text-sm text-[#18324A] block">
                              {p.name}
                            </span>
                            {p.description && (
                              <span className="text-[11px] text-[#718096] line-clamp-1">
                                {p.description}
                              </span>
                            )}
                            {p.variants && p.variants.length > 0 && (
                              <span className="text-[10px] text-[#55B5F0] font-semibold block">
                                {p.variants.length} Variants
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="p-3.5 text-[#18324A] font-semibold">
                        {sub && main ? (
                          <div className="flex flex-col">
                            <span className="text-[10px] font-bold text-[#718096] uppercase">
                              {main.icon} {main.name}
                            </span>
                            <span className="text-xs font-bold text-[#18324A]">
                              {sub.icon} {sub.name}
                            </span>
                          </div>
                        ) : (
                          <span>
                            {cat?.icon ? `${cat.icon} ` : ''}
                            {cat?.name || p.categoryId}
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 text-right font-mono-numbers font-extrabold text-[#18324A] text-sm">
                        {formatCurrency(p.price, settings.currency)}
                      </td>
                      <td className="p-3.5 text-right font-mono-numbers text-[#718096]">
                        {formatCurrency(p.costPrice || 0, settings.currency)}
                      </td>
                      <td className="p-3.5 text-center">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            p.trackStock
                              ? 'bg-[#B9E3FF]/40 text-[#18324A] border border-[#78C7F7]/60'
                              : 'bg-neutral-100 text-[#718096]'
                          }`}
                        >
                          {p.trackStock ? 'Enabled' : 'Off'}
                        </span>
                      </td>
                      <td className="p-3.5 text-center font-mono-numbers font-bold">
                        {p.trackStock ? (
                          <span
                            className={
                              isLow
                                ? 'text-[#E85D5D] bg-red-50 px-2 py-0.5 rounded-md border border-red-200'
                                : 'text-[#18324A]'
                            }
                          >
                            {p.stockQty}
                          </span>
                        ) : (
                          <span className="text-[#718096]">—</span>
                        )}
                      </td>
                      <td className="p-3.5 text-center">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            p.isAvailable !== false
                              ? 'bg-emerald-50 text-[#22A06B] border border-emerald-200'
                              : 'bg-red-50 text-[#E85D5D] border border-red-200'
                          }`}
                        >
                          {p.isAvailable !== false ? 'In Stock' : 'Out of Stock'}
                        </span>
                      </td>
                      <td className="p-3.5 text-right pr-5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => {
                              posAudio.playClick();
                              setEditingProduct(p);
                              setIsAddProductModalOpen(true);
                            }}
                            className="p-1.5 text-[#718096] hover:text-[#55B5F0] hover:bg-[#F2F9FF] rounded-lg transition-colors cursor-pointer"
                            title="Edit Product"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              posAudio.playClick();
                              setDeleteTarget({ mode: 'single', product: p });
                            }}
                            className="p-1.5 text-[#718096] hover:text-[#E85D5D] hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                            title="Delete Product (6-Digit PIN)"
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

      {/* Add / Edit Product Modal */}
      {isAddProductModalOpen && (
        <ProductFormModal
          product={editingProduct}
          categories={categories}
          settings={settings}
          onClose={() => {
            setIsAddProductModalOpen(false);
            setEditingProduct(null);
          }}
          onSave={async (prod) => {
            await onSaveProduct(prod);
            setIsAddProductModalOpen(false);
            setEditingProduct(null);
          }}
        />
      )}

      {/* Categories Manager Modal */}
      {isCategoryModalOpen && (
        <CategoryManagerModal
          categories={categories}
          onClose={() => setIsCategoryModalOpen(false)}
          onSaveCategory={onSaveCategory}
          onDeleteCategory={onDeleteCategory}
        />
      )}

      {/* 6-Digit PIN Protected Delete Product(s) Modal */}
      <DeleteSalePinModal
        isOpen={Boolean(deleteTarget)}
        mode={deleteTarget?.mode === 'multiple' ? 'multiple' : 'single'}
        selectedCount={deleteTarget?.mode === 'multiple' ? deleteTarget.ids.length : undefined}
        entitySingular="Food Item"
        entityPlural="Food Items"
        targetLabel={
          deleteTarget?.mode === 'multiple'
            ? `${deleteTarget.ids.length} Selected Food Item${deleteTarget.ids.length === 1 ? '' : 's'}`
            : deleteTarget?.mode === 'single'
              ? `${deleteTarget.product.name} (${formatCurrency(deleteTarget.product.price, settings.currency)})`
              : ''
        }
        targetSubtext={
          deleteTarget?.mode === 'multiple'
            ? 'Permanently removes the selected menu items from this device and synced cloud devices.'
            : deleteTarget?.mode === 'single'
              ? 'This menu item will be removed from POS billing across all synced devices.'
              : undefined
        }
        expectedPin={settings.salesDeletePin || '123456'}
        onClose={() => setDeleteTarget(null)}
        onVerifiedConfirm={async () => {
          if (!deleteTarget) return;
          if (deleteTarget.mode === 'multiple') {
            await onDeleteProducts(deleteTarget.ids);
            setSelectedProductIds([]);
          } else {
            await onDeleteProduct(deleteTarget.product.id);
            setSelectedProductIds((prev) => prev.filter((id) => id !== deleteTarget.product.id));
          }
        }}
      />
        </>
      )}
    </div>
  );
};

// Sub-Component: Product Form Modal
interface ProductFormModalProps {
  product: Product | null;
  categories: Category[];
  settings: BusinessSettings;
  onClose: () => void;
  onSave: (product: Product) => Promise<void>;
}

const ProductFormModal: React.FC<ProductFormModalProps> = ({
  product,
  categories,
  settings,
  onClose,
  onSave
}) => {
  const [name, setName] = useState(product?.name || '');
  const defaultCategoryId =
    product?.categoryId ||
    categories.find((c) => !categories.some((child) => child.parentId === c.id))?.id ||
    categories[0]?.id ||
    'cat-classic-waffles';
  const [categoryId, setCategoryId] = useState(defaultCategoryId);
  const [price, setPrice] = useState(product?.price?.toString() || '');
  const [costPrice, setCostPrice] = useState(product?.costPrice?.toString() || '');
  const [trackStock, setTrackStock] = useState(product?.trackStock ?? true);
  const [stockQty, setStockQty] = useState(product?.stockQty?.toString() || '50');
  const [minStockAlert, setMinStockAlert] = useState(product?.minStockAlert?.toString() || '10');
  const [image, setImage] = useState(product?.image || '');
  const [description, setDescription] = useState(product?.description || '');
  const [isAvailable, setIsAvailable] = useState(product?.isAvailable ?? true);

  // Variants state
  const [variants, setVariants] = useState<ProductVariant[]>(product?.variants || []);
  const [newVarName, setNewVarName] = useState('');
  const [newVarDelta, setNewVarDelta] = useState('');

  // Addons state
  const [addons, setAddons] = useState<ProductAddon[]>(product?.addons || []);
  const [newAddonName, setNewAddonName] = useState('');
  const [newAddonPrice, setNewAddonPrice] = useState('');

  const handleAddVariant = () => {
    if (!newVarName.trim()) return;
    setVariants((prev) => [
      ...prev,
      {
        id: `v-${Date.now()}`,
        name: newVarName.trim(),
        priceDelta: parseFloat(newVarDelta) || 0
      }
    ]);
    setNewVarName('');
    setNewVarDelta('');
  };

  const handleAddAddon = () => {
    if (!newAddonName.trim()) return;
    setAddons((prev) => [
      ...prev,
      {
        id: `a-${Date.now()}`,
        name: newAddonName.trim(),
        price: parseFloat(newAddonPrice) || 0
      }
    ]);
    setNewAddonName('');
    setNewAddonPrice('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numPrice = parseFloat(price);
    if (!name.trim() || isNaN(numPrice)) return;

    const payload: Product = {
      id: product?.id || `prod-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      name: name.trim(),
      categoryId,
      price: numPrice,
      costPrice: parseFloat(costPrice) || Math.round(numPrice * 0.4),
      gstRate: 0,
      trackStock,
      stockQty: parseInt(stockQty, 10) || 0,
      minStockAlert: parseInt(minStockAlert, 10) || 10,
      image: image.trim() || undefined,
      description: description.trim() || undefined,
      isAvailable,
      variants: variants.length > 0 ? variants : undefined,
      addons: addons.length > 0 ? addons : undefined
    };

    posAudio.playClick();
    await onSave(payload);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white border border-[#D9EDFC] rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#F2F9FF] border-b border-[#D9EDFC]">
          <div>
            <h3 className="font-display font-bold text-lg text-[#18324A]">
              {product ? 'Edit Food Product' : 'Add New Food Product'}
            </h3>
            <p className="text-xs text-[#718096]">DULCIAN catalog details and pricing</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[#718096] hover:text-[#18324A] hover:bg-white rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#18324A] mb-1">
                Food Item Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Belgian Triple Chocolate Waffle"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white text-xs text-[#18324A] focus:outline-none focus:border-[#78C7F7]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#18324A] mb-1">
                Category / Sub-Category *
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white text-xs text-[#18324A] focus:outline-none focus:border-[#78C7F7]"
              >
                {categories
                  .filter((c) => !c.parentId)
                  .map((main) => {
                    const subs = categories.filter((s) => s.parentId === main.id);
                    if (subs.length === 0) {
                      return (
                        <option key={main.id} value={main.id}>
                          {main.icon || '🍽️'} {main.name}
                        </option>
                      );
                    }
                    return (
                      <optgroup key={main.id} label={`${main.icon || '🍽️'} ${main.name}`}>
                        {subs.map((sub) => (
                          <option key={sub.id} value={sub.id}>
                            {main.name} › {sub.icon || '🍽️'} {sub.name}
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#18324A] mb-1">
                Selling Price ({settings.currency}) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="180"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white text-xs font-mono-numbers text-[#18324A] focus:outline-none focus:border-[#78C7F7]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#18324A] mb-1">
                Purchase / Cost Price ({settings.currency})
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                placeholder="65"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white text-xs font-mono-numbers text-[#18324A] focus:outline-none focus:border-[#78C7F7]"
              />
            </div>
          </div>

          {/* Stock Tracking Toggle */}
          <div className="bg-[#F2F9FF] p-4 rounded-xl border border-[#D9EDFC] space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-bold text-xs text-[#18324A] block">Track Inventory Stock</span>
                <span className="text-[11px] text-[#718096]">
                  Automatically reduce stock count when item is billed.
                </span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={trackStock}
                  onChange={(e) => setTrackStock(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-neutral-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#55B5F0]"></div>
              </label>
            </div>

            {trackStock && (
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#D9EDFC]">
                <div>
                  <label className="block text-[11px] font-bold text-[#18324A] mb-1">
                    Current Stock Quantity
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={stockQty}
                    onChange={(e) => setStockQty(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-[#D9EDFC] bg-white text-xs font-mono-numbers text-[#18324A]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#18324A] mb-1">
                    Low Stock Alert Threshold
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={minStockAlert}
                    onChange={(e) => setMinStockAlert(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-[#D9EDFC] bg-white text-xs font-mono-numbers text-[#18324A]"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Description & Image */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#18324A] mb-1">
                Description / Ingredients
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Delicious golden waffle with rich chocolate..."
                className="w-full px-3.5 py-2 rounded-xl border border-[#D9EDFC] bg-white text-xs text-[#18324A] focus:outline-none focus:border-[#78C7F7]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#18324A] mb-1">
                Image URL (or select preset)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={image}
                  onChange={(e) => setImage(e.target.value)}
                  placeholder="/src/assets/images/dulcian_waffle_hero_1794322780671.jpg"
                  className="flex-1 px-3.5 py-2 rounded-xl border border-[#D9EDFC] bg-white text-xs text-[#18324A] focus:outline-none focus:border-[#78C7F7]"
                />
                <button
                  type="button"
                  onClick={() => setImage('/src/assets/images/dulcian_waffle_hero_1794322780671.jpg')}
                  className="px-2.5 py-1.5 rounded-xl border border-[#D9EDFC] bg-[#F2F9FF] text-[11px] font-bold hover:bg-[#B9E3FF]/30 cursor-pointer"
                >
                  Waffle Pic
                </button>
                <button
                  type="button"
                  onClick={() => setImage('/src/assets/images/dulcian_chocolate_bowl_1794322781318.jpg')}
                  className="px-2.5 py-1.5 rounded-xl border border-[#D9EDFC] bg-[#F2F9FF] text-[11px] font-bold hover:bg-[#B9E3FF]/30 cursor-pointer"
                >
                  Bowl Pic
                </button>
              </div>
            </div>
          </div>

          {/* Variants and Customizations */}
          <div className="border-t border-[#D9EDFC] pt-3 space-y-4">
            {/* Variants */}
            <div>
              <label className="block text-xs font-bold text-[#18324A] mb-1.5">
                Variants / Sizes (e.g. Single, Double Layer, 1 Kg)
              </label>
              <div className="flex gap-2 mb-2">
                <input
                  type="text"
                  value={newVarName}
                  onChange={(e) => setNewVarName(e.target.value)}
                  placeholder="Variant name (e.g. Double Waffle)"
                  className="flex-1 px-3 py-1.5 rounded-lg border border-[#D9EDFC] text-xs"
                />
                <input
                  type="number"
                  value={newVarDelta}
                  onChange={(e) => setNewVarDelta(e.target.value)}
                  placeholder="Price delta (+₹)"
                  className="w-28 px-3 py-1.5 rounded-lg border border-[#D9EDFC] text-xs font-mono-numbers"
                />
                <button
                  type="button"
                  onClick={handleAddVariant}
                  className="px-3 py-1.5 bg-[#55B5F0] hover:bg-[#3FA6E8] text-white text-xs font-bold rounded-lg cursor-pointer"
                >
                  Add
                </button>
              </div>

              {variants.length > 0 && (
                <div className="space-y-1">
                  {variants.map((v, i) => (
                    <div
                      key={v.id || i}
                      className="flex items-center justify-between p-2 bg-[#F2F9FF] rounded-lg text-xs"
                    >
                      <span className="font-semibold">{v.name}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-numbers text-[#55B5F0]">
                          +{formatCurrency(v.priceDelta, settings.currency)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setVariants((prev) => prev.filter((_, idx) => idx !== i))}
                          className="text-[#E85D5D]"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Addons */}
            <div>
              <label className="block text-xs font-bold text-[#18324A] mb-1.5">
                Toppings / Add-ons (e.g. Nutella Scoop, Cheese Slice)
              </label>
              <div className="flex gap-2 mb-2">
                <input
                  type="text"
                  value={newAddonName}
                  onChange={(e) => setNewAddonName(e.target.value)}
                  placeholder="Topping name (e.g. Vanilla Scoop)"
                  className="flex-1 px-3 py-1.5 rounded-lg border border-[#D9EDFC] text-xs"
                />
                <input
                  type="number"
                  value={newAddonPrice}
                  onChange={(e) => setNewAddonPrice(e.target.value)}
                  placeholder="Add-on price (₹)"
                  className="w-28 px-3 py-1.5 rounded-lg border border-[#D9EDFC] text-xs font-mono-numbers"
                />
                <button
                  type="button"
                  onClick={handleAddAddon}
                  className="px-3 py-1.5 bg-[#55B5F0] hover:bg-[#3FA6E8] text-white text-xs font-bold rounded-lg cursor-pointer"
                >
                  Add
                </button>
              </div>

              {addons.length > 0 && (
                <div className="space-y-1">
                  {addons.map((a, i) => (
                    <div
                      key={a.id || i}
                      className="flex items-center justify-between p-2 bg-[#F2F9FF] rounded-lg text-xs"
                    >
                      <span className="font-semibold">{a.name}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-numbers text-[#55B5F0]">
                          +{formatCurrency(a.price, settings.currency)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setAddons((prev) => prev.filter((_, idx) => idx !== i))}
                          className="text-[#E85D5D]"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Availability Toggle */}
          <div className="pt-2 flex items-center justify-between">
            <label className="flex items-center gap-2 text-xs font-bold text-[#18324A] cursor-pointer">
              <input
                type="checkbox"
                checked={isAvailable}
                onChange={(e) => setIsAvailable(e.target.checked)}
                className="w-4 h-4 rounded text-[#55B5F0]"
              />
              <span>Available for Billing in POS</span>
            </label>
          </div>

          {/* Footer Submit */}
          <div className="pt-4 border-t border-[#D9EDFC] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-[#D9EDFC] text-[#718096] hover:text-[#18324A] font-semibold text-xs cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-[#55B5F0] hover:bg-[#3FA6E8] text-white font-bold text-xs shadow-xs transition-all cursor-pointer active:scale-[0.98]"
            >
              Save Product
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// Sub-Component: Category Manager Modal
interface CategoryManagerModalProps {
  categories: Category[];
  onClose: () => void;
  onSaveCategory: (cat: Category) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
}

const CategoryManagerModal: React.FC<CategoryManagerModalProps> = ({
  categories,
  onClose,
  onSaveCategory,
  onDeleteCategory
}) => {
  const [newCatName, setNewCatName] = useState('');
  const [newCatIcon, setNewCatIcon] = useState('🧇');
  const [newParentId, setNewParentId] = useState<string>('');

  const mainCategories = categories.filter((c) => !c.parentId);

  const handleCreate = async () => {
    if (!newCatName.trim()) return;
    const cat: Category = {
      id: `cat-${Date.now()}`,
      name: newCatName.trim(),
      icon: newCatIcon.trim() || '🍽️',
      sortOrder: categories.length + 1,
      parentId: newParentId || undefined
    };
    posAudio.playClick();
    await onSaveCategory(cat);
    setNewCatName('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white border border-[#D9EDFC] rounded-2xl max-w-md w-full shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between px-6 py-4 bg-[#F2F9FF] border-b border-[#D9EDFC]">
          <div>
            <h3 className="font-display font-bold text-lg text-[#18324A]">
              Categories &amp; Sub-Categories
            </h3>
            <p className="text-xs text-[#718096]">
              Group varieties like Stick Waffles under Waffles
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[#718096] hover:text-[#18324A] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto flex-1">
          {/* Add Category / Sub-Category Form */}
          <div className="space-y-2 p-3 rounded-xl bg-[#F2F9FF] border border-[#D9EDFC]">
            <div className="flex gap-2">
              <input
                type="text"
                value={newCatIcon}
                onChange={(e) => setNewCatIcon(e.target.value)}
                placeholder="🧇"
                className="w-12 text-center px-2 py-2 border border-[#D9EDFC] bg-white rounded-xl text-sm"
                title="Category emoji / icon"
              />
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="New category or variety name..."
                className="flex-1 px-3 py-2 border border-[#D9EDFC] bg-white rounded-xl text-xs text-[#18324A] focus:outline-none focus:border-[#78C7F7]"
              />
            </div>
            <div className="flex gap-2">
              <select
                value={newParentId}
                onChange={(e) => setNewParentId(e.target.value)}
                className="flex-1 px-3 py-2 border border-[#D9EDFC] bg-white rounded-xl text-xs text-[#18324A] focus:outline-none focus:border-[#78C7F7]"
              >
                <option value="">Main Category (Top Level)</option>
                {mainCategories.map((mc) => (
                  <option key={mc.id} value={mc.id}>
                    Sub-category under: {mc.icon || '🍽️'} {mc.name}
                  </option>
                ))}
              </select>
              <button
                onClick={handleCreate}
                className="px-4 py-2 bg-[#55B5F0] hover:bg-[#3FA6E8] text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
              >
                Add
              </button>
            </div>
          </div>

          {/* Nested List of Main Categories & Sub-Categories */}
          <div className="space-y-2">
            {mainCategories.map((main) => {
              const subs = categories.filter((c) => c.parentId === main.id);
              return (
                <div
                  key={main.id}
                  className="rounded-xl border border-[#D9EDFC] bg-white overflow-hidden"
                >
                  <div className="px-3 py-2 bg-[#F2F9FF]/60 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-base">{main.icon || '🍽️'}</span>
                      <span className="font-bold text-[#18324A]">{main.name}</span>
                      {subs.length > 0 && (
                        <span className="text-[10px] font-semibold text-[#55B5F0]">
                          ({subs.length} sub)
                        </span>
                      )}
                    </div>
                    <button
                      onClick={async () => {
                        if (confirm(`Delete category "${main.name}"?`)) {
                          posAudio.playClick();
                          await onDeleteCategory(main.id);
                        }
                      }}
                      className="p-1 text-[#718096] hover:text-[#E85D5D] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {subs.length > 0 && (
                    <div className="divide-y divide-[#D9EDFC]/50 pl-6 pr-3 py-1 bg-white">
                      {subs.map((sub) => (
                        <div
                          key={sub.id}
                          className="py-1.5 flex items-center justify-between text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-[#78C7F7]">↳</span>
                            <span>{sub.icon || '🍽️'}</span>
                            <span className="font-semibold text-[#18324A]">{sub.name}</span>
                          </div>
                          <button
                            onClick={async () => {
                              if (confirm(`Delete sub-category "${sub.name}"?`)) {
                                posAudio.playClick();
                                await onDeleteCategory(sub.id);
                              }
                            }}
                            className="p-1 text-[#718096] hover:text-[#E85D5D] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="p-4 bg-[#F2F9FF] border-t border-[#D9EDFC] flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#55B5F0] text-white text-xs font-bold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
