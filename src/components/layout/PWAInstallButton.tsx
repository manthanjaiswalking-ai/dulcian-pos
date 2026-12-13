/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Smartphone, Download, X, Check, Copy, WifiOff } from 'lucide-react';
import { usePWAInstall, useOnlineStatus } from '../../hooks/usePWAInstall';
import { posAudio } from '../../utils/audio';
import { APP_LOGO_URL } from '../../utils/receiptGenerator';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  // Already running as an installed standalone app
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    posAudio.playClick();
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  const handleCopyLink = async () => {
    posAudio.playClick();
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="Install DULCIAN POS as an Android or mobile app"
        className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#78C7F7] bg-[#F2F9FF] hover:bg-[#E1F3FF] text-[#18324A] text-xs font-bold transition-all cursor-pointer whitespace-nowrap active:scale-[0.98]"
      >
        {isInstallable ? (
          <Download className="w-4 h-4 text-[#55B5F0]" />
        ) : (
          <Smartphone className="w-4 h-4 text-[#55B5F0]" />
        )}
        <span className="hidden sm:inline">
          {isInstallable ? 'Install App' : isIOS ? 'Install iOS' : 'Android App'}
        </span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-[#D9EDFC] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 bg-[#F2F9FF] border-b border-[#D9EDFC]">
              <div className="flex items-center gap-3">
                <img
                  src={APP_LOGO_URL}
                  alt="DULCIAN Logo"
                  className="w-11 h-11 rounded-xl object-cover border border-[#D9EDFC] bg-[#CFE6EE]"
                />
                <div>
                  <h3 className="font-display font-extrabold text-base text-[#18324A]">
                    Install DULCIAN POS App
                  </h3>
                  <p className="text-[11px] text-[#718096]">
                    Full-screen offline Android &amp; iOS app with home-screen icon
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="p-1.5 rounded-lg text-[#718096] hover:text-[#18324A] hover:bg-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 space-y-4 text-xs text-[#18324A]">
              {isInstallable ? (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900">
                  <p className="font-bold text-sm mb-1">Ready for 1-Tap Install</p>
                  <p className="text-xs text-emerald-800">
                    Your device supports direct installation. Tap the button below to add DULCIAN
                    POS to your Android home screen and app drawer.
                  </p>
                  <button
                    type="button"
                    onClick={async () => {
                      posAudio.playClick();
                      const ok = await install();
                      if (ok) setShowGuide(false);
                    }}
                    className="mt-3 w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#22A06B] hover:bg-[#1b8357] text-white font-bold text-xs cursor-pointer transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>Install DULCIAN POS Now</span>
                  </button>
                </div>
              ) : (
                <>
                  {/* Android Chrome Instructions */}
                  <div
                    className={`p-3.5 rounded-xl border ${
                      isAndroid || !isIOS
                        ? 'bg-[#F2F9FF] border-[#78C7F7]'
                        : 'bg-white border-[#D9EDFC]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-display font-bold text-sm text-[#18324A]">
                        On Android (Chrome)
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white border border-[#D9EDFC] text-[#55B5F0]">
                        Recommended
                      </span>
                    </div>
                    <ol className="list-decimal list-inside space-y-1 text-[#4A5568]">
                      <li>
                        Open this app link in <strong>Google Chrome</strong> on your Android phone
                        or tablet.
                      </li>
                      <li>
                        Tap the <strong>3-dot menu (⋮)</strong> in the top-right corner of Chrome.
                      </li>
                      <li>
                        Tap <strong>Install app</strong> (or <strong>Add to Home screen</strong>)
                        and confirm <strong>Install</strong>.
                      </li>
                    </ol>
                  </div>

                  {/* iOS Safari Instructions */}
                  <div
                    className={`p-3.5 rounded-xl border ${
                      isIOS ? 'bg-[#F2F9FF] border-[#78C7F7]' : 'bg-white border-[#D9EDFC]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-display font-bold text-sm text-[#18324A]">
                        On iPhone / iPad (Safari)
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white border border-[#D9EDFC] text-[#55B5F0]">
                        Best for iOS
                      </span>
                    </div>
                    <ol className="list-decimal list-inside space-y-1 text-[#4A5568]">
                      <li>
                        Open your permanent DULCIAN POS link in <strong>Safari</strong>.
                      </li>
                      <li>
                        Tap the <strong>Share</strong> icon in the bottom toolbar.
                      </li>
                      <li>
                        Scroll down and tap <strong>Add to Home Screen</strong>, then tap{' '}
                        <strong>Add</strong> for a full-screen offline iOS app that never expires.
                      </li>
                    </ol>
                  </div>
                </>
              )}

              {/* Build Standalone Android APK & iOS IPA via Capacitor + GitHub Actions */}
              <div className="p-3.5 rounded-xl bg-white border border-[#D9EDFC] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-display font-bold text-sm text-[#18324A]">
                    Native Android (.APK) &amp; iOS (.IPA)
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#F2F9FF] border border-[#D9EDFC] text-[#55B5F0]">
                    Capacitor Ready
                  </span>
                </div>
                <p className="text-[11px] text-[#718096]">
                  Your GitHub repository includes automatic Capacitor builders for{' '}
                  <strong className="text-[#18324A]">DULCIAN-POS.apk</strong> (Android) and{' '}
                  <strong className="text-[#18324A]">DULCIAN-POS-iOS.ipa</strong> (iOS):
                </p>
                <ol className="list-decimal list-inside space-y-1 text-[11px] text-[#4A5568]">
                  <li>
                    Push your latest update to GitHub and open the <strong>Actions</strong> tab.
                  </li>
                  <li>
                    For Android, download <strong>DULCIAN-POS-APK</strong> from{' '}
                    <strong>Build DULCIAN POS Android APK</strong>.
                  </li>
                  <li>
                    For iOS sideloading / Xcode, run <strong>Build DULCIAN POS iOS App (.ipa)</strong>{' '}
                    and download <strong>DULCIAN-POS-iOS-IPA</strong>.
                  </li>
                </ol>
              </div>

              {/* Copy Link Helper */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-[#D9EDFC] bg-[#F2F9FF] hover:bg-[#E1F3FF] text-[#18324A] font-bold text-xs cursor-pointer transition-colors"
                >
                  {copied ? (
                    <>
                      <Check className="w-4 h-4 text-[#22A06B]" />
                      <span>App Link Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 text-[#55B5F0]" />
                      <span>Copy App Link for Phone</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="py-2.5 px-4 rounded-xl bg-[#55B5F0] hover:bg-[#3FA6E8] text-white font-bold text-xs cursor-pointer transition-colors"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="no-print fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-white shadow-lg">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline Mode — All POS bills &amp; stock saved locally</span>
    </div>
  );
};
