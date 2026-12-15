/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { Lock, Trash2, X, AlertTriangle, Eye, EyeOff } from 'lucide-react';
import { posAudio } from '../../utils/audio';

interface DeleteSalePinModalProps {
  isOpen: boolean;
  mode: 'single' | 'multiple' | 'all';
  selectedCount?: number;
  entitySingular?: string;
  entityPlural?: string;
  targetLabel: string;
  targetSubtext?: string;
  expectedPin: string;
  onClose: () => void;
  onVerifiedConfirm: () => Promise<void>;
}

export const DeleteSalePinModal: React.FC<DeleteSalePinModalProps> = ({
  isOpen,
  mode,
  selectedCount,
  entitySingular = 'Sale',
  entityPlural = 'Sales',
  targetLabel,
  targetSubtext,
  expectedPin,
  onClose,
  onVerifiedConfirm
}) => {
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const validExpectedPin = /^\d{6}$/.test(expectedPin) ? expectedPin : '123456';

  useEffect(() => {
    if (isOpen) {
      setPin('');
      setShowPin(false);
      setError(null);
      setDeleting(false);
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pin.length !== 6) {
      posAudio.playAlert();
      setError('Please enter all 6 digits of the secret code.');
      return;
    }

    if (pin !== validExpectedPin) {
      posAudio.playAlert();
      setError('Incorrect 6-digit secret code. Access denied.');
      setPin('');
      inputRef.current?.focus();
      return;
    }

    setError(null);
    setDeleting(true);
    try {
      await onVerifiedConfirm();
      posAudio.playClick();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Failed to remove ${entitySingular.toLowerCase()} record.`
      );
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white border border-[#D9EDFC] rounded-2xl max-w-md w-full shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-red-50/70 border-b border-red-100">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-white border border-red-200 text-[#E85D5D]">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-display font-bold text-base text-[#18324A]">
                {mode === 'all'
                  ? `Remove All ${entityPlural}`
                  : mode === 'multiple'
                    ? `Remove ${selectedCount || ''} Selected ${entityPlural}`
                    : `Remove ${entitySingular}`}
              </h3>
              <p className="text-[11px] text-[#718096]">
                6-digit secret code required to confirm deletion
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#718096] hover:text-[#18324A] hover:bg-white rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Target Summary Box */}
          <div className="p-3.5 rounded-xl bg-[#F2F9FF] border border-[#D9EDFC] flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-[#E85D5D] shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-bold text-[#18324A]">{targetLabel}</p>
              {targetSubtext && <p className="text-[#718096] mt-0.5">{targetSubtext}</p>}
              <p className="text-[11px] text-[#E85D5D] font-semibold mt-1">
                This action permanently deletes the record{mode !== 'single' ? 's' : ''} across all synced devices.
              </p>
            </div>
          </div>

          {/* 6-Digit PIN Input */}
          <div>
            <label className="block text-xs font-bold text-[#18324A] mb-1.5">
              Enter 6-Digit Secret Code *
            </label>
            <div className="relative">
              <input
                ref={inputRef}
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                autoComplete="off"
                maxLength={6}
                value={pin}
                onChange={(e) => {
                  const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 6);
                  setPin(digitsOnly);
                  if (error) setError(null);
                }}
                placeholder="• • • • • •"
                className="w-full px-4 py-3 pr-10 rounded-xl border border-[#D9EDFC] bg-[#F2F9FF] focus:bg-white focus:border-[#55B5F0] focus:outline-none font-mono-numbers text-center text-xl font-extrabold tracking-[0.5em] text-[#18324A]"
              />
              <button
                type="button"
                onClick={() => setShowPin((prev) => !prev)}
                aria-label={showPin ? 'Hide secret code' : 'Show secret code'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#718096] hover:text-[#18324A] cursor-pointer"
              >
                {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {validExpectedPin === '123456' && (
              <p className="text-[11px] text-[#718096] mt-1.5 text-center">
                Default code: <span className="font-mono-numbers font-bold text-[#18324A]">123456</span> (change anytime in Settings)
              </p>
            )}

            {error && (
              <p className="mt-2 text-xs font-bold text-[#E85D5D] bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-center">
                {error}
              </p>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={deleting}
              className="px-4 py-2.5 rounded-xl border border-[#D9EDFC] bg-white text-[#718096] hover:text-[#18324A] text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={deleting || pin.length !== 6}
              className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#E85D5D] hover:bg-red-600 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>
                {deleting
                  ? 'Removing...'
                  : mode === 'all'
                    ? `Confirm Remove All`
                    : mode === 'multiple'
                      ? `Confirm Remove (${selectedCount || 0})`
                      : `Confirm Remove ${entitySingular}`}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
