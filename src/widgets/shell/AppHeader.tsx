// ============================================================================
// src/widgets/shell/AppHeader.tsx
// 전역 통합 헤더 내비게이션 및 뷰포트 시뮬레이션 바 (WP-04 / WP-05)
// ============================================================================

import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle,
  ChevronDown,
  LogIn,
  LogOut,
  Menu,
  Monitor,
  Smartphone,
  Tablet,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { MoaLogo, ThemeToggle } from '../../shared/ui';
import type { ScreenMeta } from '../../app/screenRegistry';
import type { OfflineCategory, OfflineServiceCode } from '../../services/offlineState';

/** [뷰포트 모드] 헤더 시뮬레이션 디바이스 폭 구분 */
export type DeviceViewportMode = 'FULL' | 'TABLET' | 'MOBILE';

/** [AppHeader] 전역 상단 헤더 Props */
export interface AppHeaderProps {
  /** [여명 테마 여부] 라이트 오션블루 팔레트 적용 */
  isDawn: boolean;
  /** [다크 테마 여부] 딥 옵시디언 다크 팔레트 적용 */
  isDark: boolean;
  /** [로그인 여부] 회원/게스트 상태 */
  isLoggedIn: boolean;
  /** [현재 화면 ID] */
  currentScreen: string;
  /** [전체 화면 메타 목록] 드롭다운 선택용 */
  screens: ScreenMeta[];
  /** [현재 뷰포트 모드] */
  deviceView: DeviceViewportMode;
  /** [오프라인 시뮬레이션 여부] */
  isOffline: boolean;
  /** [오프라인 전환 사유 카테고리] */
  offlineCategory?: OfflineCategory | null;
  /** [서비스 장애 세부 코드] */
  offlineServiceCode?: OfflineServiceCode;
  /** [드로어 열기 콜백] */
  onOpenDrawer: () => void;
  /** [화면 선택 콜백] */
  onSelectScreen: (screenId: string) => void;
  /** [로고 클릭 콜백] */
  onLogoClick: () => void;
  /** [커맨드 팔레트 열기 콜백] */
  onOpenCommand: () => void;
  /** [로그인/게스트 전환 콜백] */
  onToggleAuth: () => void;
  /** [뷰포트 변경 콜백] */
  onChangeDeviceView: (mode: DeviceViewportMode) => void;
  /** [오프라인 토글 콜백] */
  onToggleOffline: () => void;
}

/**
 * [전역 헤더 위젯] 앱 상단 스티키 내비게이션, 화면 선택, ⌘K 팔레트, 뷰포트·오프라인·테마 토글을 제공한다.
 */
