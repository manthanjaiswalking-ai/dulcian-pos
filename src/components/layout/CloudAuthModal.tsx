/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  X,
  Cloud,
  Mail,
  Lock,
  Eye,
  EyeOff,
  LogIn,
  UserPlus,
  AlertCircle,
  CheckCircle2,
  Smartphone
} from 'lucide-react';
import {
  signInWithEmail,
  signUpWithEmail,
  resetPasswordEmail,
  signInWithGoogle,
  isNativeApp
} from '../../firebase';
import { posAudio } from '../../utils/audio';

interface CloudAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function getFriendlyAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const msg = err instanceof Error ? err.message : String(err || '');
  const combined = `${code} ${msg}`.toLowerCase();

  if (combined.includes('operation-not-allowed')) {
    return 'Email/Password login is not turned ON in Firebase yet. Open Firebase Console → Authentication → Sign-in method → enable Email/Password, then try again.';
  }
  if (
    combined.includes('invalid-credential') ||
    combined.includes('wrong-password') ||
    combined.includes('user-not-found')
  ) {
    return 'Incorrect email or password. If this is your first time setting up Cloud Sync, switch to "Create Account".';
  }
  if (combined.includes('email-already-in-use')) {
    return 'An account already exists with this email. Switch to "Sign In" and enter your password.';
  }
  if (combined.includes('weak-password')) {
    return 'Please choose a password with at least 6 characters.';
  }
  if (combined.includes('invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (combined.includes('too-many-requests')) {
    return 'Too many attempts. Please wait a minute and try again.';
  }
  if (combined.includes('network-request-failed')) {
    return 'No internet connection. Please check your Wi-Fi or mobile data and try again.';
  }
  if (combined.includes('popup-closed-by-user') || combined.includes('cancelled-popup-request')) {
    return '';
  }
  if (combined.includes('popup-blocked') || combined.includes('disallowed_useragent')) {
    return 'Google popup sign-in is blocked inside Android apps. Please use Email & Password above to sync across all devices.';
  }
  return 'Could not sign in right now. Please check your details and try again.';
}

