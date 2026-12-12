import React, { Suspense, useEffect, useRef, useState } from 'react';
import { useTheme } from './context/ThemeContext';
import type { Ledger } from './contracts';
import { AppErrorBoundary, ElmNav01, ElmOff01 } from './shared/ui';
import {
  AppHeader,
  CommandPalette,
  GlobalDrawerNav,
  QuickActionHost,
  ScrollTopFloatingWidget,
  type DeviceViewportMode,
} from './widgets/shell';
import { useRepositories } from './app/RepositoryContext';
import { MOBILE_NAV_ITEMS, renderScreenById, SCREEN_METAS } from './app/screenRegistry';
import { authRepository, offlineRepository } from './services/repositories';

function resolveInitialScreen(): string {
  if (typeof window === 'undefined') return 'SCR-GNT-01';
  const { pathname, search } = window.location;
  if (search.includes('oauth_signup=')) return 'SCR-AUT-01';
  if (pathname.startsWith('/honeyview') || search.includes('route=honeyview')) return 'SCR-HNY-01';
  if (pathname.startsWith('/system') || search.includes('route=system')) return 'SCR-SYS-01';
  if (pathname.startsWith('/game') || search.includes('route=game')) return 'SCR-GAM-01';
  if (pathname.startsWith('/routine') || search.includes('route=routine')) return 'SCR-ROU-01';
  if (pathname.startsWith('/car') || search.includes('route=car')) return 'SCR-CAR-01';
  if (pathname.startsWith('/mypage') || search.includes('route=mypage')) return 'SCR-MYP-01';
  return 'SCR-GNT-01';
}

function resolveInitialGameParams(): {
  gameType?: 'SPLIT' | 'LADDER' | 'ROULETTE';
  groupId?: string;
  presetType?: 'CELEBRATION' | 'PENALTY';
} | null {
  if (typeof window === 'undefined') return null;
  const sp = new URLSearchParams(window.location.search);
  const gt = sp.get('gameType') as 'SPLIT' | 'LADDER' | 'ROULETTE' | null;
  const gid = sp.get('groupId') || sp.get('goalId') || undefined;
  const pt = sp.get('presetType') as 'CELEBRATION' | 'PENALTY' | null;
  if (!gt && !gid && !pt) return null;
  return {
    gameType: gt || undefined,
    groupId: gid?.startsWith('goal-') ? gid : gid ? `goal-${gid}` : undefined,
    presetType: pt || undefined,
  };
}

import {
  enterOffline,
  exitOffline,
  getOfflineState,
  subscribeOfflineState,
  type OfflineState,
} from './services/offlineState';

