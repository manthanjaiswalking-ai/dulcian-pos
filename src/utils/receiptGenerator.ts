/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { Invoice, BusinessSettings, CartItem, OrderType } from '../types';

export function formatOrderTypeLabel(orderType?: OrderType): string {
  return orderType === 'takeaway' ? 'Takeaway' : 'Dine-In';
}

export interface CartItemPriceBreakdown {
  baseUnitPrice: number;
  baseLineTotal: number;
  addonsUnitTotal: number;
  addonsLineTotal: number;
  lineTotal: number;
  hasAddons: boolean;
}

// Separate base item price from add-ons so final bills display each add-on price individually
export function getCartItemPriceBreakdown(item: CartItem): CartItemPriceBreakdown {
  const addons = item.selectedAddons || [];
  const addonsUnitTotal = addons.reduce((sum, a) => sum + Number(a.price || 0), 0);
  const baseUnitPrice = Math.max(0, Number(item.unitPrice || 0) - addonsUnitTotal);
  const qty = Number(item.quantity || 1);
  return {
    baseUnitPrice,
    baseLineTotal: baseUnitPrice * qty,
    addonsUnitTotal,
    addonsLineTotal: addonsUnitTotal * qty,
    lineTotal: Number(item.unitPrice || 0) * qty,
    hasAddons: addons.length > 0
  };
}

export const APP_LOGO_URL = './assets/aistudio/5DCD2C6B-07AB-4F4B-B5F6-E878CDF18A9D_da1dd657.WEBP';
export const INVOICE_BW_LOGO_URL = './assets/dulcian-logo-bw.png';

let cachedBwLogoDataUrl: string | null = null;

// Preload the black-and-white no-background logo as a base64 PNG data URL for instant printing & PDF embedding
export async function loadInvoiceBwLogoDataUrl(): Promise<string> {
  if (cachedBwLogoDataUrl) return cachedBwLogoDataUrl;
  try {
    const response = await fetch(INVOICE_BW_LOGO_URL);
    if (!response.ok) return '';
    const blob = await response.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => reject(new Error('Failed to read logo blob'));
      reader.readAsDataURL(blob);
    });
    if (dataUrl) {
      cachedBwLogoDataUrl = dataUrl;
    }
    return dataUrl;
  } catch (err) {
    console.error('Error loading B&W invoice logo:', err);
    return '';
  }
}

