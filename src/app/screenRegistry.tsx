// ============================================================================
// src/app/screenRegistry.tsx
// 21개 전체 화면 React.lazy 동적 청크 분할 레지스트리 (WP-05)
// ============================================================================

import React, { lazy } from 'react';
import { Coins, LayoutDashboard, Settings, Sparkles, Wallet } from 'lucide-react';
import type { Ledger } from '../contracts';

const SCR_SMP_01 = lazy(() =>
  import('../sample/screen/SCR_SMP_01_공통컴포넌트쇼케이스').then((m) => ({
    default: m.SCR_SMP_01_공통컴포넌트쇼케이스,
  }))
);
const SCR_GNT_01 = lazy(() =>
  import('../sample/screen/SCR_GNT_01_비로그인게스트홈').then((m) => ({
    default: m.SCR_GNT_01_비로그인게스트홈,
  }))
);
const SCR_AUT_01 = lazy(() =>
  import('../sample/screen/SCR_AUT_01_회원가입').then((m) => ({
    default: m.SCR_AUT_01_회원가입,
  }))
);
const SCR_AUT_02 = lazy(() =>
  import('../sample/screen/SCR_AUT_02_로그인오프라인세션').then((m) => ({
    default: m.SCR_AUT_02_로그인오프라인세션,
  }))
);
const SCR_DSH_01 = lazy(() =>
  import('../sample/screen/SCR_DSH_01_로그인메인대시보드').then((m) => ({
    default: m.SCR_DSH_01_로그인메인대시보드,
  }))
);
const SCR_LED_01 = lazy(() =>
  import('../sample/screen/SCR_LED_01_그룹가계부관리상세').then((m) => ({
    default: m.SCR_LED_01_그룹가계부관리상세,
  }))
);
const SCR_GOL_01 = lazy(() =>
  import('../sample/screen/SCR_GOL_01_모아목표관리').then((m) => ({
    default: m.SCR_GOL_01_모아목표관리,
  }))
);
const SCR_GOL_02 = lazy(() =>
  import('../sample/screen/SCR_GOL_02_모아목표상세').then((m) => ({
    default: m.SCR_GOL_02_모아목표상세,
  }))
);
const SCR_DUT_01 = lazy(() =>
  import('../sample/screen/SCR_DUT_01_모아당번관리').then((m) => ({
    default: m.SCR_DUT_01_모아당번관리,
  }))
);
const SCR_DUT_02 = lazy(() =>
  import('../sample/screen/SCR_DUT_02_모아당번상세').then((m) => ({
    default: m.SCR_DUT_02_모아당번상세,
  }))
);
const SCR_MON_01 = lazy(() =>
  import('../sample/screen/SCR_MON_01_모아머니이동관리').then((m) => ({
    default: m.SCR_MON_01_모아머니이동관리,
  }))
);
const SCR_GAM_01 = lazy(() =>
  import('../sample/screen/SCR_GAM_01_모아게임허브').then((m) => ({
    default: m.SCR_GAM_01_모아게임허브,
  }))
);
export const LazyQuickMoneyScreen = lazy(() =>
  import('../sample/screen/SCR_QCK_01_빠른머니등록').then((m) => ({
    default: m.SCR_QCK_01_빠른머니등록,
  }))
);
export const LazyQuickDutyScreen = lazy(() =>
  import('../sample/screen/SCR_QCK_02_빠른수행등록').then((m) => ({
    default: m.SCR_QCK_02_빠른수행등록,
  }))
);
const SCR_SET_01 = lazy(() =>
  import('../sample/screen/SCR_SET_01_사용자설정').then((m) => ({
    default: m.SCR_SET_01_사용자설정,
  }))
);
const SCR_DAY_01 = lazy(() =>
  import('../sample/screen/SCR_DAY_01_모아데이').then((m) => ({
    default: m.SCR_DAY_01_모아데이,
  }))
);
const SCR_ROU_01 = lazy(() =>
  import('../sample/screen/SCR_ROU_01_모아루틴').then((m) => ({
    default: m.SCR_ROU_01_모아루틴,
  }))
);
const SCR_CAR_01 = lazy(() =>
  import('../sample/screen/SCR_CAR_01_모아부릉').then((m) => ({
    default: m.SCR_CAR_01_모아부릉,
  }))
);
const SCR_MYP_01 = lazy(() =>
  import('../sample/screen/SCR_MYP_01_마이페이지').then((m) => ({
    default: m.SCR_MYP_01_마이페이지,
  }))
);
const SCR_OFF_01 = lazy(() =>
  import('../sample/screen/SCR_OFF_01_오프라인동기화').then((m) => ({
    default: m.SCR_OFF_01_오프라인동기화,
  }))
);
const SCR_SYS_01 = lazy(() =>
  import('../sample/screen/SCR_SYS_01_시스템운영관리').then((m) => ({
    default: m.SCR_SYS_01_시스템운영관리,
  }))
);
const SCR_HNY_01 = lazy(() =>
  import('../sample/screen/honeyview/SCR_HNY_01_허니뷰샌드박스').then((m) => ({
    default: m.SCR_HNY_01_허니뷰샌드박스,
  }))
);

