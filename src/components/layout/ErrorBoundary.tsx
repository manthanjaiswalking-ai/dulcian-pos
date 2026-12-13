/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { FIREBASE_PROJECT_ID, FIRESTORE_DATABASE_ID } from '../../firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected error occurred.'
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('DULCIAN POS ErrorBoundary caught error:', error, info);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isQuotaError = this.state.errorMessage.toLowerCase().includes('quota exceeded');
    const upgradeUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/firestore/databases/${FIRESTORE_DATABASE_ID}/data?openUpgradeDialog=true`;

    return (
      <div className="min-h-screen bg-[#F2F9FF] flex items-center justify-center p-4 text-[#18324A]">
        <div className="bg-white border border-[#D9EDFC] rounded-2xl max-w-md w-full p-6 shadow-xl text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center text-[#E85D5D] mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h2 className="font-display font-extrabold text-xl text-[#18324A]">
            {isQuotaError ? 'Daily Cloud Sync Quota Reached' : 'Something Went Wrong'}
          </h2>
          <p className="text-xs text-[#718096] leading-relaxed">
            {isQuotaError
              ? 'Your free daily Firestore sync limit has been reached. Quota resets tomorrow at midnight Pacific, or you can upgrade your Firebase project.'
              : 'DULCIAN POS encountered a sync or rendering issue. Reload the page to continue safely.'}
          </p>
          {isQuotaError && (
            <a
              href={upgradeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block text-xs font-bold text-[#55B5F0] hover:underline"
            >
              Open Firebase Database Upgrade Settings
            </a>
          )}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#55B5F0] hover:bg-[#3FA6E8] text-white font-bold text-xs shadow-xs cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reload POS</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
