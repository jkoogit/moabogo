// ============================================================================
// src/app/AppHeader.tsx
// 전역 통합 헤더 내비게이션 및 뷰포트 시뮬레이션 바 (WP-05 App.tsx 분해)
// ============================================================================

import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle,
  ChevronDown,
  Menu,
  Monitor,
  Smartphone,
  Tablet,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { MoaLogo } from '../components/MoaLogo';
import { ThemeToggle } from '../components/ThemeToggle';
import type { ScreenMeta } from './screenRegistry';

export type DeviceViewportMode = 'FULL' | 'TABLET' | 'MOBILE';

export interface AppHeaderProps {
  isDawn: boolean;
  isDark: boolean;
  isLoggedIn: boolean;
  currentScreen: string;
  screens: ScreenMeta[];
  deviceView: DeviceViewportMode;
  isOffline: boolean;
  onOpenDrawer: () => void;
  onSelectScreen: (screenId: string) => void;
  onLogoClick: () => void;
  onOpenCommand: () => void;
  onToggleAuth: () => void;
  onChangeDeviceView: (mode: DeviceViewportMode) => void;
  onToggleOffline: () => void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  isDawn,
  isDark,
  isLoggedIn,
  currentScreen,
  screens,
  deviceView,
  isOffline,
  onOpenDrawer,
  onSelectScreen,
  onLogoClick,
  onOpenCommand,
  onToggleAuth,
  onChangeDeviceView,
  onToggleOffline,
}) => {
  const [isDeviceMenuOpen, setIsDeviceMenuOpen] = useState(false);
  const deviceMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (deviceMenuRef.current && !deviceMenuRef.current.contains(e.target as Node)) {
        setIsDeviceMenuOpen(false);
      }
    };
    if (isDeviceMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isDeviceMenuOpen]);

  return (
    <header
      className={`sticky top-0 z-40 backdrop-blur-md border-b transition-colors duration-200 ${
        isDawn
          ? 'border-[#1e3a6d] bg-[#0a142c]/90 text-[#f0f6fc]'
          : isDark
          ? 'border-[#27272a] bg-[#141416]/90 text-[#f4f4f6]'
          : 'border-slate-200 bg-white/90 text-slate-900 shadow-2xs'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {isLoggedIn && currentScreen !== 'SCR-GNT-01' && (
            <button
              type="button"
              onClick={onOpenDrawer}
              className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border transition-all cursor-pointer ${
                isDark
                  ? 'bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white hover:bg-slate-700'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:text-slate-900 hover:bg-slate-100'
              }`}
              title="전체 서비스 메뉴 열기"
              aria-label="전체 메뉴 열기"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}
          <MoaLogo onClick={onLogoClick} />
        </div>

        <div className="flex-1 max-w-sm sm:max-w-md mx-2 flex items-center gap-2">
          <div className="relative flex-1">
            <select
              value={currentScreen}
              onChange={(e) => onSelectScreen(e.target.value)}
              className={`w-full h-8 pl-3 pr-8 text-xs font-bold rounded-lg appearance-none cursor-pointer border transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/30 ${
                isDark
                  ? 'bg-slate-800 border-slate-700 text-white hover:border-slate-600'
                  : 'bg-slate-50 border-slate-200 text-slate-900 hover:border-slate-300'
              }`}
            >
              {screens.map((s) => (
                <option key={s.id} value={s.id}>
                  [{s.id}] {s.name} ({s.category})
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
          </div>

          <button
            type="button"
            onClick={onOpenCommand}
            className={`hidden sm:flex items-center gap-1 px-2.5 h-8 rounded-lg border text-xs font-semibold shrink-0 transition-colors ${
              isDark
                ? 'bg-slate-800/90 border-slate-700 text-slate-300 hover:text-white hover:border-slate-600'
                : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300'
            }`}
            title="커맨드 팔레트 열기 (단축키: ⌘K 또는 Ctrl+K)"
          >
            <kbd className="font-mono text-[10px] px-1 py-0.5 rounded bg-black/10 dark:bg-white/10">
              ⌘K
            </kbd>
          </button>

          <button
            type="button"
            onClick={onToggleAuth}
            className={`hidden md:flex items-center gap-1 px-2 h-7 rounded-full text-[10px] font-bold border transition-all whitespace-nowrap shrink-0 ${
              isLoggedIn
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20'
                : 'bg-slate-500/10 text-slate-500 dark:text-slate-400 border-slate-500/20 hover:bg-slate-500/20'
            }`}
            title="클릭하여 회원 로그인 / 게스트 상태 시뮬레이션 전환"
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${isLoggedIn ? 'bg-emerald-500' : 'bg-slate-400'}`}
            />
            <span>{isLoggedIn ? '회원 로그인됨' : '게스트(비로그인)'}</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div ref={deviceMenuRef} className="relative hidden md:block">
            <button
              type="button"
              onClick={() => setIsDeviceMenuOpen((prev) => !prev)}
              className={`p-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                isDeviceMenuOpen
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                  : isDark
                  ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white hover:bg-slate-700'
                  : 'bg-white border-slate-200 text-slate-700 hover:text-slate-900 hover:bg-slate-50'
              }`}
              title={`화면 뷰포트 모드 변경 (현재: ${
                deviceView === 'FULL'
                  ? 'PC 풀화면'
                  : deviceView === 'TABLET'
                  ? '태블릿 (860px)'
                  : '모바일 (420px)'
              })`}
            >
              {deviceView === 'FULL' && <Monitor className="w-3.5 h-3.5" />}
              {deviceView === 'TABLET' && <Tablet className="w-3.5 h-3.5" />}
              {deviceView === 'MOBILE' && <Smartphone className="w-3.5 h-3.5" />}
              <ChevronDown
                className={`w-3 h-3 transition-transform duration-200 ${
                  isDeviceMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isDeviceMenuOpen && (
              <div
                className={`absolute right-0 top-full mt-1.5 w-48 rounded-xl border shadow-xl p-1.5 z-50 animate-in fade-in zoom-in-95 duration-150 ${
                  isDark
                    ? 'bg-slate-900/95 border-slate-800 text-slate-100 backdrop-blur-md'
                    : 'bg-white/95 border-slate-200 text-slate-800 backdrop-blur-md'
                }`}
              >
                <div className="px-2 py-1 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                  뷰포트 모드 선택
                </div>
                {(
                  [
                    { mode: 'FULL', label: 'PC 풀화면', desc: '전체 반응형 뷰', icon: Monitor },
                    { mode: 'TABLET', label: '태블릿 모드', desc: '860px 뷰포트', icon: Tablet },
                    { mode: 'MOBILE', label: '모바일 모드', desc: '420px Spacious 뷰', icon: Smartphone },
                  ] as const
                ).map(({ mode, label, desc, icon: Icon }) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      onChangeDeviceView(mode);
                      setIsDeviceMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      deviceView === mode
                        ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-bold'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Icon className="w-4 h-4 shrink-0" />
                      <div className="text-left">
                        <div className="text-xs">{label}</div>
                        <div className="text-[10px] text-slate-400">{desc}</div>
                      </div>
                    </div>
                    {deviceView === mode && (
                      <CheckCircle className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            onClick={onToggleOffline}
            title={isOffline ? '클릭하여 온라인으로 복귀' : '클릭하여 오프라인 PWA 시뮬레이션'}
            className={`p-1.5 rounded-lg border text-xs font-semibold transition-all ${
              isOffline
                ? 'bg-amber-500/20 border-amber-500/40 text-amber-300 animate-pulse'
                : isDark
                ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {isOffline ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
          </button>

          <ThemeToggle />
        </div>
      </div>
    </header>
  );
};