export interface ScreenMeta {
  id: string;
  name: string;
  category: string;
}

export const SCREEN_METAS: ScreenMeta[] = [
  { id: 'SCR-GNT-01', name: '비로그인 게스트 홈 (1/N & 게임)', category: '회원 / 게스트' },
  { id: 'SCR-AUT-02', name: '로그인 & 오프라인 세션', category: '회원 / 게스트' },
  { id: 'SCR-AUT-01', name: '회원가입 (3초 가입/Zero-Onboarding)', category: '회원 / 게스트' },
  { id: 'SCR-DSH-01', name: '메인 대시보드 (Bento Grid)', category: '핵심 서비스' },
  { id: 'SCR-LED-01', name: '통합 가계부·지출내역 종합관리', category: '핵심 서비스' },
  { id: 'SCR-DAY-01', name: '모아데이 (전역 일정 & 스마트 다이어리)', category: '라이프 허브' },
  { id: 'SCR-ROU-01', name: '모아루틴 (4대 생활·재무 루틴)', category: '라이프 허브' },
  { id: 'SCR-CAR-01', name: '모아부릉 (내 차 6대 일상관리)', category: '라이프 허브' },
  { id: 'SCR-DUT-01', name: '모아당번 관리 (목록 & 카테고리)', category: '라이프 서비스' },
  { id: 'SCR-DUT-02', name: '모아당번 상세 (수행/인증/정산)', category: '라이프 서비스' },
  { id: 'SCR-GOL-01', name: '모아목표 관리 (목록/검색/등록)', category: '라이프 서비스' },
  { id: 'SCR-GOL-02', name: '모아목표 상세 (3대탭 & 용돈이체)', category: '라이프 서비스' },
  { id: 'SCR-MON-01', name: '모아머니 이동관리 (요구/요청머니)', category: '라이프 서비스' },
  { id: 'SCR-GAM-01', name: '모아게임 허브 (정산/사다리/룰렛)', category: '라이프 서비스' },
  { id: 'SCR-QCK-01', name: '빠른 머니등록 (영수증 & OCR)', category: '빠른 입력' },
  { id: 'SCR-QCK-02', name: '빠른 수행등록 (사진인증 & 당번)', category: '빠른 입력' },
  { id: 'SCR-MYP-01', name: '마이페이지 & 개인 프로필 허브', category: '개인화 / 프로필' },
  { id: 'SCR-SET-01', name: '사용자 맞춤 설정 (테마/배치/계좌)', category: '시스템 관리' },
  { id: 'SCR-OFF-01', name: '오프라인 PWA 동기화 & Stale 검증', category: '시스템 관리' },
  { id: 'SCR-SYS-01', name: '시스템 운영관리 관제 (BKL-SYS-01)', category: '시스템 관리' },
  { id: 'SCR-SMP-01', name: '31종 공통 토큰 규격 쇼케이스', category: '디자인 표준 (docs/03)' },
];

export const MOBILE_NAV_ITEMS = [
  { id: 'SCR-DSH-01', label: '대시보드', icon: <LayoutDashboard className="w-5 h-5" /> },
  { id: 'SCR-LED-01', label: '가계부', icon: <Wallet className="w-5 h-5" /> },
  { id: 'SCR-DUT-01', label: '모아당번', icon: <Sparkles className="w-5 h-5" /> },
  { id: 'SCR-MON-01', label: '모아머니', icon: <Coins className="w-5 h-5" /> },
  { id: 'SCR-SET-01', label: '설정', icon: <Settings className="w-5 h-5" /> },
];

