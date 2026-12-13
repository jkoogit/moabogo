import React, { useState, useEffect, useMemo } from 'react';
import { useTheme } from '../../context/ThemeContext';
import { Ledger } from '../../types';
import {
  ElmTyp01,
  ElmFlt01,
  ElmStt01,
  ElmCnt01,
  ElmSld03,
  ElmFab01,
  ElmToast01,
} from '../../shared/ui';
import {
  CartoonStackedBookObject,
  getThicknessScale,
} from '../../widgets/ledger/CartoonBookObject';
import type { LedgerBook } from '../../widgets/ledger/types';
import {
  Wallet,
  Sparkles,
  Coins,
  Gamepad2,
  Plus,
  Camera,
  ArrowRight,
  Settings,
  Search,
  Check,
  Target,
  Send,
  Pin,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  BookOpen,
  Book,
  ArrowUpDown,
  Eye,
  EyeOff,
  Bell,
  Clock,
  UserCheck,
  AlertCircle,
  HelpCircle,
  ExternalLink,
  Shuffle,
  Users,
  CheckCircle2,
  X,
  Play,
  LayoutGrid,
  List,
  Copy,
  Share2,
  Calendar,
  CreditCard,
  Flame,
} from 'lucide-react';
import { LedgerNewLedgerModal } from '../../widgets/ledger/modals';
import type {
  DashboardModuleId,
  DashboardPreset,
  ModuleConfig,
  UserLadderPreset,
  UserRoulettePreset,
} from '../../contracts';
import { useRepositories } from '../../app/RepositoryContext';
import {
  applyDashboardPreset,
  DASHBOARD_DEFAULT_MODULES,
} from '../../shared/lib/preferencesDefaults';
import { DayBentoCard, RoutineBentoCard, CarBentoCard } from './dashboard/BentoLifeServiceCards';
import { MoneyBalanceBentoCard, MyPageBentoCard } from './dashboard/BentoFinanceProfileCards';
import { DashboardCustomizeSheet } from './dashboard/DashboardCustomizeSheet';

// ============================================================================
// Types & Module Identifiers (SSOT: dashboardConfigPool.ts 재노출)
// ============================================================================
export type { DashboardModuleId, DashboardPreset, ModuleConfig };

export interface InboundRequestItem {
  id: string;
  requester_name: string;
  requester_role: string;
  requester_avatar: string;
  amount: number;
  title: string;
  category: string;
  requested_at: string;
  priority: 'URGENT' | 'NORMAL';
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  memo?: string;
  auto_deduct_allowance: boolean;
  bank_name?: string;
  account_number?: string;
}

export interface ExtendedLedgerInfo {
  ledger: Ledger;
  budget_total: number;
  spent_amount: number;
  total_asset: number;
  income_amount: number;
  asset_transfer_amount: number;
  tx_count: number;
  last_item: string;
  is_pinned: boolean;
  accent_color: 'indigo' | 'emerald' | 'amber' | 'purple';
}

export interface GamePreset {
  id: string;
  type: 'LADDER' | 'ROULETTE' | 'SPLIT';
  title: string;
  participants: string[];
  options: string[];
  description: string;
}

export interface ActivityItem {
  id: string;
  service: '가계부' | '요청머니' | '모아당번' | '모아목표' | '게임정산';
  title: string;
  detail: string;
  timestamp: string;
  badgeType: 'INDIGO' | 'EMERALD' | 'AMBER' | 'PURPLE' | 'ROSE';
  amount?: number;
}

import { useDashboardState } from './dashboard/useDashboardState';
import { DashboardBookshelfModule } from './dashboard/DashboardBookshelfModule';
import { DashboardCoreBentoModules } from './dashboard/DashboardCoreBentoModules';
import { DashboardGameActivityModules } from './dashboard/DashboardGameActivityModules';
import { DashboardModals } from './dashboard/DashboardModals';

