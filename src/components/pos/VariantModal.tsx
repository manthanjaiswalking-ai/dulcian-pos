/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { X, Check, Plus } from 'lucide-react';
import { Product, ProductVariant, ProductAddon, CartItem } from '../../types';
import { formatCurrency } from '../../utils/receiptGenerator';
import { posAudio } from '../../utils/audio';

interface VariantModalProps {
  product: Product | null;
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (item: CartItem) => void;
  currency: string;
}

export const VariantModal: React.FC<VariantModalProps> = ({
  product,
  isOpen,
  onClose,
  onConfirm,
  currency
}) => {
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | undefined>(undefined);
  const [selectedAddons, setSelectedAddons] = useState<ProductAddon[]>([]);
  const [quantity, setQuantity] = useState<number>(1);
  const [note, setNote] = useState<string>('');

  // Unconditionally sync state when product or isOpen changes
  React.useEffect(() => {
    if (product && isOpen) {
      setSelectedVariant(
        product.variants && product.variants.length > 0 ? product.variants[0] : undefined
      );
      setSelectedAddons([]);
      setQuantity(1);
      setNote('');
    }
  }, [product, isOpen]);

  if (!isOpen || !product) return null;

  const toggleAddon = (addon: ProductAddon) => {
    posAudio.playClick();
    setSelectedAddons((prev) => {
      const exists = prev.some((a) => a.id === addon.id);
      if (exists) {
        return prev.filter((a) => a.id !== addon.id);
      }
      return [...prev, addon];
    });
  };

  const calculateItemPrice = (): number => {
    let price = product.price;
    if (selectedVariant) {
      price += selectedVariant.priceDelta;
    }
    const addonTotal = selectedAddons.reduce((sum, a) => sum + a.price, 0);
    return price + addonTotal;
  };

  const handleAdd = () => {
    const unitPrice = calculateItemPrice();
    const item: CartItem = {
      cartItemId: `${product.id}-${Date.now()}`,
      productId: product.id,
      productName: product.name,
      categoryName: product.categoryId,
      unitPrice,
      costPrice: product.costPrice || Math.round(unitPrice * 0.4),
      quantity,
      gstRate: product.gstRate,
      selectedVariant,
      selectedAddons: selectedAddons.length > 0 ? selectedAddons : undefined,
      itemDiscount: 0,
      note: note.trim() || undefined
    };

    posAudio.playAddItem();
    onConfirm(item);
    onClose();
  };

  const currentUnitPrice = calculateItemPrice();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white border border-[#D9EDFC] rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#F2F9FF] border-b border-[#D9EDFC]">
          <div>
            <h3 className="font-display font-bold text-lg text-[#18324A]">{product.name}</h3>
            <p className="text-xs text-[#718096]">Customize size, crust & delicious add-ons</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[#718096] hover:text-[#18324A] hover:bg-white rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 space-y-6 overflow-y-auto flex-1">
          {/* Variants section if exists */}
          {product.variants && product.variants.length > 0 && (
            <div>
              <label className="block text-xs font-bold text-[#18324A] uppercase tracking-wider mb-2.5">
                Select Size / Variant
              </label>
              <div className="space-y-2">
                {product.variants.map((variant) => {
                  const isSelected = selectedVariant?.id === variant.id;
                  const varPrice = product.price + variant.priceDelta;
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      onClick={() => {
                        posAudio.playClick();
                        setSelectedVariant(variant);
                      }}
                      className={`w-full flex items-center justify-between p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'border-[#78C7F7] bg-[#B9E3FF]/30 text-[#18324A] shadow-xs'
                          : 'border-[#D9EDFC] bg-white hover:bg-[#F2F9FF] text-[#18324A]'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                            isSelected
                              ? 'border-[#55B5F0] bg-[#55B5F0] text-white'
                              : 'border-[#D9EDFC]'
                          }`}
                        >
                          {isSelected && <Check className="w-3.5 h-3.5" />}
                        </div>
                        <span className="font-semibold text-sm">{variant.name}</span>
                      </div>
                      <span className="font-mono-numbers font-bold text-sm text-[#18324A]">
                        {formatCurrency(varPrice, currency)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Add-ons section if exists */}
          {product.addons && product.addons.length > 0 && (
            <div>
              <label className="block text-xs font-bold text-[#18324A] uppercase tracking-wider mb-2.5">
                Choice of Add-ons & Toppings
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {product.addons.map((addon) => {
                  const isChecked = selectedAddons.some((a) => a.id === addon.id);
                  return (
                    <button
                      key={addon.id}
                      type="button"
                      onClick={() => toggleAddon(addon)}
                      className={`flex items-center justify-between p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        isChecked
                          ? 'border-[#78C7F7] bg-[#B9E3FF]/30 text-[#18324A]'
                          : 'border-[#D9EDFC] bg-white hover:bg-[#F2F9FF] text-[#18324A]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 truncate mr-2">
                        <div
                          className={`w-4 h-4 rounded-md border flex items-center justify-center ${
                            isChecked
                              ? 'border-[#55B5F0] bg-[#55B5F0] text-white'
                              : 'border-[#D9EDFC]'
                          }`}
                        >
                          {isChecked && <Check className="w-3 h-3" />}
                        </div>
                        <span className="text-xs font-medium truncate">{addon.name}</span>
                      </div>
                      <span className="font-mono-numbers font-semibold text-xs text-[#55B5F0] shrink-0">
                        +{formatCurrency(addon.price, currency)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Special Instructions Note */}
          <div>
            <label className="block text-xs font-bold text-[#18324A] uppercase tracking-wider mb-1.5">
              Kitchen Instructions / Notes (Optional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Extra hot chocolate, crispier crust, no nuts"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white text-[#18324A] text-sm focus:outline-none focus:border-[#78C7F7]"
            />
          </div>

          {/* Quantity Selector */}
          <div className="flex items-center justify-between p-3.5 bg-[#F2F9FF] border border-[#D9EDFC] rounded-xl">
            <span className="text-xs font-bold text-[#18324A] uppercase tracking-wider">
              Item Quantity
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  posAudio.playClick();
                  setQuantity((q) => Math.max(1, q - 1));
                }}
                className="w-8 h-8 rounded-lg bg-white border border-[#D9EDFC] text-[#18324A] hover:bg-neutral-100 flex items-center justify-center font-bold text-sm cursor-pointer"
              >
                -
              </button>
              <span className="font-mono-numbers font-bold text-base text-[#18324A] w-6 text-center">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => {
                  posAudio.playClick();
                  setQuantity((q) => q + 1);
                }}
                className="w-8 h-8 rounded-lg bg-white border border-[#D9EDFC] text-[#18324A] hover:bg-neutral-100 flex items-center justify-center font-bold text-sm cursor-pointer"
              >
                +
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 px-6 bg-[#F2F9FF] border-t border-[#D9EDFC] flex items-center justify-between">
          <div>
            <span className="text-xs text-[#718096] block">Item Total</span>
            <span className="font-mono-numbers text-xl font-extrabold text-[#18324A]">
              {formatCurrency(currentUnitPrice * quantity, currency)}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-[#D9EDFC] text-[#718096] hover:text-[#18324A] font-semibold text-sm cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleAdd}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#55B5F0] hover:bg-[#3FA6E8] text-white font-bold text-sm shadow-xs transition-all cursor-pointer active:scale-[0.98]"
            >
              <Plus className="w-4 h-4" />
              <span>Add to Bill</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
