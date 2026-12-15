/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  ShoppingBag,
  LayoutDashboard,
  UtensilsCrossed,
  Boxes,
  Users,
  Receipt,
  BarChart3,
  Settings,
  Volume2,
  VolumeX,
  WifiOff,
  Wifi,
  MessageCircle,
  ChefHat
} from 'lucide-react';
import { posAudio } from '../../utils/audio';
import { PWAInstallButton } from './PWAInstallButton';
import { CloudSyncButton } from './CloudSyncButton';
import { User } from 'firebase/auth';

export type NavTab =
  | 'pos'
  | 'orders'
  | 'dashboard'
  | 'menu'
  | 'inventory'
  | 'customers'
  | 'whatsapp'
  | 'expenses'
  | 'reports'
  | 'settings';

interface NavbarProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  onNewBill: () => void;
  cartItemCount: number;
  preparingOrdersCount: number;
  cloudUser: User | null;
  authReady: boolean;
  isSyncing: boolean;
  onCloudSignIn: () => Promise<void>;
  onCloudSignOut: () => Promise<void>;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onTabChange,
  onNewBill,
  cartItemCount,
  preparingOrdersCount,
  cloudUser,
  authReady,
  isSyncing,
  onCloudSignIn,
  onCloudSignOut
}) => {
  const [currentTime, setCurrentTime] = useState<string>('');
  const [isSoundOn, setIsSoundOn] = useState<boolean>(true);
  const [isOnline, setIsOnline] = useState<boolean>(true);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true
        })
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    setIsOnline(navigator.onLine);

    return () => {
      clearInterval(interval);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const toggleSound = () => {
    const next = !isSoundOn;
    setIsSoundOn(next);
    posAudio.enabled = next;
    if (next) posAudio.playClick();
  };

  const navItems: { id: NavTab; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'pos', label: 'POS Billing', icon: ShoppingBag },
    { id: 'orders', label: 'Order List', icon: ChefHat },
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'menu', label: 'Menu & Products', icon: UtensilsCrossed },
    { id: 'inventory', label: 'Inventory', icon: Boxes },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'whatsapp', label: 'WhatsApp', icon: MessageCircle },
    { id: 'expenses', label: 'Expenses', icon: Receipt },
    { id: 'reports', label: 'Reports', icon: BarChart3 },
    { id: 'settings', label: 'Settings', icon: Settings }
  ];

  return (
    <header className="no-print sticky top-0 z-40 bg-white border-b border-[#D9EDFC] shadow-sm select-none">
      <div className="max-w-[1700px] mx-auto px-4 lg:px-6 h-16 flex items-center justify-between gap-4">
        {/* Brand Zone */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="w-11 h-11 rounded-xl overflow-hidden bg-[#CFE6EE] border border-[#D9EDFC] flex items-center justify-center shadow-xs shrink-0">
            <img
              src="./assets/aistudio/5DCD2C6B-07AB-4F4B-B5F6-E878CDF18A9D_da1dd657.WEBP"
              alt="DULCIAN Logo"
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
          </div>
          <button
            onClick={() => onTabChange('pos')}
            className="text-left group cursor-pointer focus:outline-none"
          >
            <span className="font-display text-2xl font-extrabold tracking-tight text-[#18324A] group-hover:text-[#55B5F0] transition-colors leading-none block">
              DULCIAN
            </span>
            <span className="text-[11px] font-semibold text-[#718096] tracking-wider uppercase">
              Food & POS Billing
            </span>
          </button>
        </div>

        {/* Center: Navigation Links */}
        <nav className="hidden md:flex items-center gap-1 overflow-x-auto py-1 scrollbar-none">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  posAudio.playClick();
                  onTabChange(item.id);
                }}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-[#B9E3FF]/40 text-[#18324A] shadow-xs border border-[#78C7F7]/60'
                    : 'text-[#718096] hover:text-[#18324A] hover:bg-[#F2F9FF]'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-[#55B5F0]' : 'text-[#718096]'}`} />
                <span>{item.label}</span>
                {item.id === 'pos' && cartItemCount > 0 && (
                  <span className="ml-1 px-1.5 py-0.2 bg-[#55B5F0] text-white text-[11px] font-bold rounded-full">
                    {cartItemCount}
                  </span>
                )}
                {item.id === 'orders' && preparingOrdersCount > 0 && (
                  <span className="ml-1 px-1.5 py-0.2 bg-amber-500 text-white text-[11px] font-bold rounded-full">
                    {preparingOrdersCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Zone: System Status & Primary Action */}
        <div className="flex items-center gap-2.5 shrink-0">
          {/* Real-time Clock */}
          <div className="hidden lg:flex flex-col items-end pr-2 border-r border-[#D9EDFC]">
            <span className="font-mono-numbers text-xs font-semibold text-[#18324A]">
              {currentTime || '--:--:--'}
            </span>
            <span className="text-[10px] text-[#718096] flex items-center gap-1">
              {isOnline ? (
                <>
                  <Wifi className="w-2.5 h-2.5 text-[#22A06B]" />
                  <span>Offline Ready</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-2.5 h-2.5 text-amber-500" />
                  <span>Local Mode</span>
                </>
              )}
            </span>
          </div>

          {/* Multi-Device Cloud Sync (Google Account) */}
          <CloudSyncButton
            user={cloudUser}
            authReady={authReady}
            isSyncing={isSyncing}
            onSignIn={onCloudSignIn}
            onSignOut={onCloudSignOut}
          />

          {/* Install Android / Mobile App Button */}
          <PWAInstallButton />

          {/* Sound Toggle */}
          <button
            onClick={toggleSound}
            title={isSoundOn ? 'Mute sound effects' : 'Enable sound effects'}
            className="p-2 rounded-xl text-[#718096] hover:text-[#18324A] hover:bg-[#F2F9FF] border border-[#D9EDFC] cursor-pointer transition-colors"
          >
            {isSoundOn ? (
              <Volume2 className="w-4 h-4 text-[#55B5F0]" />
            ) : (
              <VolumeX className="w-4 h-4 text-[#718096]" />
            )}
          </button>

          {/* Quick New Bill Button */}
          <button
            onClick={() => {
              posAudio.playClick();
              onNewBill();
              if (activeTab !== 'pos') onTabChange('pos');
            }}
            className="flex items-center gap-2 px-4 py-2 bg-[#55B5F0] hover:bg-[#3FA6E8] active:scale-[0.98] text-white text-sm font-bold rounded-xl shadow-xs transition-all cursor-pointer whitespace-nowrap"
          >
            <ShoppingBag className="w-4 h-4" />
            <span className="hidden sm:inline">New Bill</span>
          </button>
        </div>
      </div>

      {/* Mobile Nav strip for small screens */}
      <div className="md:hidden flex items-center gap-1 overflow-x-auto px-3 py-2 bg-[#F2F9FF] border-t border-[#D9EDFC] scrollbar-none">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                posAudio.playClick();
                onTabChange(item.id);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-white text-[#18324A] shadow-xs border border-[#78C7F7]'
                  : 'text-[#718096]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
              {item.id === 'pos' && cartItemCount > 0 && (
                <span className="px-1.5 py-0.2 bg-[#55B5F0] text-white text-[10px] font-bold rounded-full">
                  {cartItemCount}
                </span>
              )}
              {item.id === 'orders' && preparingOrdersCount > 0 && (
                <span className="px-1.5 py-0.2 bg-amber-500 text-white text-[10px] font-bold rounded-full">
                  {preparingOrdersCount}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </header>
  );
};