function isNonDevRuntime(): boolean {
  const env = (import.meta as { env?: Record<string, string | boolean | undefined> }).env;
  const appEnv = typeof env?.VITE_APP_ENV === 'string' ? env.VITE_APP_ENV : '';
  if (appEnv === 'stg' || appEnv === 'prd') return true;
  if (env?.PROD === true && appEnv !== 'dev') return true;
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host === 'moabogo.com' || host.endsWith('.moabogo.com')) {
      return !host.startsWith('dev.');
    }
  }
  return false;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  isDawn,
  isDark,
  isLoggedIn,
  currentScreen,
  screens,
  deviceView,
  isOffline,
  offlineCategory,
  offlineServiceCode,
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
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsDeviceMenuOpen(false);
    };
    if (isDeviceMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
        document.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [isDeviceMenuOpen]);

  return (
    <header
      className={`sticky top-0 z-40 backdrop-blur-md border-b transition-colors duration-200 ${
        isDawn
          ? 'border-[#aed2f8] bg-[#f0f7ff]/95 text-[#0d2746] shadow-2xs'
          : isDark
            ? 'border-[#27272a] bg-[#141416]/90 text-[#f4f4f6]'
            : 'border-slate-200 bg-white/90 text-slate-900 shadow-2xs'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-3">
        {isOffline && (
          <div
            role="status"
            aria-live="polite"
            title={offlineServiceCode ? `세부코드: ${offlineServiceCode}` : undefined}
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-[11px] font-semibold truncate max-w-[320px]"
          >
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {offlineCategory === 'NETWORK'
                ? '네트워크 문제 오프라인 상태.'
                : offlineCategory === 'SERVICE'
                  ? '서비스 문제 오프라인 상태.(작업내용이 복구되지 않을 수 있음)'
                  : '수동 오프라인 상태.'}
            </span>
          </div>
        )}

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {isLoggedIn && currentScreen !== 'SCR-GNT-01' && (
            <button
              type="button"
              onClick={onOpenDrawer}
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                isDawn
                  ? 'bg-[#e4effc] border-[#aed2f8] text-[#173868] hover:text-[#0d2746] hover:bg-[#dcebfb]'
                  : isDark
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
          <div className={`relative flex-1 ${isOffline ? 'max-w-[130px] sm:max-w-[180px]' : ''}`}>
            <select
              aria-label="화면 이동 선택"
              value={currentScreen}
              onChange={(e) => onSelectScreen(e.target.value)}
              className={`w-full min-h-[44px] sm:min-h-[36px] pl-3 pr-8 text-xs font-bold rounded-lg appearance-none cursor-pointer border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                isDawn
                  ? 'bg-[#e4effc] border-[#aed2f8] text-[#0d2746] hover:border-blue-400'
                  : isDark
                    ? 'bg-slate-800 border-slate-700 text-white hover:border-slate-600'
                    : 'bg-slate-50 border-slate-200 text-slate-900 hover:border-slate-300'
              }`}
            >
              {screens
                .filter((s) => s.id !== 'SCR-DUT-02' && s.id !== 'SCR-GOL-02')
                .map((s) => (
                <option key={s.id} value={s.id}>
                  [{s.id}] {s.name} ({s.category})
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>

        {isOffline && (
          <div
            role="status"
            aria-live="polite"
            title={offlineServiceCode ? `세부코드: ${offlineServiceCode}` : undefined}
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-[11px] font-semibold truncate max-w-[320px]"
          >
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {offlineCategory === 'NETWORK'
                ? '네트워크 문제 오프라인 상태.'
                : offlineCategory === 'SERVICE'
                  ? '서비스 문제 오프라인 상태.(작업내용이 복구되지 않을 수 있음)'
                  : '수동 오프라인 상태.'}
            </span>
          </div>
        )}

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* stg/prd 운영환경에서만 숨김 (로컬/AI스튜디오/dev는 표시) */}
          <div
            ref={deviceMenuRef}
            className={`relative ${
              isNonDevRuntime()
                ? 'hidden'
                : 'hidden md:block'
            }`}
          >
            <button
              type="button"
              aria-expanded={isDeviceMenuOpen}
              aria-haspopup="menu"
              aria-label="화면 뷰포트 모드 변경"
              onClick={() => setIsDeviceMenuOpen((prev) => !prev)}
              className={`min-h-[44px] min-w-[44px] sm:min-h-[36px] px-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                isDeviceMenuOpen
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                  : isDawn
                    ? 'bg-[#e4effc] border-[#aed2f8] text-[#173868] hover:text-[#0d2746] hover:bg-[#dcebfb]'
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
                role="menu"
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
                    role="menuitem"
                    onClick={() => {
                      onChangeDeviceView(mode);
                      setIsDeviceMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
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
            type="button"
            aria-pressed={isOffline}
            aria-label={isOffline ? '온라인 모드로 복귀' : '오프라인 PWA 시뮬레이션 전환'}
            onClick={onToggleOffline}
            title={isOffline ? '클릭하여 온라인으로 복귀' : '클릭하여 오프라인 PWA 시뮬레이션'}
            className={
              isNonDevRuntime()
                ? 'hidden'
                : `min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center rounded-lg border text-xs font-semibold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                    isOffline
                      ? 'bg-amber-500/20 border-amber-500/40 text-amber-600 dark:text-amber-300 animate-pulse'
                      : isDawn
                        ? 'bg-[#e4effc] border-[#aed2f8] text-[#173868] hover:bg-[#dcebfb]'
                        : isDark
                          ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`
            }
          >
            {isOffline ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={onOpenCommand}
            className={`hidden sm:flex items-center gap-1 px-2.5 h-9 rounded-lg border text-xs font-semibold shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              isDawn
                ? 'bg-[#e4effc] border-[#aed2f8] text-[#173868] hover:text-[#0d2746] hover:border-blue-400'
                : isDark
                  ? 'bg-slate-800/90 border-slate-700 text-slate-300 hover:text-white hover:border-slate-600'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300'
            }`}
            title="커맨드 팔레트 열기 (단축키: ⌘K 또는 Ctrl+K)"
          >
            <kbd className="font-mono text-[10px] px-1 py-0.5 rounded bg-black/10 dark:bg-white/10">
              ⌘K
            </kbd>
          </button>

          <ThemeToggle />
        </div>
      </div>
    </header>
  );
};