export default function App() {
  const { resolvedTheme } = useTheme();
  const { ledgers, pendingQueueCount, openQuickAction } = useRepositories();

  const [currentScreen, setCurrentScreen] = useState<string>(resolveInitialScreen);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [offlineState, setOfflineState] = useState<OfflineState>(getOfflineState);
  const isOffline = offlineState.isOffline;
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);
  const [deviceView, setDeviceView] = useState<DeviceViewportMode>('FULL');

  const toggleOffline = () => {
    if (getOfflineState().isOffline) {
      exitOffline();
    } else {
      enterOffline('MANUAL', { serviceCode: 'SYSTEM_CONTROL' });
    }
  };

  useEffect(() => {
    let prevOffline = getOfflineState().isOffline;
    return subscribeOfflineState((next) => {
      setOfflineState(next);
      if (prevOffline && !next.isOffline) {
        setRecoveryNotice(
          pendingQueueCount > 0
            ? `온라인으로 복구되었습니다. 미동기화 작업 ${pendingQueueCount}건을 동기화할 수 있습니다.`
            : '온라인 상태로 복구되었습니다.',
        );
      }
      prevOffline = next.isOffline;
    });
  }, [pendingQueueCount]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOffline = () => enterOffline('NETWORK');
    const handleOnline = () => {
      if (getOfflineState().category === 'NETWORK') {
        exitOffline();
      }
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  useEffect(() => {
    if (!offlineState.isOffline || offlineState.category !== 'SERVICE') {
      return;
    }
    const BACKOFF_MS = [5000, 10000, 20000, 40000, 60000];
    let attempt = 0;
    let timerId: number | undefined;
    let cancelled = false;

    const scheduleCheck = () => {
      if (cancelled || attempt >= BACKOFF_MS.length) return;
      const delay = BACKOFF_MS[attempt];
      attempt += 1;
      timerId = window.setTimeout(async () => {
        if (cancelled || getOfflineState().category !== 'SERVICE') return;
        try {
          const res = await fetch('/api/v1/health', { method: 'GET', cache: 'no-store' });
          if (res.ok && !cancelled) {
            exitOffline();
            return;
          }
        } catch {
          // 다음 백오프 주기에 재시도
        }
        scheduleCheck();
      }, delay);
    };

    scheduleCheck();
    return () => {
      cancelled = true;
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [offlineState.isOffline, offlineState.category]);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [pendingIncomingMergeCount, setPendingIncomingMergeCount] = useState(0);

  useEffect(() => {
    if (!isLoggedIn || !authRepository.getAccessToken()) {
      setPendingIncomingMergeCount(0);
      return;
    }
    let cancelled = false;
    void Promise.all([authRepository.getMe(), authRepository.listPendingMergeRequests()])
      .then(([me, res]) => {
        if (cancelled) return;
        const myId = Number(me.userId);
        const incoming = (res.items ?? []).filter(
          (item) =>
            item.targetUserId === myId &&
            item.statusCode === 'PENDING' &&
            new Date(item.expiresAt).getTime() > Date.now(),
        );
        setPendingIncomingMergeCount(incoming.length);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [isLoggedIn]);
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [selectedDutyId, setSelectedDutyId] = useState('duty-01');
  const [selectedGoalId, setSelectedGoalId] = useState('goal-01');
  const [gameParams, setGameParams] = useState(resolveInitialGameParams);
  const [pendingMenuScreenId, setPendingMenuScreenId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('menuId');
  });
  const [activeLedger, setActiveLedger] = useState<Ledger | undefined>(undefined);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const handledOAuthParamRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    const oauthCode = sp.get('oauth_code');
    const oauthSignup = sp.get('oauth_signup');
    const oauthError = sp.get('oauth_error');
    const key = oauthCode || oauthSignup || oauthError;
    if (!key || handledOAuthParamRef.current === key) return;
    handledOAuthParamRef.current = key;

    const cleanUrl = () => {
      const url = new URL(window.location.href);
      url.searchParams.delete('oauth_code');
      url.searchParams.delete('oauth_signup');
      url.searchParams.delete('oauth_error');
      window.history.replaceState({}, '', url.toString());
    };
    cleanUrl();

    const emitOAuthError = (message: string) => {
      try {
        sessionStorage.setItem('moabogo_oauth_error', message);
      } catch {
        // ignore
      }
      window.dispatchEvent(new CustomEvent('moabogo:oauth-error', { detail: message }));
      setCurrentScreen('SCR-AUT-02');
    };

    if (oauthError) {
      emitOAuthError(oauthError);
      return;
    }

    if (oauthSignup) {
      emitOAuthError('등록되지 않은 소셜 계정입니다. 회원가입 후 이용해 주세요.');
      return;
    }

    if (oauthCode) {
      void authRepository
        .exchangeOAuthCode(oauthCode)
        .then((res) => {
          if (res.user) {
            offlineRepository.issueSession({
              email: res.user.email,
              nickname: res.user.nickname,
              provider: (res.user.provider as 'KAKAO' | 'NAVER' | 'GOOGLE') || 'KAKAO',
            });
          }
          setIsLoggedIn(true);
          setCurrentScreen(pendingMenuScreenId || 'SCR-DSH-01');
          if (pendingMenuScreenId) setPendingMenuScreenId(null);
        })
        .catch((err) => {
          emitOAuthError(
            err instanceof Error ? err.message : '소셜 로그인 인증 처리에 실패했습니다.',
          );
        });
    }
  }, [pendingMenuScreenId]);

  useEffect(() => {
    if (!activeLedger && ledgers.length > 0) {
      setActiveLedger(ledgers[0]);
    }
  }, [activeLedger, ledgers]);

  useEffect(() => {
    if (!isLoggedIn || currentScreen === 'SCR-GNT-01') {
      setIsDrawerOpen(false);
    }
  }, [isLoggedIn, currentScreen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const mainEl = mainRef.current;
    if (!mainEl) return;
    const checkScroll = () => setShowScrollTop(mainEl.scrollTop > 140);
    mainEl.addEventListener('scroll', checkScroll, { passive: true });
    checkScroll();
    return () => mainEl.removeEventListener('scroll', checkScroll);
  }, [currentScreen]);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [currentScreen]);

  const handleToggleAuth = () => {
    if (isLoggedIn) {
      authRepository.clearAccessToken();
      offlineRepository.revokeSession();
      try {
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.removeItem('moabogo_oauth_error');
          sessionStorage.removeItem('moabogo_oauth_signup_token');
        }
      } catch {
        // ignore storage errors
      }
      setIsLoggedIn(false);
      setActiveLedger(undefined);
      setIsDrawerOpen(false);
      setCurrentScreen('SCR-AUT-02');
      return;
    }
    setCurrentScreen('SCR-AUT-02');
  };

  const currentScreenMeta =
    currentScreen === 'SCR-HNY-01'
      ? { id: 'SCR-HNY-01', name: '허니뷰 격리 샌드박스', category: '보안 격리' }
      : SCREEN_METAS.find((s) => s.id === currentScreen) || SCREEN_METAS[0];
  const isDawn = resolvedTheme === 'dawn';
  // dawn 은 라이트 오션블루 계열이므로 야간(dark) 전용 플래그와 분리한다.
  const isDark = resolvedTheme === 'dark';

  return (
    <div
      className={`min-h-screen flex flex-col font-sans transition-colors duration-200 overflow-x-hidden ${isDawn
        ? 'bg-[#e4effc] text-[#0d2746]'
        : isDark
          ? 'bg-[#121214] text-[#f4f4f6]'
          : 'bg-slate-100/70 text-slate-900'
        }`}
    >
      {pendingIncomingMergeCount > 0 && currentScreen !== 'SCR-MYP-01' && (
        <div className="bg-amber-500 text-white text-xs font-semibold px-4 py-2 flex items-center justify-center gap-3 z-50">
          <span>
            대기 중인 계정 통합 병합 요청이 {pendingIncomingMergeCount}건 있습니다.
          </span>
          <button
            type="button"
            onClick={() => setCurrentScreen('SCR-MYP-01')}
            className="px-2.5 py-0.5 rounded bg-white text-amber-700 hover:bg-amber-50 font-bold"
          >
            마이페이지에서 승인하기
          </button>
        </div>
      )}
      {recoveryNotice && !isOffline && (
        <div
          role="status"
          className="px-4 py-2 text-xs font-medium bg-emerald-50 border-b border-emerald-200 text-emerald-900 dark:bg-emerald-950/60 dark:border-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2"
        >
          <span>{recoveryNotice}</span>
          <div className="flex items-center gap-2 shrink-0">
            {pendingQueueCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setRecoveryNotice(null);
                  setCurrentScreen('SCR-OFF-01');
                }}
                className="px-2.5 py-1 rounded bg-emerald-600 text-white hover:bg-emerald-700 font-semibold cursor-pointer"
              >
                동기화 실행
              </button>
            )}
            <button
              type="button"
              onClick={() => setRecoveryNotice(null)}
              className="px-2 py-1 rounded border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 dark:hover:bg-emerald-900 cursor-pointer"
            >
              닫기
            </button>
          </div>
        </div>
      )}
      <ElmOff01 isOffline={isOffline} pendingCount={pendingQueueCount} />

      <AppHeader
        isDawn={isDawn}
        isDark={isDark}
        isLoggedIn={isLoggedIn}
        currentScreen={currentScreen}
        screens={SCREEN_METAS}
        deviceView={deviceView}
        isOffline={isOffline}
        offlineCategory={offlineState.category}
        offlineServiceCode={offlineState.serviceCode}
        onOpenDrawer={() => setIsDrawerOpen(true)}
        onSelectScreen={setCurrentScreen}
        onLogoClick={() => {
          // 로그인/비로그인 상태에 따라 각각의 기본 경로('/' 루트 또는 대시보드)로 이동
          if (typeof window !== 'undefined' && window.location.pathname !== '/') {
            window.history.replaceState({}, '', '/');
          } else if (typeof window !== 'undefined' && window.location.search) {
            window.history.replaceState({}, '', '/');
          }
          if (isLoggedIn) {
            setCurrentScreen('SCR-DSH-01');
          } else {
            setCurrentScreen('SCR-GNT-01');
          }
        }}
        onOpenCommand={() => setIsCommandOpen(true)}
        onToggleAuth={handleToggleAuth}
        onChangeDeviceView={setDeviceView}
        onToggleOffline={toggleOffline}
      />

      <main
        ref={mainRef}
        className="flex-1 flex items-start justify-center p-0 sm:p-4 overflow-y-auto pb-20 sm:pb-8"
      >
        <div
          className={`w-full transition-all duration-300 ${deviceView === 'FULL'
            ? 'max-w-7xl'
            : deviceView === 'TABLET'
              ? 'max-w-[860px] rounded-2xl shadow-xl border overflow-hidden my-4 ' +
              (isDawn
                ? 'border-[#aed2f8] bg-[#f0f7ff]'
                : isDark
                  ? 'border-slate-800 bg-slate-900'
                  : 'border-slate-200 bg-white')
              : 'max-w-[420px] rounded-3xl shadow-2xl border-2 overflow-hidden my-4 ' +
              (isDawn
                ? 'border-[#aed2f8] bg-[#f0f7ff]'
                : isDark
                  ? 'border-slate-800 bg-slate-900'
                  : 'border-slate-300 bg-white')
            }`}
        >
          {deviceView !== 'FULL' && (
            <div
              className={`px-4 py-2 border-b flex items-center justify-between text-[11px] ${isDawn
                ? 'bg-[#dcebfb] border-[#aed2f8] text-[#173868]'
                : isDark
                  ? 'bg-slate-800 border-slate-700 text-slate-300'
                  : 'bg-slate-100 border-slate-200 text-slate-600'
                }`}
            >
              <span className="font-mono font-semibold">
                {deviceView === 'TABLET' ? 'Tablet View (768px~1024px)' : 'Mobile Spacious (420px)'}
              </span>
              <span className="text-[10px] text-indigo-500 font-bold">100% 수직 중앙 정렬</span>
            </div>
          )}

          <div className="w-full">
            <AppErrorBoundary
              key={currentScreen}
              scopeLabel={currentScreenMeta.name}
              variant="screen"
              onReset={() => setCurrentScreen('SCR-GNT-01')}
            >
              <Suspense
                fallback={
                  <div className="w-full py-28 px-4 flex flex-col items-center justify-center space-y-4 bg-white/90 dark:bg-zinc-900/90 rounded-2xl shadow-sm border border-slate-200/80 dark:border-zinc-800 m-2 sm:m-4 animate-pulse">
                    <div className="w-10 h-10 rounded-full border-3 border-indigo-600 border-t-transparent animate-spin" />
                    <div className="text-xs font-bold text-slate-800 dark:text-zinc-100">
                      모아보고 서비스 화면을 불러오는 중입니다...
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 text-center max-w-xs leading-relaxed">
                      최적화된 화면 모듈과 실시간 금융 데이터를 안전하게 로딩하고 있습니다.
                    </p>
                  </div>
                }
              >
                {renderScreenById({
                  currentScreen,
                  setCurrentScreen,
                  isOffline,
                  toggleOffline,
                  setLoggedIn: setIsLoggedIn,
                  setCommandOpen: setIsCommandOpen,
                  openQuickAction,
                  activeLedger,
                  setActiveLedger,
                  ledgers,
                  selectedDutyId,
                  setSelectedDutyId,
                  selectedGoalId,
                  setSelectedGoalId,
                  gameParams,
                  setGameParams,
                  pendingMenuScreenId,
                  setPendingMenuScreenId,
                })}
              </Suspense>
            </AppErrorBoundary>
          </div>

          {deviceView === 'MOBILE' && (
            <div className="sticky bottom-0 z-30 w-full">
              <ElmNav01
                activeItem={currentScreen}
                onSelect={setCurrentScreen}
                items={MOBILE_NAV_ITEMS}
              />
            </div>
          )}
        </div>
      </main>

      {deviceView !== 'MOBILE' && (
        <ElmNav01
          activeItem={currentScreen}
          onSelect={setCurrentScreen}
          items={MOBILE_NAV_ITEMS}
          className="fixed inset-x-0 bottom-0 z-40 max-w-lg mx-auto sm:hidden"
        />
      )}

      <CommandPalette
        isOpen={isCommandOpen}
        onClose={() => setIsCommandOpen(false)}
        ledgers={ledgers}
        onSelectLedger={(l) => {
          setActiveLedger(l);
          setIsCommandOpen(false);
        }}
        onOpenOCR={() => {
          setIsCommandOpen(false);
          openQuickAction('MONEY');
        }}
        onOpenSettle={() => {
          setIsCommandOpen(false);
          setCurrentScreen('SCR-EVT-01');
        }}
        onOpenNewTx={() => {
          setIsCommandOpen(false);
          openQuickAction('MONEY');
        }}
        onSelectTab={(tab) => {
          setIsCommandOpen(false);
          if (tab === 'DUTIES') setCurrentScreen('SCR-DUT-01');
          else if (tab === 'ALLOWANCE' || tab === 'LOANS') setCurrentScreen('SCR-MON-01');
          else setCurrentScreen('SCR-LED-01');
        }}
        onToggleOffline={toggleOffline}
        isOffline={isOffline}
        onOpenSettings={() => {
          setIsCommandOpen(false);
          setCurrentScreen('SCR-SET-01');
        }}
        onOpenSampleGallery={() => {
          setIsCommandOpen(false);
          setCurrentScreen('SCR-SMP-01');
        }}
        onNavigateScreen={(screenId) => {
          setIsCommandOpen(false);
          setCurrentScreen(screenId);
        }}
        onOpenDashboardCustomize={() => {
          setIsCommandOpen(false);
          setCurrentScreen('SCR-DSH-01');
          window.setTimeout(() => {
            window.dispatchEvent(new Event('moabogo_open_dashboard_customize'));
          }, 50);
        }}
      />

      <QuickActionHost
        isLoggedIn={isLoggedIn}
        currentScreen={currentScreen}
        isOffline={isOffline}
      />

      <ScrollTopFloatingWidget
        visible={showScrollTop}
        resolvedTheme={resolvedTheme}
        isDark={isDark}
        onScrollToTop={() => mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
        onScrollToBottom={() =>
          mainRef.current?.scrollTo({ top: mainRef.current.scrollHeight, behavior: 'smooth' })
        }
      />

      <GlobalDrawerNav
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        currentScreen={currentScreen}
        onSelectScreen={setCurrentScreen}
        isLoggedIn={isLoggedIn}
        onToggleLogin={handleToggleAuth}
        activeLedgerName={activeLedger?.ledger_name}
      />
    </div>
  );
}