// ============================================================================
// Component
// ============================================================================
export const SCR_DSH_01_로그인메인대시보드: React.FC<{
  onNavigate?: (screenId: string) => void;
  onOpenCommand?: () => void;
  onOpenQuickAction?: (mode: 'MONEY' | 'DUTY') => void;
  activeLedger?: Ledger;
  onSelectLedger?: (ledger: Ledger) => void;
  ledgers?: Ledger[];
}> = (props) => {
  const state = useDashboardState(props);
  const {
    activeLedgerData,
    onNavigate,
    onOpenCommand,
    quickNotice,
    setIsCustomizeOpen,
    setQuickNotice
  } = state;

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-2 sm:pt-3.5 pb-8 space-y-4 sm:space-y-5 min-h-screen text-slate-900 dark:text-zinc-100 transition-colors">
      {/* ===================================================================
          Top Header & Action Bar (화면타이틀 반응형 처리 표준 규칙 준수)
          1행: 좌측 [타이틀 + SCR-DSH-01 뱃지] ↔ 우측 [검색 / 맞춤설정 / 환경설정]
          2행: 화면 설명 문구 (버튼 다음 줄 전폭 줄바꿈 표시)
          =================================================================== */}
      <div className="border-b pb-3 border-slate-200 dark:border-zinc-800">
        <ElmTyp01
          title="메인 대시보드"
          badge="SCR-DSH-01"
          subtitle={`${activeLedgerData.ledger.ledger_name} • 맞춤 적응형 벤토 허브`}
          actions={
            <div className="flex items-center gap-1.5 flex-wrap shrink-0">
              <button
                type="button"
                onClick={() => onNavigate && onNavigate('SCR-DAY-01')}
                className="min-h-[44px] flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-colors bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900 cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
                title="모아데이 전역 일정 허브 & 스마트 다이어리 바로가기"
              >
                <Calendar className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span className="hidden sm:inline">모아데이</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate && onNavigate('SCR-MYP-01')}
                className="min-h-[44px] flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-colors bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900 cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
                title="마이페이지 & 개인 프로필 허브 바로가기"
              >
                <UserCheck className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                <span className="hidden sm:inline">마이페이지</span>
              </button>

              {onOpenCommand && (
                <button
                  type="button"
                  onClick={onOpenCommand}
                  className="min-h-[44px] flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors bg-white dark:bg-zinc-800/80 border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 hover:border-indigo-400 cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
                  title="검색 및 명령어 바 열기 (⌘K)"
                >
                  <Search className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="hidden md:inline">검색 / 명령</span>
                  <kbd className="hidden sm:inline font-mono text-[10px] px-1 py-0.5 rounded bg-black/5 dark:bg-white/10">
                    ⌘K
                  </kbd>
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsCustomizeOpen(true)}
                className="min-h-[44px] flex items-center gap-1 px-2.5 py-1.5 rounded-xl border transition-colors bg-white dark:bg-zinc-800/80 border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-indigo-400 cursor-pointer text-xs font-semibold shadow-2xs whitespace-nowrap shrink-0"
                title="대시보드 위젯 및 배치 설정"
              >
                <SlidersHorizontal className="w-4 h-4 text-slate-500 shrink-0" />
                <span className="hidden sm:inline">맞춤 설정</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate && onNavigate('SCR-SET-01')}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center p-2 rounded-xl border transition-colors bg-white dark:bg-zinc-800/80 border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer shadow-2xs shrink-0"
                title="사용자 환경설정"
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>
          }
        />
      </div>

      {/* 인라인 알림 배너 (Toast) */}
      {quickNotice && (
        <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/30 text-xs font-bold text-indigo-700 dark:text-indigo-300 flex items-center justify-between animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{quickNotice}</span>
          </div>
          <button
            onClick={() => setQuickNotice(null)}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
          >
            ✕
          </button>
        </div>
      )}

      {/* ===================================================================
          UNIFIED BENTO GRID: 11대 모듈 통합 적응형 그리드 (사용자 설정 순서 실시간 반영)
          =================================================================== */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <DashboardBookshelfModule state={state} />
        <DashboardCoreBentoModules state={state} />
        <DashboardGameActivityModules state={state} />
      </div>

      <DashboardModals state={state} />
    </div>
  );
};
