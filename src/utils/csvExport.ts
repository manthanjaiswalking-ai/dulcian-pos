/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Product, Invoice, Expense, Category } from '../types';

// Helper to escape CSV cell
function escapeCSV(val: unknown): string {
  if (val === null || val === undefined) return '""';
  const str = String(val).replace(/"/g, '""');
  return `"${str}"`;
}

// Download CSV file in browser
export function triggerCSVDownload(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// 1. Export Products to CSV
export function exportProductsCSV(products: Product[], categories: Category[]): void {
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const headers = [
    'Product ID',
    'Product Name',
    'Category',
    'Selling Price',
    'Cost Price',
    'Track Stock (true/false)',
    'Stock Qty',
    'Min Stock Alert',
    'Description'
  ];

  const rows = products.map((p) => [
    escapeCSV(p.id),
    escapeCSV(p.name),
    escapeCSV(catMap.get(p.categoryId) || p.categoryId),
    p.price,
    p.costPrice,
    p.trackStock ? 'true' : 'false',
    p.stockQty,
    p.minStockAlert,
    escapeCSV(p.description || '')
  ]);

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  triggerCSVDownload(`dulcian_products_${new Date().toISOString().slice(0, 10)}.csv`, csv);
}

// 2. Parse Products from uploaded CSV
export function parseProductsCSV(
  csvText: string,
  categories: Category[]
): { valid: Product[]; errors: string[] } {
  const lines = csvText.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length < 2) {
    return { valid: [], errors: ['CSV file is empty or missing data rows.'] };
  }

  // Parse CSV line taking quotes into account
  const parseLine = (text: string): string[] => {
    const result: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (char === '"') {
        if (inQuotes && text[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        result.push(cur.trim());
        cur = '';
      } else {
        cur += char;
      }
    }
    result.push(cur.trim());
    return result;
  };

  const headerLine = parseLine(lines[0]).map((h) => h.toLowerCase());
  const nameIdx = headerLine.findIndex((h) => h.includes('name'));
  const catIdx = headerLine.findIndex((h) => h.includes('cat'));
  const priceIdx = headerLine.findIndex((h) => h.includes('sell') || h.includes('price'));
  const costIdx = headerLine.findIndex((h) => h.includes('cost'));
  const stockIdx = headerLine.findIndex((h) => h.includes('stock') && !h.includes('track') && !h.includes('alert'));
  const descIdx = headerLine.findIndex((h) => h.includes('desc'));

  if (nameIdx === -1 || priceIdx === -1) {
    return {
      valid: [],
      errors: ['Required columns "Product Name" and "Selling Price" not detected in CSV header.']
    };
  }

  const catMap = new Map(categories.map((c) => [c.name.toLowerCase(), c.id]));
  const defaultCatId = categories[0]?.id || 'cat-waffles';

  const validProducts: Product[] = [];
  const errors: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseLine(lines[i]);
    const name = cols[nameIdx]?.trim();
    if (!name) continue;

    const rawPrice = parseFloat(cols[priceIdx]);
    if (isNaN(rawPrice) || rawPrice <= 0) {
      errors.push(`Row ${i + 1}: Invalid selling price for "${name}".`);
      continue;
    }

    const rawCost = costIdx !== -1 ? parseFloat(cols[costIdx]) || Math.round(rawPrice * 0.4) : Math.round(rawPrice * 0.4);
    const rawStock = stockIdx !== -1 ? parseInt(cols[stockIdx], 10) || 50 : 50;
    const catName = catIdx !== -1 ? cols[catIdx]?.trim().toLowerCase() : '';
    const categoryId = (catName && catMap.get(catName)) || defaultCatId;
    const description = descIdx !== -1 ? cols[descIdx]?.trim() : '';

    validProducts.push({
      id: `prod-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      name,
      categoryId,
      price: rawPrice,
      costPrice: rawCost,
      gstRate: 0,
      trackStock: true,
      stockQty: rawStock,
      minStockAlert: 10,
      description,
      isAvailable: true
    });
  }

  return { valid: validProducts, errors };
}

// 3. Export Sales Report
export function exportSalesReportCSV(invoices: Invoice[]): void {
  const headers = [
    'Invoice Number',
    'Date & Time',
    'Order Type',
    'Customer Name',
    'Customer Phone',
    'Payment Method',
    'Payment Status',
    'Subtotal',
    'Discount',
    'Grand Total',
    'Estimated Cost',
    'Gross Profit'
  ];

  const rows = invoices.map((inv) => [
    escapeCSV(inv.invoiceNumber),
    escapeCSV(inv.date),
    escapeCSV(inv.orderType === 'takeaway' ? 'Takeaway' : 'Dine-In'),
    escapeCSV(inv.customerName || 'Walk-in'),
    escapeCSV(inv.customerPhone || ''),
    escapeCSV(inv.paymentMethod.toUpperCase()),
    escapeCSV(inv.paymentStatus.toUpperCase()),
    inv.subtotal,
    inv.totalDiscount,
    inv.grandTotal,
    inv.costTotal,
    inv.profit
  ]);

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  triggerCSVDownload(`dulcian_sales_${new Date().toISOString().slice(0, 10)}.csv`, csv);
}

// 4. Export Inventory & Stock Valuation Report
export function exportInventoryValuationCSV(products: Product[], categories: Category[]): void {
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const headers = [
    'Product Name',
    'Category',
    'Stock Quantity',
    'Unit Cost (₹)',
    'Unit Selling Price (₹)',
    'Total Inventory Valuation (Cost ₹)',
    'Total Retail Value (Sales ₹)',
    'Low Stock Status'
  ];

  const rows = products.map((p) => {
    const isLow = p.trackStock && p.stockQty <= p.minStockAlert;
    const totalCost = p.trackStock ? p.stockQty * p.costPrice : 0;
    const totalSales = p.trackStock ? p.stockQty * p.price : 0;

    return [
      escapeCSV(p.name),
      escapeCSV(catMap.get(p.categoryId) || 'General'),
      p.trackStock ? p.stockQty : 'Untracked',
      p.costPrice,
      p.price,
      totalCost,
      totalSales,
      isLow ? 'LOW STOCK ALERT' : 'Normal'
    ];
  });

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  triggerCSVDownload(`dulcian_inventory_valuation_${new Date().toISOString().slice(0, 10)}.csv`, csv);
}

// 5. Export Expenses Report
export function exportExpensesCSV(expenses: Expense[]): void {
  const headers = ['Date', 'Category', 'Description', 'Amount (₹)', 'Payment Method', 'Paid To'];
  const rows = expenses.map((e) => [
    escapeCSV(e.date),
    escapeCSV(e.categoryName),
    escapeCSV(e.description),
    e.amount,
    escapeCSV(e.paymentMethod.toUpperCase()),
    escapeCSV(e.paidTo || '')
  ]);

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  triggerCSVDownload(`dulcian_expenses_${new Date().toISOString().slice(0, 10)}.csv`, csv);
}
