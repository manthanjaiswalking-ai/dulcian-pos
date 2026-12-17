/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import { X, Check, Minus, Plus, AlertTriangle, Lock } from 'lucide-react';
import {
  CartItem,
  Category,
  Combo,
  ComboCartSelection,
  ComboGroup,
  ComboOptionItem,
  Product
} from '../../types';
import { formatCurrency } from '../../utils/receiptGenerator';
import {
  calculateComboUnitPrice,
  extractProductQuantitiesFromItems,
  getComboBasePrice
} from '../../utils/comboUtils';
import { posAudio } from '../../utils/audio';

interface ComboCustomizerModalProps {
  combo: Combo;
  products: Product[];
  categories: Category[];
  cart: CartItem[];
  currency: string;
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (item: CartItem) => void;
}

type GroupSelectionMap = Record<string, Record<string, number>>;

export const ComboCustomizerModal: React.FC<ComboCustomizerModalProps> = ({
  combo,
  products,
  categories,
  cart,
  currency,
  isOpen,
  onClose,
  onConfirm
}) => {
  const [selectedVariationId, setSelectedVariationId] = useState<string | undefined>(
    combo.variations && combo.variations.length > 0 ? combo.variations[0].id : undefined
  );
  const [quantity, setQuantity] = useState<number>(1);
  const [note, setNote] = useState<string>('');
  const [selectionsByGroup, setSelectionsByGroup] = useState<GroupSelectionMap>({});

  const productById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );
  const categoryById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  // Stock already committed in active POS cart
  const cartProductQty = useMemo(() => extractProductQuantitiesFromItems(cart), [cart]);

  const isOptionStockOk = (opt: ComboOptionItem, alreadyUsedByModal: number = 0): boolean => {
    if (!opt.isAvailable) return false;
    const prod = productById.get(opt.productId);
    if (!prod || prod.isAvailable === false) return false;
    if (!prod.trackStock) return true;
    const inCart = cartProductQty.get(prod.id) || 0;
    return (prod.stockQty || 0) - inCart - alreadyUsedByModal > 0;
  };

  // Pre-fill smart defaults when opening a combo
  useEffect(() => {
    if (!isOpen) return;
    setSelectedVariationId(
      combo.variations && combo.variations.length > 0 ? combo.variations[0].id : undefined
    );
    setQuantity(1);
    setNote('');

    const runningUsed = new Map<string, number>();
    const initial: GroupSelectionMap = {};

    for (const grp of combo.groups) {
      const grpMap: Record<string, number> = {};
      const needed = Math.max(0, grp.minSelect || 0);
      if (needed > 0) {
        // Prefer included (extraCharge === 0) items first, then remaining items
        const ordered = [...grp.items].sort((a, b) => (a.extraCharge || 0) - (b.extraCharge || 0));
        let picked = 0;
        for (const opt of ordered) {
          if (picked >= needed) break;
          const used = runningUsed.get(opt.productId) || 0;
          if (isOptionStockOk(opt, used)) {
            grpMap[opt.id] = 1;
            runningUsed.set(opt.productId, used + 1);
            picked += 1;
          }
        }
      }
      initial[grp.id] = grpMap;
    }

    setSelectionsByGroup(initial);
  }, [combo, isOpen]);

  // Compute total pending usage per product across current selections (multiplied by 1 unit)
  const unitProductUsage = useMemo(() => {
    const usage = new Map<string, number>();
    for (const grp of combo.groups) {
      const grpMap = selectionsByGroup[grp.id] || {};
      for (const opt of grp.items) {
        const count = grpMap[opt.id] || 0;
        if (count > 0) {
          usage.set(opt.productId, (usage.get(opt.productId) || 0) + count);
        }
      }
    }
    return usage;
  }, [combo.groups, selectionsByGroup]);

  const getGroupTotalSelected = (groupId: string): number => {
    const grpMap = selectionsByGroup[groupId] || {};
    return Object.values(grpMap).reduce((sum, n) => sum + n, 0);
  };

  const handleSelectOption = (grp: ComboGroup, opt: ComboOptionItem, delta?: number) => {
    const prod = productById.get(opt.productId);
    if (!opt.isAvailable || !prod || prod.isAvailable === false) return;

    const currentGroupMap = selectionsByGroup[grp.id] || {};
    const currentOptQty = currentGroupMap[opt.id] || 0;
    const totalGroupQty = getGroupTotalSelected(grp.id);

    // Check remaining stock when adding
    const inCart = cartProductQty.get(prod.id) || 0;
    const otherUsed = Math.max(0, (unitProductUsage.get(prod.id) || 0) - currentOptQty);
    const availableForOneCombo = prod.trackStock
      ? Math.max(0, (prod.stockQty || 0) - inCart - otherUsed)
      : Infinity;

    if (grp.maxSelect === 1) {
      // Single-select fast cashier mode
      if (!grp.allowSubstitution && currentOptQty === 0) {
        // Only allow swap if currently selected count < minSelect (e.g. a fixed default was out of stock)
        if (totalGroupQty >= grp.minSelect) return;
      }

      if (currentOptQty > 0) {
        if (grp.minSelect === 0 && grp.allowSubstitution) {
          posAudio.playClick();
          setSelectionsByGroup((prev) => ({
            ...prev,
            [grp.id]: {}
          }));
        }
        return;
      }

      if (availableForOneCombo < quantity) {
        posAudio.playAlert();
        return;
      }

      posAudio.playClick();
      setSelectionsByGroup((prev) => ({
        ...prev,
        [grp.id]: { [opt.id]: 1 }
      }));
      return;
    }

    // Multi-select mode (maxSelect > 1)
    if (!grp.allowSubstitution && totalGroupQty >= grp.minSelect && !delta) {
      return;
    }

    const change = delta ?? (currentOptQty > 0 ? -currentOptQty : 1);
    const nextQty = Math.max(0, currentOptQty + change);
    const nextGroupTotal = totalGroupQty - currentOptQty + nextQty;

    if (nextGroupTotal > grp.maxSelect) {
      posAudio.playAlert();
      return;
    }
    if (change > 0 && nextQty * quantity > availableForOneCombo) {
      posAudio.playAlert();
      return;
    }

    posAudio.playClick();
    setSelectionsByGroup((prev) => {
      const updatedGrp = { ...(prev[grp.id] || {}) };
      if (nextQty <= 0) {
        delete updatedGrp[opt.id];
      } else {
        updatedGrp[opt.id] = nextQty;
      }
      return {
        ...prev,
        [grp.id]: updatedGrp
      };
    });
  };

  // Build flat list of selected options + CartComboSelections
  const { chosenOptionInstances, cartSelections, validationIssues } = useMemo(() => {
    const flatOptions: ComboOptionItem[] = [];
    const builtSelections: ComboCartSelection[] = [];
    const issues: string[] = [];

    for (const grp of combo.groups) {
      const grpMap = selectionsByGroup[grp.id] || {};
      let grpCount = 0;

      for (const opt of grp.items) {
        const count = grpMap[opt.id] || 0;
        if (count <= 0) continue;
        grpCount += count;

        const prod = productById.get(opt.productId);
        const catName =
          (prod && categoryById.get(prod.categoryId)?.name) || 'Combo Item';

        for (let i = 0; i < count; i++) {
          flatOptions.push(opt);
        }

        builtSelections.push({
          groupId: grp.id,
          groupTitle: grp.title,
          productId: opt.productId,
          productName: prod?.name || opt.productName,
          categoryName: catName,
          extraCharge: opt.extraCharge || 0,
          costPrice: prod ? prod.costPrice || Math.round(prod.price * 0.4) : 0,
          quantity: count
        });
      }

      if (grpCount < grp.minSelect) {
        issues.push(`Pick at least ${grp.minSelect} in "${grp.title}"`);
      }
    }

    // Verify stock across total combo quantity
    for (const [productId, perComboQty] of unitProductUsage.entries()) {
      const prod = productById.get(productId);
      if (prod && prod.trackStock) {
        const inCart = cartProductQty.get(productId) || 0;
        const needed = perComboQty * quantity;
        const avail = Math.max(0, (prod.stockQty || 0) - inCart);
        if (needed > avail) {
          issues.push(`${prod.name} has only ${avail} left in stock`);
        }
      }
    }

    return {
      chosenOptionInstances: flatOptions,
      cartSelections: builtSelections,
      validationIssues: issues
    };
  }, [combo.groups, selectionsByGroup, productById, categoryById, unitProductUsage, cartProductQty, quantity]);

  const basePrice = getComboBasePrice(combo, selectedVariationId);
  const unitPrice = calculateComboUnitPrice(combo, selectedVariationId, chosenOptionInstances);
  const upgradesTotal = Math.max(0, unitPrice - basePrice);
  const finalTotal = unitPrice * quantity;
  const selectedVariation = combo.variations?.find((v) => v.id === selectedVariationId);

  if (!isOpen) return null;

  const handleConfirm = () => {
    if (validationIssues.length > 0) {
      posAudio.playAlert();
      return;
    }

    const totalCostPerCombo = cartSelections.reduce(
      (sum, sel) => sum + (sel.costPrice || 0) * (sel.quantity || 1),
      0
    );

    const newItem: CartItem = {
      cartItemId: `combo-${combo.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productId: combo.id,
      productName: combo.name,
      categoryName: 'Combo Meals',
      unitPrice,
      costPrice: totalCostPerCombo || Math.round(unitPrice * 0.4),
      quantity,
      gstRate: 0,
      itemDiscount: 0,
      note: note.trim() || undefined,
      isCombo: true,
      comboId: combo.id,
      comboBasePrice: basePrice,
      comboVariationId: selectedVariation?.id,
      comboVariationName: selectedVariation?.name,
      comboSelections: cartSelections
    };

    posAudio.playAddItem();
    onConfirm(newItem);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs">
      <div className="bg-white border border-[#D9EDFC] rounded-2xl max-w-3xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 bg-[#F2F9FF] border-b border-[#D9EDFC] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-white border border-[#D9EDFC] overflow-hidden shrink-0 flex items-center justify-center text-2xl">
              {combo.image ? (
                <img
                  src={combo.image}
                  alt={combo.name}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span>🎁</span>
              )}
            </div>
            <div className="min-w-0">
              <h3 className="font-display font-extrabold text-base sm:text-lg text-[#18324A] truncate">
                {combo.name}
              </h3>
              <p className="text-xs text-[#718096] truncate">
                {combo.description || 'Customise combo items below · Upgrades adjust final price automatically'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#718096] hover:text-[#18324A] hover:bg-white rounded-lg cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-5 overflow-y-auto flex-1">
          {/* Combo Variations (e.g. Regular / Jumbo) */}
          {combo.variations && combo.variations.length > 0 && (
            <div className="space-y-2">
              <span className="text-xs font-bold text-[#18324A] block">
                Select Combo Size / Plan
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {combo.variations.map((v) => {
                  const active = selectedVariationId === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        posAudio.playClick();
                        setSelectedVariationId(v.id);
                      }}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                        active
                          ? 'bg-[#EBF7FF] border-[#55B5F0] ring-1 ring-[#55B5F0] text-[#18324A]'
                          : 'bg-white border-[#D9EDFC] hover:bg-[#F8FCFF] text-[#18324A]'
                      }`}
                    >
                      <span className="font-bold text-xs truncate pr-2">{v.name}</span>
                      <span className="font-mono-numbers font-extrabold text-xs text-[#55B5F0] shrink-0">
                        {formatCurrency(v.price, currency)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Dynamic Selection Categories */}
          {combo.groups.map((grp) => {
            const grpMap = selectionsByGroup[grp.id] || {};
            const totalSelected = getGroupTotalSelected(grp.id);
            const requirementMet = totalSelected >= grp.minSelect;

            return (
              <div key={grp.id} className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-[#D9EDFC]">
                  <div className="flex items-center gap-2">
                    <h4 className="font-display font-bold text-sm text-[#18324A]">
                      {grp.title}
                    </h4>
                    {!grp.allowSubstitution && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#718096]">
                        <Lock className="w-3 h-3" /> Fixed
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono-numbers font-bold">
                    <span className={requirementMet ? 'text-[#22A06B]' : 'text-[#E85D5D]'}>
                      {totalSelected}/{grp.maxSelect} selected
                    </span>
                    <span className="text-[#718096] ml-2">
                      {grp.minSelect > 0
                        ? grp.minSelect === grp.maxSelect
                          ? `Required · Pick ${grp.minSelect}`
                          : `Required · Pick ${grp.minSelect}–${grp.maxSelect}`
                        : `Optional · Up to ${grp.maxSelect}`}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {grp.items.map((opt) => {
                    const prod = productById.get(opt.productId);
                    const count = grpMap[opt.id] || 0;
                    const isSelected = count > 0;
                    const inCart = prod ? cartProductQty.get(prod.id) || 0 : 0;
                    const usedElsewhere = Math.max(
                      0,
                      (unitProductUsage.get(opt.productId) || 0) - count
                    );
                    const stockLeft =
                      prod && prod.trackStock
                        ? Math.max(0, (prod.stockQty || 0) - inCart - usedElsewhere)
                        : Infinity;

                    const disabledReason = !opt.isAvailable
                      ? 'Unavailable'
                      : !prod || prod.isAvailable === false
                        ? 'Not available'
                        : prod.trackStock && stockLeft <= 0 && count === 0
                          ? 'Out of stock'
                          : null;

                    const isDisabled = Boolean(disabledReason);

                    return (
                      <div
                        key={opt.id}
                        role="button"
                        tabIndex={isDisabled ? -1 : 0}
                        onClick={() => {
                          if (!isDisabled) handleSelectOption(grp, opt);
                        }}
                        onKeyDown={(e) => {
                          if (!isDisabled && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault();
                            handleSelectOption(grp, opt);
                          }
                        }}
                        className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-2 select-none ${
                          isDisabled
                            ? 'bg-neutral-50 border-[#D9EDFC]/60 opacity-55 cursor-not-allowed'
                            : isSelected
                              ? 'bg-[#EBF7FF] border-[#55B5F0] ring-1 ring-[#55B5F0] cursor-pointer'
                              : 'bg-white border-[#D9EDFC] hover:bg-[#F8FCFF] hover:border-[#78C7F7] cursor-pointer'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${
                                isSelected
                                  ? 'bg-[#55B5F0] border-[#55B5F0] text-white'
                                  : 'bg-white border-[#CBD5E1]'
                              }`}
                            >
                              {isSelected && <Check className="w-3 h-3" />}
                            </span>
                            <span className="font-bold text-xs text-[#18324A] truncate">
                              {prod?.name || opt.productName}
                            </span>
                          </div>

                          <div className="mt-1 pl-5.5 flex items-center gap-2 text-[11px]">
                            {disabledReason ? (
                              <span className="font-bold text-[#E85D5D]">{disabledReason}</span>
                            ) : opt.extraCharge > 0 ? (
                              <span className="font-mono-numbers font-bold text-[#55B5F0]">
                                +{formatCurrency(opt.extraCharge, currency)}
                              </span>
                            ) : (
                              <span className="font-semibold text-[#22A06B]">Included</span>
                            )}
                            {prod?.trackStock && !isDisabled && prod.stockQty <= prod.minStockAlert && (
                              <span className="text-[10px] text-amber-600 font-bold font-mono-numbers">
                                · {stockLeft} left
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Multi-select quantity stepper when maxSelect > 1 */}
                        {grp.maxSelect > 1 && isSelected && grp.allowSubstitution && (
                          <div
                            className="flex items-center gap-1 bg-white border border-[#D9EDFC] rounded-lg px-1 py-0.5 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => handleSelectOption(grp, opt, -1)}
                              className="w-5 h-5 flex items-center justify-center text-[#18324A] hover:bg-[#F2F9FF] rounded cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="font-mono-numbers font-bold text-xs w-4 text-center text-[#18324A]">
                              {count}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleSelectOption(grp, opt, 1)}
                              className="w-5 h-5 flex items-center justify-center text-[#18324A] hover:bg-[#F2F9FF] rounded cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Selected Items Summary & Note */}
          <div className="bg-[#F2F9FF] border border-[#D9EDFC] rounded-xl p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[#18324A]">Selected Combo Items:</span>
              <span className="font-mono-numbers text-[11px] font-bold text-[#718096]">
                Base {formatCurrency(basePrice, currency)}
                {upgradesTotal > 0 ? ` + Upgrades ${formatCurrency(upgradesTotal, currency)}` : ''}
              </span>
            </div>

            {cartSelections.length === 0 ? (
              <p className="text-xs text-[#718096]">No items selected yet.</p>
            ) : (
              <div className="text-xs text-[#18324A] leading-relaxed">
                {cartSelections.map((sel, idx) => (
                  <span key={`${sel.groupId}-${sel.productId}`}>
                    {idx > 0 && <span className="text-[#CBD5E1] mx-1.5">·</span>}
                    <span className="font-semibold">
                      {sel.quantity > 1 ? `${sel.quantity}× ` : ''}
                      {sel.productName}
                    </span>
                    {sel.extraCharge > 0 && (
                      <span className="text-[11px] font-mono-numbers text-[#55B5F0] ml-1">
                        (+{formatCurrency(sel.extraCharge * sel.quantity, currency)})
                      </span>
                    )}
                  </span>
                ))}
              </div>
            )}

            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional combo note (e.g. Less spicy fries, no ice, extra dip)..."
              className="w-full px-3 py-2 rounded-lg border border-[#D9EDFC] bg-white text-xs text-[#18324A] focus:outline-none focus:border-[#78C7F7]"
            />
          </div>

          {validationIssues.length > 0 && (
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
              <span>{validationIssues[0]}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-[#F8FCFF] border-t border-[#D9EDFC] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[#718096]">Qty:</span>
            <div className="flex items-center bg-white border border-[#D9EDFC] rounded-xl">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="w-8 h-8 flex items-center justify-center text-[#18324A] hover:bg-[#F2F9FF] rounded-l-xl cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono-numbers font-bold text-sm text-[#18324A] w-8 text-center">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => q + 1)}
                className="w-8 h-8 flex items-center justify-center text-[#18324A] hover:bg-[#F2F9FF] rounded-r-xl cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-[#D9EDFC] bg-white hover:bg-[#F2F9FF] text-[#18324A] font-bold text-xs cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={validationIssues.length > 0}
              onClick={handleConfirm}
              className={`px-5 py-2.5 rounded-xl font-bold text-xs shadow-sm transition-all cursor-pointer ${
                validationIssues.length === 0
                  ? 'bg-[#55B5F0] hover:bg-[#3FA6E8] text-white'
                  : 'bg-neutral-200 text-neutral-400 cursor-not-allowed'
              }`}
            >
              Add Combo to Bill ·{' '}
              <span className="font-mono-numbers">{formatCurrency(finalTotal, currency)}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
