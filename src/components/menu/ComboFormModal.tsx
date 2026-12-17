/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  X,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Search,
  AlertCircle,
  Check,
  Calendar,
  Clock
} from 'lucide-react';
import {
  BusinessSettings,
  Category,
  Combo,
  ComboGroup,
  ComboOptionItem,
  ComboVariation,
  Product
} from '../../types';
import { formatCurrency } from '../../utils/receiptGenerator';
import { posAudio } from '../../utils/audio';

interface ComboFormModalProps {
  combo: Combo | null;
  products: Product[];
  categories: Category[];
  settings: BusinessSettings;
  onClose: () => void;
  onSave: (combo: Combo) => Promise<void>;
}

export const ComboFormModal: React.FC<ComboFormModalProps> = ({
  combo,
  products,
  categories,
  settings,
  onClose,
  onSave
}) => {
  const [name, setName] = useState(combo?.name || '');
  const [basePrice, setBasePrice] = useState(
    combo?.basePrice !== undefined ? String(combo.basePrice) : ''
  );
  const [description, setDescription] = useState(combo?.description || '');
  const [image, setImage] = useState(combo?.image || '');
  const [isActive, setIsActive] = useState(combo?.isActive ?? true);
  const [startDate, setStartDate] = useState(combo?.startDate || '');
  const [endDate, setEndDate] = useState(combo?.endDate || '');
  const [startTime, setStartTime] = useState(combo?.startTime || '');
  const [endTime, setEndTime] = useState(combo?.endTime || '');

  const [variations, setVariations] = useState<ComboVariation[]>(
    combo?.variations ? combo.variations.map((v) => ({ ...v })) : []
  );
  const [newVarName, setNewVarName] = useState('');
  const [newVarPrice, setNewVarPrice] = useState('');

  const [groups, setGroups] = useState<ComboGroup[]>(() => {
    if (combo?.groups && combo.groups.length > 0) {
      return combo.groups.map((g) => ({
        ...g,
        items: g.items.map((item) => ({ ...item }))
      }));
    }
    return [
      {
        id: `cg-${Date.now()}`,
        title: 'Choose 1 Main Item',
        minSelect: 1,
        maxSelect: 1,
        allowSubstitution: true,
        items: []
      }
    ];
  });

  const [pickerSearchByGroup, setPickerSearchByGroup] = useState<Record<string, string>>({});
  const [openPickerGroupId, setOpenPickerGroupId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const categoryById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const productById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const handleAddVariation = () => {
    const trimmed = newVarName.trim();
    const parsedPrice = parseFloat(newVarPrice);
    if (!trimmed || isNaN(parsedPrice) || parsedPrice < 0) return;

    posAudio.playClick();
    setVariations((prev) => [
      ...prev,
      {
        id: `cv-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: trimmed,
        price: parsedPrice
      }
    ]);
    setNewVarName('');
    setNewVarPrice('');
  };

  const handleAddGroup = () => {
    posAudio.playClick();
    const newId = `cg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    setGroups((prev) => [
      ...prev,
      {
        id: newId,
        title: `Selection Category ${prev.length + 1}`,
        minSelect: 1,
        maxSelect: 1,
        allowSubstitution: true,
        items: []
      }
    ]);
    setOpenPickerGroupId(newId);
  };

  const updateGroup = (groupId: string, patch: Partial<ComboGroup>) => {
    setGroups((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, ...patch } : g))
    );
  };

  const moveGroup = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= groups.length) return;
    posAudio.playClick();
    setGroups((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const removeGroup = (groupId: string) => {
    posAudio.playClick();
    setGroups((prev) => prev.filter((g) => g.id !== groupId));
  };

  const addProductToGroup = (groupId: string, product: Product) => {
    posAudio.playClick();
    setGroups((prev) =>
      prev.map((g) => {
        if (g.id !== groupId) return g;
        if (g.items.some((it) => it.productId === product.id)) return g;
        const newOpt: ComboOptionItem = {
          id: `coi-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          productId: product.id,
          productName: product.name,
          extraCharge: 0,
          isAvailable: true
        };
        return { ...g, items: [...g.items, newOpt] };
      })
    );
  };

  const updateGroupItem = (
    groupId: string,
    itemId: string,
    patch: Partial<ComboOptionItem>
  ) => {
    setGroups((prev) =>
      prev.map((g) => {
        if (g.id !== groupId) return g;
        return {
          ...g,
          items: g.items.map((it) => (it.id === itemId ? { ...it, ...patch } : it))
        };
      })
    );
  };

  const removeGroupItem = (groupId: string, itemId: string) => {
    posAudio.playClick();
    setGroups((prev) =>
      prev.map((g) =>
        g.id === groupId
          ? { ...g, items: g.items.filter((it) => it.id !== itemId) }
          : g
      )
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedName = name.trim();
    const parsedBase = parseFloat(basePrice);

    if (!trimmedName) {
      setFormError('Please enter a combo name.');
      return;
    }
    if (isNaN(parsedBase) || parsedBase < 0) {
      setFormError('Please enter a valid fixed base price.');
      return;
    }
    if (groups.length === 0) {
      setFormError('Add at least one selection category for this combo.');
      return;
    }

    for (const grp of groups) {
      if (!grp.title.trim()) {
        setFormError('Every selection category must have a title.');
        return;
      }
      if (grp.items.length === 0) {
        setFormError(`"${grp.title}" has no menu items added yet.`);
        return;
      }
      if (grp.maxSelect < grp.minSelect || grp.maxSelect < 1) {
        setFormError(
          `In "${grp.title}", max selection must be at least 1 and >= min selection.`
        );
        return;
      }
    }

    if (startDate && endDate && endDate < startDate) {
      setFormError('End date cannot be earlier than start date.');
      return;
    }

    const nowIso = new Date().toISOString();
    const payload: Combo = {
      id: combo?.id || `combo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmedName,
      description: description.trim() || undefined,
      image: image.trim() || undefined,
      basePrice: parsedBase,
      isActive,
      startDate: startDate.trim() || undefined,
      endDate: endDate.trim() || undefined,
      startTime: startTime.trim() || undefined,
      endTime: endTime.trim() || undefined,
      variations: variations.length > 0 ? variations : undefined,
      groups: groups.map((g) => ({
        ...g,
        title: g.title.trim(),
        minSelect: Math.max(0, Math.floor(Number(g.minSelect) || 0)),
        maxSelect: Math.max(1, Math.floor(Number(g.maxSelect) || 1)),
        items: g.items.map((it) => ({
          ...it,
          extraCharge: Math.max(0, Number(it.extraCharge) || 0)
        }))
      })),
      createdAt: combo?.createdAt || nowIso,
      updatedAt: nowIso
    };

    try {
      setIsSaving(true);
      posAudio.playClick();
      await onSave(payload);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs">
      <div className="bg-white border border-[#D9EDFC] rounded-2xl max-w-4xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#F2F9FF] border-b border-[#D9EDFC] shrink-0">
          <div>
            <h3 className="font-display font-bold text-lg text-[#18324A]">
              {combo ? `Edit Combo: ${combo.name}` : 'Create New Customisable Combo'}
            </h3>
            <p className="text-xs text-[#718096]">
              Configure fixed price, variations, selection categories, and item upgrade charges.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#718096] hover:text-[#18324A] hover:bg-white rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-6 overflow-y-auto flex-1">
          {formError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs font-bold text-[#E85D5D] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* 1. Core Combo Info */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div className="sm:col-span-6">
              <label className="block text-xs font-bold text-[#18324A] mb-1">
                Combo Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. DULCIAN CUSTOM COMBO"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white text-xs text-[#18324A] focus:outline-none focus:border-[#78C7F7]"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-bold text-[#18324A] mb-1">
                Base Fixed Price ({settings.currency}) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={basePrice}
                onChange={(e) => setBasePrice(e.target.value)}
                placeholder="129"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white text-xs font-mono-numbers font-bold text-[#18324A] focus:outline-none focus:border-[#78C7F7]"
              />
            </div>

            <div className="sm:col-span-3 flex items-end">
              <label className="w-full flex items-center justify-between px-3.5 py-2 rounded-xl border border-[#D9EDFC] bg-[#F2F9FF] cursor-pointer">
                <span className="text-xs font-bold text-[#18324A]">
                  {isActive ? 'Combo Active' : 'Paused'}
                </span>
                <div className="relative inline-flex items-center">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-10 h-5 bg-neutral-300 rounded-full peer peer-checked:after:translate-x-5 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#22A06B]"></div>
                </div>
              </label>
            </div>

            <div className="sm:col-span-6">
              <label className="block text-xs font-bold text-[#18324A] mb-1">
                Description
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="1 Main + 1 Side + 1 Beverage at special combo price"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white text-xs text-[#18324A] focus:outline-none focus:border-[#78C7F7]"
              />
            </div>

            <div className="sm:col-span-6">
              <label className="block text-xs font-bold text-[#18324A] mb-1">
                Promotional Image URL
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={image}
                  onChange={(e) => setImage(e.target.value)}
                  placeholder="/src/assets/images/dulcian_waffle_hero_1794322780671.jpg"
                  className="flex-1 px-3 py-2.5 rounded-xl border border-[#D9EDFC] bg-white text-xs text-[#18324A] focus:outline-none focus:border-[#78C7F7]"
                />
                <button
                  type="button"
                  onClick={() =>
                    setImage('/src/assets/images/dulcian_waffle_hero_1794322780671.jpg')
                  }
                  className="px-2.5 py-1.5 rounded-xl border border-[#D9EDFC] bg-[#F2F9FF] text-[11px] font-bold text-[#18324A] hover:bg-[#B9E3FF]/30 cursor-pointer whitespace-nowrap"
                >
                  Waffle Pic
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setImage('/src/assets/images/dulcian_chocolate_bowl_1794322781318.jpg')
                  }
                  className="px-2.5 py-1.5 rounded-xl border border-[#D9EDFC] bg-[#F2F9FF] text-[11px] font-bold text-[#18324A] hover:bg-[#B9E3FF]/30 cursor-pointer whitespace-nowrap"
                >
                  Bowl Pic
                </button>
              </div>
            </div>
          </div>

          {/* 2. Availability Schedule (Dates & Timings) */}
          <div className="bg-[#F2F9FF] border border-[#D9EDFC] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-[#18324A]">
                <Calendar className="w-4 h-4 text-[#55B5F0]" />
                <span>Combo Availability Dates & Daily Timings (Optional)</span>
              </div>
              {(startDate || endDate || startTime || endTime) && (
                <button
                  type="button"
                  onClick={() => {
                    setStartDate('');
                    setEndDate('');
                    setStartTime('');
                    setEndTime('');
                  }}
                  className="text-[11px] font-bold text-[#55B5F0] hover:underline cursor-pointer"
                >
                  Clear Schedule
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#718096] mb-1">
                  Start Date
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-[#D9EDFC] bg-white text-xs text-[#18324A]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#718096] mb-1">
                  End Date
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-[#D9EDFC] bg-white text-xs text-[#18324A]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#718096] mb-1 flex items-center gap-1">
                  <Clock className="w-3 h-3" /> Start Time
                </label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-[#D9EDFC] bg-white text-xs text-[#18324A]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#718096] mb-1 flex items-center gap-1">
                  <Clock className="w-3 h-3" /> End Time
                </label>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-[#D9EDFC] bg-white text-xs text-[#18324A]"
                />
              </div>
            </div>
          </div>

          {/* 3. Combo Variations (Optional Different Prices) */}
          <div className="border-t border-[#D9EDFC] pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-bold text-xs text-[#18324A]">
                  Combo Size / Tier Variations (Optional)
                </h4>
                <p className="text-[11px] text-[#718096]">
                  Offer distinct prices for variations like Regular Combo (₹129) or Jumbo Meal (₹179).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={newVarName}
                onChange={(e) => setNewVarName(e.target.value)}
                placeholder="Variation name (e.g. Regular / Large)"
                className="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-[#D9EDFC] text-xs text-[#18324A]"
              />
              <input
                type="number"
                min="0"
                step="0.01"
                value={newVarPrice}
                onChange={(e) => setNewVarPrice(e.target.value)}
                placeholder={`Fixed price (${settings.currency})`}
                className="w-36 px-3 py-2 rounded-xl border border-[#D9EDFC] text-xs font-mono-numbers text-[#18324A]"
              />
              <button
                type="button"
                onClick={handleAddVariation}
                className="px-3.5 py-2 rounded-xl bg-[#F2F9FF] hover:bg-[#B9E3FF]/40 border border-[#78C7F7] text-[#18324A] font-bold text-xs cursor-pointer"
              >
                + Add Variation
              </button>
            </div>

            {variations.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {variations.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center gap-2 p-2 rounded-xl border border-[#D9EDFC] bg-[#F8FCFF]"
                  >
                    <input
                      type="text"
                      value={v.name}
                      onChange={(e) =>
                        setVariations((prev) =>
                          prev.map((item) =>
                            item.id === v.id ? { ...item, name: e.target.value } : item
                          )
                        )
                      }
                      className="flex-1 px-2.5 py-1 rounded-lg border border-[#D9EDFC] bg-white text-xs font-bold text-[#18324A]"
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={v.price}
                      onChange={(e) =>
                        setVariations((prev) =>
                          prev.map((item) =>
                            item.id === v.id
                              ? { ...item, price: Math.max(0, parseFloat(e.target.value) || 0) }
                              : item
                          )
                        )
                      }
                      className="w-24 px-2.5 py-1 rounded-lg border border-[#D9EDFC] bg-white text-xs font-mono-numbers font-bold text-[#18324A]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setVariations((prev) => prev.filter((item) => item.id !== v.id))
                      }
                      className="p-1.5 text-[#718096] hover:text-[#E85D5D] cursor-pointer"
                      title="Remove variation"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 4. Unlimited Selection Categories Builder */}
          <div className="border-t border-[#D9EDFC] pt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-bold text-sm text-[#18324A]">
                  Selection Categories ({groups.length})
                </h4>
                <p className="text-[11px] text-[#718096]">
                  Create unlimited categories (Mains, Sides, Beverages), set min/max limits, and configure upgrade prices.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddGroup}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#55B5F0] hover:bg-[#3FA6E8] text-white font-bold text-xs shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Selection Category</span>
              </button>
            </div>

            <div className="space-y-4">
              {groups.map((grp, grpIdx) => {
                const isPickerOpen = openPickerGroupId === grp.id;
                const pickerQuery = (pickerSearchByGroup[grp.id] || '').toLowerCase().trim();
                const existingProdIds = new Set(grp.items.map((it) => it.productId));
                const filteredMenuProducts = products.filter((p) => {
                  if (!pickerQuery) return true;
                  const catName = categoryById.get(p.categoryId)?.name || '';
                  return (
                    p.name.toLowerCase().includes(pickerQuery) ||
                    catName.toLowerCase().includes(pickerQuery)
                  );
                });

                return (
                  <div
                    key={grp.id}
                    className="border border-[#D9EDFC] rounded-2xl overflow-hidden bg-white"
                  >
                    {/* Group Header Controls */}
                    <div className="bg-[#F2F9FF] px-4 py-3 border-b border-[#D9EDFC] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                          <span className="text-xs font-mono-numbers font-extrabold text-[#55B5F0]">
                            #{grpIdx + 1}
                          </span>
                          <input
                            type="text"
                            value={grp.title}
                            onChange={(e) => updateGroup(grp.id, { title: e.target.value })}
                            placeholder="Category title (e.g. Choose 1 Main Item)"
                            className="flex-1 px-3 py-1.5 rounded-lg border border-[#D9EDFC] bg-white text-xs font-bold text-[#18324A]"
                          />
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={grpIdx === 0}
                            onClick={() => moveGroup(grpIdx, -1)}
                            className="p-1.5 rounded-lg border border-[#D9EDFC] bg-white text-[#718096] hover:text-[#18324A] disabled:opacity-40 cursor-pointer"
                            title="Move Up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={grpIdx === groups.length - 1}
                            onClick={() => moveGroup(grpIdx, 1)}
                            className="p-1.5 rounded-lg border border-[#D9EDFC] bg-white text-[#718096] hover:text-[#18324A] disabled:opacity-40 cursor-pointer"
                            title="Move Down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeGroup(grp.id)}
                            className="p-1.5 rounded-lg border border-red-200 bg-white text-[#E85D5D] hover:bg-red-50 cursor-pointer ml-1"
                            title="Delete Category"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Selection Rules */}
                      <div className="flex flex-wrap items-center gap-4 text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-bold text-[#718096]">Min Select:</span>
                          <input
                            type="number"
                            min="0"
                            max="20"
                            value={grp.minSelect}
                            onChange={(e) => {
                              const nextMin = Math.max(0, parseInt(e.target.value, 10) || 0);
                              updateGroup(grp.id, {
                                minSelect: nextMin,
                                maxSelect: Math.max(grp.maxSelect, nextMin || 1)
                              });
                            }}
                            className="w-16 px-2 py-1 rounded-lg border border-[#D9EDFC] bg-white font-mono-numbers font-bold text-[#18324A]"
                          />
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-bold text-[#718096]">Max Select:</span>
                          <input
                            type="number"
                            min="1"
                            max="20"
                            value={grp.maxSelect}
                            onChange={(e) =>
                              updateGroup(grp.id, {
                                maxSelect: Math.max(1, parseInt(e.target.value, 10) || 1)
                              })
                            }
                            className="w-16 px-2 py-1 rounded-lg border border-[#D9EDFC] bg-white font-mono-numbers font-bold text-[#18324A]"
                          />
                        </div>

                        <label className="flex items-center gap-2 cursor-pointer text-[11px] font-bold text-[#18324A]">
                          <input
                            type="checkbox"
                            checked={grp.allowSubstitution}
                            onChange={(e) =>
                              updateGroup(grp.id, { allowSubstitution: e.target.checked })
                            }
                            className="w-4 h-4 accent-[#55B5F0] rounded"
                          />
                          <span>Allow Item Substitution</span>
                        </label>

                        <button
                          type="button"
                          onClick={() =>
                            setOpenPickerGroupId(isPickerOpen ? null : grp.id)
                          }
                          className={`ml-auto px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                            isPickerOpen
                              ? 'bg-[#18324A] text-white border-[#18324A]'
                              : 'bg-white text-[#55B5F0] border-[#78C7F7] hover:bg-[#B9E3FF]/30'
                          }`}
                        >
                          {isPickerOpen ? 'Done Picking Items' : '+ Add Items From Menu'}
                        </button>
                      </div>
                    </div>

                    {/* Menu Product Picker Drawer */}
                    {isPickerOpen && (
                      <div className="p-3 bg-[#F8FCFF] border-b border-[#D9EDFC] space-y-2">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#718096]" />
                          <input
                            type="text"
                            value={pickerSearchByGroup[grp.id] || ''}
                            onChange={(e) =>
                              setPickerSearchByGroup((prev) => ({
                                ...prev,
                                [grp.id]: e.target.value
                              }))
                            }
                            placeholder="Search menu items (e.g. Burger, Pizza, Fries, Cold Coffee)..."
                            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#D9EDFC] bg-white text-xs text-[#18324A] focus:outline-none focus:border-[#78C7F7]"
                          />
                        </div>
                        <div className="max-h-44 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5 pr-1">
                          {filteredMenuProducts.slice(0, 45).map((p) => {
                            const alreadyAdded = existingProdIds.has(p.id);
                            const catName = categoryById.get(p.categoryId)?.name || 'Food';
                            return (
                              <button
                                key={p.id}
                                type="button"
                                disabled={alreadyAdded}
                                onClick={() => addProductToGroup(grp.id, p)}
                                className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-left text-xs transition-colors ${
                                  alreadyAdded
                                    ? 'bg-emerald-50 border-emerald-200 text-[#22A06B] cursor-default'
                                    : 'bg-white border-[#D9EDFC] hover:border-[#55B5F0] text-[#18324A] cursor-pointer'
                                }`}
                              >
                                <div className="min-w-0 pr-2">
                                  <span className="font-bold block truncate">{p.name}</span>
                                  <span className="text-[10px] text-[#718096]">
                                    {catName} · {formatCurrency(p.price, settings.currency)}
                                  </span>
                                </div>
                                {alreadyAdded ? (
                                  <Check className="w-3.5 h-3.5 shrink-0" />
                                ) : (
                                  <Plus className="w-3.5 h-3.5 shrink-0 text-[#55B5F0]" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Configured Options inside this Group */}
                    <div className="divide-y divide-[#D9EDFC]/60">
                      {grp.items.length === 0 ? (
                        <div className="p-4 text-center text-xs text-[#718096]">
                          No menu items added yet. Click <strong>+ Add Items From Menu</strong> above to attach items.
                        </div>
                      ) : (
                        grp.items.map((opt) => {
                          const linkedProduct = productById.get(opt.productId);
                          return (
                            <div
                              key={opt.id}
                              className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                            >
                              <div className="min-w-0 flex-1">
                                <span
                                  className={`font-bold block ${
                                    opt.isAvailable
                                      ? 'text-[#18324A]'
                                      : 'text-[#718096] line-through'
                                  }`}
                                >
                                  {linkedProduct?.name || opt.productName}
                                </span>
                                <span className="text-[11px] text-[#718096] font-mono-numbers">
                                  {linkedProduct
                                    ? `Menu Price: ${formatCurrency(linkedProduct.price, settings.currency)}${
                                        linkedProduct.trackStock
                                          ? ` · Stock: ${linkedProduct.stockQty}`
                                          : ''
                                      }`
                                    : 'Product not in current catalog'}
                                </span>
                              </div>

                              {/* Upgrade / Extra Charge */}
                              <div className="flex items-center gap-1.5">
                                <span className="text-[11px] font-bold text-[#718096]">
                                  Upgrade +{settings.currency}:
                                </span>
                                <input
                                  type="number"
                                  min="0"
                                  step="1"
                                  value={opt.extraCharge}
                                  onChange={(e) =>
                                    updateGroupItem(grp.id, opt.id, {
                                      extraCharge: Math.max(0, parseFloat(e.target.value) || 0)
                                    })
                                  }
                                  className="w-20 px-2.5 py-1 rounded-lg border border-[#D9EDFC] bg-[#F8FCFF] font-mono-numbers font-bold text-[#18324A]"
                                />
                              </div>

                              {/* Availability Toggle without deleting */}
                              <button
                                type="button"
                                onClick={() =>
                                  updateGroupItem(grp.id, opt.id, {
                                    isAvailable: !opt.isAvailable
                                  })
                                }
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                                  opt.isAvailable
                                    ? 'bg-emerald-50 text-[#22A06B] border-emerald-200'
                                    : 'bg-red-50 text-[#E85D5D] border-red-200'
                                }`}
                              >
                                {opt.isAvailable ? 'Available' : 'Unavailable'}
                              </button>

                              <button
                                type="button"
                                onClick={() => removeGroupItem(grp.id, opt.id)}
                                className="p-1.5 text-[#718096] hover:text-[#E85D5D] hover:bg-red-50 rounded-lg cursor-pointer"
                                title="Remove from category"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#D9EDFC]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-[#D9EDFC] bg-white hover:bg-[#F2F9FF] text-[#18324A] font-bold text-xs cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-6 py-2.5 rounded-xl bg-[#55B5F0] hover:bg-[#3FA6E8] disabled:opacity-60 text-white font-bold text-xs shadow-sm cursor-pointer"
            >
              {isSaving ? 'Saving Combo...' : combo ? 'Save Combo Changes' : 'Create Combo Meal'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
