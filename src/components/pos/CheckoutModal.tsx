/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  Check,
  CreditCard,
  Banknote,
  QrCode,
  Layers,
  BookOpen,
  ArrowRight,
  Printer,
  Smartphone,
  Utensils,
  ShoppingBag
} from 'lucide-react';
import { PaymentMethod, SplitPaymentDetail, BusinessSettings, OrderType } from '../../types';
import { formatCurrency, generateUPIQRCode } from '../../utils/receiptGenerator';
import { posAudio } from '../../utils/audio';

interface CheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  grandTotal: number;
  subtotal: number;
  discount: number;
  tax: number;
  settings: BusinessSettings;
  customerName?: string;
  customerPhone?: string;
  orderType?: OrderType;
  onOrderTypeChange?: (type: OrderType) => void;
  loyaltyDiscount?: number;
  loyaltyPointsRedeemed?: number;
  loyaltyPointsEarned?: number;
  loyaltyPointsBalanceAfter?: number;
  onConfirmPayment: (details: {
    paymentMethod: PaymentMethod;
    amountReceived: number;
    changeDue: number;
    splitDetails?: SplitPaymentDetail;
    printImmediately: boolean;
    shareWhatsAppImmediately: boolean;
  }) => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  isOpen,
  onClose,
  grandTotal,
  subtotal,
  discount,
  tax,
  settings,
  customerName,
  customerPhone,
  orderType = 'dine_in',
  onOrderTypeChange,
  loyaltyDiscount = 0,
  loyaltyPointsRedeemed = 0,
  loyaltyPointsEarned = 0,
  loyaltyPointsBalanceAfter,
  onConfirmPayment
}) => {
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [cashTendered, setCashTendered] = useState<number>(grandTotal);
  const [splitCash, setSplitCash] = useState<number>(0);
  const [splitUpi, setSplitUpi] = useState<number>(0);
  const [splitCard, setSplitCard] = useState<number>(0);
  const [qrCodeUrl, setQrCodeUrl] = useState<string>('');
  const [printOption, setPrintOption] = useState<boolean>(true);

  // Generate UPI QR code if UPI selected
  useEffect(() => {
    let active = true;
    if (isOpen && paymentMethod === 'upi') {
      generateUPIQRCode(settings.upiId, settings.businessName, grandTotal, 'NOW').then((url) => {
        if (active) setQrCodeUrl(url);
      });
    }
    return () => {
      active = false;
    };
  }, [isOpen, paymentMethod, grandTotal, settings]);

  useEffect(() => {
    if (isOpen) {
      setCashTendered(grandTotal);
      setPaymentMethod('cash');
    }
  }, [isOpen, grandTotal]);

  if (!isOpen) return null;

  const changeDue = Math.max(0, cashTendered - grandTotal);

  const splitTotal = splitCash + splitUpi + splitCard;
  const splitRemaining = Math.max(0, grandTotal - splitTotal);

  const paymentOptions: { id: PaymentMethod; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'cash', label: 'Cash', icon: Banknote },
    { id: 'upi', label: 'UPI QR', icon: QrCode },
    { id: 'card', label: 'Card / POS', icon: CreditCard },
    { id: 'split', label: 'Split Pay', icon: Layers },
    { id: 'credit', label: 'Credit (Udhar)', icon: BookOpen }
  ];

  // Quick tender suggestions
  const tenderOptions = [
    grandTotal,
    Math.ceil(grandTotal / 50) * 50,
    Math.ceil(grandTotal / 100) * 100,
    500,
    1000,
    2000
  ].filter((amt, idx, arr) => amt >= grandTotal && arr.indexOf(amt) === idx);

  const handleConfirm = (shareWhatsApp: boolean = false) => {
    posAudio.playCheckoutSuccess();
    onConfirmPayment({
      paymentMethod,
      amountReceived: paymentMethod === 'cash' ? cashTendered : grandTotal,
      changeDue: paymentMethod === 'cash' ? changeDue : 0,
      splitDetails:
        paymentMethod === 'split'
          ? { cash: splitCash, upi: splitUpi, card: splitCard }
          : undefined,
      printImmediately: printOption,
      shareWhatsAppImmediately: shareWhatsApp
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white border border-[#D9EDFC] rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 bg-[#F2F9FF] border-b border-[#D9EDFC]">
          <div className="min-w-0">
            <h3 className="font-display font-bold text-lg text-[#18324A]">Complete Payment</h3>
            <p className="text-xs text-[#718096] truncate">
              {customerName ? `Customer: ${customerName}` : 'Quick Billing · Walk-in Guest'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex items-center bg-white p-0.5 rounded-xl border border-[#D9EDFC]">
              <button
                type="button"
                onClick={() => {
                  posAudio.playClick();
                  onOrderTypeChange?.('dine_in');
                }}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                  orderType === 'dine_in'
                    ? 'bg-[#55B5F0] text-white shadow-2xs'
                    : 'text-[#718096] hover:text-[#18324A]'
                }`}
              >
                <Utensils className="w-3.5 h-3.5" />
                <span>Dine-In</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  posAudio.playClick();
                  onOrderTypeChange?.('takeaway');
                }}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                  orderType === 'takeaway'
                    ? 'bg-[#55B5F0] text-white shadow-2xs'
                    : 'text-[#718096] hover:text-[#18324A]'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Takeaway</span>
              </button>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 text-[#718096] hover:text-[#18324A] hover:bg-white rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Grand Total Hero Box */}
        <div className="bg-white px-6 py-5 border-b border-[#D9EDFC] flex items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#718096] block">
              Total Payable Amount
            </span>
            <div className="flex flex-wrap items-baseline gap-2 mt-0.5">
              <span className="font-mono-numbers text-3xl sm:text-4xl font-extrabold text-[#18324A]">
                {formatCurrency(grandTotal, settings.currency)}
              </span>
              {discount > 0 && (
                <span className="text-xs text-[#22A06B] font-semibold">
                  (Includes {formatCurrency(discount, settings.currency)} discount)
                </span>
              )}
              {loyaltyDiscount > 0 && (
                <span className="text-xs text-[#55B5F0] font-bold">
                  (-{loyaltyPointsRedeemed.toFixed(2)} Royalty Pts)
                </span>
              )}
            </div>
            {customerPhone && customerPhone.trim() && loyaltyPointsEarned > 0 && (
              <div className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-bold text-[#18324A] bg-[#F2F9FF] border border-[#D9EDFC] px-2.5 py-0.5 rounded-lg">
                <span className="text-[#55B5F0]">★</span>
                <span>
                  Earning +{loyaltyPointsEarned.toFixed(2)} Royalty Pts
                  {loyaltyPointsBalanceAfter !== undefined
                    ? ` · Next Balance: ${loyaltyPointsBalanceAfter.toFixed(2)} pts`
                    : ''}
                </span>
              </div>
            )}
          </div>
          <div className="text-right text-xs text-[#718096] shrink-0">
            <div>Subtotal: {formatCurrency(subtotal, settings.currency)}</div>
            {loyaltyDiscount > 0 && (
              <div className="text-[#22A06B] font-semibold">
                Pts Redeemed: -{formatCurrency(loyaltyDiscount, settings.currency)}
              </div>
            )}
          </div>
        </div>

        {/* Content Area */}
        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          {/* Payment Method Selector */}
          <div>
            <label className="block text-xs font-bold text-[#18324A] uppercase tracking-wider mb-2">
              Select Payment Method
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {paymentOptions.map((opt) => {
                const Icon = opt.icon;
                const isSelected = paymentMethod === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      posAudio.playClick();
                      setPaymentMethod(opt.id);
                    }}
                    className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#78C7F7] bg-[#B9E3FF]/30 text-[#18324A] shadow-xs'
                        : 'border-[#D9EDFC] bg-white hover:bg-[#F2F9FF] text-[#718096]'
                    }`}
                  >
                    <Icon className={`w-5 h-5 mb-1.5 ${isSelected ? 'text-[#55B5F0]' : 'text-[#718096]'}`} />
                    <span className="text-xs font-bold leading-tight">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Cash View */}
          {paymentMethod === 'cash' && (
            <div className="bg-[#F2F9FF] p-4 rounded-xl border border-[#D9EDFC] space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-[#18324A]">Cash Received from Customer</label>
                <div className="w-36">
                  <input
                    type="number"
                    step="1"
                    min={grandTotal}
                    value={cashTendered}
                    onChange={(e) => setCashTendered(parseFloat(e.target.value) || 0)}
                    className="w-full text-right font-mono-numbers font-bold text-base px-3 py-1.5 rounded-lg border border-[#D9EDFC] bg-white text-[#18324A] focus:outline-none focus:border-[#78C7F7]"
                  />
                </div>
              </div>

              {/* Quick note buttons */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] font-semibold text-[#718096] mr-1">Quick Tender:</span>
                {tenderOptions.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => {
                      posAudio.playClick();
                      setCashTendered(amt);
                    }}
                    className={`px-2.5 py-1 text-xs font-bold rounded-lg border transition-colors cursor-pointer ${
                      cashTendered === amt
                        ? 'bg-[#55B5F0] text-white border-[#55B5F0]'
                        : 'bg-white text-[#18324A] border-[#D9EDFC] hover:bg-[#B9E3FF]/30'
                    }`}
                  >
                    {formatCurrency(amt, settings.currency)}
                  </button>
                ))}
              </div>

              {/* Change calculation */}
              <div className="border-t border-[#D9EDFC] pt-2.5 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#718096]">Change to Return:</span>
                <span
                  className={`font-mono-numbers text-xl font-extrabold ${
                    changeDue > 0 ? 'text-[#22A06B]' : 'text-[#18324A]'
                  }`}
                >
                  {formatCurrency(changeDue, settings.currency)}
                </span>
              </div>
            </div>
          )}

          {/* UPI View */}
          {paymentMethod === 'upi' && (
            <div className="bg-[#F2F9FF] p-4 rounded-xl border border-[#D9EDFC] flex flex-col sm:flex-row items-center gap-4">
              {qrCodeUrl ? (
                <div className="bg-white p-2.5 rounded-xl border border-[#D9EDFC] shadow-xs">
                  <img src={qrCodeUrl} alt="UPI QR" className="w-36 h-36" />
                </div>
              ) : (
                <div className="w-36 h-36 bg-white border border-[#D9EDFC] rounded-xl flex items-center justify-center text-xs text-[#718096]">
                  Generating QR...
                </div>
              )}
              <div className="space-y-1.5 text-center sm:text-left">
                <span className="text-xs font-bold text-[#18324A] block">
                  Scan to Pay: {formatCurrency(grandTotal, settings.currency)}
                </span>
                <p className="text-xs text-[#718096]">
                  Customer can scan using Google Pay, PhonePe, Paytm, BHIM, or any UPI app.
                </p>
                <div className="text-[11px] font-mono-numbers text-[#18324A] bg-white px-2.5 py-1 rounded-md border border-[#D9EDFC] inline-block">
                  UPI ID: {settings.upiId}
                </div>
              </div>
            </div>
          )}

          {/* Card View */}
          {paymentMethod === 'card' && (
            <div className="bg-[#F2F9FF] p-4 rounded-xl border border-[#D9EDFC] flex items-center gap-3">
              <div className="p-3 bg-white border border-[#D9EDFC] rounded-xl text-[#55B5F0]">
                <CreditCard className="w-7 h-7" />
              </div>
              <div className="text-xs text-[#718096]">
                <span className="font-bold text-[#18324A] block text-sm">
                  Swipe / Tap on POS Terminal
                </span>
                Swipe customer debit or credit card for{' '}
                <strong className="text-[#18324A]">
                  {formatCurrency(grandTotal, settings.currency)}
                </strong>
                .
              </div>
            </div>
          )}

          {/* Split Payment View */}
          {paymentMethod === 'split' && (
            <div className="bg-[#F2F9FF] p-4 rounded-xl border border-[#D9EDFC] space-y-3 text-xs">
              <div className="flex items-center justify-between text-[#18324A] font-bold">
                <span>Enter Split Amounts:</span>
                <span className={splitRemaining > 0 ? 'text-[#E85D5D]' : 'text-[#22A06B]'}>
                  Remaining: {formatCurrency(splitRemaining, settings.currency)}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-[#718096] mb-1">Cash</label>
                  <input
                    type="number"
                    value={splitCash || ''}
                    placeholder="0"
                    onChange={(e) => setSplitCash(parseFloat(e.target.value) || 0)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#D9EDFC] bg-white font-mono-numbers text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#718096] mb-1">UPI</label>
                  <input
                    type="number"
                    value={splitUpi || ''}
                    placeholder="0"
                    onChange={(e) => setSplitUpi(parseFloat(e.target.value) || 0)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#D9EDFC] bg-white font-mono-numbers text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#718096] mb-1">Card</label>
                  <input
                    type="number"
                    value={splitCard || ''}
                    placeholder="0"
                    onChange={(e) => setSplitCard(parseFloat(e.target.value) || 0)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#D9EDFC] bg-white font-mono-numbers text-xs"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Credit (Udhar) View */}
          {paymentMethod === 'credit' && (
            <div className="bg-[#F2F9FF] p-4 rounded-xl border border-[#D9EDFC] space-y-1.5 text-xs">
              <span className="font-bold text-[#18324A] block">Add to Customer Balance (Credit)</span>
              <p className="text-[#718096]">
                This bill will be marked as <strong>Pending / Credit</strong> and will be added to the customer ledger for{' '}
                <strong>{customerName || 'the attached customer account'}</strong>.
              </p>
              {!customerPhone && (
                <div className="text-amber-700 bg-amber-50 p-2 rounded-lg border border-amber-200">
                  Tip: Please make sure customer mobile number is attached to track credit balances properly.
                </div>
              )}
            </div>
          )}

          {/* Quick Print Toggle */}
          <div className="flex items-center justify-between pt-1">
            <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-[#18324A]">
              <input
                type="checkbox"
                checked={printOption}
                onChange={(e) => setPrintOption(e.target.checked)}
                className="w-4 h-4 rounded text-[#55B5F0] focus:ring-[#78C7F7]"
              />
              <span>Auto-open print preview after saving bill</span>
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 px-6 bg-[#F2F9FF] border-t border-[#D9EDFC] flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-[#D9EDFC] text-[#718096] hover:text-[#18324A] font-semibold text-xs cursor-pointer"
          >
            Cancel
          </button>
          <div className="flex items-center gap-2">
            {customerPhone && (
              <button
                type="button"
                onClick={() => handleConfirm(true)}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#22A06B] hover:bg-[#1b8357] text-white font-bold text-xs shadow-xs transition-all cursor-pointer"
              >
                <Smartphone className="w-4 h-4" />
                <span>Save & WhatsApp</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleConfirm(false)}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#55B5F0] hover:bg-[#3FA6E8] text-white font-bold text-sm shadow-xs transition-all cursor-pointer active:scale-[0.98]"
            >
              <Check className="w-4 h-4" />
              <span>Confirm & Bill ({formatCurrency(grandTotal, settings.currency)})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
