/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  Receipt,
  Plus,
  Search,
  Filter,
  Download,
  Trash2,
  Calendar,
  IndianRupee,
  PieChart,
  X
} from 'lucide-react';
import { Expense, ExpenseCategory, BusinessSettings } from '../../types';
import { formatCurrency, formatDateTime } from '../../utils/receiptGenerator';
import { exportExpensesCSV } from '../../utils/csvExport';
import { posAudio } from '../../utils/audio';
import { DeleteSalePinModal } from '../dashboard/DeleteSalePinModal';

interface ExpenseManagementProps {
  expenses: Expense[];
  settings: BusinessSettings;
  onSaveExpense: (expense: Expense) => Promise<void>;
  onDeleteExpense: (id: string) => Promise<void>;
  onDeleteExpenses: (ids: string[]) => Promise<void>;
  onDeleteAllExpenses: () => Promise<void>;
}

const EXPENSE_CATEGORIES: { id: ExpenseCategory; label: string; icon: string }[] = [
  { id: 'raw_materials', label: 'Raw Materials & Food Prep', icon: '🥛' },
  { id: 'electricity', label: 'Electricity & Utilities', icon: '⚡' },
  { id: 'rent', label: 'Shop Rent', icon: '🏢' },
  { id: 'salaries', label: 'Staff Salaries', icon: '👨‍🍳' },
  { id: 'packaging', label: 'Packaging & Boxes', icon: '📦' },
  { id: 'delivery', label: 'Delivery & Transport', icon: '🛵' },
  { id: 'maintenance', label: 'Maintenance & Repairs', icon: '🔧' },
  { id: 'other', label: 'Other Miscellaneous', icon: '📋' }
];

