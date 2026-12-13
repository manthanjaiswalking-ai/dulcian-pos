/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  Settings,
  Save,
  Download,
  Upload,
  RotateCcw,
  Store,
  Receipt,
  Printer,
  Volume2,
  Clock,
  QrCode,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Award,
  Cloud,
  LogIn,
  LogOut,
  Lock,
  Eye,
  EyeOff,
  Trash2
} from 'lucide-react';
import { User } from 'firebase/auth';
import { BusinessSettings } from '../../types';
import { posAudio } from '../../utils/audio';
import { DeleteSalePinModal } from '../dashboard/DeleteSalePinModal';

interface SettingsScreenProps {
  settings: BusinessSettings;
  invoicesCount: number;
  customersCount: number;
  expensesCount: number;
  cloudUser: User | null;
  isSyncing: boolean;
  onCloudSignIn: () => Promise<void>;
  onCloudSignOut: () => Promise<void>;
  onSaveSettings: (settings: BusinessSettings) => Promise<void>;
  onDeleteAllInvoices: () => Promise<void>;
  onDeleteAllCustomers: () => Promise<void>;
  onDeleteAllExpenses: () => Promise<void>;
  onExportDatabaseJSON: () => Promise<string>;
  onImportDatabaseJSON: (jsonString: string) => Promise<boolean>;
  onResetDefaults: () => Promise<void>;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  settings,
  invoicesCount,
  customersCount,
  expensesCount,
  cloudUser,
  isSyncing,
  onCloudSignIn,
  onCloudSignOut,
  onSaveSettings,
  onDeleteAllInvoices,
  onDeleteAllCustomers,
  onDeleteAllExpenses,
  onExportDatabaseJSON,
  onImportDatabaseJSON,
  onResetDefaults
}) => {
  const [formData, setFormData] = useState<BusinessSettings>({ ...settings });
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [showPin, setShowPin] = useState(false);
  const [clearTarget, setClearTarget] = useState<'sales' | 'customers' | 'expenses' | null>(null);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setFormData({ ...settings });
  }, [settings]);

  const handleChange = <K extends keyof BusinessSettings>(key: K, value: BusinessSettings[K]) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPin = (formData.salesDeletePin || '123456').replace(/\D/g, '');
    if (cleanPin.length !== 6) {
      posAudio.playAlert();
      setPinError('Secret code must be exactly 6 digits (0-9).');
      return;
    }
    setPinError(null);
    posAudio.playCheckoutSuccess();
    await onSaveSettings({
      ...formData,
      gstEnabled: false,
      defaultGstRate: 0,
      taxInclusive: false,
      gstin: '',
      salesDeletePin: cleanPin
    });
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  // Export full JSON database
  const handleExportBackup = async () => {
    posAudio.playClick();
    const jsonStr = await onExportDatabaseJSON();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `dulcian_pos_backup_${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Import JSON backup
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      const content = evt.target?.result as string;
      const success = await onImportDatabaseJSON(content);
      if (success) {
        posAudio.playCheckoutSuccess();
        setImportStatus('Backup restored successfully! All data updated.');
        setTimeout(() => window.location.reload(), 1500);
      } else {
        setImportStatus('Failed to parse backup file. Please ensure it is a valid JSON export.');
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    reader.readAsText(file);
  };

  return (
    <div className="max-w-[1200px] mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-[#D9EDFC] rounded-2xl p-5 shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="font-display font-extrabold text-2xl text-[#18324A]">
              Store & POS Settings
            </h1>
            <span className="text-xs bg-[#B9E3FF]/40 text-[#18324A] font-bold px-2 py-0.5 rounded-full border border-[#78C7F7]/60">
              Offline-First Configuration
            </span>
          </div>
          <p className="text-xs text-[#718096]">
            Configure DULCIAN outlet details, UPI QR code, invoice prefixes, tax rates, and backup.
          </p>
        </div>

        <button
          onClick={handleSave}
          className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#55B5F0] hover:bg-[#3FA6E8] text-white font-bold text-sm shadow-xs transition-all cursor-pointer active:scale-[0.98]"
        >
          <Save className="w-4 h-4" />
          <span>Save Changes</span>
        </button>
      </div>

      {saveSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-[#22A06B] rounded-xl text-xs font-semibold flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4" />
          <span>Settings saved successfully! Receipts will now reflect the new details.</span>
        </div>
      )}

      {importStatus && (
        <div className="p-3 bg-[#F2F9FF] border border-[#78C7F7] text-[#18324A] rounded-xl text-xs font-semibold flex items-center gap-2">
          <span>{importStatus}</span>
        </div>
      )}

      {/* Multi-Device Cloud Sync Card */}
      <div className="bg-white border border-[#D9EDFC] rounded-2xl p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-[#F2F9FF] border border-[#D9EDFC] text-[#55B5F0] shrink-0">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display font-bold text-base text-[#18324A]">
                Multi-Device Real-Time Cloud Sync
              </h3>
              {cloudUser ? (
                <p className="text-xs text-[#718096] mt-0.5">
                  Connected as <strong className="text-[#18324A]">{cloudUser.email}</strong>
                  {isSyncing ? ' · Syncing store data...' : ' · Live sync active'}. Sign in with this same store account on every phone, tablet, or computer to share all bills, menu edits, customers, and stock in real time.
                </p>
              ) : (
                <p className="text-xs text-[#718096] mt-0.5">
                  Sign in with your store account (Email &amp; Password on Android APK, or Google on Web) to sync every bill, menu change, stock update, and customer record live across all your devices.
                </p>
              )}
            </div>
          </div>

          <div className="shrink-0">
            {cloudUser ? (
              <button
                type="button"
                disabled={authBusy}
                onClick={async () => {
                  posAudio.playClick();
                  setAuthBusy(true);
                  try {
                    await onCloudSignOut();
                  } finally {
                    setAuthBusy(false);
                  }
                }}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-[#E85D5D] font-bold text-xs cursor-pointer transition-colors disabled:opacity-60"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={async () => {
                  posAudio.playClick();
                  setAuthBusy(true);
                  try {
                    await onCloudSignIn();
                  } finally {
                    setAuthBusy(false);
                  }
                }}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#55B5F0] hover:bg-[#3FA6E8] text-white font-bold text-xs shadow-xs cursor-pointer transition-all disabled:opacity-60"
              >
                <LogIn className="w-4 h-4" />
                <span>{authBusy ? 'Opening...' : 'Sign In to Sync'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* 1. Business Profile */}
        <div className="bg-white border border-[#D9EDFC] rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-[#D9EDFC]">
            <Store className="w-5 h-5 text-[#55B5F0]" />
            <h3 className="font-display font-bold text-base text-[#18324A]">
              DULCIAN Business Profile
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#18324A] mb-1">
                Business / Outlet Name *
              </label>
              <input
                type="text"
                required
                value={formData.businessName}
                onChange={(e) => handleChange('businessName', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white text-xs font-bold text-[#18324A]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#18324A] mb-1">Tagline</label>
              <input
                type="text"
                value={formData.tagline}
                onChange={(e) => handleChange('tagline', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white text-xs text-[#18324A]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#18324A] mb-1">
                Shop Address *
              </label>
              <input
                type="text"
                required
                value={formData.address}
                onChange={(e) => handleChange('address', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white text-xs text-[#18324A]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#18324A] mb-1">City & Pincode</label>
              <input
                type="text"
                value={formData.city}
                onChange={(e) => handleChange('city', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white text-xs text-[#18324A]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#18324A] mb-1">Contact Phone *</label>
              <input
                type="text"
                required
                value={formData.phone}
                onChange={(e) => handleChange('phone', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white text-xs font-mono-numbers text-[#18324A]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#18324A] mb-1">Support Email</label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => handleChange('email', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white text-xs text-[#18324A]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#18324A] mb-1">FSSAI License No</label>
              <input
                type="text"
                value={formData.fssai}
                onChange={(e) => handleChange('fssai', e.target.value)}
                placeholder="11521034000892"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white text-xs font-mono-numbers text-[#18324A]"
              />
            </div>
          </div>
        </div>

        {/* 2. Invoice Setup */}
        <div className="bg-white border border-[#D9EDFC] rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-[#D9EDFC]">
            <Receipt className="w-5 h-5 text-[#55B5F0]" />
            <h3 className="font-display font-bold text-base text-[#18324A]">
              Invoice Settings
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#18324A] mb-1">
                Invoice Number Prefix
              </label>
              <input
                type="text"
                value={formData.invoicePrefix}
                onChange={(e) => handleChange('invoicePrefix', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white text-xs font-mono-numbers text-[#18324A]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#18324A] mb-1">
                Starting Invoice Number
              </label>
              <input
                type="number"
                value={formData.invoiceStartNumber}
                onChange={(e) => handleChange('invoiceStartNumber', parseInt(e.target.value, 10) || 1001)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white text-xs font-mono-numbers text-[#18324A]"
              />
            </div>
          </div>
        </div>

        {/* 3. UPI QR Code Configuration */}
        <div className="bg-white border border-[#D9EDFC] rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-[#D9EDFC]">
            <QrCode className="w-5 h-5 text-[#55B5F0]" />
            <h3 className="font-display font-bold text-base text-[#18324A]">
              UPI QR Code & Digital Payments
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#18324A] mb-1">UPI ID (VPA) *</label>
              <input
                type="text"
                required
                value={formData.upiId}
                onChange={(e) => handleChange('upiId', e.target.value)}
                placeholder="dulcian@upi"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white text-xs font-mono-numbers text-[#18324A]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#18324A] mb-1">
                UPI Merchant Name *
              </label>
              <input
                type="text"
                required
                value={formData.upiName}
                onChange={(e) => handleChange('upiName', e.target.value)}
                placeholder="DULCIAN FOODS"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white text-xs font-bold text-[#18324A]"
              />
            </div>
          </div>
        </div>

        {/* 3B. Royalty / Loyalty Points Program */}
        <div className="bg-white border border-[#D9EDFC] rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-[#D9EDFC]">
            <Award className="w-5 h-5 text-[#55B5F0]" />
            <h3 className="font-display font-bold text-base text-[#18324A]">
              Royalty Points Program (Customer Rewards)
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div>
              <label className="block text-xs font-bold text-[#18324A] mb-1">
                Royalty Points Rate (% of Bill Amount)
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="20"
                value={formData.loyaltyRatePercent ?? 5}
                onChange={(e) =>
                  handleChange('loyaltyRatePercent', Math.max(0, parseFloat(e.target.value) || 0))
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white text-xs font-mono-numbers font-bold text-[#18324A]"
              />
              <p className="text-[11px] text-[#718096] mt-1">
                Example: At {formData.loyaltyRatePercent ?? 5}%, a {formData.currency}100 order earns{' '}
                <strong>{(((100 * (formData.loyaltyRatePercent ?? 5)) / 100)).toFixed(2)} pts</strong>{' '}
                (1 pt = {formData.currency}1 redeemable on next order).
              </p>
            </div>

            <div className="flex items-center pt-2 sm:pt-4">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-[#18324A]">
                <input
                  type="checkbox"
                  checked={formData.loyaltyEnabled !== false}
                  onChange={(e) => handleChange('loyaltyEnabled', e.target.checked)}
                  className="w-4 h-4 rounded text-[#55B5F0]"
                />
                <span>Enable Royalty Points earning, redemption & display on printed bills</span>
              </label>
            </div>
          </div>
        </div>

        {/* 4. Hardware & Printing Preferences */}
        <div className="bg-white border border-[#D9EDFC] rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-[#D9EDFC]">
            <Printer className="w-5 h-5 text-[#55B5F0]" />
            <h3 className="font-display font-bold text-base text-[#18324A]">
              Printer & Hardware Settings
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#18324A] mb-1">
                Default Thermal Printer Format
              </label>
              <select
                value={formData.printerFormat}
                onChange={(e) => handleChange('printerFormat', e.target.value as '80mm' | '58mm' | 'a4')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D9EDFC] bg-white text-xs text-[#18324A]"
              >
                <option value="80mm">80mm Thermal Receipt (Standard POS)</option>
                <option value="58mm">58mm Thermal Receipt (Compact Mini Printer)</option>
                <option value="a4">A4 Full Sheet Invoice</option>
              </select>
            </div>

            <div className="flex items-center pt-5">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-[#18324A]">
                <input
                  type="checkbox"
                  checked={formData.soundEffects}
                  onChange={(e) => {
                    handleChange('soundEffects', e.target.checked);
                    posAudio.enabled = e.target.checked;
                  }}
                  className="w-4 h-4 rounded text-[#55B5F0]"
                />
                <span>Enable tactile sound effects on item clicks and bill completion</span>
              </label>
            </div>
          </div>
        </div>

        {/* 4B. Data Removal Security (6-Digit Secret Code) */}
        <div className="bg-white border border-[#D9EDFC] rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-[#D9EDFC]">
            <Lock className="w-5 h-5 text-[#55B5F0]" />
            <h3 className="font-display font-bold text-base text-[#18324A]">
              Data Removal Security (6-Digit Secret Code)
            </h3>
          </div>

          <p className="text-xs text-[#718096]">
            Protect sales, customers, and expenses from unauthorized deletion. This 6-digit secret code is required whenever removing any single record or clearing all records across Dashboard, Customers, Expenses, or Settings, and syncs across all devices.
          </p>

          <div className="space-y-4">
            <div className="max-w-sm">
              <label className="block text-xs font-bold text-[#18324A] mb-1">
                6-Digit Secret Code
              </label>
              <div className="relative">
                <input
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={6}
                  value={formData.salesDeletePin ?? '123456'}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                    handleChange('salesDeletePin', digits);
                    setPinError(null);
                  }}
                  placeholder="6 digits (e.g. 123456)"
                  className={`w-full px-3.5 py-2.5 pr-10 rounded-xl border bg-white text-sm font-mono tracking-[0.25em] font-bold text-[#18324A] focus:outline-none focus:ring-2 ${
                    pinError
                      ? 'border-[#E85D5D] focus:ring-[#E85D5D]'
                      : 'border-[#D9EDFC] focus:ring-[#78C7F7]'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPin((prev) => !prev)}
                  title={showPin ? 'Hide secret code' : 'Show secret code'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#718096] hover:text-[#18324A] cursor-pointer"
                >
                  {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {pinError ? (
                <p className="text-[11px] text-[#E85D5D] font-bold mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{pinError}</span>
                </p>
              ) : (
                <p className="text-[11px] text-[#718096] mt-1">
                  Default code is <span className="font-mono font-bold text-[#18324A]">123456</span>. Click Save Changes after updating.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={invoicesCount === 0}
                onClick={() => {
                  posAudio.playClick();
                  setClearTarget('sales');
                }}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-red-200 bg-red-50/70 hover:bg-red-100 text-[#E85D5D] font-bold text-xs cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span>Remove All Sales ({invoicesCount})</span>
              </button>

              <button
                type="button"
                disabled={customersCount === 0}
                onClick={() => {
                  posAudio.playClick();
                  setClearTarget('customers');
                }}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-red-200 bg-red-50/70 hover:bg-red-100 text-[#E85D5D] font-bold text-xs cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span>Remove All Customers ({customersCount})</span>
              </button>

              <button
                type="button"
                disabled={expensesCount === 0}
                onClick={() => {
                  posAudio.playClick();
                  setClearTarget('expenses');
                }}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-red-200 bg-red-50/70 hover:bg-red-100 text-[#E85D5D] font-bold text-xs cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span>Remove All Expenses ({expensesCount})</span>
              </button>
            </div>
          </div>
        </div>

        {/* 5. Complete Database Backup & Restore */}
        <div className="bg-white border border-[#D9EDFC] rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-[#D9EDFC]">
            <ShieldCheck className="w-5 h-5 text-[#55B5F0]" />
            <h3 className="font-display font-bold text-base text-[#18324A]">
              Data Backup & Factory Restore
            </h3>
          </div>

          <p className="text-xs text-[#718096]">
            All business data is saved locally on your device using browser IndexedDB. Export regular backups to safeguard against accidental clearing of browser cache.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <input
              type="file"
              ref={fileInputRef}
              accept=".json"
              onChange={handleFileChange}
              className="hidden"
            />

            <button
              type="button"
              onClick={handleExportBackup}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#55B5F0] hover:bg-[#3FA6E8] text-white font-bold text-xs shadow-xs cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Download Complete Backup (JSON)</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#D9EDFC] bg-white hover:bg-[#F2F9FF] text-[#18324A] font-bold text-xs cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[#55B5F0]" />
              <span>Restore Database from File</span>
            </button>

            <button
              type="button"
              onClick={async () => {
                if (confirm('Are you sure you want to reset DULCIAN to starter sample food menu and default settings? Any unsaved edits will be replaced.')) {
                  posAudio.playClick();
                  await onResetDefaults();
                  window.location.reload();
                }
              }}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-red-200 text-[#E85D5D] hover:bg-red-50 font-bold text-xs cursor-pointer ml-auto"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reset to Defaults</span>
            </button>
          </div>
        </div>
      </form>

      <DeleteSalePinModal
        isOpen={Boolean(clearTarget)}
        mode="all"
        entitySingular={
          clearTarget === 'customers'
            ? 'Customer'
            : clearTarget === 'expenses'
              ? 'Expense'
              : 'Sale'
        }
        entityPlural={
          clearTarget === 'customers'
            ? 'Customers'
            : clearTarget === 'expenses'
              ? 'Expenses'
              : 'Sales'
        }
        targetLabel={
          clearTarget === 'customers'
            ? `All ${customersCount} Saved Customer${customersCount === 1 ? '' : 's'}`
            : clearTarget === 'expenses'
              ? `All ${expensesCount} Expense Record${expensesCount === 1 ? '' : 's'}`
              : `All ${invoicesCount} Recorded Sale${invoicesCount === 1 ? '' : 's'}`
        }
        targetSubtext={
          clearTarget === 'customers'
            ? 'Permanently removes all customer profiles and ledger transactions from this device and synced cloud devices.'
            : clearTarget === 'expenses'
              ? 'Permanently clears all expense entries from this device and synced cloud devices.'
              : 'Permanently clears all invoice history from this device and synced cloud devices.'
        }
        expectedPin={settings.salesDeletePin || '123456'}
        onClose={() => setClearTarget(null)}
        onVerifiedConfirm={async () => {
          if (clearTarget === 'customers') {
            await onDeleteAllCustomers();
          } else if (clearTarget === 'expenses') {
            await onDeleteAllExpenses();
          } else if (clearTarget === 'sales') {
            await onDeleteAllInvoices();
          }
        }}
      />
    </div>
  );
};
