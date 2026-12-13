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

interface DashboardCoreBentoModulesProps {
  state: DashboardState;
}

export const DashboardCoreBentoModules: React.FC<DashboardCoreBentoModulesProps> = ({ state }) => {
  const {
    activeLedgerData,
    dutyList,
    extendedLedgers,
    familyGoalSteps,
    getModuleOrder,
    handleAddSavings,
    handleApproveDutySubstitute,
    handleCheckinSteps,
    handleCompleteMyDuty,
    handleInitiateApproveAll,
    handleInitiateApproveInbound,
    handleRejectInbound,
    inboundRequests,
    isDark,
    isDutyExpanded,
    isEnabled,
    isFinancialExpanded,
    isGoalExpanded,
    isInboundExpanded,
    onNavigate,
    pendingInbounds,
    resolvedTheme,
    savingsAmount,
    setFloatingToast,
    setIsDutyExpanded,
    setIsFinancialExpanded,
    setIsGoalExpanded,
    setIsInboundExpanded,
    setIsNewRequestModalOpen,
    showToast,
    totalPendingInboundAmount
  } = state;

  return (
    <>
      {/* ===================================================================
          MODULE 2: 💰 요청된 머니 (Inbound Money) - 웜 앰버 골드 톤 & 송금 마감
          =================================================================== */}
      {isEnabled('inbound_radar') && (
        <section
          style={{ order: getModuleOrder('inbound_radar') }}
          className={`col-span-full p-4 sm:p-5 rounded-2xl border shadow-xs transition-colors ${
            resolvedTheme === 'dawn'
              ? 'bg-[#0d1838] border-[#1e3a6d]'
              : isDark
              ? 'bg-[#18181b] border-[#27272a]'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex flex-col gap-2.5 mb-3.5">
            {/* 첫 번째 행: 좌측 타이틀 영역 + 우측 [+ 정산·머니 요청 버튼(줄바꿈 제한) + 토글버튼] */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="p-1.5 rounded-lg bg-amber-500/10 text-amber-500 shrink-0">
                  <Coins className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                    <span>요청된 머니</span>
                    <span className="text-[11px] font-normal text-slate-400">
                      ({inboundRequests.length}건 등록됨)
                    </span>
                    {pendingInbounds.length > 0 && (
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500" />
                      </span>
                    )}
                  </h3>
                  <p className="text-[11px] text-slate-400 truncate hidden sm:block">
                    도착한 모임 정산 및 용돈 지급 요청을 확인하고 송금 링크로 마감합니다
                  </p>
                </div>
              </div>

              {/* 첫줄 우측: [+ 정산·머니 요청 버튼] + [상세 관리 이동] + [토글버튼] */}
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsNewRequestModalOpen(true)}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer shadow-2xs whitespace-nowrap shrink-0 ${
                    resolvedTheme === 'dawn'
                      ? 'border-amber-700/80 bg-amber-950/30 text-amber-300 hover:bg-amber-900/40'
                      : isDark
                      ? 'border-amber-700/80 bg-amber-950/40 text-amber-200 hover:bg-amber-900/50'
                      : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span className="whitespace-nowrap">+ 정산·머니 요청</span>
                </button>

                {/* 모아머니 상세 관리 화면 (SCR-MON-01) 딥링크 이동 */}
                <button
                  type="button"
                  onClick={() => onNavigate && onNavigate('SCR-MON-01')}
                  className={`hidden sm:flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer shadow-2xs whitespace-nowrap shrink-0 ${
                    resolvedTheme === 'dawn'
                      ? 'border-[#1e3a6d] bg-[#101e42] text-amber-300 hover:text-white'
                      : isDark
                      ? 'border-zinc-700 bg-zinc-800 text-amber-300 hover:text-white'
                      : 'border-slate-200 bg-white text-amber-700 hover:bg-slate-50'
                  }`}
                  title="모아머니 통합 이동관리 화면으로 이동"
                >
                  <span className="whitespace-nowrap">상세 관리</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>

                {/* 표준 아코디언 토글 버튼 */}
                <button
                  type="button"
                  onClick={() => setIsInboundExpanded(!isInboundExpanded)}
                  className={`p-1.5 rounded-lg border transition-colors cursor-pointer shrink-0 shadow-2xs ${
                    resolvedTheme === 'dawn'
                      ? 'bg-[#101e42] border-[#1e3a6d] text-slate-300 hover:text-white hover:border-indigo-400'
                      : isDark
                      ? 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:text-white hover:border-zinc-500'
                      : 'bg-slate-50 border-slate-200 text-slate-500 hover:text-slate-800'
                  }`}
                  title={isInboundExpanded ? '요청된 머니 접기' : '요청된 머니 펼치기'}
                >
                  {isInboundExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* 모바일 화면용 설명 텍스트 (줄바꿈 표시) */}
            <p className="text-[11px] text-slate-400 sm:hidden">
              도착한 모임 정산 및 용돈 지급 요청을 확인하고 송금 링크로 마감합니다
            </p>

            {/* 두 번째 행: 우측정렬 [대기 건수/금액 뱃지] + [전체 일괄 승인 & 송금 버튼] - 토글 대상 편입 */}
            {isInboundExpanded && (
              <div className="flex items-center justify-end gap-2 flex-wrap animate-in fade-in-50 duration-150">
                <span
                  className={`text-xs font-mono font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${
                    pendingInbounds.length > 0
                      ? resolvedTheme === 'dawn'
                        ? 'bg-amber-950/40 text-amber-300 border border-amber-800'
                        : isDark
                        ? 'bg-amber-950/60 text-amber-300 border border-amber-800'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                      : resolvedTheme === 'dawn'
                      ? 'bg-emerald-950/40 text-emerald-300 border border-emerald-800'
                      : isDark
                      ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-800'
                      : 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                  }`}
                >
                  {pendingInbounds.length > 0
                    ? `대기 ${pendingInbounds.length}건 (₩${totalPendingInboundAmount.toLocaleString()})`
                    : '✓ 모두 해결됨'}
                </span>

                {pendingInbounds.length > 0 && (
                  <button
                    type="button"
                    onClick={handleInitiateApproveAll}
                    className="px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white transition-all cursor-pointer whitespace-nowrap active:scale-95 shadow-xs"
                  >
                    전체 일괄 승인 & 송금
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 요청 목록 (웜 앰버 골드 톤) - 접힘/펼침 제어 */}
          {isInboundExpanded && (
            <>
              {pendingInbounds.length === 0 ? (
            <div className={`p-6 rounded-xl border border-dashed text-center space-y-1 ${
              resolvedTheme === 'dawn'
                ? 'bg-[#101e42]/40 border-[#1e3a6d]'
                : isDark
                ? 'bg-zinc-900/40 border-zinc-800'
                : 'bg-slate-50/50 border-slate-200'
            }`}>
              <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto" />
              <p className="text-xs font-bold text-slate-700 dark:text-zinc-200">
                도착한 요청 머니가 모두 해결되었습니다!
              </p>
              <p className="text-[11px] text-slate-400">
                자녀 용돈 청구 및 모임 정산 요청이 접수되면 실시간으로 안내합니다.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {pendingInbounds.map((req) => (
                <div
                  key={req.id}
                  className={`p-3.5 rounded-xl border flex flex-col justify-between space-y-2.5 transition-all hover:border-amber-400 ${
                    resolvedTheme === 'dawn'
                      ? 'border-amber-900/60 bg-amber-950/20'
                      : isDark
                      ? 'border-amber-900/60 bg-amber-950/15'
                      : 'border-amber-200 bg-amber-50/30'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="w-5 h-5 rounded-full bg-amber-500 text-white text-[10px] font-bold flex items-center justify-center">
                          {req.requester_avatar}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-zinc-100">
                          {req.requester_name}
                        </span>
                      </div>
                      <span className="text-[10px] text-amber-700 dark:text-amber-400 font-semibold">
                        {req.requested_at}
                      </span>
                    </div>

                    <div className="mt-2">
                      <div className="text-xs font-bold text-slate-800 dark:text-zinc-200">
                        {req.title}
                      </div>
                      <div className="mt-1 flex items-baseline justify-between">
                        <span className="font-mono text-base font-extrabold text-amber-700 dark:text-amber-300">
                          ₩{req.amount.toLocaleString()}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {req.auto_deduct_allowance ? '용돈 차감 연동' : '1/N 분할청구'}
                        </span>
                      </div>
                      {req.memo && (
                        <p className={`text-[10px] mt-1 p-1.5 rounded-md border ${
                          resolvedTheme === 'dawn'
                            ? 'bg-[#101e42]/80 border-amber-900/40 text-zinc-300'
                            : isDark
                            ? 'bg-zinc-900/80 border-amber-900/40 text-zinc-300'
                            : 'bg-white/80 border-amber-100 text-slate-600'
                        }`}>
                          "{req.memo}"
                        </p>
                      )}
                    </div>
                  </div>

                  <div className={`pt-2 border-t flex items-center justify-between gap-1.5 ${
                    resolvedTheme === 'dawn'
                      ? 'border-amber-900/40'
                      : isDark
                      ? 'border-amber-900/40'
                      : 'border-amber-100'
                  }`}>
                    <button
                      type="button"
                      onClick={() => handleRejectInbound(req.id)}
                      className="px-2 py-1 rounded-md text-[11px] font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer"
                    >
                      보류
                    </button>
                    <button
                      type="button"
                      onClick={() => handleInitiateApproveInbound(req)}
                      className="flex-1 flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white transition-all cursor-pointer shadow-xs active:scale-95"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>승인 및 송금 마감</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </section>
      )}

        {/* =================================================================
            MODULE 3: 💳 종합 자산 & 순수 생활비 현황 (2-Col Span)
            ================================================================= */}
        {isEnabled('financial_brief') && (
          <div
            style={{ order: getModuleOrder('financial_brief') }}
            className={`md:col-span-2 lg:col-span-2 p-3.5 sm:p-5 rounded-2xl border shadow-xs flex flex-col justify-between transition-all hover:border-indigo-400/50 ${
              resolvedTheme === 'dawn'
                ? 'bg-[#0d1838] border-[#1e3a6d]'
                : isDark
                ? 'bg-[#18181b] border-[#27272a]'
                : 'bg-white border-slate-200'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2 flex-wrap mb-3.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-500 shrink-0">
                    <Wallet className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                      <span className="whitespace-nowrap">순수 생활비</span>
                      <span className="text-[11px] font-normal text-slate-400 truncate">
                        ({activeLedgerData.ledger.ledger_name})
                      </span>
                    </h3>
                    <p className="text-[11px] text-slate-400 truncate hidden xs:block">
                      계좌 간 단순 이동(TRANSFER) 분리 및 당월 순수 소비 현황
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 ml-auto self-end sm:self-auto shrink-0">
                  <ElmStt01 type="EMERALD" label="정상 예산 집계" />
                  {/* 표준 아코디언 토글 버튼 */}
                  <button
                    type="button"
                    onClick={() => setIsFinancialExpanded(!isFinancialExpanded)}
                    className={`p-1.5 rounded-lg border transition-colors cursor-pointer shrink-0 shadow-2xs ${
                      resolvedTheme === 'dawn'
                        ? 'bg-[#101e42] border-[#1e3a6d] text-slate-300 hover:text-white hover:border-indigo-400'
                        : isDark
                        ? 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:text-white hover:border-zinc-500'
                        : 'bg-slate-50 border-slate-200 text-slate-500 hover:text-slate-800'
                    }`}
                    title={isFinancialExpanded ? '생활비 브리핑 접기' : '생활비 브리핑 펼치기'}
                  >
                    {isFinancialExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {isFinancialExpanded && (
                <>
                  <div className="mt-3 sm:mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    <div>
                      <span className="text-2xl sm:text-3xl font-black tracking-tight font-mono text-slate-900 dark:text-white whitespace-nowrap block">
                        ₩{activeLedgerData.spent_amount.toLocaleString()}
                      </span>
                      <p className="text-[11px] text-slate-400 mt-1 break-keep">
                        당월 예산 <span className="font-mono whitespace-nowrap">₩{activeLedgerData.budget_total.toLocaleString()}</span> 중{' '}
                        <strong className="text-emerald-500 font-mono">
                          {Math.round(
                            (activeLedgerData.spent_amount / activeLedgerData.budget_total) * 100
                          )}
                          %
                        </strong>{' '}
                        소진 (19일 잔여)
                      </p>
                      {/* 예산 소진율 게이지 */}
                      <div className={`mt-2.5 w-full h-2 rounded-full overflow-hidden ${
                        resolvedTheme === 'dawn'
                          ? 'bg-[#1b2b54]'
                          : isDark
                          ? 'bg-zinc-800'
                          : 'bg-slate-100'
                      }`}>
                        <div
                          className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.round(
                                (activeLedgerData.spent_amount / activeLedgerData.budget_total) * 100
                              )
                            )}%`,
                          }}
                        />
                      </div>
                    </div>

                    {/* 통계 분리 보장 안내 박스 */}
                    <div className={`p-3 rounded-xl border space-y-2 text-xs ${
                      resolvedTheme === 'dawn'
                        ? 'bg-[#101e42]/60 border-[#1e3a6d]'
                        : isDark
                        ? 'bg-zinc-900/60 border-zinc-800'
                        : 'bg-slate-50 border-slate-100'
                    }`}>
                      <div className="flex justify-between font-medium items-baseline gap-2">
                        <span className="text-slate-500 dark:text-zinc-400 whitespace-nowrap shrink-0">총 자산 잔액</span>
                        <span className="font-mono font-bold text-slate-900 dark:text-zinc-100 whitespace-nowrap">
                          ₩{activeLedgerData.total_asset.toLocaleString()}
                        </span>
                      </div>
                      <div className="flex justify-between font-medium items-baseline gap-2">
                        <span className="text-slate-500 dark:text-zinc-400 whitespace-nowrap shrink-0">순수 당월 수입</span>
                        <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                          +₩{activeLedgerData.income_amount.toLocaleString()}
                        </span>
                      </div>
                      {/* 자산이체 분리 안내 */}
                      <div className={`pt-1.5 border-t space-y-0.5 ${
                        resolvedTheme === 'dawn'
                          ? 'border-[#1e3a6d]'
                          : isDark
                          ? 'border-zinc-800'
                          : 'border-slate-200'
                      }`}>
                        <div className="flex justify-between items-baseline font-medium gap-2">
                          <span className="text-amber-700 dark:text-amber-400 text-[11px] font-bold whitespace-nowrap shrink-0">
                            자산이체(용돈·저축)
                          </span>
                          <span className="font-mono font-black text-xs sm:text-sm text-amber-700 dark:text-amber-400 whitespace-nowrap">
                            ₩{activeLedgerData.asset_transfer_amount.toLocaleString()}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400 leading-tight break-keep">
                          * 계좌 간 단순 이동(TRANSFER)으로 순수 생활비 지출 통계에서 안전하게 분리 제외됨
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className={`mt-4 pt-3 border-t flex items-center justify-between text-xs ${
                    resolvedTheme === 'dawn'
                      ? 'border-[#1e3a6d]'
                      : isDark
                      ? 'border-zinc-800'
                      : 'border-slate-100'
                  }`}>
                    <span className="text-[11px] text-slate-400">
                      1:1 TRANSFER 페어링 연결 보장
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate && onNavigate('SCR-LED-01')}
                      className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer flex items-center gap-1"
                    >
                      <span>장부 관리 상세</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* =================================================================
            MODULE 4: ⚡ 모아당번 일상 위젯 (1-Col Span)
            ================================================================= */}
        {isEnabled('duty_widget') && (
          <div
            style={{ order: getModuleOrder('duty_widget') }}
            className={`p-4 sm:p-5 rounded-2xl border shadow-xs flex flex-col justify-between transition-all hover:border-indigo-400/50 ${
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
                  <span className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-500 shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      모아당번
                      <span className="text-[11px] font-normal text-slate-400">
                        (3과업 진행)
                      </span>
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      직교 3상태머신 기반 당번 과업 및 대신수행 즉시 승인
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 ml-auto self-end sm:self-auto shrink-0">
                  <ElmStt01 type="INDIGO" label="직교 3상태" />
                  {/* 표준 아코디언 토글 버튼 */}
                  <button
                    type="button"
                    onClick={() => setIsDutyExpanded(!isDutyExpanded)}
                    className={`p-1.5 rounded-lg border transition-colors cursor-pointer shrink-0 shadow-2xs ${
                      resolvedTheme === 'dawn'
                        ? 'bg-[#101e42] border-[#1e3a6d] text-slate-300 hover:text-white hover:border-indigo-400'
                        : isDark
                        ? 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:text-white hover:border-zinc-500'
                        : 'bg-slate-50 border-slate-200 text-slate-500 hover:text-slate-800'
                    }`}
                    title={isDutyExpanded ? '모아당번 접기' : '모아당번 펼치기'}
                  >
                    {isDutyExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {isDutyExpanded && (
                <>
                  {/* 과업 목록 */}
                  <div className="mt-3 space-y-2.5">
                    {dutyList.slice(0, 2).map((duty) => (
                      <div
                        key={duty.id}
                        className={`p-2.5 rounded-xl border space-y-1.5 text-xs ${
                          resolvedTheme === 'dawn'
                            ? 'border-[#1e3a6d] bg-[#101e42]/50'
                            : isDark
                            ? 'border-zinc-800 bg-zinc-900/50'
                            : 'border-slate-100 bg-slate-50/50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-900 dark:text-white truncate">
                            {duty.title}
                          </span>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {duty.dueDate}
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-[11px]">
                          <div className="flex items-center gap-1">
                            <span>{duty.assigneeAvatar}</span>
                            <span className="text-slate-600 dark:text-zinc-400">
                              {duty.assigneeName}
                            </span>
                          </div>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              duty.progressStatus === 'ENDED'
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300'
                                : 'bg-amber-100 text-amber-700 dark:bg-amber-950/80 dark:text-amber-300'
                            }`}
                          >
                            {duty.progressStatus === 'ENDED' ? '수행완료' : '진행중'}
                          </span>
                        </div>

                        {duty.substituteRequested && !duty.isApproved && (
                          <div className={`pt-1.5 border-t flex items-center justify-between text-[11px] ${
                            resolvedTheme === 'dawn'
                              ? 'border-[#1e3a6d]'
                              : isDark
                              ? 'border-zinc-800'
                              : 'border-slate-200'
                          }`}>
                            <span className="text-purple-600 dark:text-purple-400 font-bold truncate">
                              대신수행 요청됨
                            </span>
                            <button
                              type="button"
                              onClick={() => handleApproveDutySubstitute(duty.id)}
                              className="px-2 py-0.5 rounded bg-purple-600 hover:bg-purple-700 text-white font-bold text-[10px] cursor-pointer"
                            >
                              승인
                            </button>
                          </div>
                        )}

                        {duty.id === 'duty-01' && duty.progressStatus === 'ASSIGNED' && (
                          <div className={`pt-1.5 border-t flex items-center justify-end ${
                            resolvedTheme === 'dawn'
                              ? 'border-[#1e3a6d]'
                              : isDark
                              ? 'border-zinc-800'
                              : 'border-slate-200'
                          }`}>
                            <button
                              type="button"
                              onClick={() => handleCompleteMyDuty(duty.id)}
                              className="px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[10px] cursor-pointer"
                            >
                              오늘 완료 인증 ✓
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className={`mt-3 pt-2.5 border-t flex items-center justify-between ${
                    resolvedTheme === 'dawn'
                      ? 'border-[#1e3a6d]'
                      : isDark
                      ? 'border-zinc-800'
                      : 'border-slate-100'
                  }`}>
                    <button
                      type="button"
                      onClick={() => onNavigate && onNavigate('SCR-DUT-01')}
                      className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <span>당번 관리 상세</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <ElmCnt01 count="3과업 진행" />
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* =================================================================
            MODULE 5: 🎯 모아목표 일상 위젯 (1-Col Span)
            ================================================================= */}
        {isEnabled('goal_widget') && (
          <div
            style={{ order: getModuleOrder('goal_widget') }}
            className={`p-4 sm:p-5 rounded-2xl border shadow-xs flex flex-col justify-between transition-all hover:border-indigo-400/50 ${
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
                  <span className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-500 shrink-0">
                    <Target className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      모아목표
                      <span className="text-[11px] font-normal text-slate-400">
                        (동행 3명)
                      </span>
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      동행원/관람원 챌린지 및 오늘 걸음수/저축 1초 체크인
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 ml-auto self-end sm:self-auto shrink-0">
                  <ElmStt01 type="INDIGO" label="2개 진행" />
                  {/* 표준 아코디언 토글 버튼 */}
                  <button
                    type="button"
                    onClick={() => setIsGoalExpanded(!isGoalExpanded)}
                    className={`p-1.5 rounded-lg border transition-colors cursor-pointer shrink-0 shadow-2xs ${
                      resolvedTheme === 'dawn'
                        ? 'bg-[#101e42] border-[#1e3a6d] text-slate-300 hover:text-white hover:border-indigo-400'
                        : isDark
                        ? 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:text-white hover:border-zinc-500'
                        : 'bg-slate-50 border-slate-200 text-slate-500 hover:text-slate-800'
                    }`}
                    title={isGoalExpanded ? '모아목표 접기' : '모아목표 펼치기'}
                  >
                    {isGoalExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {isGoalExpanded && (
                <>
                  <div className="mt-3 space-y-3">
                    {/* 목표 1: 1만보 걷기 */}
                    <div className={`p-2.5 rounded-xl border text-xs ${
                      resolvedTheme === 'dawn'
                        ? 'border-[#1e3a6d] bg-[#101e42]/50'
                        : isDark
                        ? 'border-zinc-800 bg-zinc-900/50'
                        : 'border-slate-100 bg-slate-50/50'
                    }`}>
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 dark:text-white truncate">
                          가족 1만보 걷기 챌린지
                        </span>
                        <span className="font-mono text-[11px] text-indigo-600 dark:text-indigo-400 font-bold shrink-0">
                          {Math.round((familyGoalSteps / 10000) * 100)}%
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
                          className="h-full bg-indigo-600 rounded-full transition-all duration-300"
                          style={{ width: `${Math.min(100, (familyGoalSteps / 10000) * 100)}%` }}
                        />
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[11px]">
                        <div className="flex items-center -space-x-1">
                          <span className="w-4 h-4 rounded-full bg-indigo-500 text-white text-[9px] flex items-center justify-center font-bold">
                            구
                          </span>
                          <span className="w-4 h-4 rounded-full bg-emerald-500 text-white text-[9px] flex items-center justify-center font-bold">
                            김
                          </span>
                          <span className="w-4 h-4 rounded-full bg-amber-500 text-white text-[9px] flex items-center justify-center font-bold">
                            민
                          </span>
                        </div>
                        {familyGoalSteps < 10000 ? (
                          <button
                            type="button"
                            onClick={handleCheckinSteps}
                            className="px-2 py-0.5 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[10px] cursor-pointer"
                          >
                            오늘 체크인 👣
                          </button>
                        ) : (
                          <span className="text-emerald-500 font-bold text-[10px]">
                            ✓ 전원 달성
                          </span>
                        )}
                      </div>
                    </div>

                    {/* 목표 2: 비상금 모으기 */}
                    <div className={`p-2.5 rounded-xl border text-xs ${
                      resolvedTheme === 'dawn'
                        ? 'border-[#1e3a6d] bg-[#101e42]/50'
                        : isDark
                        ? 'border-zinc-800 bg-zinc-900/50'
                        : 'border-slate-100 bg-slate-50/50'
                    }`}>
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 dark:text-white truncate">
                          비상금 500만원 모으기
                        </span>
                        <span className="font-mono text-[11px] text-purple-600 dark:text-purple-400 font-bold shrink-0">
                          {Math.round((savingsAmount / 5000000) * 100)}%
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
                          className="h-full bg-purple-600 rounded-full transition-all duration-300"
                          style={{ width: `${Math.min(100, (savingsAmount / 5000000) * 100)}%` }}
                        />
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[11px]">
                        <span className="text-[10px] text-slate-400">
                          누적 ₩{savingsAmount.toLocaleString()}
                        </span>
                        <button
                          type="button"
                          onClick={handleAddSavings}
                          className="px-2 py-0.5 rounded-md bg-purple-600 hover:bg-purple-700 text-white font-bold text-[10px] cursor-pointer"
                        >
                          저축 +10만 💰
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className={`mt-3 pt-2.5 border-t flex items-center justify-between ${
                    resolvedTheme === 'dawn'
                      ? 'border-[#1e3a6d]'
                      : isDark
                      ? 'border-zinc-800'
                      : 'border-slate-100'
                  }`}>
                    <button
                      type="button"
                      onClick={() => onNavigate && onNavigate('SCR-GOL-01')}
                      className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <span>목표 관리 상세</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <ElmCnt01 count="2개 진행" />
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* =================================================================
            MODULE 5-1 ~ 5-4: 신규 서비스 4종 벤토 카드 (모아데이/모아루틴/모아머니 대차대조표/마이페이지)
            ================================================================= */}
        {isEnabled('day_widget') && (
          <DayBentoCard
            resolvedTheme={resolvedTheme}
            orderStyle={{ order: getModuleOrder('day_widget') }}
            onNavigate={onNavigate}
          />
        )}

        {isEnabled('routine_widget') && (
          <RoutineBentoCard
            resolvedTheme={resolvedTheme}
            orderStyle={{ order: getModuleOrder('routine_widget') }}
            onNavigate={onNavigate}
            onNotify={showToast}
          />
        )}

        {isEnabled('car_widget') && (
          <CarBentoCard
            resolvedTheme={resolvedTheme}
            orderStyle={{ order: getModuleOrder('car_widget') }}
            onNavigate={onNavigate}
          />
        )}

        {isEnabled('money_balance_widget') && (
          <MoneyBalanceBentoCard
            resolvedTheme={resolvedTheme}
            orderStyle={{ order: getModuleOrder('money_balance_widget') }}
            pendingCount={pendingInbounds.length}
            pendingAmount={totalPendingInboundAmount}
            onNavigate={onNavigate}
          />
        )}

        {isEnabled('mypage_widget') && (
          <MyPageBentoCard
            resolvedTheme={resolvedTheme}
            orderStyle={{ order: getModuleOrder('mypage_widget') }}
            ledgerCount={extendedLedgers.length}
            onNavigate={onNavigate}
            onNotify={(msg) => setFloatingToast(msg)}
          />
        )}

    </>
  );
};