export function formatCurrency(amount: number, currency: string = '₹'): string {
  return `${currency}${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

// ASCII-safe currency formatter for built-in PDF fonts (avoids broken ₹ glyph in jsPDF Helvetica/Courier)
function formatPdfCurrency(amount: number, currency: string = '₹'): string {
  const prefix = currency === '₹' ? 'Rs. ' : `${currency}`;
  return `${prefix}${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

export function formatDateTime(isoString: string): string {
  try {
    const d = new Date(isoString);
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  } catch {
    return isoString;
  }
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Generate UPI QR Code URL for instant scanning
export async function generateUPIQRCode(
  upiId: string,
  businessName: string,
  amount: number,
  invoiceNo: string
): Promise<string> {
  try {
    const cleanUpi = encodeURIComponent(upiId.trim());
    const cleanName = encodeURIComponent(businessName.trim());
    const cleanNote = encodeURIComponent(`Bill ${invoiceNo} Dulcian`);
    const cleanAmount = amount.toFixed(2);

    const upiUri = `upi://pay?pa=${cleanUpi}&pn=${cleanName}&am=${cleanAmount}&cu=INR&tn=${cleanNote}`;
    return await QRCode.toDataURL(upiUri, {
      margin: 1,
      width: 180,
      color: {
        dark: '#18324A',
        light: '#FFFFFF'
      }
    });
  } catch (err) {
    console.error('Error generating UPI QR code:', err);
    return '';
  }
}

function hasRegisteredLoyaltyOnInvoice(invoice: Invoice): boolean {
  return Boolean(
    invoice.customerPhone &&
      invoice.customerPhone.trim().length > 0 &&
      ((invoice.loyaltyPointsEarned || 0) > 0 || (invoice.loyaltyPointsRedeemed || 0) > 0)
  );
}

// Build standalone printable HTML for 80mm thermal, 58mm mini thermal, or A4 tax invoice
export function buildPrintableInvoiceHTML(
  invoice: Invoice,
  settings: BusinessSettings,
  format: '80mm' | '58mm' | 'a4',
  qrCodeDataUrl: string = '',
  logoDataUrl: string = ''
): string {
  const showLoyalty = hasRegisteredLoyaltyOnInvoice(invoice);
  const orderTypeLabel = formatOrderTypeLabel(invoice.orderType);
  const loyaltyRate = settings.loyaltyRatePercent ?? 5;
  const ptsRedeemed = invoice.loyaltyPointsRedeemed || 0;
  const ptsDiscount = invoice.loyaltyDiscount || 0;
  const ptsEarned = invoice.loyaltyPointsEarned || 0;
  const ptsBalance = invoice.loyaltyPointsBalanceAfter;
  const resolvedLogoSrc =
    logoDataUrl ||
    (typeof window !== 'undefined'
      ? new URL(INVOICE_BW_LOGO_URL, window.location.href).href
      : INVOICE_BW_LOGO_URL);

  if (format === 'a4') {
    const rowsHtml = invoice.items
      .map((item) => {
        const { baseUnitPrice, baseLineTotal, hasAddons } = getCartItemPriceBreakdown(item);
        const addons = item.selectedAddons || [];
        const baseBorder = hasAddons ? 'border-bottom:1px dashed #edf4fa;' : 'border-bottom:1px solid #e5eef5;';
        const mainRow = `
        <tr>
          <td style="padding:8px 6px;${baseBorder}">
            <div style="font-weight:700;color:#18324A;">${escapeHtml(item.productName)}</div>
            ${item.selectedVariant ? `<div style="font-size:11px;color:#718096;">Size: ${escapeHtml(item.selectedVariant.name)}</div>` : ''}
            ${item.comboVariationName ? `<div style="font-size:11px;color:#718096;">Plan: ${escapeHtml(item.comboVariationName)}</div>` : ''}
            ${
              item.isCombo && item.comboSelections && item.comboSelections.length > 0
                ? `<div style="margin-top:3px;padding-left:8px;border-left:2px solid #D9EDFC;">${item.comboSelections
                    .map(
                      (sel) =>
                        `<div style="font-size:11px;color:#475569;">• ${sel.quantity > 1 ? `${sel.quantity}× ` : ''}${escapeHtml(sel.productName)}${
                          sel.extraCharge > 0
                            ? ` (+${escapeHtml(formatCurrency(sel.extraCharge, settings.currency))} incl.)`
                            : ''
                        }</div>`
                    )
                    .join('')}</div>`
                : ''
            }
            ${item.note ? `<div style="font-size:10px;font-style:italic;color:#55B5F0;margin-top:2px;">Note: ${escapeHtml(item.note)}</div>` : ''}
          </td>
          <td style="padding:8px 6px;${baseBorder}text-align:right;">${escapeHtml(formatCurrency(baseUnitPrice, settings.currency))}</td>
          <td style="padding:8px 6px;${baseBorder}text-align:center;font-weight:700;">${item.quantity}</td>
          <td style="padding:8px 6px;${baseBorder}text-align:right;font-weight:700;">${escapeHtml(formatCurrency(baseLineTotal, settings.currency))}</td>
        </tr>`;

        const addonRows = addons
          .map((addon, aIdx) => {
            const isLastAddon = aIdx === addons.length - 1;
            const addonBorder = isLastAddon
              ? 'border-bottom:1px solid #e5eef5;'
              : 'border-bottom:1px dashed #edf4fa;';
            return `
        <tr style="background:#fafdff;">
          <td style="padding:5px 6px 5px 18px;${addonBorder}font-size:11px;color:#475569;">
            + Add-on: ${escapeHtml(addon.name)}
          </td>
          <td style="padding:5px 6px;${addonBorder}text-align:right;font-size:11px;color:#475569;">${escapeHtml(formatCurrency(addon.price, settings.currency))}</td>
          <td style="padding:5px 6px;${addonBorder}text-align:center;font-size:11px;color:#475569;">${item.quantity}</td>
          <td style="padding:5px 6px;${addonBorder}text-align:right;font-size:11px;font-weight:600;color:#18324A;">${escapeHtml(formatCurrency(addon.price * item.quantity, settings.currency))}</td>
        </tr>`;
          })
          .join('');

        return mainRow + addonRows;
      })
      .join('');

    return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Invoice #${escapeHtml(invoice.invoiceNumber)} - ${escapeHtml(settings.businessName)}</title>
  <style>
    @page { size: A4; margin: 12mm; }
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #18324A; margin: 0; padding: 16px; background: #fff; font-size: 13px; }
    .header { display: flex; justify-content: space-between; border-bottom: 2px solid #D9EDFC; padding-bottom: 14px; margin-bottom: 16px; }
    .brand { font-size: 24px; font-weight: 800; margin: 0; color: #18324A; }
    .muted { color: #64748b; font-size: 12px; margin: 2px 0; }
    .bill-to { background: #F2F9FF; border: 1px solid #D9EDFC; border-radius: 8px; padding: 10px 14px; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
    th { text-align: left; font-size: 11px; text-transform: uppercase; color: #64748b; border-bottom: 2px solid #cbd5e1; padding: 8px 6px; }
    .summary-row { display: flex; justify-content: space-between; align-items: flex-start; border-top: 2px solid #cbd5e1; padding-top: 12px; }
    .totals { width: 260px; }
    .totals .line { display: flex; justify-content: space-between; padding: 3px 0; font-size: 12px; color: #475569; }
    .totals .grand { display: flex; justify-content: space-between; padding-top: 8px; margin-top: 6px; border-top: 1px solid #cbd5e1; font-size: 16px; font-weight: 800; color: #18324A; }
    .loyalty-box { margin-top: 18px; padding: 12px 14px; background: #F2F9FF; border: 1px solid #78C7F7; border-radius: 10px; display: flex; justify-content: space-between; align-items: center; }
    .footer { text-align: center; margin-top: 24px; font-size: 11px; color: #64748b; border-top: 1px dashed #cbd5e1; padding-top: 10px; }
  </style>
</head>
<body>
  <div class="header">
    <div style="display:flex;align-items:flex-start;gap:14px;">
      ${resolvedLogoSrc ? `<img src="${resolvedLogoSrc}" alt="${escapeHtml(settings.businessName)}" style="width:82px;height:auto;object-fit:contain;background:#fff;display:block;flex-shrink:0;" />` : ''}
      <div>
        <h1 class="brand">${escapeHtml(settings.businessName)}</h1>
        <div class="muted" style="font-style:italic;">${escapeHtml(settings.tagline)}</div>
        <div class="muted">${escapeHtml(settings.address)}</div>
        <div class="muted">${escapeHtml(settings.city)}</div>
        <div class="muted">Phone: ${escapeHtml(settings.phone)}</div>
        ${settings.fssai ? `<div class="muted">FSSAI Lic: ${escapeHtml(settings.fssai)}</div>` : ''}
      </div>
    </div>
    <div style="text-align:right;">
      <div style="font-size:18px;font-weight:800;color:#55B5F0;">INVOICE</div>
      <div style="font-weight:700;font-size:14px;margin-top:4px;">#${escapeHtml(invoice.invoiceNumber)}</div>
      <div class="muted">${escapeHtml(formatDateTime(invoice.date))}</div>
      <div style="font-size:12px;font-weight:700;color:#22A06B;margin-top:4px;">Payment: ${escapeHtml(invoice.paymentMethod.toUpperCase())} (${escapeHtml(invoice.paymentStatus.toUpperCase())})</div>
      <div style="display:inline-block;margin-top:5px;padding:2px 8px;border-radius:6px;background:#F2F9FF;border:1px solid #78C7F7;font-size:11px;font-weight:800;color:#18324A;text-transform:uppercase;">Order Type: ${escapeHtml(orderTypeLabel)}</div>
    </div>
  </div>

  <div class="bill-to">
    <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#64748b;">Billed To</div>
    <div style="font-weight:700;font-size:14px;margin-top:2px;">${escapeHtml(invoice.customerName || 'Walk-in Guest')}</div>
    ${invoice.customerPhone ? `<div class="muted">Mobile: ${escapeHtml(invoice.customerPhone)}</div>` : ''}
  </div>

  <table>
    <thead>
      <tr>
        <th>Item Description</th>
        <th style="text-align:right;">Rate</th>
        <th style="text-align:center;">Qty</th>
        <th style="text-align:right;">Amount</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>

  <div class="summary-row">
    <div style="max-width:280px;">
      <div style="font-weight:700;font-size:12px;margin-bottom:4px;">Terms & Conditions:</div>
      <div class="muted">1. Goods once sold will not be taken back.</div>
      <div class="muted">2. Freshly prepared artisanal food best consumed immediately.</div>
      ${qrCodeDataUrl ? `<div style="margin-top:10px;display:flex;align-items:center;gap:10px;"><img src="${qrCodeDataUrl}" width="72" height="72" style="border:1px solid #D9EDFC;border-radius:6px;" /><span class="muted">Scan & Pay via any UPI App</span></div>` : ''}
    </div>
    <div class="totals">
      <div class="line"><span>Subtotal:</span><span>${escapeHtml(formatCurrency(invoice.subtotal, settings.currency))}</span></div>
      ${invoice.totalDiscount > 0 ? `<div class="line" style="color:#22A06B;font-weight:700;"><span>Discount:</span><span>-${escapeHtml(formatCurrency(invoice.totalDiscount, settings.currency))}</span></div>` : ''}
      ${ptsDiscount > 0 ? `<div class="line" style="color:#22A06B;font-weight:700;"><span>Royalty Pts Redeemed (${ptsRedeemed.toFixed(2)} pts):</span><span>-${escapeHtml(formatCurrency(ptsDiscount, settings.currency))}</span></div>` : ''}
      <div class="grand"><span>Grand Total:</span><span style="color:#55B5F0;">${escapeHtml(formatCurrency(invoice.grandTotal, settings.currency))}</span></div>
    </div>
  </div>

  ${
    showLoyalty
      ? `<div class="loyalty-box">
          <div>
            <div style="font-weight:800;font-size:13px;">★ DULCIAN Royalty Points (${loyaltyRate}% Reward)</div>
            <div class="muted">Linked to mobile ${escapeHtml(invoice.customerPhone || '')} · Redeemable on your next order (1 pt = ${escapeHtml(settings.currency)}1)</div>
          </div>
          <div style="display:flex;gap:16px;text-align:right;">
            ${ptsRedeemed > 0 ? `<div><div style="font-size:10px;color:#64748b;text-transform:uppercase;">Redeemed</div><div style="font-weight:700;color:#E85D5D;">-${ptsRedeemed.toFixed(2)} pts</div></div>` : ''}
            <div><div style="font-size:10px;color:#64748b;text-transform:uppercase;">Earned Now</div><div style="font-weight:700;color:#22A06B;">+${ptsEarned.toFixed(2)} pts</div></div>
            ${ptsBalance !== undefined ? `<div style="padding-left:12px;border-left:1px solid #cbd5e1;"><div style="font-size:10px;color:#64748b;text-transform:uppercase;">Next Order Balance</div><div style="font-weight:800;font-size:14px;">${ptsBalance.toFixed(2)} pts (${escapeHtml(formatCurrency(ptsBalance, settings.currency))})</div></div>` : ''}
          </div>
        </div>`
      : ''
  }

  <div class="footer">Thank you for visiting ${escapeHtml(settings.businessName)}! Please visit again soon.</div>
</body>
</html>`;
  }

  // Thermal 80mm / 58mm HTML
  const paperWidth = format === '58mm' ? '58mm' : '80mm';
  const fontSize = format === '58mm' ? '10px' : '11px';

  const itemsHtml = invoice.items
    .map((item) => {
      const { baseLineTotal } = getCartItemPriceBreakdown(item);
      const addonRowsHtml =
        item.selectedAddons && item.selectedAddons.length > 0
          ? item.selectedAddons
              .map(
                (a) => `
        <div style="display:flex;justify-content:space-between;gap:4px;font-size:9px;color:#333;padding-left:6px;margin-top:1px;">
          <span style="flex:1;word-break:break-word;">+ ${escapeHtml(a.name)}</span>
          <span style="width:24px;text-align:center;">${item.quantity}</span>
          <span style="min-width:58px;text-align:right;">${escapeHtml(formatCurrency(a.price * item.quantity, settings.currency))}</span>
        </div>`
              )
              .join('')
          : '';

      return `
      <div style="margin-bottom:5px;">
        <div style="display:flex;justify-content:space-between;gap:4px;">
          <span style="flex:1;font-weight:600;word-break:break-word;">${escapeHtml(item.productName)}</span>
          <span style="width:24px;text-align:center;">${item.quantity}</span>
          <span style="min-width:58px;text-align:right;">${escapeHtml(formatCurrency(baseLineTotal, settings.currency))}</span>
        </div>
        ${item.selectedVariant ? `<div style="font-size:9px;color:#444;padding-left:4px;">• ${escapeHtml(item.selectedVariant.name)}</div>` : ''}
        ${item.comboVariationName ? `<div style="font-size:9px;color:#444;padding-left:4px;">• Plan: ${escapeHtml(item.comboVariationName)}</div>` : ''}
        ${
          item.isCombo && item.comboSelections && item.comboSelections.length > 0
            ? item.comboSelections
                .map(
                  (sel) =>
                    `<div style="font-size:9px;color:#333;padding-left:8px;">- ${sel.quantity > 1 ? `${sel.quantity}× ` : ''}${escapeHtml(sel.productName)}${
                      sel.extraCharge > 0
                        ? ` (+${escapeHtml(formatCurrency(sel.extraCharge, settings.currency))})`
                        : ''
                    }</div>`
                )
                .join('')
            : ''
        }
        ${addonRowsHtml}
      </div>`;
    })
    .join('');

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Receipt #${escapeHtml(invoice.invoiceNumber)} - ${escapeHtml(settings.businessName)}</title>
  <style>
    @page { size: ${paperWidth} auto; margin: 2mm; }
    * { box-sizing: border-box; }
    body { font-family: 'Courier New', Courier, monospace; width: ${paperWidth}; max-width: 100%; margin: 0 auto; padding: 6px; color: #000; background: #fff; font-size: ${fontSize}; line-height: 1.3; }
    .center { text-align: center; }
    .divider { border-bottom: 1px dashed #000; padding-bottom: 6px; margin-bottom: 6px; }
    .row { display: flex; justify-content: space-between; margin: 2px 0; }
    .bold { font-weight: 700; }
  </style>
</head>
<body>
  <div class="center divider">
    ${resolvedLogoSrc ? `<img src="${resolvedLogoSrc}" alt="${escapeHtml(settings.businessName)}" style="width:${format === '58mm' ? '96px' : '124px'};height:auto;display:block;margin:0 auto 6px;background:#fff;object-fit:contain;" />` : ''}
    <div style="font-size:15px;font-weight:800;">${escapeHtml(settings.businessName)}</div>
    <div style="font-size:10px;">${escapeHtml(settings.tagline)}</div>
    <div style="font-size:9px;margin-top:3px;">${escapeHtml(settings.address)}</div>
    <div style="font-size:9px;">Ph: ${escapeHtml(settings.phone)}</div>
    ${settings.fssai ? `<div style="font-size:9px;">FSSAI: ${escapeHtml(settings.fssai)}</div>` : ''}
  </div>

  <div class="divider">
    <div class="row"><span>Bill No: ${escapeHtml(invoice.invoiceNumber)}</span><span>${escapeHtml(invoice.paymentMethod.toUpperCase())}</span></div>
    <div class="row bold" style="font-size:10px;"><span>Order Type:</span><span>${escapeHtml(orderTypeLabel.toUpperCase())}</span></div>
    <div style="font-size:9px;">${escapeHtml(formatDateTime(invoice.date))}</div>
    ${invoice.customerName || invoice.customerPhone ? `<div style="font-size:10px;">Cust: ${escapeHtml(invoice.customerName || 'Guest')}${invoice.customerPhone ? ` (${escapeHtml(invoice.customerPhone)})` : ''}</div>` : ''}
  </div>

  <div class="divider">
    <div class="row bold" style="margin-bottom:4px;">
      <span style="flex:1;">Item</span>
      <span style="width:24px;text-align:center;">Qty</span>
      <span style="min-width:58px;text-align:right;">Amt</span>
    </div>
    ${itemsHtml}
  </div>

  <div class="divider">
    <div class="row"><span>Subtotal:</span><span>${escapeHtml(formatCurrency(invoice.subtotal, settings.currency))}</span></div>
    ${invoice.totalDiscount > 0 ? `<div class="row"><span>Discount:</span><span>-${escapeHtml(formatCurrency(invoice.totalDiscount, settings.currency))}</span></div>` : ''}
    ${ptsDiscount > 0 ? `<div class="row bold"><span>Royalty Redeemed (${ptsRedeemed.toFixed(2)}):</span><span>-${escapeHtml(formatCurrency(ptsDiscount, settings.currency))}</span></div>` : ''}
    <div class="row bold" style="font-size:13px;border-top:1px solid #000;padding-top:4px;margin-top:4px;">
      <span>GRAND TOTAL:</span>
      <span>${escapeHtml(formatCurrency(invoice.grandTotal, settings.currency))}</span>
    </div>
    ${invoice.paymentMethod === 'cash' && invoice.amountReceived > 0 ? `<div class="row" style="font-size:9px;margin-top:3px;"><span>Cash Tendered:</span><span>${escapeHtml(formatCurrency(invoice.amountReceived, settings.currency))}</span></div>` : ''}
    ${invoice.paymentMethod === 'cash' && invoice.changeDue > 0 ? `<div class="row bold" style="font-size:9px;"><span>Change Returned:</span><span>${escapeHtml(formatCurrency(invoice.changeDue, settings.currency))}</span></div>` : ''}
  </div>

  ${
    showLoyalty
      ? `<div class="divider" style="font-size:10px;">
          <div class="center bold" style="margin-bottom:3px;">★ ROYALTY POINTS (${loyaltyRate}%) ★</div>
          ${ptsRedeemed > 0 ? `<div class="row"><span>Points Redeemed:</span><span class="bold">-${ptsRedeemed.toFixed(2)} pts</span></div>` : ''}
          <div class="row"><span>Points Earned (This Bill):</span><span class="bold">+${ptsEarned.toFixed(2)} pts</span></div>
          ${ptsBalance !== undefined ? `<div class="row bold" style="border-top:1px dotted #666;padding-top:3px;margin-top:3px;"><span>Redeemable Balance:</span><span>${ptsBalance.toFixed(2)} pts (${escapeHtml(formatCurrency(ptsBalance, settings.currency))})</span></div>` : ''}
          <div class="center" style="font-size:9px;margin-top:3px;">Redeemable on your next order! (1 pt = ${escapeHtml(settings.currency)}1)</div>
        </div>`
      : ''
  }

  <div class="center" style="padding-top:4px;">
    ${qrCodeDataUrl ? `<img src="${qrCodeDataUrl}" width="92" height="92" style="display:block;margin:0 auto 3px;" /><div style="font-size:9px;margin-bottom:6px;">SCAN TO PAY VIA UPI</div>` : ''}
    <div class="bold" style="font-size:10px;">Thank you for visiting ${escapeHtml(settings.businessName)}!</div>
    <div style="font-size:9px;">Please visit again soon</div>
    <div style="font-size:8px;margin-top:4px;color:#555;">*** END OF RECEIPT ***</div>
  </div>
</body>
</html>`;
}

// Reliable hidden-iframe Print engine (avoids fixed-modal/overflow clipping)
export function printInvoiceReceipt(
  invoice: Invoice,
  settings: BusinessSettings,
  format: '80mm' | '58mm' | 'a4',
  qrCodeDataUrl: string = '',
  logoDataUrl: string = ''
): boolean {
  try {
    const html = buildPrintableInvoiceHTML(invoice, settings, format, qrCodeDataUrl, logoDataUrl);

    // Clean up any leftover print iframe
    const existing = document.getElementById('dulcian-print-frame');
    if (existing) existing.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'dulcian-print-frame';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    document.body.appendChild(iframe);

    const frameDoc = iframe.contentWindow?.document;
    if (!frameDoc || !iframe.contentWindow) {
      iframe.remove();
      window.print();
      return false;
    }

    frameDoc.open();
    frameDoc.write(html);
    frameDoc.close();

    const triggerPrint = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        window.print();
      }
      setTimeout(() => {
        iframe.remove();
      }, 60000);
    };

    // Wait briefly so embedded QR image renders before print snapshot
    const imgs = frameDoc.images;
    if (imgs && imgs.length > 0) {
      let loaded = 0;
      const onImgDone = () => {
        loaded += 1;
        if (loaded >= imgs.length) {
          setTimeout(triggerPrint, 80);
        }
      };
      for (let i = 0; i < imgs.length; i++) {
        if (imgs[i].complete) {
          onImgDone();
        } else {
          imgs[i].onload = onImgDone;
          imgs[i].onerror = onImgDone;
        }
      }
    } else {
      setTimeout(triggerPrint, 100);
    }

    return true;
  } catch (err) {
    console.error('Print iframe failed, falling back to window.print():', err);
    try {
      window.print();
    } catch {
      // Ignore if print is blocked by sandbox
    }
    return false;
  }
}

// Client-side PDF Generator (works 100% offline even when browser/iframe blocks window.print())
export function downloadInvoicePDF(
  invoice: Invoice,
  settings: BusinessSettings,
  format: '80mm' | '58mm' | 'a4',
  qrCodeDataUrl: string = '',
  logoDataUrl: string = ''
): void {
  const showLoyalty = hasRegisteredLoyaltyOnInvoice(invoice);
  const orderTypeLabel = formatOrderTypeLabel(invoice.orderType);
  const loyaltyRate = settings.loyaltyRatePercent ?? 5;
  const ptsRedeemed = invoice.loyaltyPointsRedeemed || 0;
  const ptsDiscount = invoice.loyaltyDiscount || 0;
  const ptsEarned = invoice.loyaltyPointsEarned || 0;
  const ptsBalance = invoice.loyaltyPointsBalanceAfter;

  if (format === 'a4') {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    let y = 16;
    const textStartX = logoDataUrl ? 43 : 14;

    if (logoDataUrl) {
      try {
        doc.addImage(logoDataUrl, 'PNG', 14, 11, 25, 21.75);
      } catch {
        // Ignore logo draw error
      }
    }

    // Header
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(20);
    doc.setTextColor(24, 50, 74);
    doc.text(settings.businessName, textStartX, y);

    doc.setFontSize(14);
    doc.setTextColor(85, 181, 240);
    doc.text('INVOICE', pageW - 14, y, { align: 'right' });

    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(settings.tagline || '', textStartX, y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(24, 50, 74);
    doc.text(`#${invoice.invoiceNumber}`, pageW - 14, y, { align: 'right' });

    y += 4.5;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(settings.address || '', textStartX, y);
    doc.text(formatDateTime(invoice.date), pageW - 14, y, { align: 'right' });

    y += 4.5;
    doc.text(`${settings.city || ''}  |  Ph: ${settings.phone || ''}`, textStartX, y);
    doc.setTextColor(34, 160, 107);
    doc.setFont('helvetica', 'bold');
    doc.text(
      `Payment: ${invoice.paymentMethod.toUpperCase()} (${invoice.paymentStatus.toUpperCase()})`,
      pageW - 14,
      y,
      { align: 'right' }
    );

    y += 4.5;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    const metaLine = settings.fssai ? `FSSAI: ${settings.fssai}` : '';
    if (metaLine) {
      doc.text(metaLine, textStartX, y);
    }
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(24, 50, 74);
    doc.text(`Order Type: ${orderTypeLabel.toUpperCase()}`, pageW - 14, y, { align: 'right' });
    y += 5;

    if (logoDataUrl && y < 36) {
      y = 36;
    }

    doc.setDrawColor(217, 237, 252);
    doc.line(14, y, pageW - 14, y);
    y += 6;

    // Billed To Box
    doc.setFillColor(242, 249, 255);
    doc.roundedRect(14, y, pageW - 28, invoice.customerPhone ? 16 : 12, 2, 2, 'F');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('BILLED TO', 18, y + 4.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(24, 50, 74);
    doc.text(invoice.customerName || 'Walk-in Guest', 18, y + 9.5);
    if (invoice.customerPhone) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text(`Mobile: ${invoice.customerPhone}`, 18, y + 14);
      y += 21;
    } else {
      y += 17;
    }

    // Table Header
    doc.setFillColor(242, 249, 255);
    doc.rect(14, y, pageW - 28, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(24, 50, 74);
    doc.text('Item Description', 16, y + 5.5);
    doc.text('Rate', 132, y + 5.5, { align: 'right' });
    doc.text('Qty', 155, y + 5.5, { align: 'center' });
    doc.text('Amount', pageW - 16, y + 5.5, { align: 'right' });
    y += 11;

    // Items
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    invoice.items.forEach((item) => {
      if (y > 260) {
        doc.addPage();
        y = 18;
      }
      const { baseUnitPrice, baseLineTotal } = getCartItemPriceBreakdown(item);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(24, 50, 74);
      doc.text(item.productName, 16, y);
      doc.setFont('helvetica', 'normal');
      doc.text(formatPdfCurrency(baseUnitPrice, settings.currency), 132, y, { align: 'right' });
      doc.text(String(item.quantity), 155, y, { align: 'center' });
      doc.setFont('helvetica', 'bold');
      doc.text(formatPdfCurrency(baseLineTotal, settings.currency), pageW - 16, y, {
        align: 'right'
      });
      y += 4.5;

      if (item.selectedVariant) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text(`Size: ${item.selectedVariant.name}`, 18, y);
        y += 4;
      }
      if (item.comboVariationName) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text(`Plan: ${item.comboVariationName}`, 18, y);
        y += 4;
      }
      if (item.isCombo && item.comboSelections && item.comboSelections.length > 0) {
        item.comboSelections.forEach((sel) => {
          if (y > 270) {
            doc.addPage();
            y = 18;
          }
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(71, 85, 105);
          const extraNote =
            sel.extraCharge > 0 ? ` (+${formatPdfCurrency(sel.extraCharge, settings.currency)} incl.)` : '';
          doc.text(
            `  • ${sel.quantity > 1 ? `${sel.quantity}x ` : ''}${sel.productName}${extraNote}`,
            18,
            y
          );
          y += 3.8;
        });
      }
      if (item.selectedAddons && item.selectedAddons.length > 0) {
        item.selectedAddons.forEach((addon) => {
          if (y > 270) {
            doc.addPage();
            y = 18;
          }
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(71, 85, 105);
          doc.text(`+ Add-on: ${addon.name}`, 20, y);
          doc.text(formatPdfCurrency(addon.price, settings.currency), 132, y, { align: 'right' });
          doc.text(String(item.quantity), 155, y, { align: 'center' });
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(24, 50, 74);
          doc.text(formatPdfCurrency(addon.price * item.quantity, settings.currency), pageW - 16, y, {
            align: 'right'
          });
          y += 4;
        });
      }
      if (item.note) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(7.5);
        doc.setTextColor(85, 181, 240);
        doc.text(`Note: ${item.note}`, 18, y);
        y += 3.8;
      }
      doc.setFontSize(9);
      doc.setDrawColor(235, 243, 250);
      doc.line(14, y - 1, pageW - 14, y - 1);
      y += 3;
    });

    y += 3;
    doc.setDrawColor(203, 213, 225);
    doc.line(14, y, pageW - 14, y);
    y += 6;

    // Totals column on right, QR on left
    const totalsStartY = y;
    if (qrCodeDataUrl) {
      try {
        doc.addImage(qrCodeDataUrl, 'PNG', 16, totalsStartY, 24, 24);
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text('Scan & Pay via UPI', 16, totalsStartY + 28);
      } catch {
        // Ignore image error
      }
    }

    const labelX = pageW - 78;
    const valX = pageW - 16;
    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text('Subtotal:', labelX, y);
    doc.text(formatPdfCurrency(invoice.subtotal, settings.currency), valX, y, { align: 'right' });
    y += 5.5;

    if (invoice.totalDiscount > 0) {
      doc.setTextColor(34, 160, 107);
      doc.text('Discount:', labelX, y);
      doc.text(`-${formatPdfCurrency(invoice.totalDiscount, settings.currency)}`, valX, y, {
        align: 'right'
      });
      y += 5.5;
    }

    if (ptsDiscount > 0) {
      doc.setTextColor(34, 160, 107);
      doc.text(`Royalty Redeemed (${ptsRedeemed.toFixed(2)} pts):`, labelX, y);
      doc.text(`-${formatPdfCurrency(ptsDiscount, settings.currency)}`, valX, y, { align: 'right' });
      y += 5.5;
    }

    doc.setDrawColor(203, 213, 225);
    doc.line(labelX, y - 1.5, valX, y - 1.5);
    y += 4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(24, 50, 74);
    doc.text('Grand Total:', labelX, y);
    doc.setTextColor(85, 181, 240);
    doc.text(formatPdfCurrency(invoice.grandTotal, settings.currency), valX, y, { align: 'right' });

    y = Math.max(y + 12, totalsStartY + 34);

    // Royalty Points Box (Registered customers only)
    if (showLoyalty) {
      doc.setFillColor(242, 249, 255);
      doc.setDrawColor(120, 199, 247);
      doc.roundedRect(14, y, pageW - 28, 22, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(24, 50, 74);
      doc.text(`DULCIAN Royalty Points (${loyaltyRate}% Reward)`, 18, y + 6.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Mobile: ${invoice.customerPhone}  |  Redeemable on your next order (1 pt = Rs. 1)`,
        18,
        y + 12
      );

      const summaryParts: string[] = [];
      if (ptsRedeemed > 0) summaryParts.push(`Redeemed: -${ptsRedeemed.toFixed(2)} pts`);
      summaryParts.push(`Earned This Bill: +${ptsEarned.toFixed(2)} pts`);
      if (ptsBalance !== undefined) {
        summaryParts.push(
          `Next Order Balance: ${ptsBalance.toFixed(2)} pts (${formatPdfCurrency(ptsBalance, settings.currency)})`
        );
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(34, 160, 107);
      doc.text(summaryParts.join('   |   '), 18, y + 18);
      y += 28;
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(`Thank you for visiting ${settings.businessName}!`, pageW / 2, y + 4, {
      align: 'center'
    });

    doc.save(`${settings.businessName.replace(/\s+/g, '_')}_${invoice.invoiceNumber}_A4.pdf`);
    return;
  }

  // Thermal Receipt PDF (80mm or 58mm)
  const widthMm = format === '58mm' ? 58 : 80;
  const margin = 4;
  const logoW = format === '58mm' ? 24 : 32;
  const logoH = logoW * (522 / 600);
  const logoSpace = logoDataUrl ? logoH + 5 : 0;
  const extraDetailLines = invoice.items.reduce(
    (sum, item) =>
      sum +
      (item.selectedVariant ? 1 : 0) +
      (item.comboVariationName ? 1 : 0) +
      (item.comboSelections ? item.comboSelections.length : 0) +
      (item.selectedAddons ? item.selectedAddons.length : 0) +
      (item.note ? 1 : 0),
    0
  );
  const estHeight =
    120 +
    logoSpace +
    invoice.items.length * 10 +
    extraDetailLines * 4.5 +
    (showLoyalty ? 24 : 0) +
    (qrCodeDataUrl ? 28 : 0);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [widthMm, estHeight] });
  const center = widthMm / 2;
  let y = 5;

  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, 'PNG', center - logoW / 2, y, logoW, logoH);
      y += logoH + 4;
    } catch {
      y += 2;
    }
  } else {
    y += 2;
  }

  doc.setFont('courier', 'bold');
  doc.setFontSize(format === '58mm' ? 11 : 13);
  doc.text(settings.businessName, center, y, { align: 'center' });
  y += 4;

  doc.setFont('courier', 'normal');
  doc.setFontSize(format === '58mm' ? 7 : 8);
  if (settings.tagline) {
    doc.text(settings.tagline, center, y, { align: 'center' });
    y += 3.5;
  }
  const addrLines = doc.splitTextToSize(settings.address || '', widthMm - margin * 2);
  doc.text(addrLines, center, y, { align: 'center' });
  y += addrLines.length * 3.2;
  doc.text(`Ph: ${settings.phone}`, center, y, { align: 'center' });
  y += 3.5;
  if (settings.fssai) {
    doc.text(`FSSAI: ${settings.fssai}`, center, y, { align: 'center' });
    y += 3.2;
  }

  const drawDash = () => {
    doc.setDrawColor(100, 100, 100);
    doc.setLineDashPattern([1, 1], 0);
    doc.line(margin, y, widthMm - margin, y);
    doc.setLineDashPattern([], 0);
    y += 3.5;
  };

  drawDash();

  doc.text(`Bill: ${invoice.invoiceNumber}`, margin, y);
  doc.text(invoice.paymentMethod.toUpperCase(), widthMm - margin, y, { align: 'right' });
  y += 3.5;
  doc.setFont('courier', 'bold');
  doc.text('Order Type:', margin, y);
  doc.text(orderTypeLabel.toUpperCase(), widthMm - margin, y, { align: 'right' });
  doc.setFont('courier', 'normal');
  y += 3.5;
  doc.text(formatDateTime(invoice.date), margin, y);
  y += 3.5;
  if (invoice.customerName || invoice.customerPhone) {
    doc.text(
      `Cust: ${invoice.customerName || 'Guest'}${invoice.customerPhone ? ` (${invoice.customerPhone})` : ''}`,
      margin,
      y
    );
    y += 3.5;
  }

  drawDash();

  doc.setFont('courier', 'bold');
  doc.text('Item', margin, y);
  doc.text('Qty', widthMm - 20, y, { align: 'right' });
  doc.text('Amt', widthMm - margin, y, { align: 'right' });
  y += 4;
  doc.setFont('courier', 'normal');

  invoice.items.forEach((item) => {
    const { baseLineTotal } = getCartItemPriceBreakdown(item);
    const nameMax = format === '58mm' ? 26 : 42;
    const nameLines = doc.splitTextToSize(item.productName, nameMax);
    doc.text(nameLines, margin, y);
    doc.text(String(item.quantity), widthMm - 20, y, { align: 'right' });
    doc.text(formatPdfCurrency(baseLineTotal, settings.currency), widthMm - margin, y, {
      align: 'right'
    });
    y += nameLines.length * 3.4 + 0.6;

    if (item.selectedVariant) {
      doc.setFontSize(format === '58mm' ? 6.5 : 7);
      doc.text(`* ${item.selectedVariant.name}`, margin + 1.5, y);
      y += 3.1;
      doc.setFontSize(format === '58mm' ? 7 : 8);
    }

    if (item.comboVariationName) {
      doc.setFontSize(format === '58mm' ? 6.5 : 7);
      doc.text(`* Plan: ${item.comboVariationName}`, margin + 1.5, y);
      y += 3.1;
      doc.setFontSize(format === '58mm' ? 7 : 8);
    }

    if (item.isCombo && item.comboSelections && item.comboSelections.length > 0) {
      doc.setFontSize(format === '58mm' ? 6.5 : 7);
      item.comboSelections.forEach((sel) => {
        const extraLabel =
          sel.extraCharge > 0 ? ` (+${formatPdfCurrency(sel.extraCharge, settings.currency)})` : '';
        const selLines = doc.splitTextToSize(
          `- ${sel.quantity > 1 ? `${sel.quantity}x ` : ''}${sel.productName}${extraLabel}`,
          nameMax - 2
        );
        doc.text(selLines, margin + 1.5, y);
        y += selLines.length * 3.1;
      });
      doc.setFontSize(format === '58mm' ? 7 : 8);
    }

    if (item.selectedAddons && item.selectedAddons.length > 0) {
      doc.setFontSize(format === '58mm' ? 6.5 : 7);
      item.selectedAddons.forEach((addon) => {
        const addonLines = doc.splitTextToSize(`+ ${addon.name}`, nameMax - 2);
        doc.text(addonLines, margin + 1.5, y);
        doc.text(String(item.quantity), widthMm - 20, y, { align: 'right' });
        doc.text(formatPdfCurrency(addon.price * item.quantity, settings.currency), widthMm - margin, y, {
          align: 'right'
        });
        y += addonLines.length * 3.1;
      });
      doc.setFontSize(format === '58mm' ? 7 : 8);
    }
    y += 0.6;
  });

  drawDash();

  doc.text('Subtotal:', margin, y);
  doc.text(formatPdfCurrency(invoice.subtotal, settings.currency), widthMm - margin, y, { align: 'right' });
  y += 3.5;

  if (invoice.totalDiscount > 0) {
    doc.text('Discount:', margin, y);
    doc.text(`-${formatPdfCurrency(invoice.totalDiscount, settings.currency)}`, widthMm - margin, y, {
      align: 'right'
    });
    y += 3.5;
  }
  if (ptsDiscount > 0) {
    doc.setFont('courier', 'bold');
    doc.text(`Royalty (${ptsRedeemed.toFixed(2)}):`, margin, y);
    doc.text(`-${formatPdfCurrency(ptsDiscount, settings.currency)}`, widthMm - margin, y, {
      align: 'right'
    });
    doc.setFont('courier', 'normal');
    y += 3.5;
  }
  doc.setFont('courier', 'bold');
  doc.setFontSize(format === '58mm' ? 9 : 10);
  doc.text('GRAND TOTAL:', margin, y);
  doc.text(formatPdfCurrency(invoice.grandTotal, settings.currency), widthMm - margin, y, {
    align: 'right'
  });
  y += 4.5;
  doc.setFont('courier', 'normal');
  doc.setFontSize(format === '58mm' ? 7 : 8);

  if (invoice.paymentMethod === 'cash' && invoice.amountReceived > 0) {
    doc.text('Cash Tendered:', margin, y);
    doc.text(formatPdfCurrency(invoice.amountReceived, settings.currency), widthMm - margin, y, {
      align: 'right'
    });
    y += 3.2;
  }
  if (invoice.paymentMethod === 'cash' && invoice.changeDue > 0) {
    doc.text('Change Returned:', margin, y);
    doc.text(formatPdfCurrency(invoice.changeDue, settings.currency), widthMm - margin, y, {
      align: 'right'
    });
    y += 3.5;
  }

  drawDash();

  // Royalty Points Box (Registered customers only)
  if (showLoyalty) {
    doc.setFont('courier', 'bold');
    doc.text(`* ROYALTY POINTS (${loyaltyRate}%) *`, center, y, { align: 'center' });
    y += 3.8;
    doc.setFont('courier', 'normal');
    if (ptsRedeemed > 0) {
      doc.text('Redeemed:', margin, y);
      doc.text(`-${ptsRedeemed.toFixed(2)} pts`, widthMm - margin, y, { align: 'right' });
      y += 3.3;
    }
    doc.text('Earned (This Bill):', margin, y);
    doc.text(`+${ptsEarned.toFixed(2)} pts`, widthMm - margin, y, { align: 'right' });
    y += 3.5;
    if (ptsBalance !== undefined) {
      doc.setFont('courier', 'bold');
      doc.text('Next Order Balance:', margin, y);
      doc.text(`${ptsBalance.toFixed(2)} pts`, widthMm - margin, y, { align: 'right' });
      y += 3.5;
      doc.setFont('courier', 'normal');
    }
    doc.text('Redeemable on next order!', center, y, { align: 'center' });
    y += 4;
    drawDash();
  }

  if (qrCodeDataUrl) {
    try {
      doc.addImage(qrCodeDataUrl, 'PNG', center - 11, y, 22, 22);
      y += 24;
      doc.text('SCAN TO PAY VIA UPI', center, y, { align: 'center' });
      y += 4;
    } catch {
      // Ignore image error
    }
  }

  doc.setFont('courier', 'bold');
  doc.text(`Thank you for visiting ${settings.businessName}!`, center, y, { align: 'center' });
  y += 3.5;
  doc.setFont('courier', 'normal');
  doc.text('*** END OF RECEIPT ***', center, y, { align: 'center' });

  doc.save(`${settings.businessName.replace(/\s+/g, '_')}_${invoice.invoiceNumber}_${format}.pdf`);
}

// Build WhatsApp Bill Share URL
export function buildWhatsAppShareUrl(invoice: Invoice, settings: BusinessSettings): string {
  const phone = invoice.customerPhone ? invoice.customerPhone.replace(/[^0-9]/g, '') : '';
  // Prepend country code 91 if 10-digit Indian number
  const formattedPhone = phone.length === 10 ? `91${phone}` : phone;

  const itemsList = invoice.items
    .map((item) => {
      const { baseLineTotal } = getCartItemPriceBreakdown(item);
      const variantOrPlanLabel = item.selectedVariant
        ? ` (${item.selectedVariant.name})`
        : item.comboVariationName
          ? ` (${item.comboVariationName})`
          : '';
      const baseLine = `• ${item.productName}${variantOrPlanLabel} x${item.quantity} = ${formatCurrency(
        baseLineTotal,
        settings.currency
      )}`;
      const comboLines =
        item.isCombo && item.comboSelections && item.comboSelections.length > 0
          ? '\n' +
            item.comboSelections
              .map(
                (sel) =>
                  `   • ${sel.quantity > 1 ? `${sel.quantity}× ` : ''}${sel.productName}${
                    sel.extraCharge > 0
                      ? ` (+${formatCurrency(sel.extraCharge, settings.currency)} incl.)`
                      : ''
                  }`
              )
              .join('\n')
          : '';
      const addonLines =
        item.selectedAddons && item.selectedAddons.length > 0
          ? '\n' +
            item.selectedAddons
              .map(
                (a) =>
                  `   + Add-on: ${a.name} x${item.quantity} = ${formatCurrency(
                    a.price * item.quantity,
                    settings.currency
                  )}`
              )
              .join('\n')
          : '';
      return baseLine + comboLines + addonLines;
    })
    .join('\n');

  const discountText =
    invoice.totalDiscount > 0
      ? `\n*Discount:* -${formatCurrency(invoice.totalDiscount, settings.currency)}`
      : '';

  const loyaltyDiscountText =
    (invoice.loyaltyDiscount || 0) > 0
      ? `\n*Royalty Pts Redeemed (${(invoice.loyaltyPointsRedeemed || 0).toFixed(2)} pts):* -${formatCurrency(
          invoice.loyaltyDiscount || 0,
          settings.currency
        )}`
      : '';

  const loyaltyRate = settings.loyaltyRatePercent ?? 5;
  const showLoyalty = hasRegisteredLoyaltyOnInvoice(invoice);
  const ptsEarned = invoice.loyaltyPointsEarned ?? 0;
  const ptsBalance = invoice.loyaltyPointsBalanceAfter;
  const loyaltyBlock = showLoyalty
    ? `\n--------------------------------\n*⭐ ROYALTY POINTS (${loyaltyRate}%):*\n${
        (invoice.loyaltyPointsRedeemed || 0) > 0
          ? `• Redeemed: -${(invoice.loyaltyPointsRedeemed || 0).toFixed(2)} pts\n`
          : ''
      }• Earned This Bill: +${ptsEarned.toFixed(2)} pts${
        ptsBalance !== undefined
          ? `\n• Redeemable Balance: *${ptsBalance.toFixed(2)} pts* (${formatCurrency(
              ptsBalance,
              settings.currency
            )})\n_Redeemable on your next order!_`
          : ''
      }`
    : '';

  const message = `*🧾 INVOICE - ${settings.businessName}*
_${settings.tagline}_
--------------------------------
*Bill No:* ${invoice.invoiceNumber}
*Order Type:* ${formatOrderTypeLabel(invoice.orderType)}
*Date:* ${formatDateTime(invoice.date)}
*Customer:* ${invoice.customerName || 'Valued Guest'}
--------------------------------
*ITEMS ORDERED:*
${itemsList}
--------------------------------
*Subtotal:* ${formatCurrency(invoice.subtotal, settings.currency)}${discountText}${loyaltyDiscountText}
*GRAND TOTAL:* *${formatCurrency(invoice.grandTotal, settings.currency)}*
*Payment Mode:* ${invoice.paymentMethod.toUpperCase()} (${invoice.paymentStatus.toUpperCase()})${loyaltyBlock}
--------------------------------
*Address:* ${settings.address}, ${settings.city}
*Phone:* ${settings.phone}
${settings.fssai ? `*FSSAI Lic No:* ${settings.fssai}\n` : ''}
_Thank you for visiting DULCIAN! Have a sweet day!_ 🧇🍫`;

  const encoded = encodeURIComponent(message);
  return formattedPhone
    ? `https://api.whatsapp.com/send?phone=${formattedPhone}&text=${encoded}`
    : `https://api.whatsapp.com/send?text=${encoded}`;
}
