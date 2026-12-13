/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { X, Plus, Sparkles } from 'lucide-react';
import { CartItem } from '../../types';
import { posAudio } from '../../utils/audio';

interface CustomItemModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (item: CartItem) => void;
  currency: string;
}

export const CustomItemModal: React.FC<CustomItemModalProps> = ({
  isOpen,
  onClose,
  onAdd,
  currency
}) => {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numPrice = parseFloat(price);
    if (!name.trim() || isNaN(numPrice) || numPrice <= 0) return;

    const item: CartItem = {
      cartItemId: `custom-${Date.now()}`,
      productId: `custom-${Date.now()}`,
      productName: name.trim(),
      categoryName: 'Custom Food Item',
      unitPrice: numPrice,
      costPrice: Math.round(numPrice * 0.4),
      quantity: Math.max(1, quantity),
      gstRate: 0,
      itemDiscount: 0,
      note: note.trim() || undefined
    };

    posAudio.playAddItem();
    onAdd(item);
    setName('');
    setPrice('');
    setQuantity(1);
    setNote('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white border border-[#D9EDFC] rounded-2xl max-w-md w-full shadow-xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#F2F9FF] border-b border-[#D9EDFC]">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-[#B9E3FF]/50 rounded-lg text-[#18324A]">
              <Sparkles className="w-5 h-5 text-[#55B5F0]" />
            </div>
            <div>
              <h3 className="font-display font-bold text-lg text-[#18324A]">Add Custom Item</h3>
              <p className="text-xs text-[#718096]">Bill an ad-hoc or special food item</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[#718096] hover:text-[#18324A] hover:bg-white rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#18324A] mb-1">
              Food Item Name *
            </label>
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Special Nutella Berry Mix"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white text-[#18324A] text-sm focus:outline-none focus:border-[#78C7F7] focus:ring-2 focus:ring-[#B9E3FF]/40"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#18324A] mb-1">
                Selling Price ({currency}) *
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="150"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white text-[#18324A] text-sm font-mono-numbers focus:outline-none focus:border-[#78C7F7] focus:ring-2 focus:ring-[#B9E3FF]/40"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#18324A] mb-1">
                Quantity
              </label>
              <input
                type="number"
                min="1"
                max="999"
                value={quantity}
                onChange={(e) => setQuantity(parseInt(e.target.value, 10) || 1)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white text-[#18324A] text-sm font-mono-numbers focus:outline-none focus:border-[#78C7F7] focus:ring-2 focus:ring-[#B9E3FF]/40"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#18324A] mb-1">
              Special Note / Customization
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Less sugar, extra crispy"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white text-[#18324A] text-sm focus:outline-none focus:border-[#78C7F7]"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-[#D9EDFC] text-[#718096] hover:text-[#18324A] font-semibold text-sm transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#55B5F0] hover:bg-[#3FA6E8] text-white font-bold text-sm shadow-xs transition-all cursor-pointer active:scale-[0.98]"
            >
              <Plus className="w-4 h-4" />
              <span>Add to Bill</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
