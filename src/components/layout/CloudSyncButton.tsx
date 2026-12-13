/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { Cloud, LogIn, LogOut, CheckCircle2, RefreshCw } from 'lucide-react';
import { User } from 'firebase/auth';
import { posAudio } from '../../utils/audio';

interface CloudSyncButtonProps {
  user: User | null;
  authReady: boolean;
  isSyncing: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const CloudSyncButton: React.FC<CloudSyncButtonProps> = ({
  user,
  authReady,
  isSyncing,
  onSignIn,
  onSignOut
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    if (menuOpen) {
      document.addEventListener('mousedown', onDocClick);
    }
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  const handleSignIn = async () => {
    posAudio.playClick();
    setAuthError(null);
    setBusy(true);
    try {
      await onSignIn();
      setMenuOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in was cancelled.';
      if (!msg.includes('popup-closed-by-user') && !msg.includes('cancelled-popup-request')) {
        setAuthError('Could not sign in with Google. Please allow popups and try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    posAudio.playClick();
    setBusy(true);
    try {
      await onSignOut();
      setMenuOpen(false);
    } finally {
      setBusy(false);
    }
  };

  if (!authReady) {
    return null;
  }

  if (!user) {
    return (
      <div className="relative" ref={containerRef}>
        <button
          type="button"
          onClick={handleSignIn}
          disabled={busy}
          title="Sign in with Google to sync bills & changes across all devices"
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#78C7F7] bg-[#F2F9FF] hover:bg-[#E6F4FE] text-[#18324A] text-xs font-bold transition-all cursor-pointer whitespace-nowrap disabled:opacity-60"
        >
          <LogIn className="w-3.5 h-3.5 text-[#55B5F0]" />
          <span className="hidden sm:inline">{busy ? 'Signing in...' : 'Sync Devices'}</span>
        </button>
        {authError && (
          <div className="absolute right-0 mt-2 w-64 p-3 rounded-xl bg-white border border-red-200 shadow-lg text-[11px] text-[#E85D5D] font-semibold z-50">
            {authError}
          </div>
        )}
      </div>
    );
  }

  const initial = (user.displayName || user.email || 'D').charAt(0).toUpperCase();

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          posAudio.playClick();
          setMenuOpen((prev) => !prev);
        }}
        title={`Synced as ${user.email}`}
        className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl border border-[#D9EDFC] bg-[#F2F9FF] hover:bg-[#E6F4FE] text-[#18324A] text-xs font-bold transition-all cursor-pointer"
      >
        {user.photoURL ? (
          <img
            src={user.photoURL}
            alt={user.displayName || 'Account'}
            referrerPolicy="no-referrer"
            className="w-6 h-6 rounded-full object-cover border border-[#78C7F7]"
          />
        ) : (
          <div className="w-6 h-6 rounded-full bg-[#55B5F0] text-white flex items-center justify-center text-[11px] font-extrabold">
            {initial}
          </div>
        )}
        <span className="hidden xl:inline max-w-[110px] truncate">
          {isSyncing ? 'Syncing...' : 'Cloud Synced'}
        </span>
        {isSyncing ? (
          <RefreshCw className="w-3.5 h-3.5 text-[#55B5F0] animate-spin" />
        ) : (
          <Cloud className="w-3.5 h-3.5 text-[#22A06B]" />
        )}
      </button>

      {menuOpen && (
        <div className="absolute right-0 mt-2 w-72 bg-white border border-[#D9EDFC] rounded-2xl shadow-xl p-4 z-50 space-y-3 animate-in fade-in duration-100">
          <div className="flex items-center gap-2.5 pb-3 border-b border-[#D9EDFC]">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Account'}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover border border-[#78C7F7]"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-[#55B5F0] text-white flex items-center justify-center font-extrabold text-sm">
                {initial}
              </div>
            )}
            <div className="min-w-0">
              <p className="font-bold text-xs text-[#18324A] truncate">
                {user.displayName || 'DULCIAN Store Account'}
              </p>
              <p className="text-[11px] text-[#718096] truncate">{user.email}</p>
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-[#F2F9FF] border border-[#D9EDFC] text-[11px] text-[#18324A] space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-[#22A06B]">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>Multi-Device Live Sync Active</span>
            </div>
            <p className="text-[#718096] leading-relaxed">
              Sign in with this same Google account on your phone, tablet, or computer to see every bill and menu change instantly.
            </p>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            disabled={busy}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-[#E85D5D] text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out of Cloud Sync</span>
          </button>
        </div>
      )}
    </div>
  );
};
