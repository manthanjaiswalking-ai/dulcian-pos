/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  Copy,
  Gift,
  Calendar
} from 'lucide-react';
import { BusinessSettings, Category, Combo, Product } from '../../types';
import { formatCurrency } from '../../utils/receiptGenerator';
import { formatComboScheduleLabel, isComboAvailableNow } from '../../utils/comboUtils';
import { posAudio } from '../../utils/audio';
import { DeleteSalePinModal } from '../dashboard/DeleteSalePinModal';
import { ComboFormModal } from './ComboFormModal';

interface ComboManagementProps {
  combos: Combo[];
  products: Product[];
  categories: Category[];
  settings: BusinessSettings;
  onSaveCombo: (combo: Combo) => Promise<void>;
  onDeleteCombo: (id: string) => Promise<void>;
}

export const ComboManagement: React.FC<ComboManagementProps> = ({
  combos,
  products,
  categories,
  settings,
  onSaveCombo,
  onDeleteCombo
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [editingCombo, setEditingCombo] = useState<Combo | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Combo | null>(null);

  const filteredCombos = useMemo(() => {
    const q = search.toLowerCase().trim();
    return combos.filter((c) => {
      const avail = isComboAvailableNow(c);
      if (statusFilter === 'active' && !avail.available) return false;
      if (statusFilter === 'inactive' && avail.available) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.description || '').toLowerCase().includes(q)
      );
    });
  }, [combos, search, statusFilter]);

  const handleToggleActive = async (combo: Combo) => {
    posAudio.playClick();
    await onSaveCombo({
      ...combo,
      isActive: !combo.isActive,
      updatedAt: new Date().toISOString()
    });
  };

  const handleDuplicate = async (combo: Combo) => {
    posAudio.playClick();
    const now = new Date().toISOString();
    const copy: Combo = {
      ...combo,
      id: `combo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${combo.name} (Copy)`,
      variations: combo.variations?.map((v, i) => ({
        ...v,
        id: `cv-${Date.now()}-${i}`
      })),
      groups: combo.groups.map((g, gi) => ({
        ...g,
        id: `cg-${Date.now()}-${gi}`,
        items: g.items.map((it, ii) => ({
          ...it,
          id: `coi-${Date.now()}-${gi}-${ii}`
        }))
      })),
      createdAt: now,
      updatedAt: now
    };
    await onSaveCombo(copy);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-[#D9EDFC] rounded-2xl p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#718096]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search combos..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#D9EDFC] bg-[#F2F9FF] text-xs text-[#18324A] focus:outline-none focus:border-[#78C7F7]"
            />
          </div>

          <div className="flex items-center gap-1 bg-[#F2F9FF] p-1 rounded-xl border border-[#D9EDFC]">
            {(['all', 'active', 'inactive'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  posAudio.playClick();
                  setStatusFilter(tab);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  statusFilter === tab
                    ? 'bg-[#55B5F0] text-white'
                    : 'text-[#18324A] hover:bg-white'
                }`}
              >
                {tab === 'all'
                  ? `All (${combos.length})`
                  : tab === 'active'
                    ? 'Live Now'
                    : 'Paused / Scheduled'}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            posAudio.playClick();
            setEditingCombo(null);
            setIsModalOpen(true);
          }}
          className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#55B5F0] hover:bg-[#3FA6E8] text-white font-bold text-xs shadow-xs transition-all cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Create New Combo</span>
        </button>
      </div>

      {/* Combos Grid */}
      {filteredCombos.length === 0 ? (
        <div className="bg-white border border-[#D9EDFC] rounded-2xl p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-xl bg-[#F2F9FF] border border-[#D9EDFC] mx-auto flex items-center justify-center text-[#55B5F0]">
            <Gift className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-display font-bold text-base text-[#18324A]">
              No combos configured
            </h3>
            <p className="text-xs text-[#718096] mt-1">
              Create your own customisable combo meal with mains, sides, beverages, and upgrade pricing.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredCombos.map((combo) => {
            const avail = isComboAvailableNow(combo);
            const totalOptions = combo.groups.reduce((s, g) => s + g.items.length, 0);

            return (
              <div
                key={combo.id}
                className="bg-white border border-[#D9EDFC] rounded-2xl overflow-hidden flex flex-col shadow-xs"
              >
                {/* Header strip */}
                <div className="p-4 flex items-start gap-3 border-b border-[#D9EDFC]/70">
                  <div className="w-14 h-14 rounded-xl bg-[#F2F9FF] border border-[#D9EDFC] overflow-hidden shrink-0 flex items-center justify-center text-2xl">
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

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display font-extrabold text-sm text-[#18324A] truncate">
                        {combo.name}
                      </h3>
                      <span className="font-mono-numbers font-extrabold text-sm text-[#18324A] shrink-0">
                        {formatCurrency(combo.basePrice, settings.currency)}
                      </span>
                    </div>

                    {combo.description && (
                      <p className="text-[11px] text-[#718096] line-clamp-2 mt-0.5">
                        {combo.description}
                      </p>
                    )}

                    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
                      <span
                        className={`font-bold ${
                          avail.available ? 'text-[#22A06B]' : 'text-[#E85D5D]'
                        }`}
                      >
                        {avail.available ? '● Live on POS' : `○ ${avail.reason || 'Paused'}`}
                      </span>
                      <span className="text-[#CBD5E1]">·</span>
                      <span className="text-[#718096] font-semibold">
                        {combo.groups.length} categories · {totalOptions} items
                      </span>
                    </div>
                  </div>
                </div>

                {/* Details */}
                <div className="p-4 flex-1 space-y-2.5 text-xs">
                  {combo.variations && combo.variations.length > 0 && (
                    <div className="text-[11px] text-[#18324A]">
                      <span className="font-bold text-[#718096]">Variations: </span>
                      <span className="font-mono-numbers font-semibold">
                        {combo.variations
                          .map(
                            (v) =>
                              `${v.name} (${formatCurrency(v.price, settings.currency)})`
                          )
                          .join(' · ')}
                      </span>
                    </div>
                  )}

                  <div className="space-y-1">
                    {combo.groups.map((g) => (
                      <div
                        key={g.id}
                        className="flex items-center justify-between text-[11px] py-0.5 border-b border-[#D9EDFC]/40 last:border-b-0"
                      >
                        <span className="font-bold text-[#18324A] truncate pr-2">
                          {g.title}
                        </span>
                        <span className="text-[#718096] font-mono-numbers shrink-0">
                          Pick {g.minSelect === g.maxSelect ? g.minSelect : `${g.minSelect}–${g.maxSelect}`} · {g.items.filter((i) => i.isAvailable).length}/{g.items.length} active
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="pt-1 flex items-center gap-1.5 text-[11px] text-[#718096]">
                    <Calendar className="w-3.5 h-3.5 text-[#55B5F0] shrink-0" />
                    <span className="truncate">{formatComboScheduleLabel(combo)}</span>
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="px-4 py-3 bg-[#F8FCFF] border-t border-[#D9EDFC] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleActive(combo)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                      combo.isActive
                        ? 'bg-emerald-50 text-[#22A06B] border-emerald-200 hover:bg-emerald-100'
                        : 'bg-white text-[#718096] border-[#D9EDFC] hover:text-[#18324A]'
                    }`}
                  >
                    {combo.isActive ? 'Active' : 'Activate'}
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleDuplicate(combo)}
                      className="p-1.5 rounded-lg text-[#718096] hover:text-[#18324A] hover:bg-white border border-transparent hover:border-[#D9EDFC] cursor-pointer"
                      title="Duplicate Combo"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        posAudio.playClick();
                        setEditingCombo(combo);
                        setIsModalOpen(true);
                      }}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-[#18324A] hover:text-[#55B5F0] hover:bg-white border border-transparent hover:border-[#D9EDFC] flex items-center gap-1 cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        posAudio.playClick();
                        setDeleteTarget(combo);
                      }}
                      className="p-1.5 rounded-lg text-[#718096] hover:text-[#E85D5D] hover:bg-red-50 cursor-pointer"
                      title="Delete Combo (6-Digit PIN)"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {isModalOpen && (
        <ComboFormModal
          combo={editingCombo}
          products={products}
          categories={categories}
          settings={settings}
          onClose={() => {
            setIsModalOpen(false);
            setEditingCombo(null);
          }}
          onSave={async (saved) => {
            await onSaveCombo(saved);
            setIsModalOpen(false);
            setEditingCombo(null);
          }}
        />
      )}

      <DeleteSalePinModal
        isOpen={Boolean(deleteTarget)}
        mode="single"
        entitySingular="Combo Meal"
        entityPlural="Combo Meals"
        targetLabel={
          deleteTarget
            ? `${deleteTarget.name} (${formatCurrency(deleteTarget.basePrice, settings.currency)})`
            : ''
        }
        targetSubtext="Removes this combo meal from POS billing across synced devices. Individual menu items remain untouched."
        expectedPin={settings.salesDeletePin || '123456'}
        onClose={() => setDeleteTarget(null)}
        onVerifiedConfirm={async () => {
          if (!deleteTarget) return;
          await onDeleteCombo(deleteTarget.id);
        }}
      />
    </div>
  );
};
