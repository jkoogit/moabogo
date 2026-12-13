import React, { useState, useEffect, useMemo } from 'react';
import { useTheme } from '../../../context/ThemeContext';
import { Ledger } from '../../../types';
import {
  ElmTyp01,
  ElmFlt01,
  ElmStt01,
  ElmCnt01,
  ElmSld03,
  ElmFab01,
  ElmToast01,
} from '../../../shared/ui';
import {
  CartoonStackedBookObject,
  getThicknessScale,
} from '../../../widgets/ledger/CartoonBookObject';
import type { LedgerBook } from '../../../widgets/ledger/types';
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
import { LedgerNewLedgerModal } from '../../../widgets/ledger/modals';
import type {
  DashboardModuleId,
  DashboardPreset,
  ModuleConfig,
  UserLadderPreset,
  UserRoulettePreset,
} from '../../../contracts';
import { useRepositories } from '../../../app/RepositoryContext';
import {
  applyDashboardPreset,
  DASHBOARD_DEFAULT_MODULES,
} from '../../../shared/lib/preferencesDefaults';
import { DayBentoCard, RoutineBentoCard, CarBentoCard } from './BentoLifeServiceCards';
import { MoneyBalanceBentoCard, MyPageBentoCard } from './BentoFinanceProfileCards';
import { DashboardCustomizeSheet } from './DashboardCustomizeSheet';

// ============================================================================
// Types & Module Identifiers (SSOT: dashboardConfigPool.ts 재노출)
// ============================================================================





import type { DashboardState } from './useDashboardState';
import type {
  InboundRequestItem,
  ExtendedLedgerInfo,
  GamePreset,
  ActivityItem,
} from '../SCR_DSH_01_로그인메인대시보드';

interface DashboardGameActivityModulesProps {
  state: DashboardState;
}