export const ExpenseManagement: React.FC<ExpenseManagementProps> = ({
  expenses,
  settings,
  onSaveExpense,
  onDeleteExpense,
  onDeleteExpenses,
  onDeleteAllExpenses
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedExpenseIds, setSelectedExpenseIds] = useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<
    | { mode: 'single'; expense: Expense }
    | { mode: 'multiple'; ids: string[]; totalAmount: number }
    | { mode: 'all' }
    | null
  >(null);

  // Filtered expenses
  const filteredExpenses = useMemo(() => {
    return expenses.filter((e) => {
      const matchCat = selectedCategory === 'all' || e.category === selectedCategory;
      const matchSearch =
        e.description.toLowerCase().includes(search.toLowerCase()) ||
        e.paidTo?.toLowerCase().includes(search.toLowerCase()) ||
        e.categoryName.toLowerCase().includes(search.toLowerCase());
      return matchCat && matchSearch;
    });
  }, [expenses, selectedCategory, search]);

  // Total amount
  const totalAmount = useMemo(() => {
    return filteredExpenses.reduce((sum, e) => sum + e.amount, 0);
  }, [filteredExpenses]);

  // Multi-select state derived safely against existing expenses
  const existingExpenseIdSet = useMemo(() => new Set(expenses.map((e) => e.id)), [expenses]);
  const validSelectedIds = useMemo(
    () => selectedExpenseIds.filter((id) => existingExpenseIdSet.has(id)),
    [selectedExpenseIds, existingExpenseIdSet]
  );
  const selectedIdSet = useMemo(() => new Set(validSelectedIds), [validSelectedIds]);

  const selectedExpensesTotal = useMemo(
    () =>
      expenses.reduce(
        (sum, exp) => (selectedIdSet.has(exp.id) ? sum + exp.amount : sum),
        0
      ),
    [expenses, selectedIdSet]
  );

  const allFilteredSelected =
    filteredExpenses.length > 0 &&
    filteredExpenses.every((exp) => selectedIdSet.has(exp.id));

  const toggleSelectExpense = (id: string) => {
    setSelectedExpenseIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllFiltered = () => {
    const visibleIds = filteredExpenses.map((e) => e.id);
    if (allFilteredSelected) {
      const removeSet = new Set(visibleIds);
      setSelectedExpenseIds((prev) => prev.filter((id) => !removeSet.has(id)));
    } else {
      setSelectedExpenseIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  // Breakdown by category
  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    expenses.forEach((e) => {
      map.set(e.category, (map.get(e.category) || 0) + e.amount);
    });
    return Array.from(map.entries())
      .map(([cat, amt]) => {
        const catInfo = EXPENSE_CATEGORIES.find((c) => c.id === cat);
        return {
          id: cat,
          label: catInfo?.label || cat,
          icon: catInfo?.icon || '📋',
          amount: amt
        };
      })
      .sort((a, b) => b.amount - a.amount);
  }, [expenses]);

  return (
    <div className="max-w-[1700px] mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-[#D9EDFC] rounded-2xl p-5 shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="font-display font-extrabold text-2xl text-[#18324A]">
              Expense & Outflow Management
            </h1>
            <span className="text-xs bg-[#B9E3FF]/40 text-[#18324A] font-bold px-2 py-0.5 rounded-full border border-[#78C7F7]/60">
              {expenses.length} Records Logged
            </span>
          </div>
          <p className="text-xs text-[#718096]">
            Track kitchen raw material costs, electricity, staff salary & outlet rent for accurate P&L.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {expenses.length > 0 && (
            <button
              type="button"
              onClick={() => {
                posAudio.playClick();
                setDeleteTarget({ mode: 'all' });
              }}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-red-200 bg-red-50/70 hover:bg-red-100 text-[#E85D5D] font-bold text-xs transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Clear All Expenses</span>
            </button>
          )}

          <button
            onClick={() => exportExpensesCSV(expenses)}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white hover:bg-[#F2F9FF] text-[#18324A] font-bold text-xs transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#55B5F0]" />
            <span>Export CSV</span>
          </button>

          <button
            onClick={() => {
              posAudio.playClick();
              setIsAddModalOpen(true);
            }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#55B5F0] hover:bg-[#3FA6E8] text-white font-bold text-xs shadow-xs transition-all cursor-pointer active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Expense</span>
          </button>
        </div>
      </div>

      {/* KPI & Category Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Total Expense Hero Card */}
        <div className="bg-white border border-[#D9EDFC] rounded-2xl p-5 shadow-xs flex flex-col justify-between">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#718096] block mb-1">
              Total Expenses Recorded
            </span>
            <div className="font-mono-numbers text-3xl sm:text-4xl font-extrabold text-[#18324A] mt-1">
              {formatCurrency(totalAmount, settings.currency)}
            </div>
            <p className="text-xs text-[#718096] mt-2">
              All overhead costs are automatically deducted from POS sales in your Profit & Loss statement.
            </p>
          </div>

          <div className="mt-6 pt-4 border-t border-[#D9EDFC] flex items-center justify-between text-xs">
            <span className="text-[#718096]">Active Filters Applied:</span>
            <span className="font-bold text-[#18324A]">
              {selectedCategory === 'all' ? 'All Categories' : selectedCategory}
            </span>
          </div>
        </div>

        {/* Top Expense Categories Breakdown (2 cols) */}
        <div className="lg:col-span-2 bg-white border border-[#D9EDFC] rounded-2xl p-5 shadow-xs">
          <h3 className="font-display font-bold text-base text-[#18324A] mb-3">
            Expense Breakdown by Category
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {categoryBreakdown.slice(0, 8).map((cat) => (
              <div
                key={cat.id}
                className="bg-[#F2F9FF] border border-[#D9EDFC] rounded-xl p-3 flex flex-col justify-between"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#18324A]">
                  <span>{cat.icon}</span>
                  <span className="truncate">{cat.label}</span>
                </div>
                <div className="font-mono-numbers font-bold text-sm text-[#18324A] mt-2">
                  {formatCurrency(cat.amount, settings.currency)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Filters Strip */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white border border-[#D9EDFC] rounded-2xl p-3.5 shadow-xs">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#718096]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search description, payee..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#D9EDFC] bg-[#F2F9FF] text-xs text-[#18324A] focus:outline-none focus:border-[#78C7F7]"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0 scrollbar-none">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              selectedCategory === 'all'
                ? 'bg-[#55B5F0] text-white shadow-2xs'
                : 'bg-[#F2F9FF] text-[#18324A] border border-[#D9EDFC]'
            }`}
          >
            All Categories
          </button>
          {EXPENSE_CATEGORIES.map((c) => (
            <button
              key={c.id}
              onClick={() => setSelectedCategory(c.id)}
              className={`flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                selectedCategory === c.id
                  ? 'bg-[#55B5F0] text-white shadow-2xs'
                  : 'bg-[#F2F9FF] text-[#18324A] border border-[#D9EDFC]'
              }`}
            >
              <span>{c.icon}</span>
              <span>{c.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Expenses Table */}
      <div className="bg-white border border-[#D9EDFC] rounded-2xl shadow-xs overflow-hidden">
        {/* Multi-Select Bulk Action Bar */}
        {validSelectedIds.length > 0 && (
          <div className="px-4 sm:px-5 py-3 bg-red-50/80 border-b border-red-200 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-white border border-red-200 font-bold text-[#18324A]">
                {validSelectedIds.length} {validSelectedIds.length === 1 ? 'expense' : 'expenses'} selected
              </span>
              <span className="font-mono-numbers font-extrabold text-[#18324A]">
                Total: {formatCurrency(selectedExpensesTotal, settings.currency)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  posAudio.playClick();
                  setSelectedExpenseIds([]);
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
                    totalAmount: selectedExpensesTotal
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

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F2F9FF] border-b border-[#D9EDFC] text-[#718096] font-bold">
                <th className="p-3.5 pl-4 w-10">
                  <input
                    type="checkbox"
                    aria-label="Select all expenses"
                    checked={allFilteredSelected}
                    disabled={filteredExpenses.length === 0}
                    onChange={toggleSelectAllFiltered}
                    className="w-4 h-4 rounded accent-[#55B5F0] cursor-pointer disabled:opacity-40"
                  />
                </th>
                <th className="p-3.5 pl-2">Date</th>
                <th className="p-3.5">Category</th>
                <th className="p-3.5">Description</th>
                <th className="p-3.5">Paid To</th>
                <th className="p-3.5">Payment Method</th>
                <th className="p-3.5 text-right">Amount</th>
                <th className="p-3.5 text-right pr-5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D9EDFC]/60">
              {filteredExpenses.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-[#718096]">
                    No expenses logged for this filter. Click "Add New Expense" to record outlays.
                  </td>
                </tr>
              ) : (
                filteredExpenses.map((exp) => {
                  const isChecked = selectedIdSet.has(exp.id);
                  return (
                    <tr
                      key={exp.id}
                      className={`transition-colors ${
                        isChecked ? 'bg-red-50/40 hover:bg-red-50/60' : 'hover:bg-[#F2F9FF]/40'
                      }`}
                    >
                      <td className="p-3.5 pl-4 w-10">
                        <input
                          type="checkbox"
                          aria-label={`Select expense ${exp.description}`}
                          checked={isChecked}
                          onChange={() => toggleSelectExpense(exp.id)}
                          className="w-4 h-4 rounded accent-[#55B5F0] cursor-pointer"
                        />
                      </td>
                      <td className="p-3.5 pl-2 text-[#718096]">{formatDateTime(exp.date)}</td>
                      <td className="p-3.5 font-bold text-[#18324A]">{exp.categoryName}</td>
                      <td className="p-3.5 text-[#18324A]">{exp.description}</td>
                      <td className="p-3.5 text-[#718096]">{exp.paidTo || '—'}</td>
                      <td className="p-3.5">
                        <span className="uppercase text-[10px] font-bold bg-[#B9E3FF]/30 text-[#18324A] px-2 py-0.5 rounded-full border border-[#78C7F7]/60">
                          {exp.paymentMethod}
                        </span>
                      </td>
                      <td className="p-3.5 text-right font-mono-numbers font-extrabold text-sm text-[#18324A]">
                        {formatCurrency(exp.amount, settings.currency)}
                      </td>
                      <td className="p-3.5 text-right pr-5">
                        <button
                          type="button"
                          onClick={() => {
                            posAudio.playClick();
                            setDeleteTarget({ mode: 'single', expense: exp });
                          }}
                          className="p-1.5 rounded-lg border border-red-200 bg-white text-[#E85D5D] hover:bg-red-50 transition-colors cursor-pointer"
                          title="Remove Expense (6-Digit PIN)"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Expense Modal */}
      {isAddModalOpen && (
        <AddExpenseModal
          settings={settings}
          onClose={() => setIsAddModalOpen(false)}
          onSave={async (exp) => {
            posAudio.playCheckoutSuccess();
            await onSaveExpense(exp);
            setIsAddModalOpen(false);
          }}
        />
      )}

      {/* 6-Digit PIN Protected Delete Expense Modal */}
      <DeleteSalePinModal
        isOpen={Boolean(deleteTarget)}
        mode={deleteTarget?.mode || 'single'}
        selectedCount={deleteTarget?.mode === 'multiple' ? deleteTarget.ids.length : undefined}
        entitySingular="Expense"
        entityPlural="Expenses"
        targetLabel={
          deleteTarget?.mode === 'all'
            ? `All ${expenses.length} Expense Record${expenses.length === 1 ? '' : 's'}`
            : deleteTarget?.mode === 'multiple'
              ? `${deleteTarget.ids.length} Selected Expense${deleteTarget.ids.length === 1 ? '' : 's'} (${formatCurrency(
                  deleteTarget.totalAmount,
                  settings.currency
                )})`
              : deleteTarget?.mode === 'single'
                ? `${deleteTarget.expense.categoryName} · ${formatCurrency(deleteTarget.expense.amount, settings.currency)}`
                : ''
        }
        targetSubtext={
          deleteTarget?.mode === 'all'
            ? 'Permanently clears all expense entries from this device and synced cloud devices.'
            : deleteTarget?.mode === 'multiple'
              ? 'Permanently clears the selected expense entries from this device and synced cloud devices.'
              : deleteTarget?.mode === 'single'
                ? `${deleteTarget.expense.description} · ${formatDateTime(deleteTarget.expense.date)}`
                : undefined
        }
        expectedPin={settings.salesDeletePin || '123456'}
        onClose={() => setDeleteTarget(null)}
        onVerifiedConfirm={async () => {
          if (!deleteTarget) return;
          if (deleteTarget.mode === 'all') {
            await onDeleteAllExpenses();
            setSelectedExpenseIds([]);
          } else if (deleteTarget.mode === 'multiple') {
            await onDeleteExpenses(deleteTarget.ids);
            setSelectedExpenseIds([]);
          } else {
            await onDeleteExpense(deleteTarget.expense.id);
            setSelectedExpenseIds((prev) => prev.filter((id) => id !== deleteTarget.expense.id));
          }
        }}
      />
    </div>
  );
};

// Sub-Component: Add Expense Modal
interface AddExpenseModalProps {
  settings: BusinessSettings;
  onClose: () => void;
  onSave: (expense: Expense) => Promise<void>;
}

const AddExpenseModal: React.FC<AddExpenseModalProps> = ({ settings, onClose, onSave }) => {
  const [category, setCategory] = useState<ExpenseCategory>('raw_materials');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'upi' | 'card' | 'bank_transfer'>('upi');
  const [paidTo, setPaidTo] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0 || !description.trim()) return;

    const catInfo = EXPENSE_CATEGORIES.find((c) => c.id === category);

    onSave({
      id: `exp-${Date.now()}`,
      date: new Date().toISOString(),
      category,
      categoryName: catInfo?.label || 'General Expense',
      amount: numAmount,
      paymentMethod,
      description: description.trim(),
      paidTo: paidTo.trim() || undefined
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white border border-[#D9EDFC] rounded-2xl max-w-md w-full shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 bg-[#F2F9FF] border-b border-[#D9EDFC]">
          <div>
            <h3 className="font-display font-bold text-lg text-[#18324A]">Log Business Expense</h3>
            <p className="text-xs text-[#718096]">Record operational outflows & supplies</p>
          </div>
          <button onClick={onClose} className="p-1.5 text-[#718096] hover:text-[#18324A]">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#18324A] mb-1">Expense Category *</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              className="w-full px-3 py-2 rounded-xl border border-[#D9EDFC] text-xs text-[#18324A]"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.icon} {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#18324A] mb-1">
              Amount Spent ({settings.currency}) *
            </label>
            <input
              type="number"
              step="0.01"
              min="1"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g. 1200"
              className="w-full px-3 py-2 rounded-xl border border-[#D9EDFC] text-sm font-mono-numbers font-bold text-[#18324A]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#18324A] mb-1">Description *</label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. 5kg Milk powder, butter & baking chocolate"
              className="w-full px-3 py-2 rounded-xl border border-[#D9EDFC] text-xs text-[#18324A]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#18324A] mb-1">Paid To (Vendor/Person)</label>
              <input
                type="text"
                value={paidTo}
                onChange={(e) => setPaidTo(e.target.value)}
                placeholder="e.g. Amrit Dairy"
                className="w-full px-3 py-2 rounded-xl border border-[#D9EDFC] text-xs text-[#18324A]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#18324A] mb-1">Payment Method</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as typeof paymentMethod)}
                className="w-full px-3 py-2 rounded-xl border border-[#D9EDFC] text-xs uppercase text-[#18324A]"
              >
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="card">Card</option>
                <option value="bank_transfer">Bank Transfer</option>
              </select>
            </div>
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
              className="px-6 py-2 bg-[#55B5F0] hover:bg-[#3FA6E8] text-white rounded-xl text-xs font-bold shadow-xs"
            >
              Save Expense
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
