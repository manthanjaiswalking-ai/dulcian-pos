/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  CartItem,
  Category,
  Combo,
  ComboCartSelection,
  ComboOptionItem,
  Product
} from '../types';

export interface ComboAvailabilityResult {
  available: boolean;
  status: 'active' | 'inactive' | 'scheduled' | 'expired' | 'outside_hours';
  reason?: string;
}

function toLocalDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseTimeToMinutes(hhmm: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function isComboAvailableNow(
  combo: Combo,
  now: Date = new Date()
): ComboAvailabilityResult {
  if (!combo.isActive) {
    return { available: false, status: 'inactive', reason: 'Paused by admin' };
  }

  const today = toLocalDateStr(now);
  const startDate = combo.startDate?.trim();
  const endDate = combo.endDate?.trim();

  if (startDate && today < startDate) {
    return {
      available: false,
      status: 'scheduled',
      reason: `Starts ${startDate}`
    };
  }
  if (endDate && today > endDate) {
    return {
      available: false,
      status: 'expired',
      reason: `Ended ${endDate}`
    };
  }

  const startTime = combo.startTime?.trim();
  const endTime = combo.endTime?.trim();
  if (startTime || endTime) {
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const sMin = startTime ? parseTimeToMinutes(startTime) : 0;
    const eMin = endTime ? parseTimeToMinutes(endTime) : 23 * 60 + 59;

    if (sMin !== null && eMin !== null) {
      const within =
        sMin <= eMin
          ? nowMin >= sMin && nowMin <= eMin
          : nowMin >= sMin || nowMin <= eMin; // overnight window support

      if (!within) {
        return {
          available: false,
          status: 'outside_hours',
          reason: `Valid ${startTime || '00:00'} – ${endTime || '23:59'}`
        };
      }
    }
  }

  return { available: true, status: 'active' };
}

export function getComboBasePrice(combo: Combo, variationId?: string): number {
  if (variationId && Array.isArray(combo.variations)) {
    const found = combo.variations.find((v) => v.id === variationId);
    if (found) return Math.max(0, Number(found.price) || 0);
  }
  return Math.max(0, Number(combo.basePrice) || 0);
}

export function calculateComboUnitPrice(
  combo: Combo,
  variationId: string | undefined,
  selectedItems: Pick<ComboOptionItem, 'extraCharge'>[]
): number {
  const base = getComboBasePrice(combo, variationId);
  const upgrades = selectedItems.reduce(
    (sum, item) => sum + Math.max(0, Number(item.extraCharge) || 0),
    0
  );
  return Math.max(0, base + upgrades);
}

/**
 * Extracts total sold/deducted product quantities from an array of CartItems,
 * automatically expanding combo component items (`comboSelections`).
 */
export function extractProductQuantitiesFromItems(items: CartItem[]): Map<string, number> {
  const qtyMap = new Map<string, number>();

  for (const item of items || []) {
    const lineQty = Math.max(0, Number(item.quantity) || 0);
    if (lineQty <= 0) continue;

    if (item.isCombo && Array.isArray(item.comboSelections) && item.comboSelections.length > 0) {
      for (const sel of item.comboSelections) {
        if (!sel.productId) continue;
        const selQty = Math.max(1, Number(sel.quantity) || 1);
        qtyMap.set(sel.productId, (qtyMap.get(sel.productId) || 0) + selQty * lineQty);
      }
    } else if (item.productId) {
      qtyMap.set(item.productId, (qtyMap.get(item.productId) || 0) + lineQty);
    }
  }

  return qtyMap;
}

/**
 * Checks whether a combo option's underlying product is available & has enough stock
 * given what is already in the cart and current modal selections.
 */
export function getAvailableStockForProduct(
  product: Product | undefined,
  cartItems: CartItem[] = [],
  pendingQtyMap: Map<string, number> = new Map()
): { canSelect: boolean; remainingStock: number; reason?: string } {
  if (!product) {
    return { canSelect: false, remainingStock: 0, reason: 'Item removed' };
  }
  if (!product.isAvailable) {
    return { canSelect: false, remainingStock: 0, reason: 'Unavailable' };
  }
  if (!product.trackStock) {
    return { canSelect: true, remainingStock: Infinity };
  }

  const inCartMap = extractProductQuantitiesFromItems(cartItems);
  const inCart = inCartMap.get(product.id) || 0;
  const pending = pendingQtyMap.get(product.id) || 0;
  const remaining = Math.max(0, (product.stockQty || 0) - inCart - pending);

  if (remaining <= 0) {
    return { canSelect: false, remainingStock: 0, reason: 'Out of stock' };
  }
  return { canSelect: true, remainingStock: remaining };
}

export interface ReportedItemSale {
  productId: string;
  productName: string;
  categoryName: string;
  qty: number;
  revenue: number;
  cost: number;
}

/**
 * Expands invoice line items into individual product sale rows for accurate
 * item-wise and category-wise reporting—even when items are sold inside combos.
 * Allocates combo line net revenue proportionally across its selected items
 * so total reported item revenue matches total bill subtotal/net exactly.
 */
export function expandInvoiceItemsForReporting(
  items: CartItem[],
  products: Product[],
  categories: Category[]
): ReportedItemSale[] {
  const productById = new Map(products.map((p) => [p.id, p]));
  const categoryById = new Map(categories.map((c) => [c.id, c.name]));
  const results: ReportedItemSale[] = [];

  for (const item of items || []) {
    const qty = Math.max(0, Number(item.quantity) || 0);
    if (qty <= 0) continue;

    const lineNetRevenue = Math.max(
      0,
      Number(item.unitPrice || 0) * qty - Number(item.itemDiscount || 0)
    );

    if (item.isCombo && Array.isArray(item.comboSelections) && item.comboSelections.length > 0) {
      const weights = item.comboSelections.map((sel) => {
        const prod = productById.get(sel.productId);
        const selQty = Math.max(1, Number(sel.quantity) || 1);
        const baseWeight = prod
          ? Math.max(1, Number(prod.price) || 1)
          : Math.max(1, Number(sel.costPrice || 10) * 2.5);
        return (baseWeight + Math.max(0, Number(sel.extraCharge) || 0)) * selQty;
      });
      const totalWeight = weights.reduce((s, w) => s + w, 0) || 1;

      item.comboSelections.forEach((sel: ComboCartSelection, idx: number) => {
        const selQty = Math.max(1, Number(sel.quantity) || 1) * qty;
        const prod = productById.get(sel.productId);
        const resolvedCatName =
          (prod && categoryById.get(prod.categoryId)) ||
          sel.categoryName ||
          'Combo Items';
        const allocatedRevenue = (lineNetRevenue * weights[idx]) / totalWeight;
        const selCost =
          (prod ? Number(prod.costPrice || 0) : Number(sel.costPrice || 0)) * selQty;

        results.push({
          productId: sel.productId,
          productName: prod?.name || sel.productName,
          categoryName: resolvedCatName,
          qty: selQty,
          revenue: allocatedRevenue,
          cost: selCost
        });
      });
    } else {
      const prod = productById.get(item.productId);
      const resolvedCatName =
        (prod && categoryById.get(prod.categoryId)) ||
        item.categoryName ||
        'Uncategorized';
      results.push({
        productId: item.productId,
        productName: item.productName,
        categoryName: resolvedCatName,
        qty,
        revenue: lineNetRevenue,
        cost: Number(item.costPrice || 0) * qty
      });
    }
  }

  return results;
}

export function formatComboScheduleLabel(combo: Combo): string {
  const parts: string[] = [];
  if (combo.startDate || combo.endDate) {
    parts.push(`${combo.startDate || 'Any'} to ${combo.endDate || 'Ongoing'}`);
  }
  if (combo.startTime || combo.endTime) {
    parts.push(`${combo.startTime || '00:00'}–${combo.endTime || '23:59'}`);
  }
  return parts.length > 0 ? parts.join(' · ') : 'Always available';
}
