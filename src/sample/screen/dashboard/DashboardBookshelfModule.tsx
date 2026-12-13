import React, { useState, useEffect, useMemo } from 'react';
import { useTheme } from '../../../context/ThemeContext';
import { clientStorage } from '../../../shared/lib/clientStorage';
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

interface DashboardBookshelfModuleProps {
  state: DashboardState;
}

export const DashboardBookshelfModule: React.FC<DashboardBookshelfModuleProps> = ({ state }) => {
  const {
    asLedgerBook,
    bookshelfViewMode,
    currentLedgerId,
    extendedLedgers,
    getModuleOrder,
    isBookshelfExpanded,
    isDark,
    isEnabled,
    onNavigate,
    onSelectLedger,
    resolvedTheme,
    setActiveQuickModal,
    setBookshelfViewMode,
    setCurrentLedgerId,
    setIsBookshelfExpanded,
    setIsNewLedgerOpen,
    sortedLedgers,
    togglePin
  } = state;

  return (
    <>
      {/* ===================================================================
          MODULE 1: 📚 가계부 책꽂이 (Bookshelf & Deck - 카드/리스트 듀얼 뷰)
          =================================================================== */}
      {isEnabled('bookshelf') && (
        <section
          style={{ order: getModuleOrder('bookshelf') }}
          className={`col-span-full p-4 sm:p-5 rounded-2xl border shadow-xs transition-colors ${
            resolvedTheme === 'dawn'
              ? 'bg-[#0d1838] border-[#1e3a6d]'
              : isDark
              ? 'bg-[#18181b] border-[#27272a]'
              : 'bg-white border-slate-200'
          }`}
        >
          {/* 책꽂이 헤더 & 듀얼 뷰어 토글 아이콘 */}
          <div className="flex items-center justify-between gap-2 flex-wrap mb-3.5">
            <div className="flex items-center gap-2.5">
              <span className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-500 shrink-0">
                <BookOpen className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  장부 책꽂이
                  <span className="text-[11px] font-normal text-slate-400">
                    ({extendedLedgers.length}권 관리 중)
                  </span>
                </h3>
                <p className="text-[11px] text-slate-400">
                  선택 시 대시보드 금융 데이터가 즉시 전환되며, 장부 관리에서 복귀 가능합니다
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 ml-auto self-end sm:self-auto shrink-0 flex-wrap">
              {/* 카드 / 목록 / 책장 뷰어 전환 아이콘 버튼 (요청 5-c) */}
              <div
                className={`flex items-center p-0.5 rounded-lg border ${
                  resolvedTheme === 'dawn'
                    ? 'bg-[#101e42] border-[#1e3a6d]'
                    : isDark
                    ? 'bg-zinc-800/80 border-zinc-700'
                    : 'bg-slate-100 border-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setBookshelfViewMode('GRID')}
                  className={`p-1.5 rounded-md transition-all cursor-pointer ${
                    bookshelfViewMode === 'GRID'
                      ? resolvedTheme === 'dawn'
                        ? 'bg-[#1b2b54] text-indigo-300 shadow-2xs font-bold'
                        : isDark
                        ? 'bg-zinc-700 text-indigo-400 shadow-2xs font-bold'
                        : 'bg-white text-indigo-600 shadow-2xs font-bold'
                      : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                  }`}
                  title="카드 뷰어"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setBookshelfViewMode('LIST')}
                  className={`p-1.5 rounded-md transition-all cursor-pointer ${
                    bookshelfViewMode === 'LIST'
                      ? resolvedTheme === 'dawn'
                        ? 'bg-[#1b2b54] text-indigo-300 shadow-2xs font-bold'
                        : isDark
                        ? 'bg-zinc-700 text-indigo-400 shadow-2xs font-bold'
                        : 'bg-white text-indigo-600 shadow-2xs font-bold'
                      : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                  }`}
                  title="목록 뷰어"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setBookshelfViewMode('SHELF')}
                  className={`p-1.5 rounded-md transition-all cursor-pointer ${
                    bookshelfViewMode === 'SHELF'
                      ? resolvedTheme === 'dawn'
                        ? 'bg-[#1b2b54] text-indigo-300 shadow-2xs font-bold'
                        : isDark
                        ? 'bg-zinc-700 text-indigo-400 shadow-2xs font-bold'
                        : 'bg-white text-indigo-600 shadow-2xs font-bold'
                      : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                  }`}
                  title="책장 뷰어 (카툰 북 더미 & 책등)"
                >
                  <Book className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* 새 가계부 버튼 */}
              <button
                type="button"
                onClick={() => setIsNewLedgerOpen(true)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer border shadow-2xs whitespace-nowrap shrink-0 ${
                  resolvedTheme === 'dawn'
                    ? 'bg-[#1b2b54] text-indigo-300 border-[#2a437e] hover:bg-[#233768]'
                    : isDark
                    ? 'bg-indigo-950/60 text-indigo-400 border-indigo-800 hover:bg-indigo-900/60'
                    : 'bg-indigo-50 text-indigo-600 border-indigo-200 hover:bg-indigo-100'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden xs:inline">새 가계부</span>
                <span className="xs:hidden">추가</span>
              </button>

              {/* 표준 아코디언 토글 버튼 */}
              <button
                type="button"
                onClick={() => setIsBookshelfExpanded((prev) => !prev)}
                className={`p-1.5 rounded-lg border transition-colors cursor-pointer shrink-0 shadow-2xs ${
                  resolvedTheme === 'dawn'
                    ? 'bg-[#101e42] border-[#1e3a6d] text-slate-300 hover:text-white hover:border-indigo-400'
                    : isDark
                    ? 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:text-white hover:border-zinc-500'
                    : 'bg-slate-50 border-slate-200 text-slate-500 hover:text-slate-800'
                }`}
                title={isBookshelfExpanded ? '책꽂이 접기' : '책꽂이 펼치기'}
              >
                {isBookshelfExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {isBookshelfExpanded && (
            <>
              {/* 3.1 카드 뷰어 (GRID Mode) */}
              {bookshelfViewMode === 'GRID' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {sortedLedgers.map((item) => {
                    const isCurrent = item.ledger.ledger_id === currentLedgerId;
                    const spendRate = Math.min(
                      100,
                      Math.round((item.spent_amount / item.budget_total) * 100)
                    );

                    return (
                      <div
                        key={item.ledger.ledger_id}
                        onClick={() => {
                          setCurrentLedgerId(item.ledger.ledger_id);
                          if (onSelectLedger) onSelectLedger(item.ledger);
                        }}
                        className={`relative p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between group ${
                          isCurrent
                            ? resolvedTheme === 'dawn'
                              ? 'border-indigo-500 bg-indigo-950/40 ring-2 ring-indigo-500/30 shadow-xs'
                              : isDark
                              ? 'border-indigo-500 bg-indigo-950/30 ring-2 ring-indigo-500/20 shadow-xs'
                              : 'border-indigo-600 bg-indigo-50/40 ring-2 ring-indigo-500/20 shadow-xs'
                            : resolvedTheme === 'dawn'
                            ? 'border-[#1e3a6d] bg-[#101e42]/60 hover:border-indigo-400'
                            : isDark
                            ? 'border-zinc-800 bg-zinc-900/60 hover:border-zinc-700'
                            : 'border-slate-200 bg-slate-50/60 hover:border-slate-400'
                        }`}
                      >
                        {/* 카드 상단 배지 & 핀 고정 */}
                        <div className="flex items-start justify-between gap-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded-sm ${
                                item.ledger.ledger_type === 'GROUP'
                                  ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/80 dark:text-blue-300'
                                  : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300'
                              }`}
                            >
                              {item.ledger.is_instance
                                ? '인스턴스 정산'
                                : item.ledger.ledger_type === 'GROUP'
                                ? '가족/그룹'
                                : '개인장부'}
                            </span>
                            {isCurrent && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-sm bg-indigo-600 text-white">
                                열람 중 📖
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={(e) => togglePin(item.ledger.ledger_id, e)}
                            className={`p-1 rounded-md transition-colors cursor-pointer ${
                              item.is_pinned
                                ? 'text-amber-500 hover:text-amber-600'
                                : 'text-slate-300 dark:text-zinc-600 hover:text-slate-500'
                            }`}
                            title={item.is_pinned ? '즐겨찾기 고정 해제' : '상단 고정 핀'}
                          >
                            <Pin className="w-3.5 h-3.5 fill-current" />
                          </button>
                        </div>

                        {/* 가계부 명 및 최근 활동 */}
                        <div className="mt-2.5">
                          <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {item.ledger.ledger_name}
                          </h4>
                          <p className="text-[10px] text-slate-400 mt-0.5 truncate">
                            최근: {item.last_item} ({item.tx_count}건 기록)
                          </p>
                        </div>

                        {/* 지출액 & 소진 게이지 */}
                        <div className={`mt-3 pt-2.5 border-t ${
                          resolvedTheme === 'dawn'
                            ? 'border-[#1e3a6d]'
                            : isDark
                            ? 'border-zinc-800'
                            : 'border-slate-200/80'
                        }`}>
                          <div className="flex items-baseline justify-between text-xs">
                            <span className="text-[11px] text-slate-400">당월 지출</span>
                            <span className="font-mono font-bold text-slate-900 dark:text-white">
                              ₩{item.spent_amount.toLocaleString()}
                            </span>
                          </div>
                          <div className={`mt-1.5 w-full h-1.5 rounded-full overflow-hidden ${
                            resolvedTheme === 'dawn'
                              ? 'bg-[#1b2b54]'
                              : isDark
                              ? 'bg-zinc-800'
                              : 'bg-slate-200'
                          }`}>
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                spendRate > 80
                                    ? 'bg-rose-500'
                                    : spendRate > 50
                                    ? 'bg-amber-500'
                                    : 'bg-emerald-500'
                              }`}
                              style={{ width: `${spendRate}%` }}
                            />
                          </div>
                          <div className="mt-1 flex justify-between text-[10px] text-slate-400">
                            <span>예산 {spendRate}% 소진</span>
                            <span>잔여 ₩{(item.budget_total - item.spent_amount).toLocaleString()}</span>
                          </div>
                        </div>

                        {/* 빠른 액션 링크 (호버/포커스 시) */}
                        <div className={`mt-2.5 pt-2 border-t flex items-center justify-between text-[11px] ${
                          resolvedTheme === 'dawn'
                            ? 'border-[#1e3a6d]'
                            : isDark
                            ? 'border-zinc-800'
                            : 'border-slate-100'
                        }`}>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveQuickModal('MONEY');
                            }}
                            className="text-indigo-600 dark:text-indigo-400 font-bold hover:underline cursor-pointer"
                          >
                            + 머니등록
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (onNavigate) onNavigate('SCR-LED-01');
                            }}
                            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-medium cursor-pointer"
                            title="장부 관리 상세로 이동 (상단 < 아이콘으로 언제든 복구 가능)"
                          >
                            장부 관리 →
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {/* 2. 가계부 생성 카드는 홀수로 공간이 남을 때만 표시 (요청 2번) */}
                  {sortedLedgers.length % 2 !== 0 && (
                    <div
                      onClick={() => setIsNewLedgerOpen(true)}
                      className={`p-4 rounded-xl border border-dashed flex flex-col items-center justify-center text-center gap-1.5 cursor-pointer transition-colors group min-h-[160px] ${
                        resolvedTheme === 'dawn'
                          ? 'border-[#1e3a6d] bg-[#101e42]/40 hover:border-indigo-400'
                          : isDark
                          ? 'border-zinc-800 bg-zinc-900/40 hover:border-indigo-500'
                          : 'border-slate-300 bg-slate-50/30 hover:border-indigo-500'
                      }`}
                    >
                      <div className="w-8 h-8 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center group-hover:scale-110 transition-transform">
                        <Plus className="w-4 h-4" />
                      </div>
                      <span className="text-xs font-bold text-slate-700 dark:text-zinc-200">
                        새 가계부 추가
                      </span>
                      <span className="text-[10px] text-slate-400">
                        1인 다중 가계부 생성
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* 3.2 목록 뷰어 (LIST Mode - 요청 3번) */}
              {bookshelfViewMode === 'LIST' && (
                <div className={`overflow-x-auto rounded-xl border ${
                  resolvedTheme === 'dawn'
                    ? 'border-[#1e3a6d]'
                    : isDark
                    ? 'border-zinc-800'
                    : 'border-slate-200'
                }`}>
                  <table className="w-full text-left text-xs">
                    <thead className={`border-b font-bold text-slate-500 dark:text-zinc-400 ${
                      resolvedTheme === 'dawn'
                        ? 'bg-[#101e42] border-[#1e3a6d]'
                        : isDark
                        ? 'bg-zinc-900 border-zinc-800'
                        : 'bg-slate-50 border-slate-200'
                    }`}>
                      <tr>
                        <th className="py-2.5 px-3 w-10 text-center">핀</th>
                        <th className="py-2.5 px-3">가계부 구분</th>
                        <th className="py-2.5 px-3">가계부 명 / 최근 내역</th>
                        <th className="py-2.5 px-3 text-right">당월 지출</th>
                        <th className="py-2.5 px-3 text-center">소진율</th>
                        <th className="py-2.5 px-3 text-right">잔여 예산</th>
                        <th className="py-2.5 px-3 text-center">작업</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${
                      resolvedTheme === 'dawn'
                        ? 'divide-[#1e3a6d]'
                        : isDark
                        ? 'divide-zinc-800'
                        : 'divide-slate-100'
                    }`}>
                      {sortedLedgers.map((item) => {
                        const isCurrent = item.ledger.ledger_id === currentLedgerId;
                        const spendRate = Math.min(
                          100,
                          Math.round((item.spent_amount / item.budget_total) * 100)
                        );

                        return (
                          <tr
                            key={item.ledger.ledger_id}
                            onClick={() => {
                              setCurrentLedgerId(item.ledger.ledger_id);
                              if (onSelectLedger) onSelectLedger(item.ledger);
                            }}
                            className={`transition-colors cursor-pointer ${
                              isCurrent
                                ? resolvedTheme === 'dawn'
                                  ? 'bg-indigo-950/40 font-semibold'
                                  : isDark
                                  ? 'bg-indigo-950/30 font-semibold'
                                  : 'bg-indigo-50/50 font-semibold'
                                : resolvedTheme === 'dawn'
                                ? 'hover:bg-[#101e42]/60'
                                : isDark
                                ? 'hover:bg-zinc-850/60'
                                : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="py-2.5 px-3 text-center">
                              <button
                                type="button"
                                onClick={(e) => togglePin(item.ledger.ledger_id, e)}
                                className="cursor-pointer"
                              >
                                <Pin
                                  className={`w-3.5 h-3.5 ${
                                    item.is_pinned
                                      ? 'text-amber-500 fill-current'
                                      : 'text-slate-300 dark:text-zinc-600'
                                  }`}
                                />
                              </button>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-sm ${
                                  item.ledger.ledger_type === 'GROUP'
                                    ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/80 dark:text-blue-300'
                                    : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300'
                                }`}
                              >
                                {item.ledger.is_instance
                                  ? '인스턴스'
                                  : item.ledger.ledger_type === 'GROUP'
                                  ? '가족/그룹'
                                  : '개인'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-bold text-slate-900 dark:text-white">
                                {item.ledger.ledger_name}
                                {isCurrent && (
                                  <span className="ml-1.5 text-[9px] px-1 py-0.2 rounded bg-indigo-600 text-white font-black">
                                    열람 중
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {item.last_item}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold whitespace-nowrap">
                              ₩{item.spent_amount.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-3 text-center whitespace-nowrap">
                              <span
                                className={`font-mono text-xs font-bold ${
                                  spendRate > 80
                                    ? 'text-rose-500'
                                    : spendRate > 50
                                    ? 'text-amber-500'
                                    : 'text-emerald-500'
                                }`}
                              >
                                {spendRate}%
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-slate-500 dark:text-zinc-400 whitespace-nowrap">
                              ₩{(item.budget_total - item.spent_amount).toLocaleString()}
                            </td>
                            <td className="py-2.5 px-3 text-center whitespace-nowrap">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (onNavigate) onNavigate('SCR-LED-01');
                                }}
                                className="px-2 py-1 text-[11px] rounded bg-white dark:bg-zinc-700 border border-slate-200 dark:border-zinc-600 hover:text-indigo-600 dark:hover:text-indigo-400 font-bold transition-colors cursor-pointer"
                              >
                                관리
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* 3.3 책장 뷰어 (SHELF Mode - SCR-LED-01 1:1 정품 카툰 북 스택 오브젝트 렌더링, 요청 2번) */}
              {bookshelfViewMode === 'SHELF' && (
                <div className="pt-4 pb-3 px-1 sm:px-3">
                  <div className="max-h-[500px] overflow-y-auto pl-1 pr-1 sm:px-3 pt-3 pb-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden scroll-smooth">
                    {sortedLedgers.map((item, idx) => {
                      const book = asLedgerBook(item);
                      const maxBal = Math.max(...sortedLedgers.map((l) => l.total_asset || l.budget_total || 1), 1);
                      const thickness = getThicknessScale(book.balance, maxBal);
                      const isCurrent = item.ledger.ledger_id === currentLedgerId;

                      return (
                        <div
                          key={item.ledger.ledger_id}
                          className={`relative select-none group/row transition-all duration-200 ease-out flex items-center gap-2 sm:gap-3 ${
                            idx > 0 ? '-mt-[28px] xs:-mt-[30px] sm:-mt-[22px]' : ''
                          }`}
                          style={{
                            zIndex: isCurrent ? 50 : sortedLedgers.length - idx + 10,
                          }}
                        >
                          {/* 좌측 선택 및 순번 배지 핸들 */}
                          <div
                            onClick={() => {
                              setCurrentLedgerId(item.ledger.ledger_id);
                              if (onNavigate) {
                                clientStorage.setItem('moabogo_selected_ledger_id', item.ledger.ledger_id);
                                clientStorage.setItem('moabogo_bookshelf_close_mode', 'true');
                                onNavigate('SCR-LED-01');
                              }
                            }}
                            className={`shrink-0 w-8.5 sm:w-10 rounded-xl border-2 shadow-xs flex flex-col items-center justify-center gap-0.5 select-none cursor-pointer transition-all hover:scale-105 ${
                              isCurrent
                                ? 'border-indigo-600 dark:border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400'
                                : 'border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-850 text-stone-400 hover:border-indigo-400'
                            }`}
                            style={{
                              height: `${Math.round(40 * Math.min(1.4, thickness))}px`,
                              minHeight: '38px',
                              maxHeight: '62px',
                            }}
                            title={isCurrent ? '현재 선택된 가계부' : '클릭하여 선택 및 장부 관리 상세로 이동'}
                          >
                            <Book className="w-4 h-4 stroke-[2.2]" />
                            <span className="text-[8.5px] font-black font-mono">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                          </div>

                          {/* 책 이미지 본체 (SCR-LED-01 CartoonStackedBookObject 정품 렌더링) */}
                          <div className="flex-1 min-w-0">
                            <CartoonStackedBookObject
                              book={book}
                              idx={idx}
                              total={sortedLedgers.length}
                              thicknessScale={thickness}
                              isSelected={isCurrent}
                              onSelect={() => {
                                setCurrentLedgerId(item.ledger.ledger_id);
                                if (onNavigate) {
                                  clientStorage.setItem('moabogo_selected_ledger_id', item.ledger.ledger_id);
                                  clientStorage.setItem('moabogo_bookshelf_close_mode', 'true');
                                  onNavigate('SCR-LED-01');
                                }
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* 하단 책장 상세 화면 진입 가이드 */}
                  <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-zinc-800 flex items-center justify-between text-xs">
                    <span className="text-[11px] text-slate-400">
                      카툰 책을 클릭하면 해당 장부 집중(책장닫기) 모드로 상세화면에 진입합니다.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        clientStorage.setItem('moabogo_bookshelf_close_mode', 'false');
                        if (onNavigate) onNavigate('SCR-LED-01');
                      }}
                      className="inline-flex items-center gap-1 font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer text-xs whitespace-nowrap shrink-0"
                    >
                      <span>장부책장 전체보기</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      )}

    </>
  );
};
