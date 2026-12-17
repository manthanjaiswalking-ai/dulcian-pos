/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  Printer,
  Download,
  Receipt,
  CheckCircle2,
  Smartphone
} from 'lucide-react';
import { Invoice, BusinessSettings } from '../../types';
import {
  formatCurrency,
  formatDateTime,
  formatOrderTypeLabel,
  generateUPIQRCode,
  buildWhatsAppShareUrl,
  printInvoiceReceipt,
  downloadInvoicePDF,
  INVOICE_BW_LOGO_URL,
  loadInvoiceBwLogoDataUrl,
  getCartItemPriceBreakdown
} from '../../utils/receiptGenerator';
import { posAudio } from '../../utils/audio';

interface InvoiceModalProps {
  invoice: Invoice | null;
  settings: BusinessSettings;
  isOpen: boolean;
  autoPrint?: boolean;
  onClose: () => void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({
  invoice,
  settings,
  isOpen,
  autoPrint = false,
  onClose
}) => {
  const [format, setFormat] = useState<'80mm' | '58mm' | 'a4'>(settings.printerFormat || '80mm');
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');
  const [logoDataUrl, setLogoDataUrl] = useState<string>('');
  const [printNotice, setPrintNotice] = useState<string | null>(null);
  const autoPrintedIdRef = React.useRef<string | null>(null);

  useEffect(() => {
    setFormat(settings.printerFormat || '80mm');
  }, [settings.printerFormat, isOpen]);

  useEffect(() => {
    let isMounted = true;
    if (isOpen && invoice) {
      setQrCodeDataUrl('');
      Promise.all([
        generateUPIQRCode(
          settings.upiId,
          settings.businessName,
          invoice.grandTotal,
          invoice.invoiceNumber
        ),
        loadInvoiceBwLogoDataUrl()
      ]).then(([url, bwLogo]) => {
        if (isMounted) {
          setQrCodeDataUrl(url);
          setLogoDataUrl(bwLogo);
          if (autoPrint && autoPrintedIdRef.current !== invoice.id) {
            autoPrintedIdRef.current = invoice.id;
            setTimeout(() => {
              printInvoiceReceipt(invoice, settings, settings.printerFormat || '80mm', url, bwLogo);
            }, 150);
          }
        }
      });
    } else {
      autoPrintedIdRef.current = null;
      setPrintNotice(null);
    }
    return () => {
      isMounted = false;
    };
  }, [isOpen, invoice, settings, autoPrint]);

  if (!isOpen || !invoice) return null;

  const showRegisteredLoyalty = Boolean(
    invoice.customerPhone &&
      invoice.customerPhone.trim().length > 0 &&
      ((invoice.loyaltyPointsEarned || 0) > 0 || (invoice.loyaltyPointsRedeemed || 0) > 0)
  );

  const handlePrint = async () => {
    posAudio.playClick();
    const activeLogo = logoDataUrl || (await loadInvoiceBwLogoDataUrl());
    printInvoiceReceipt(invoice, settings, format, qrCodeDataUrl, activeLogo);
    setPrintNotice('Print dialog sent. If your browser blocks printing inside preview, click Download PDF.');
    setTimeout(() => setPrintNotice(null), 5000);
  };

  const handleDownloadPDF = async () => {
    posAudio.playClick();
    const activeLogo = logoDataUrl || (await loadInvoiceBwLogoDataUrl());
    downloadInvoicePDF(invoice, settings, format, qrCodeDataUrl, activeLogo);
    setPrintNotice(`Downloaded ${format.toUpperCase()} PDF invoice!`);
    setTimeout(() => setPrintNotice(null), 3500);
  };

  const whatsAppUrl = buildWhatsAppShareUrl(invoice, settings);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white border border-[#D9EDFC] rounded-2xl max-w-3xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[95vh]">
        {/* Modal Toolbar (No-Print) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-[#F2F9FF] border-b border-[#D9EDFC]">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-[#B9E3FF]/40 rounded-xl text-[#55B5F0]">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display font-bold text-lg text-[#18324A]">
                  Invoice #{invoice.invoiceNumber}
                </h3>
                <span className="flex items-center gap-1 text-[11px] font-bold text-[#22A06B] bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  <CheckCircle2 className="w-3 h-3" />
                  {invoice.paymentStatus.toUpperCase()}
                </span>
                <span className="text-[11px] font-bold text-[#18324A] bg-[#B9E3FF]/45 px-2 py-0.5 rounded-full border border-[#78C7F7]">
                  {formatOrderTypeLabel(invoice.orderType)}
                </span>
              </div>
              <p className="text-xs text-[#718096]">{formatDateTime(invoice.date)}</p>
            </div>
          </div>

          {/* Format Switcher Pills */}
          <div className="flex items-center bg-white p-1 rounded-xl border border-[#D9EDFC] shadow-2xs">
            <button
              onClick={() => {
                posAudio.playClick();
                setFormat('80mm');
              }}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                format === '80mm'
                  ? 'bg-[#55B5F0] text-white shadow-xs'
                  : 'text-[#718096] hover:text-[#18324A]'
              }`}
            >
              80mm Thermal
            </button>
            <button
              onClick={() => {
                posAudio.playClick();
                setFormat('58mm');
              }}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                format === '58mm'
                  ? 'bg-[#55B5F0] text-white shadow-xs'
                  : 'text-[#718096] hover:text-[#18324A]'
              }`}
            >
              58mm Mini
            </button>
            <button
              onClick={() => {
                posAudio.playClick();
                setFormat('a4');
              }}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                format === 'a4'
                  ? 'bg-[#55B5F0] text-white shadow-xs'
                  : 'text-[#718096] hover:text-[#18324A]'
              }`}
            >
              A4 Invoice
            </button>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-[#718096] hover:text-[#18324A] hover:bg-white rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Printable Receipt Container */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-neutral-100 flex justify-center">
          {format === 'a4' ? (
            /* A4 Full Tax Invoice Preview */
            <div className="printable-invoice-area bg-white p-8 w-full max-w-[650px] shadow-md border border-[#D9EDFC] rounded-lg text-[#18324A] text-sm">
              {/* Header */}
              <div className="flex justify-between items-start border-b border-neutral-200 pb-4 mb-4">
                <div className="flex items-start gap-3.5">
                  <img
                    src={logoDataUrl || INVOICE_BW_LOGO_URL}
                    alt={settings.businessName}
                    className="w-20 h-auto object-contain bg-white shrink-0"
                  />
                  <div>
                    <h1 className="font-display font-extrabold text-2xl tracking-tight text-[#18324A]">
                      {settings.businessName}
                    </h1>
                    <p className="text-xs text-[#718096] italic">{settings.tagline}</p>
                    <p className="text-xs text-[#718096] mt-1">{settings.address}</p>
                    <p className="text-xs text-[#718096]">{settings.city}</p>
                    <p className="text-xs text-[#718096]">Phone: {settings.phone}</p>
                    {settings.fssai && <p className="text-xs text-[#718096]">FSSAI Lic: {settings.fssai}</p>}
                  </div>
                </div>
                <div className="text-right">
                  <span className="font-display font-bold text-lg text-[#55B5F0]">
                    INVOICE
                  </span>
                  <p className="font-mono-numbers font-bold text-sm text-[#18324A] mt-1">
                    #{invoice.invoiceNumber}
                  </p>
                  <p className="text-xs text-[#718096]">{formatDateTime(invoice.date)}</p>
                  <p className="text-xs font-semibold text-[#22A06B] mt-1">
                    Payment: {invoice.paymentMethod.toUpperCase()} ({invoice.paymentStatus.toUpperCase()})
                  </p>
                  <span className="inline-block mt-1.5 px-2.5 py-0.5 rounded-md bg-[#F2F9FF] border border-[#78C7F7] text-[11px] font-extrabold text-[#18324A] uppercase">
                    Order Type: {formatOrderTypeLabel(invoice.orderType)}
                  </span>
                </div>
              </div>

              {/* Bill To */}
              <div className="bg-[#F2F9FF] p-3 rounded-lg border border-[#D9EDFC] mb-4">
                <span className="text-[11px] font-bold uppercase text-[#718096] block mb-1">
                  Billed To
                </span>
                <p className="font-bold text-sm text-[#18324A]">
                  {invoice.customerName || 'Walk-in Guest'}
                </p>
                {invoice.customerPhone && (
                  <p className="text-xs text-[#718096]">Phone: {invoice.customerPhone}</p>
                )}
              </div>

              {/* Items Table */}
              <table className="w-full text-left border-collapse mb-4">
                <thead>
                  <tr className="border-b-2 border-neutral-300 text-xs text-[#718096] font-bold">
                    <th className="py-2">Item Description</th>
                    <th className="py-2 text-right">Rate</th>
                    <th className="py-2 text-center">Qty</th>
                    <th className="py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 text-xs">
                  {invoice.items.map((item, idx) => {
                    const { baseUnitPrice, baseLineTotal } = getCartItemPriceBreakdown(item);
                    const addons = item.selectedAddons || [];
                    return (
                      <React.Fragment key={idx}>
                        <tr>
                          <td className="py-2.5">
                            <span className="font-semibold text-[#18324A] block">
                              {item.productName}
                            </span>
                            {item.selectedVariant && (
                              <span className="text-[11px] text-[#718096] block">
                                Size: {item.selectedVariant.name}
                              </span>
                            )}
                            {item.comboVariationName && (
                              <span className="text-[11px] text-[#718096] block">
                                Plan: {item.comboVariationName}
                              </span>
                            )}
                            {item.isCombo && item.comboSelections && item.comboSelections.length > 0 && (
                              <div className="mt-1 pl-2 border-l-2 border-[#D9EDFC] space-y-0.5">
                                {item.comboSelections.map((sel, sIdx) => (
                                  <span
                                    key={`${sel.groupId}-${sel.productId}-${sIdx}`}
                                    className="text-[11px] text-[#475569] block"
                                  >
                                    • {sel.quantity > 1 ? `${sel.quantity}× ` : ''}
                                    {sel.productName}
                                    {sel.extraCharge > 0
                                      ? ` (+${formatCurrency(sel.extraCharge, settings.currency)} incl.)`
                                      : ''}
                                  </span>
                                ))}
                              </div>
                            )}
                            {item.note && (
                              <span className="text-[10px] italic text-[#55B5F0] block mt-0.5">
                                Note: {item.note}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 text-right font-mono-numbers">
                            {formatCurrency(baseUnitPrice, settings.currency)}
                          </td>
                          <td className="py-2.5 text-center font-mono-numbers font-bold">
                            {item.quantity}
                          </td>
                          <td className="py-2.5 text-right font-mono-numbers font-semibold">
                            {formatCurrency(baseLineTotal, settings.currency)}
                          </td>
                        </tr>
                        {addons.map((addon, aIdx) => (
                          <tr key={`${idx}-addon-${aIdx}`} className="bg-[#F2F9FF]/45">
                            <td className="py-1.5 pl-4 text-[11px] text-[#718096]">
                              + Add-on: <span className="text-[#18324A] font-medium">{addon.name}</span>
                            </td>
                            <td className="py-1.5 text-right font-mono-numbers text-[11px] text-[#718096]">
                              {formatCurrency(addon.price, settings.currency)}
                            </td>
                            <td className="py-1.5 text-center font-mono-numbers text-[11px] text-[#718096]">
                              {item.quantity}
                            </td>
                            <td className="py-1.5 text-right font-mono-numbers text-[11px] font-semibold text-[#18324A]">
                              {formatCurrency(addon.price * item.quantity, settings.currency)}
                            </td>
                          </tr>
                        ))}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>

              {/* Totals & Tax Breakup */}
              <div className="border-t-2 border-neutral-300 pt-3 flex justify-between items-start">
                <div className="text-xs text-[#718096] max-w-[260px]">
                  <p className="font-semibold text-[#18324A] mb-1">Terms & Conditions:</p>
                  <p>1. Goods once sold will not be taken back.</p>
                  <p>2. Freshly baked artisanal food best consumed immediately.</p>
                  {qrCodeDataUrl && (
                    <div className="mt-3 flex items-center gap-2">
                      <img src={qrCodeDataUrl} alt="UPI QR" className="w-16 h-16 border rounded" />
                      <span className="text-[10px] text-[#718096]">Scan & Pay via any UPI App</span>
                    </div>
                  )}
                </div>
                <div className="w-60 space-y-1.5 text-xs">
                  <div className="flex justify-between text-[#718096]">
                    <span>Subtotal:</span>
                    <span className="font-mono-numbers">
                      {formatCurrency(invoice.subtotal, settings.currency)}
                    </span>
                  </div>
                  {invoice.totalDiscount > 0 && (
                    <div className="flex justify-between text-[#22A06B] font-semibold">
                      <span>Discount:</span>
                      <span className="font-mono-numbers">
                        -{formatCurrency(invoice.totalDiscount, settings.currency)}
                      </span>
                    </div>
                  )}
                  {(invoice.loyaltyDiscount || 0) > 0 && (
                    <div className="flex justify-between text-[#22A06B] font-semibold">
                      <span>
                        Royalty Pts Redeemed ({(invoice.loyaltyPointsRedeemed || 0).toFixed(2)} pts):
                      </span>
                      <span className="font-mono-numbers">
                        -{formatCurrency(invoice.loyaltyDiscount || 0, settings.currency)}
                      </span>
                    </div>
                  )}
                  <div className="border-t border-neutral-300 pt-2 flex justify-between font-display text-base font-extrabold text-[#18324A]">
                    <span>Grand Total:</span>
                    <span className="font-mono-numbers text-lg text-[#55B5F0]">
                      {formatCurrency(invoice.grandTotal, settings.currency)}
                    </span>
                  </div>
                </div>
              </div>

              {/* A4 Royalty Points Summary Box (Registered mobile customers only) */}
              {showRegisteredLoyalty && (
                <div className="mt-5 p-3.5 rounded-xl bg-[#F2F9FF] border border-[#78C7F7] flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="font-display font-bold text-[#18324A] block">
                      ★ DULCIAN Royalty Points ({settings.loyaltyRatePercent ?? 5}% Reward)
                    </span>
                    <span className="text-[11px] text-[#718096]">
                      Points saved to mobile {invoice.customerPhone} · Redeemable on your next order (1 pt = {settings.currency}1)
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-right">
                    {(invoice.loyaltyPointsRedeemed || 0) > 0 && (
                      <div>
                        <span className="text-[10px] uppercase text-[#718096] block">Redeemed</span>
                        <span className="font-mono-numbers font-bold text-[#E85D5D]">
                          -{(invoice.loyaltyPointsRedeemed || 0).toFixed(2)} pts
                        </span>
                      </div>
                    )}
                    <div>
                      <span className="text-[10px] uppercase text-[#718096] block">Earned Now</span>
                      <span className="font-mono-numbers font-bold text-[#22A06B]">
                        +{(invoice.loyaltyPointsEarned || 0).toFixed(2)} pts
                      </span>
                    </div>
                    {invoice.loyaltyPointsBalanceAfter !== undefined && (
                      <div className="pl-3 border-l border-[#D9EDFC]">
                        <span className="text-[10px] uppercase text-[#718096] block">
                          Next Order Balance
                        </span>
                        <span className="font-mono-numbers font-extrabold text-sm text-[#18324A]">
                          {invoice.loyaltyPointsBalanceAfter.toFixed(2)} pts (
                          {formatCurrency(invoice.loyaltyPointsBalanceAfter, settings.currency)})
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Thermal POS Receipt Format (80mm / 58mm) */
            <div
              className={`printable-invoice-area bg-white p-5 shadow-lg border border-neutral-300 font-mono text-black text-xs leading-tight ${
                format === '58mm' ? 'w-[280px]' : 'w-[360px]'
              }`}
            >
              {/* Receipt Header */}
              <div className="text-center pb-2 border-b border-dashed border-black">
                <img
                  src={logoDataUrl || INVOICE_BW_LOGO_URL}
                  alt={settings.businessName}
                  className={`${format === '58mm' ? 'w-24' : 'w-32'} h-auto mx-auto mb-1.5 object-contain bg-white`}
                />
                <h2 className="font-extrabold text-base tracking-tight">{settings.businessName}</h2>
                <p className="text-[11px]">{settings.tagline}</p>
                <p className="text-[10px] mt-1">{settings.address}</p>
                <p className="text-[10px]">Ph: {settings.phone}</p>
                {settings.fssai && <p className="text-[10px]">FSSAI: {settings.fssai}</p>}
              </div>

              {/* Receipt Meta */}
              <div className="py-2 border-b border-dashed border-black text-[11px] space-y-0.5">
                <div className="flex justify-between">
                  <span>Bill No: {invoice.invoiceNumber}</span>
                  <span>{invoice.paymentMethod.toUpperCase()}</span>
                </div>
                <div className="flex justify-between font-bold text-[10px]">
                  <span>Order Type:</span>
                  <span>{formatOrderTypeLabel(invoice.orderType).toUpperCase()}</span>
                </div>
                <div className="flex justify-between text-[10px] text-neutral-600">
                  <span>{formatDateTime(invoice.date)}</span>
                </div>
                {invoice.customerName && (
                  <div className="text-[10px]">
                    <span>Cust: {invoice.customerName}</span>
                    {invoice.customerPhone && <span> ({invoice.customerPhone})</span>}
                  </div>
                )}
              </div>

              {/* Items Table */}
              <div className="py-2 border-b border-dashed border-black">
                <div className="flex justify-between font-bold mb-1 text-[11px]">
                  <span>Item</span>
                  <div className="flex gap-4">
                    <span>Qty</span>
                    <span>Amt</span>
                  </div>
                </div>
                <div className="space-y-1.5 text-[11px]">
                  {invoice.items.map((item, idx) => {
                    const { baseLineTotal } = getCartItemPriceBreakdown(item);
                    const addons = item.selectedAddons || [];
                    return (
                      <div key={idx}>
                        <div className="flex justify-between">
                          <span className="font-medium truncate max-w-[190px]">
                            {item.productName}
                          </span>
                          <div className="flex gap-4 text-right">
                            <span className="w-5">{item.quantity}</span>
                            <span className="w-14 font-mono-numbers">
                              {formatCurrency(baseLineTotal, settings.currency)}
                            </span>
                          </div>
                        </div>
                        {item.selectedVariant && (
                          <div className="text-[9px] text-neutral-600 pl-1">
                            • {item.selectedVariant.name}
                          </div>
                        )}
                        {item.comboVariationName && (
                          <div className="text-[9px] text-neutral-600 pl-1">
                            • Plan: {item.comboVariationName}
                          </div>
                        )}
                        {item.isCombo && item.comboSelections && item.comboSelections.length > 0 && (
                          <div className="pl-2 space-y-0.5">
                            {item.comboSelections.map((sel, sIdx) => (
                              <div
                                key={`${sel.groupId}-${sel.productId}-${sIdx}`}
                                className="text-[9px] text-neutral-700"
                              >
                                - {sel.quantity > 1 ? `${sel.quantity}× ` : ''}
                                {sel.productName}
                                {sel.extraCharge > 0
                                  ? ` (+${formatCurrency(sel.extraCharge, settings.currency)})`
                                  : ''}
                              </div>
                            ))}
                          </div>
                        )}
                        {addons.map((addon, aIdx) => (
                          <div
                            key={`${idx}-t-addon-${aIdx}`}
                            className="flex justify-between text-[10px] text-neutral-700 pl-2 mt-0.5"
                          >
                            <span className="truncate max-w-[182px]">+ {addon.name}</span>
                            <div className="flex gap-4 text-right">
                              <span className="w-5">{item.quantity}</span>
                              <span className="w-14 font-mono-numbers">
                                {formatCurrency(addon.price * item.quantity, settings.currency)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Calculations */}
              <div className="py-2 border-b border-dashed border-black space-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span className="font-mono-numbers">
                    {formatCurrency(invoice.subtotal, settings.currency)}
                  </span>
                </div>
                {invoice.totalDiscount > 0 && (
                  <div className="flex justify-between">
                    <span>Discount:</span>
                    <span className="font-mono-numbers">
                      -{formatCurrency(invoice.totalDiscount, settings.currency)}
                    </span>
                  </div>
                )}
                {(invoice.loyaltyDiscount || 0) > 0 && (
                  <div className="flex justify-between font-semibold">
                    <span>Royalty Redeemed ({(invoice.loyaltyPointsRedeemed || 0).toFixed(2)}):</span>
                    <span className="font-mono-numbers">
                      -{formatCurrency(invoice.loyaltyDiscount || 0, settings.currency)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between font-extrabold text-sm pt-1 border-t border-black">
                  <span>GRAND TOTAL:</span>
                  <span className="font-mono-numbers">
                    {formatCurrency(invoice.grandTotal, settings.currency)}
                  </span>
                </div>
                {invoice.paymentMethod === 'cash' && invoice.amountReceived > 0 && (
                  <div className="flex justify-between text-[10px] pt-1">
                    <span>Cash Tendered:</span>
                    <span className="font-mono-numbers">
                      {formatCurrency(invoice.amountReceived, settings.currency)}
                    </span>
                  </div>
                )}
                {invoice.paymentMethod === 'cash' && invoice.changeDue > 0 && (
                  <div className="flex justify-between text-[10px] font-bold">
                    <span>Change Returned:</span>
                    <span className="font-mono-numbers">
                      {formatCurrency(invoice.changeDue, settings.currency)}
                    </span>
                  </div>
                )}
              </div>

              {/* Thermal Royalty Points Box (Registered mobile customers only) */}
              {showRegisteredLoyalty && (
                <div className="py-2 border-b border-dashed border-black text-[10px] space-y-0.5">
                  <div className="text-center font-extrabold tracking-wide pb-0.5">
                    ★ ROYALTY POINTS ({settings.loyaltyRatePercent ?? 5}%) ★
                  </div>
                  {(invoice.loyaltyPointsRedeemed || 0) > 0 && (
                    <div className="flex justify-between">
                      <span>Points Redeemed:</span>
                      <span className="font-bold">
                        -{(invoice.loyaltyPointsRedeemed || 0).toFixed(2)} pts
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>Points Earned (This Bill):</span>
                    <span className="font-bold">
                      +{(invoice.loyaltyPointsEarned || 0).toFixed(2)} pts
                    </span>
                  </div>
                  {invoice.loyaltyPointsBalanceAfter !== undefined && (
                    <div className="flex justify-between font-extrabold pt-0.5 border-t border-dotted border-neutral-400">
                      <span>Redeemable Balance:</span>
                      <span>
                        {invoice.loyaltyPointsBalanceAfter.toFixed(2)} pts (
                        {formatCurrency(invoice.loyaltyPointsBalanceAfter, settings.currency)})
                      </span>
                    </div>
                  )}
                  <div className="text-center text-[9px] text-neutral-700 pt-0.5">
                    Redeemable on your next order! (1 pt = {settings.currency}1)
                  </div>
                </div>
              )}

              {/* UPI QR & Footer */}
              <div className="text-center pt-3 space-y-2">
                {qrCodeDataUrl && (
                  <div className="flex flex-col items-center">
                    <img src={qrCodeDataUrl} alt="UPI QR" className="w-24 h-24 mx-auto" />
                    <span className="text-[9px] uppercase tracking-wider text-neutral-600">
                      Scan to Pay via UPI
                    </span>
                  </div>
                )}
                <p className="text-[10px] font-bold">Thank you for visiting DULCIAN!</p>
                <p className="text-[9px] text-neutral-600">Please visit again soon 🧇🍫</p>
                <div className="text-[8px] text-neutral-400 pt-1">*** END OF RECEIPT ***</div>
              </div>
            </div>
          )}
        </div>

        {/* Status notice banner */}
        {printNotice && (
          <div className="no-print px-6 py-2 bg-[#E6F4FE] border-t border-[#78C7F7] text-[#18324A] text-xs font-semibold text-center">
            {printNotice}
          </div>
        )}

        {/* Modal Action Footer (No-Print) */}
        <div className="no-print p-4 px-6 bg-[#F2F9FF] border-t border-[#D9EDFC] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <a
              href={whatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => posAudio.playClick()}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#22A06B] hover:bg-[#1b8357] text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
            >
              <Smartphone className="w-4 h-4" />
              <span>Share on WhatsApp</span>
            </a>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-[#D9EDFC] bg-white text-[#718096] hover:text-[#18324A] font-semibold text-xs transition-colors cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleDownloadPDF}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#78C7F7] bg-white hover:bg-[#E6F4FE] text-[#18324A] font-bold text-xs shadow-xs transition-all cursor-pointer active:scale-[0.98]"
            >
              <Download className="w-4 h-4 text-[#55B5F0]" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#55B5F0] hover:bg-[#3FA6E8] text-white font-bold text-xs shadow-xs transition-all cursor-pointer active:scale-[0.98]"
            >
              <Printer className="w-4 h-4" />
              <span>Print Invoice</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