export const CloudAuthModal: React.FC<CloudAuthModalProps> = ({ isOpen, onClose }) => {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const nativeApp = isNativeApp();

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    posAudio.playClick();
    setErrorMsg(null);
    setInfoMsg(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMsg('Please enter both your email and password.');
      return;
    }

    if (mode === 'signup') {
      if (password.length < 6) {
        setErrorMsg('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match.');
        return;
      }
    }

    setBusy(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(trimmedEmail, password);
      } else {
        await signUpWithEmail(trimmedEmail, password);
      }
      posAudio.playCheckoutSuccess();
      onClose();
    } catch (err) {
      const friendly = getFriendlyAuthError(err);
      if (friendly) setErrorMsg(friendly);
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async () => {
    posAudio.playClick();
    setErrorMsg(null);
    setInfoMsg(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMsg('Enter your email address first, then tap "Forgot password?".');
      return;
    }
    setBusy(true);
    try {
      await resetPasswordEmail(trimmedEmail);
      setInfoMsg(`Password reset link sent to ${trimmedEmail}. Check your inbox or spam folder.`);
    } catch (err) {
      const friendly = getFriendlyAuthError(err);
      if (friendly) setErrorMsg(friendly);
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    posAudio.playClick();
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      await signInWithGoogle();
      posAudio.playCheckoutSuccess();
      onClose();
    } catch (err) {
      const friendly = getFriendlyAuthError(err);
      if (friendly) setErrorMsg(friendly);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/55 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-white border border-[#D9EDFC] rounded-2xl max-w-md w-full shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-[#F2F9FF] border-b border-[#D9EDFC]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#B9E3FF]/45 text-[#55B5F0]">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display font-extrabold text-base text-[#18324A]">
                Multi-Device Cloud Sync
              </h3>
              <p className="text-[11px] text-[#718096]">
                Sign in with the same account on all phones &amp; counters
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in"
            className="p-1.5 rounded-lg text-[#718096] hover:text-[#18324A] hover:bg-white cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Mode Tabs */}
          <div className="grid grid-cols-2 gap-1 bg-[#F2F9FF] p-1 rounded-xl border border-[#D9EDFC]">
            <button
              type="button"
              onClick={() => {
                posAudio.playClick();
                setMode('signin');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                mode === 'signin'
                  ? 'bg-white text-[#18324A] shadow-2xs border border-[#78C7F7]'
                  : 'text-[#718096] hover:text-[#18324A]'
              }`}
            >
              <LogIn className="w-3.5 h-3.5 text-[#55B5F0]" />
              <span>Sign In</span>
            </button>
            <button
              type="button"
              onClick={() => {
                posAudio.playClick();
                setMode('signup');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                mode === 'signup'
                  ? 'bg-white text-[#18324A] shadow-2xs border border-[#78C7F7]'
                  : 'text-[#718096] hover:text-[#18324A]'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5 text-[#55B5F0]" />
              <span>Create Account</span>
            </button>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[#E85D5D] text-xs font-semibold flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[#22A06B] text-xs font-semibold flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          {/* Email & Password Form (Works in Android APK + Web + iOS) */}
          <form onSubmit={handleEmailSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-[#18324A] mb-1">
                Store Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="yourshop@gmail.com"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#D9EDFC] bg-[#F2F9FF] text-xs text-[#18324A] focus:outline-none focus:bg-white focus:border-[#55B5F0]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-[#18324A]">Password</label>
                {mode === 'signin' && (
                  <button
                    type="button"
                    onClick={handlePasswordReset}
                    disabled={busy}
                    className="text-[11px] font-bold text-[#55B5F0] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full pl-9 pr-10 py-2.5 rounded-xl border border-[#D9EDFC] bg-[#F2F9FF] text-xs text-[#18324A] focus:outline-none focus:bg-white focus:border-[#55B5F0]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#718096] hover:text-[#18324A] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-bold text-[#18324A] mb-1">
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#D9EDFC] bg-[#F2F9FF] text-xs text-[#18324A] focus:outline-none focus:bg-white focus:border-[#55B5F0]"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#55B5F0] hover:bg-[#3FA6E8] text-white font-bold text-xs shadow-xs transition-all cursor-pointer disabled:opacity-60 active:scale-[0.98]"
            >
              {mode === 'signin' ? (
                <>
                  <LogIn className="w-4 h-4" />
                  <span>{busy ? 'Signing in...' : 'Sign In & Sync Devices'}</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>{busy ? 'Creating account...' : 'Create Store Sync Account'}</span>
                </>
              )}
            </button>
          </form>

          {/* Android APK hint OR Web Google Sign-In option */}
          {nativeApp ? (
            <div className="p-3 rounded-xl bg-[#F2F9FF] border border-[#D9EDFC] text-[11px] text-[#718096] flex items-start gap-2">
              <Smartphone className="w-4 h-4 text-[#55B5F0] shrink-0 mt-0.5" />
              <span>
                Use the <strong className="text-[#18324A]">same Email &amp; Password</strong> on
                every Android phone and tablet to sync bills, menu items, customers, and expenses
                live.
              </span>
            </div>
          ) : (
            <>
              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-[#D9EDFC]" />
                <span className="px-2.5 text-[10px] font-bold uppercase text-[#718096]">
                  Or on Web Browser
                </span>
                <div className="flex-grow border-t border-[#D9EDFC]" />
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleSignIn}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-[#D9EDFC] bg-white hover:bg-[#F2F9FF] text-[#18324A] font-bold text-xs transition-colors cursor-pointer disabled:opacity-60"
              >
                <Cloud className="w-4 h-4 text-[#55B5F0]" />
                <span>Continue with Google (Web)</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