export const DashboardGameActivityModules: React.FC<DashboardGameActivityModulesProps> = ({ state }) => {
  const {
    activityFeed,
    activityLimit,
    activityPage,
    activityViewMode,
    gamePresets,
    getModuleOrder,
    handleChangeActivityLimit,
    hasPersonalGamePresets,
    isActivityExpanded,
    isDark,
    isEnabled,
    isGameExpanded,
    onNavigate,
    resolvedTheme,
    runQuickLadder,
    runQuickRoulette,
    setActivityPage,
    setActivityViewMode,
    setIsActivityExpanded,
    setIsGameExpanded,
    setIsGamePresetModalOpen,
    sysLadderRef,
    sysRouletteRef,
    toggleModule
  } = state;

  return (
    <>
        {/* =================================================================
            MODULE 6: 🎮 게임·정산 퀵런처 (2-Col Span - 로그인 전용 프리셋 관리)
            ================================================================= */}
        {isEnabled('quick_game') && (
          <div
            style={{ order: getModuleOrder('quick_game') }}
            className={`md:col-span-2 lg:col-span-2 p-4 sm:p-5 rounded-2xl border shadow-xs flex flex-col justify-between transition-all hover:border-purple-400/50 ${
              resolvedTheme === 'dawn'
                ? 'bg-[#0d1838] border-[#1e3a6d]'
                : isDark
                ? 'bg-[#18181b] border-[#27272a]'
                : 'bg-white border-slate-200'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2 flex-wrap mb-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="p-1.5 rounded-lg bg-purple-500/10 text-purple-500 shrink-0">
                    <Gamepad2 className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      게임·정산 퀵런처
                      <span className="text-[11px] font-normal text-slate-400">
                        ({gamePresets.length}개 프리셋)
                      </span>
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      로그인 회원 전용: 자주 쓰는 멤버·벌칙 옵션 원클릭 즉시 플레이
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 ml-auto self-end sm:self-auto shrink-0">
                  {/* 모아게임 허브 딥링크 (세션 0042 연동) */}
                  <button
                    type="button"
                    onClick={() => onNavigate?.('SCR-GAM-01')}
                    className={`px-2.5 py-1 text-xs font-bold rounded-lg border transition-all cursor-pointer shadow-2xs flex items-center gap-1 ${
                      resolvedTheme === 'dawn'
                        ? 'border-emerald-600 bg-emerald-950/40 text-emerald-300 hover:bg-emerald-900/50'
                        : isDark
                        ? 'border-emerald-600 bg-emerald-950/40 text-emerald-300 hover:bg-emerald-900/50'
                        : 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    }`}
                    title="모아게임 통합 허브(SCR-GAM-01)로 이동"
                  >
                    <span>🎮 게임 허브 →</span>
                  </button>
                  {/* 프리셋 관리 모달 트리거 (요청 7번) */}
                  <button
                    type="button"
                    onClick={() => setIsGamePresetModalOpen(true)}
                    className={`px-2.5 py-1 text-xs font-bold rounded-lg border transition-colors cursor-pointer shadow-2xs ${
                      resolvedTheme === 'dawn'
                        ? 'border-purple-700/80 bg-purple-950/30 text-purple-300 hover:bg-purple-900/40'
                        : isDark
                        ? 'border-purple-700/80 bg-purple-950/40 text-purple-300 hover:bg-purple-900/50'
                        : 'border-purple-300 bg-purple-50 text-purple-700 hover:bg-purple-100'
                    }`}
                  >
                    ⚙️ 프리셋 관리 ({gamePresets.length})
                  </button>
                  {/* 표준 아코디언 토글 버튼 */}
                  <button
                    type="button"
                    onClick={() => setIsGameExpanded(!isGameExpanded)}
                    className={`p-1.5 rounded-lg border transition-colors cursor-pointer shrink-0 shadow-2xs ${
                      resolvedTheme === 'dawn'
                        ? 'bg-[#101e42] border-[#1e3a6d] text-slate-300 hover:text-white hover:border-indigo-400'
                        : isDark
                        ? 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:text-white hover:border-zinc-500'
                        : 'bg-slate-50 border-slate-200 text-slate-500 hover:text-slate-800'
                    }`}
                    title={isGameExpanded ? '게임 퀵런처 접기' : '게임 퀵런처 펼치기'}
                  >
                    {isGameExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {isGameExpanded && (
                <>
                  {!hasPersonalGamePresets ? (
                    /* 등록된 맞춤 프리셋이 없는 경우 스마트 가이드 및 시스템설정 참고 안내 */
                    <div className="mt-3.5 p-4 rounded-xl border border-dashed border-purple-200 dark:border-purple-900/60 bg-purple-50/30 dark:bg-purple-950/20 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-zinc-200">
                            <span>🎮</span>
                            <span>등록된 사용자 맞춤 게임 프리셋이 없습니다</span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                            사용자설정 &gt; 게임 프리셋에서 시스템 기초 프리셋을 가져오거나 나만의 프리셋을 등록하면 퀵런처에서 즉시 실행할 수 있습니다.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleModule('quick_game')}
                          className="text-[10px] text-slate-400 hover:text-rose-500 shrink-0 font-medium cursor-pointer"
                          title="대시보드에서 퀵런처 숨기기"
                        >
                          위젯 숨기기 ✕
                        </button>
                      </div>

                      {/* 시스템설정 참고 박스 */}
                      <div className="p-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-purple-100 dark:border-purple-900/40 text-[11px] space-y-1">
                        <span className="font-bold text-purple-700 dark:text-purple-300 block">
                          💡 시스템 추천 기초 프리셋 미리보기:
                        </span>
                        <div className="flex flex-wrap gap-2 text-slate-600 dark:text-zinc-400">
                          <span>• 🪜 {sysLadderRef[0]?.title || '커피 쏘기 사다리'}</span>
                          <span>• 🎯 {sysRouletteRef[0]?.title || '점심 메뉴 룰렛'}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setIsGamePresetModalOpen(true)}
                          className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1"
                        >
                          <span>⚙️ 사용자설정 맞춤 프리셋 등록하기 →</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* 개인 맞춤 프리셋 카드 그리드 */
                    <div className="mt-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* 프리셋 1: 사다리타기 */}
                      <div className={`p-3 rounded-xl border flex flex-col justify-between space-y-2 ${
                        resolvedTheme === 'dawn'
                          ? 'border-[#1e3a6d] bg-[#101e42]/50'
                          : isDark
                          ? 'border-zinc-800 bg-zinc-900/50'
                          : 'border-slate-200 bg-slate-50/60'
                      }`}>
                        <div>
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1 truncate">
                              🪜 {gamePresets[0]?.title || '우리 사다리'}
                            </span>
                            <span className="text-[10px] text-purple-600 dark:text-purple-400 font-mono font-bold shrink-0">
                              {gamePresets[0]?.participants.length || 4}인 프리셋
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-1 truncate">
                            {gamePresets[0]?.description || '맞춤 사다리 내기'}
                          </p>
                        </div>

                        <div className={`pt-2 border-t flex items-center justify-between gap-1 ${
                          resolvedTheme === 'dawn'
                            ? 'border-[#1e3a6d]'
                            : isDark
                            ? 'border-zinc-800'
                            : 'border-slate-200/80'
                        }`}>
                          <button
                            type="button"
                            onClick={() => setIsGamePresetModalOpen(true)}
                            className="text-[10px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 font-medium cursor-pointer"
                          >
                            옵션 관리
                          </button>
                          <button
                            type="button"
                            onClick={runQuickLadder}
                            className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white transition-all cursor-pointer shadow-xs active:scale-95"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>바로 플레이</span>
                          </button>
                        </div>
                      </div>

                      {/* 프리셋 2: 룰렛 돌리기 */}
                      <div className={`p-3 rounded-xl border flex flex-col justify-between space-y-2 ${
                        resolvedTheme === 'dawn'
                          ? 'border-[#1e3a6d] bg-[#101e42]/50'
                          : isDark
                          ? 'border-zinc-800 bg-zinc-900/50'
                          : 'border-slate-200 bg-slate-50/60'
                      }`}>
                        <div>
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1 truncate">
                              🎯 {gamePresets[1]?.title || '추천 룰렛'}
                            </span>
                            <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-mono font-bold shrink-0">
                              {gamePresets[1]?.options.length || 6}개 항목
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-1 truncate">
                            {gamePresets[1]?.description || '맞춤 룰렛 돌리기'}
                          </p>
                        </div>

                        <div className={`pt-2 border-t flex items-center justify-between gap-1 ${
                          resolvedTheme === 'dawn'
                            ? 'border-[#1e3a6d]'
                            : isDark
                            ? 'border-zinc-800'
                            : 'border-slate-200/80'
                        }`}>
                          <button
                            type="button"
                            onClick={() => setIsGamePresetModalOpen(true)}
                            className="text-[10px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 font-medium cursor-pointer"
                          >
                            항목 관리
                          </button>
                          <button
                            type="button"
                            onClick={runQuickRoulette}
                            className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white transition-all cursor-pointer shadow-xs active:scale-95"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>룰렛 돌리기</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

            <div className={`mt-3 pt-2.5 border-t flex items-center justify-between text-xs ${
              resolvedTheme === 'dawn'
                ? 'border-[#1e3a6d]'
                : isDark
                ? 'border-zinc-800'
                : 'border-slate-100'
            }`}>
              <button
                type="button"
                onClick={() => onNavigate && onNavigate('SCR-GNT-01')}
                className="font-bold text-purple-600 dark:text-purple-400 hover:underline cursor-pointer flex items-center gap-1"
                title="게스트홈 전체 플레이 존으로 이동"
              >
                <span>게스트홈 전체 게임센터 열기</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] text-slate-400">맞춤 프리셋 영속 보존됨</span>
            </div>
          </>
        )}
        </div>
      </div>
    )}

      {/* ===================================================================
          MODULE 7: ⏱️ 활동이력 (Activity Feed - 요청 3번: 목록/카드 뷰어, 5/10/20건, 페이징/5줄 스크롤)
          =================================================================== */}
      {isEnabled('activity_feed') && (() => {
        const effectiveFeed = activityFeed.slice(0, activityLimit);
        const PAGE_SIZE = 5;
        const totalPages = Math.ceil(effectiveFeed.length / PAGE_SIZE);
        const safePage = Math.min(activityPage, Math.max(1, totalPages));
        const currentPageFeed = effectiveFeed.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

        return (
          <section
            style={{ order: getModuleOrder('activity_feed') }}
            className={`col-span-full p-4 sm:p-5 rounded-2xl border shadow-xs space-y-3.5 transition-colors ${
              resolvedTheme === 'dawn'
                ? 'bg-[#0d1838] border-[#1e3a6d]'
                : isDark
                ? 'bg-[#18181b] border-[#27272a]'
                : 'bg-white border-slate-200'
            }`}
          >
            {/* 상단 헤더: 타이틀, 5/10/20건 선택 세그먼트, 카드/목록 뷰어 토글 */}
            <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3 ${
              resolvedTheme === 'dawn'
                ? 'border-[#1e3a6d]'
                : isDark
                ? 'border-zinc-800'
                : 'border-slate-100'
            }`}>
              <div className="flex items-center gap-2.5">
                <span className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-500 shrink-0">
                  <Clock className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>활동이력</span>
                    <span className="text-[11px] font-normal text-slate-400">
                      (최근 {effectiveFeed.length}건)
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    가계부·요청머니·당번·목표·게임 실시간 통합 타임라인 피드
                  </p>
                </div>
              </div>

              {/* 우측 컨트롤러: 건수 선택 (5, 10, 20) + 보기 모드 (목록 / 카드) + 아코디언 토글 */}
              <div className="flex items-center gap-2 ml-auto self-end sm:self-auto flex-wrap shrink-0">
                {/* 1. 최근 건수 설정 (5, 10, 20) */}
                <div className={`flex items-center p-0.5 rounded-lg border text-xs ${
                  resolvedTheme === 'dawn'
                    ? 'bg-[#101e42] border-[#1e3a6d]'
                    : isDark
                    ? 'bg-zinc-800/80 border-zinc-700'
                    : 'bg-slate-50 border-slate-200'
                }`}>
                  <span className="text-[10px] font-medium text-slate-400 px-1.5 hidden xs:inline">
                    표시:
                  </span>
                  {([5, 10, 20] as const).map((limit) => (
                    <button
                      key={limit}
                      type="button"
                      onClick={() => handleChangeActivityLimit(limit)}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                        activityLimit === limit
                          ? 'bg-indigo-600 text-white shadow-2xs'
                          : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                      title={`최근 ${limit}건 표시`}
                    >
                      {limit}건
                    </button>
                  ))}
                </div>

                {/* 2. 목록 / 카드 보기모드 아이콘 토글 */}
                <div className={`flex items-center p-0.5 rounded-lg border ${
                  resolvedTheme === 'dawn'
                    ? 'bg-[#101e42] border-[#1e3a6d]'
                    : isDark
                    ? 'bg-zinc-800/80 border-zinc-700'
                    : 'bg-slate-50 border-slate-200'
                }`}>
                  <button
                    type="button"
                    onClick={() => setActivityViewMode('LIST')}
                    className={`p-1 rounded-md transition-all cursor-pointer ${
                      activityViewMode === 'LIST'
                        ? resolvedTheme === 'dawn'
                          ? 'bg-[#1b2b54] text-indigo-300 shadow-2xs font-bold'
                          : isDark
                          ? 'bg-zinc-700 text-indigo-400 shadow-2xs'
                          : 'bg-white text-indigo-600 shadow-2xs'
                        : 'text-slate-400 hover:text-slate-600 dark:hover:text-zinc-300'
                    }`}
                    title="목록 뷰어"
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivityViewMode('CARD')}
                    className={`p-1 rounded-md transition-all cursor-pointer ${
                      activityViewMode === 'CARD'
                        ? resolvedTheme === 'dawn'
                          ? 'bg-[#1b2b54] text-indigo-300 shadow-2xs font-bold'
                          : isDark
                          ? 'bg-zinc-700 text-indigo-400 shadow-2xs'
                          : 'bg-white text-indigo-600 shadow-2xs'
                        : 'text-slate-400 hover:text-slate-600 dark:hover:text-zinc-300'
                    }`}
                    title="카드 뷰어"
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* 표준 아코디언 토글 버튼 */}
                <button
                  type="button"
                  onClick={() => setIsActivityExpanded(!isActivityExpanded)}
                  className={`p-1.5 rounded-lg border transition-colors cursor-pointer shrink-0 shadow-2xs ${
                    resolvedTheme === 'dawn'
                      ? 'bg-[#101e42] border-[#1e3a6d] text-slate-300 hover:text-white hover:border-indigo-400'
                      : isDark
                      ? 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:text-white hover:border-zinc-500'
                      : 'bg-slate-50 border-slate-200 text-slate-500 hover:text-slate-800'
                  }`}
                  title={isActivityExpanded ? '활동이력 접기' : '활동이력 펼치기'}
                >
                  {isActivityExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {isActivityExpanded && (
              <>
                {/* 3. 본문 뷰어 컨테이너: 5줄 넘어가면 스크롤 적용 (max-h-[380px] overflow-y-auto) */}
            <div className="max-h-[380px] overflow-y-auto pr-1">
              {activityViewMode === 'LIST' ? (
                /* 3-A. 목록 뷰어 */
                <div className="space-y-1.5">
                  {currentPageFeed.map((item) => (
                    <div
                      key={item.id}
                      className={`p-2.5 sm:p-3 rounded-xl border transition-all flex items-center justify-between gap-3 text-xs ${
                        resolvedTheme === 'dawn'
                          ? 'border-[#1e3a6d] bg-[#101e42]/50 hover:bg-[#152756]/70'
                          : isDark
                          ? 'border-zinc-800 bg-zinc-900/50 hover:bg-zinc-800/70'
                          : 'border-slate-100 bg-slate-50/60 hover:bg-slate-100/80'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span
                          className={`shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            item.badgeType === 'INDIGO'
                              ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300'
                              : item.badgeType === 'EMERALD'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300'
                              : item.badgeType === 'AMBER'
                              ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/80 dark:text-amber-300'
                              : item.badgeType === 'PURPLE'
                              ? 'bg-purple-100 text-purple-700 dark:bg-purple-950/80 dark:text-purple-300'
                              : 'bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300'
                          }`}
                        >
                          {item.service}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900 dark:text-white truncate">
                              {item.title}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                            {item.detail}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 text-right flex flex-col items-end gap-0.5">
                        {item.amount ? (
                          <span className="font-mono text-xs font-black text-indigo-600 dark:text-indigo-400">
                            ₩{item.amount.toLocaleString()}
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400">인증완료</span>
                        )}
                        <span className="text-[10px] text-slate-400">{item.timestamp}</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                /* 3-B. 카드 뷰어 */
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {currentPageFeed.map((item) => (
                    <div
                      key={item.id}
                      className={`p-3 rounded-xl border transition-all flex flex-col justify-between space-y-2 hover:border-indigo-400 ${
                        resolvedTheme === 'dawn'
                          ? 'border-[#1e3a6d] bg-[#101e42]/50'
                          : isDark
                          ? 'border-zinc-800 bg-zinc-900/50'
                          : 'border-slate-200 bg-slate-50/70'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between text-xs">
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              item.badgeType === 'INDIGO'
                                ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300'
                                : item.badgeType === 'EMERALD'
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300'
                                : item.badgeType === 'AMBER'
                                ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/80 dark:text-amber-300'
                                : item.badgeType === 'PURPLE'
                                ? 'bg-purple-100 text-purple-700 dark:bg-purple-950/80 dark:text-purple-300'
                                : 'bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300'
                            }`}
                          >
                            {item.service}
                          </span>
                          <span className="text-[10px] text-slate-400">{item.timestamp}</span>
                        </div>

                        <h4 className="text-xs font-bold text-slate-900 dark:text-white mt-1.5 truncate">
                          {item.title}
                        </h4>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 line-clamp-2 leading-snug">
                          {item.detail}
                        </p>
                      </div>

                      <div className={`pt-2 border-t flex items-center justify-between ${
                        resolvedTheme === 'dawn'
                          ? 'border-[#1e3a6d]'
                          : isDark
                          ? 'border-zinc-800'
                          : 'border-slate-200/80'
                      }`}>
                        <span className="text-[10px] text-slate-400">활동 내역</span>
                        {item.amount ? (
                          <span className="font-mono text-xs font-black text-indigo-600 dark:text-indigo-400">
                            ₩{item.amount.toLocaleString()}
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                            ✓ 완료됨
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 4. 페이징 컨트롤 바 (5줄 초과 또는 페이지 분할 시 동작) */}
            {totalPages > 1 && (
              <div className={`pt-2.5 border-t flex items-center justify-between text-xs ${
                resolvedTheme === 'dawn'
                  ? 'border-[#1e3a6d]'
                  : isDark
                  ? 'border-zinc-800'
                  : 'border-slate-100'
              }`}>
                <span className="text-[11px] text-slate-400">
                  {safePage} / {totalPages} 페이지 (총 {effectiveFeed.length}건)
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setActivityPage((prev) => Math.max(1, prev - 1))}
                    disabled={safePage === 1}
                    className={`px-2 py-1 rounded-lg border text-xs font-bold disabled:opacity-30 disabled:pointer-events-none cursor-pointer transition-colors ${
                      resolvedTheme === 'dawn'
                        ? 'border-[#1e3a6d] hover:bg-[#101e42] text-slate-300'
                        : isDark
                        ? 'border-zinc-700 hover:bg-zinc-800 text-zinc-300'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    이전
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setActivityPage(p)}
                      className={`w-7 h-7 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        safePage === p
                          ? 'bg-indigo-600 text-white shadow-2xs'
                          : resolvedTheme === 'dawn'
                          ? 'border border-[#1e3a6d] hover:bg-[#101e42] text-slate-300'
                          : isDark
                          ? 'border border-zinc-700 hover:bg-zinc-800 text-zinc-300'
                          : 'border border-slate-200 hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setActivityPage((prev) => Math.min(totalPages, prev + 1))}
                    disabled={safePage === totalPages}
                    className={`px-2 py-1 rounded-lg border text-xs font-bold disabled:opacity-30 disabled:pointer-events-none cursor-pointer transition-colors ${
                      resolvedTheme === 'dawn'
                        ? 'border-[#1e3a6d] hover:bg-[#101e42] text-slate-300'
                        : isDark
                        ? 'border-zinc-700 hover:bg-zinc-800 text-zinc-300'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    다음
                  </button>
                </div>
              </div>
            )}
              </>
            )}
          </section>
        );
      })()}
    </>
  );
};