export interface ScreenRenderArgs {
  currentScreen: string;
  setCurrentScreen: (id: string) => void;
  isOffline: boolean;
  toggleOffline: () => void;
  setLoggedIn: (val: boolean) => void;
  setCommandOpen: (val: boolean) => void;
  openQuickAction: (mode: 'MONEY' | 'DUTY') => void;
  activeLedger?: Ledger;
  setActiveLedger: (l: Ledger) => void;
  ledgers: Ledger[];
  selectedDutyId: string;
  setSelectedDutyId: (id: string) => void;
  selectedGoalId: string;
  setSelectedGoalId: (id: string) => void;
  gameParams: {
    gameType?: 'SPLIT' | 'LADDER' | 'ROULETTE';
    groupId?: string;
    presetType?: 'CELEBRATION' | 'PENALTY';
  } | null;
  setGameParams: (params: ScreenRenderArgs['gameParams']) => void;
  pendingMenuScreenId?: string | null;
  setPendingMenuScreenId?: (id: string | null) => void;
}

export function renderScreenById(args: ScreenRenderArgs): React.ReactNode {
  const {
    currentScreen,
    setCurrentScreen,
    isOffline,
    toggleOffline,
    setLoggedIn,
    setCommandOpen,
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
  } = args;

  switch (currentScreen) {
    case 'SCR-AUT-02':
      return (
        <SCR_AUT_02
          onGoHome={() => setCurrentScreen('SCR-GNT-01')}
          onGoSignup={() => setCurrentScreen('SCR-AUT-01')}
          isOffline={isOffline}
          onToggleOffline={toggleOffline}
          onOpenOfflineViewer={() => setCurrentScreen('SCR-OFF-01')}
          onSuccessLogin={() => {
            setLoggedIn(true);
            const targetScreen = pendingMenuScreenId || 'SCR-DSH-01';
            setPendingMenuScreenId?.(null);
            if (typeof window !== 'undefined' && window.location.search.includes('menuId=')) {
              window.history.replaceState({}, '', '/');
            }
            setCurrentScreen(targetScreen);
          }}
        />
      );
    case 'SCR-AUT-01':
      return (
        <SCR_AUT_01
          onGoHome={() => setCurrentScreen('SCR-GNT-01')}
          onGoLogin={() => setCurrentScreen('SCR-AUT-02')}
          isOffline={isOffline}
          onSuccessSignup={() => {
            setLoggedIn(true);
            setCurrentScreen('SCR-DSH-01');
          }}
        />
      );
    case 'SCR-DSH-01':
      return (
        <SCR_DSH_01
          onNavigate={(id) => setCurrentScreen(id)}
          onOpenCommand={() => setCommandOpen(true)}
          onOpenQuickAction={openQuickAction}
          activeLedger={activeLedger}
          onSelectLedger={(l) => setActiveLedger(l)}
          ledgers={ledgers.length > 0 ? ledgers : undefined}
        />
      );
    case 'SCR-LED-01':
      return <SCR_LED_01 onBack={() => setCurrentScreen('SCR-DSH-01')} />;
    case 'SCR-DAY-01':
      return (
        <SCR_DAY_01
          onNavigateToLedger={() => setCurrentScreen('SCR-LED-01')}
          onNavigateToDuty={(dutyId) => {
            setSelectedDutyId(dutyId || 'duty-01');
            setCurrentScreen('SCR-DUT-02');
          }}
          onNavigateToGoal={(goalId) => {
            setSelectedGoalId(goalId || 'goal-01');
            setCurrentScreen('SCR-GOL-02');
          }}
          onNavigateToRoutine={() => setCurrentScreen('SCR-ROU-01')}
        />
      );
    case 'SCR-ROU-01':
      return (
        <SCR_ROU_01
          onBack={() => setCurrentScreen('SCR-DSH-01')}
          onNavigateToLedger={() => setCurrentScreen('SCR-LED-01')}
          onNavigateToDay={() => setCurrentScreen('SCR-DAY-01')}
        />
      );
    case 'SCR-CAR-01':
      return (
        <SCR_CAR_01
          onBack={() => setCurrentScreen('SCR-DSH-01')}
          onGoSettings={() => setCurrentScreen('SCR-SET-01')}
        />
      );
    case 'SCR-DUT-01':
      return (
        <SCR_DUT_01
          onBack={() => setCurrentScreen('SCR-DSH-01')}
          onNavigateToDetail={(id) => {
            setSelectedDutyId(id);
            setCurrentScreen('SCR-DUT-02');
          }}
          onOpenQuickRegister={() => openQuickAction('DUTY')}
          onNavigateToGoal={() => setCurrentScreen('SCR-GOL-01')}
        />
      );
    case 'SCR-DUT-02':
      return (
        <SCR_DUT_02
          dutyId={selectedDutyId}
          onBack={() => setCurrentScreen('SCR-DUT-01')}
          onNavigateToManagement={() => setCurrentScreen('SCR-DUT-01')}
          onOpenQuickRegister={() => openQuickAction('DUTY')}
        />
      );
    case 'SCR-GOL-01':
      return (
        <SCR_GOL_01
          onSelectGoal={(goalId) => {
            setSelectedGoalId(goalId);
            setCurrentScreen('SCR-GOL-02');
          }}
          onBack={() => setCurrentScreen('SCR-DSH-01')}
        />
      );
    case 'SCR-GOL-02':
      return (
        <SCR_GOL_02
          goalId={selectedGoalId}
          onBack={() => setCurrentScreen('SCR-GOL-01')}
          onNavigateToGame={(params) => {
            setGameParams(params);
            setCurrentScreen('SCR-GAM-01');
          }}
        />
      );
    case 'SCR-MON-01':
      return <SCR_MON_01 onBack={() => setCurrentScreen('SCR-DSH-01')} />;
    case 'SCR-GAM-01':
      return (
        <SCR_GAM_01
          onBack={() => setCurrentScreen('SCR-DSH-01')}
          onNavigateToSettings={() => setCurrentScreen('SCR-SET-01')}
          onNavigateToLedger={() => setCurrentScreen('SCR-LED-01')}
          onNavigateToDuty={() => setCurrentScreen('SCR-DUT-01')}
          onNavigateToGoal={(goalId) => {
            if (goalId) setSelectedGoalId(goalId);
            setCurrentScreen('SCR-GOL-02');
          }}
          initialGameType={gameParams?.gameType}
          initialGroupId={gameParams?.groupId}
          initialPresetType={gameParams?.presetType}
          isOffline={isOffline}
        />
      );
    case 'SCR-QCK-01':
      return (
        <LazyQuickMoneyScreen
          variant="standalone"
          isOffline={isOffline}
          onClose={() => setCurrentScreen('SCR-DSH-01')}
        />
      );
    case 'SCR-QCK-02':
      return (
        <LazyQuickDutyScreen
          variant="standalone"
          isOffline={isOffline}
          onClose={() => setCurrentScreen('SCR-DSH-01')}
        />
      );
    case 'SCR-MYP-01':
      return (
        <SCR_MYP_01
          onNavigateToSettings={() => setCurrentScreen('SCR-SET-01')}
          onNavigateToLedger={() => setCurrentScreen('SCR-LED-01')}
          onNavigateToDay={() => setCurrentScreen('SCR-DAY-01')}
          onNavigateToRoutine={() => setCurrentScreen('SCR-ROU-01')}
          onNavigateToDuty={() => setCurrentScreen('SCR-DUT-01')}
          onNavigateToGoal={() => setCurrentScreen('SCR-GOL-01')}
          onWithdrawSuccess={() => {
            setLoggedIn?.(false);
            setCurrentScreen('SCR-AUT-01');
          }}
        />
      );
    case 'SCR-SET-01':
      return <SCR_SET_01 />;
    case 'SCR-OFF-01':
      return (
        <SCR_OFF_01
          isOffline={isOffline}
          onToggleOffline={toggleOffline}
          onGoLogin={() => setCurrentScreen('SCR-AUT-02')}
        />
      );
    case 'SCR-SYS-01':
      return <SCR_SYS_01 onBack={() => setCurrentScreen('SCR-DSH-01')} />;
    case 'SCR-HNY-01':
      return <SCR_HNY_01 />;
    case 'SCR-SMP-01':
      return <SCR_SMP_01 />;
    case 'SCR-GNT-01':
    default:
      return (
        <SCR_GNT_01
          onGoLogin={(menuId) => {
            if (menuId) {
              setPendingMenuScreenId?.(menuId);
              if (typeof window !== 'undefined') {
                const url = new URL(window.location.href);
                url.searchParams.set('menuId', menuId);
                window.history.replaceState({}, '', url.toString());
              }
            } else {
              setPendingMenuScreenId?.(null);
            }
            setCurrentScreen('SCR-AUT-02');
          }}
          onGoSignup={() => setCurrentScreen('SCR-AUT-01')}
        />
      );
  }
}
