import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  ElmTyp01,
  ElmInp01,
  ElmInp04,
  ElmSel01,
  ElmFlt01,
  ElmCnt01,
  ElmBsh01,
  ElmChk01,
  ElmTip01,
  ElmSld03,
  ElmHlp01,
} from '../../../shared/ui';
import {
  Wallet,
  Users,
  Plus,
  Copy,
  TrendingDown,
  TrendingUp,
  ArrowRightLeft,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Book,
  BookOpen,
  CheckCircle2,
  Check,
  AlertTriangle,
  Tag,
  Receipt,
  UserPlus,
  UserX,
  Sparkles,
  HelpCircle,
  X,
  ShieldCheck,
  Bookmark,
  GripVertical,
  GripHorizontal,
  SlidersHorizontal,
  FolderPlus,
  ArrowUp,
  ArrowDown,
  Lock,
  Unlock,
  FileText,
  Coins,
  PiggyBank,
  Clock,
  CreditCard,
  Layers,
  FileSearch,
  Database,
  HardDrive,
  Zap,
  RefreshCw,
  Archive,
  FolderArchive,
  FileCheck,
  Eye,
  DownloadCloud,
  Building2,
  Calendar,
  Upload,
  AlertCircle,
  Filter,
  CheckSquare,
  Paperclip,
  PieChart,
  Bell,
  ExternalLink,
  FileSpreadsheet,
  Play,
  Pause,
  Maximize2,
  Minimize2,
  FolderOpen,
  FileBarChart,
  Palette,
  Camera,
  LayoutGrid,
  List,
  Trash2,
} from 'lucide-react';

import {
  LedgerProofReconcileModal,
  LedgerReportDetailModal,
  LedgerDomainPrinciplesModal,
  LedgerMemberManageModal,
  LedgerNewTransactionModal,
  LedgerFixedIncomeModal,
  LedgerStatementEditModal,
  LedgerBankImportModal,
  LedgerNewLedgerModal,
  LedgerEditCoverModal,
} from "../../../widgets/ledger/modals";

import {
  SAMPLE_RECEIPTS,
  type LedgerType,
  type LedgerPeriodType,
  type LedgerSubType,
  type LedgerClosingStatus,
  type LedgerRole,
  type MainAxisTab,
  type WriteSubTab,
  type DeckTab,
  type ExpenseSubTab,
  type IncomeSubTab,
  type AnalysisSubTab,
  type AnalysisReportSnapshot,
  type DynamicBannerItem,
  type ExpenseProofItem,
  type LedgerMember,
  type LedgerBook,
  type LedgerTransaction,
  type CardStatementSummary,
  type CardStatementIntakeReview,
  type FixedIncomeRule,
  type BankStatementImportItem,
  type DailyAggregationItem,
} from '../../../widgets/ledger/types';




import {
  COVER_COLOR_PRESETS,
  CartoonStackedBookObject,
  adjustBrightness,
  getThicknessScale,
  type CartoonBookObjectProps,
} from '../../../widgets/ledger/CartoonBookObject';



import { OCTOBER_CARD_STATEMENTS } from './ledgerSampleConstants';
import type { LedgerDetailState } from './useLedgerDetail';

interface LedgerAnalysisTabSectionProps {
  state: LedgerDetailState;
}

export const LedgerAnalysisTabSection: React.FC<LedgerAnalysisTabSectionProps> = ({ state }) => {
  const {
    analysisReports,
    analysisSubTab,
    dailyAggregations,
    expandedCardCode,
    handleRecollectAndCreateReport,
    isDirtyAggregation,
    isRecollecting,
    mainAxisTab,
    recalculating,
    reportViewMode,
    setExpandedCardCode,
    setIsDirtyAggregation,
    setNoticeMessage,
    setRecalculating,
    setReportViewMode,
    setSelectedReportDetail
  } = state;

  return (
    <>
        {mainAxisTab === 'ANALYSIS' && (
          <div className="space-y-6 animate-in fade-in-50">
            {/* 3.2.1 현황 분석 (수입/지출 기준 일간집계 & 6대 카드사 골든소스 SSOT 대사) */}
            {analysisSubTab === 'STATUS' && (
              <div className="space-y-6">
            {/* 2.4.2 스마트 재집계 엔진 알림 (Dirty Checksum) */}
            {isDirtyAggregation && (
              <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-bold text-xs shrink-0">
                    ⚠️
                  </div>
                  <div>
                    <h5 className="font-extrabold text-xs sm:text-sm text-amber-900 dark:text-amber-100">
                      수입·지출 데이터 변동 감지 (재집계 필요 상태)
                    </h5>
                    <p className="text-[11px] text-amber-800 dark:text-amber-300">
                      최근 거래 등록 및 통장 수집으로 집계 체크섬이 변경되었습니다. 실시간 연산 과부하를 막기 위해 온디맨드로 최신 통계를 재집계합니다.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setRecalculating(true);
                    setTimeout(() => {
                      setRecalculating(false);
                      setIsDirtyAggregation(false);
                      setNoticeMessage('✓ 2026년 10월 장부 최신 통계로 재집계가 완료되었습니다.');
                    }, 600);
                  }}
                  disabled={recalculating}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${recalculating ? 'animate-spin' : ''}`} />
                  <span>{recalculating ? '집계 처리 중...' : '지금 최신 데이터로 재집계 실행'}</span>
                </button>
              </div>
            )}

            {/* [시나리오 2.4.3] 장부 대상 총 분석자료: 일간 집계 (Daily Aggregation 피드) */}
            <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-4 shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-zinc-800 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-purple-600 text-white font-bold text-[10px]">
                      시나리오 2.4.3
                    </span>
                    <h4 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                      10월 일간 집계 타임라인 (Daily Aggregation Feed)
                    </h4>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    건별 연산 부담을 줄이고 캐시 무결성을 유지하기 위해 일자별 수입/지출 총합과 주요 특이사항을 일간 집계 배치로 제공합니다.
                  </p>
                </div>

                <span className="text-xs font-mono font-bold text-slate-400">
                  집계 범위: 2026.10.01 ~ 2026.10.13 ({dailyAggregations.length}일간)
                </span>
              </div>

              {/* 일간 집계 타임라인 테이블 */}
              <div className="border border-slate-200 dark:border-zinc-800 rounded-2xl overflow-hidden divide-y divide-slate-100 dark:divide-zinc-800">
                <div className="p-3 bg-slate-50 dark:bg-zinc-800 text-[11px] font-bold text-slate-500 grid grid-cols-12 gap-2">
                  <div className="col-span-2">날짜 (요일)</div>
                  <div className="col-span-2 text-right">수입 합계 (+)</div>
                  <div className="col-span-2 text-right">지출 합계 (-)</div>
                  <div className="col-span-2 text-right">순수지 (Net)</div>
                  <div className="col-span-1 text-center">건수</div>
                  <div className="col-span-3">주요 발생 특이사항</div>
                </div>

                {dailyAggregations.map((day) => {
                  const net = day.totalIncome - day.totalExpense;
                  return (
                    <div
                      key={day.date}
                      className="p-3 grid grid-cols-12 gap-2 items-center hover:bg-slate-50/50 dark:hover:bg-zinc-800/40 text-xs transition-colors"
                    >
                      <div className="col-span-2 font-mono font-bold text-slate-800 dark:text-zinc-200 flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-purple-500" />
                        <span>{day.date} ({day.dayOfWeek})</span>
                      </div>

                      <div className="col-span-2 text-right font-mono font-bold text-emerald-600">
                        {day.totalIncome > 0 ? `+₩${day.totalIncome.toLocaleString()}` : '-'}
                      </div>

                      <div className="col-span-2 text-right font-mono font-bold text-rose-600">
                        {day.totalExpense > 0 ? `-₩${day.totalExpense.toLocaleString()}` : '-'}
                      </div>

                      <div className={`col-span-2 text-right font-mono font-bold ${
                        net > 0 ? 'text-emerald-600' : net < 0 ? 'text-rose-600' : 'text-slate-400'
                      }`}>
                        {net !== 0 ? `₩${net.toLocaleString()}` : '0원'}
                      </div>

                      <div className="col-span-1 text-center font-mono text-slate-500">
                        {day.txCount}건
                      </div>

                      <div className="col-span-3 flex flex-wrap items-center gap-1 min-w-0">
                        {day.notableItems.length === 0 ? (
                          <span className="text-slate-300 dark:text-zinc-600 text-[10.5px]">무지출 데이</span>
                        ) : (
                          day.notableItems.map((note, i) => (
                            <span
                              key={i}
                              className="px-1.5 py-0.2 rounded text-[10px] font-medium bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 truncate max-w-[140px]"
                            >
                              {note}
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 10월 6대 카드사 명세서 분석 Bento 그리드 (신뢰도 100% 골든 소스 SSOT 대사) */}
            <div className="space-y-5">
            {/* Bento 상단 총괄 헤더 카드 */}
            <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-zinc-950 text-white shadow-xl border border-indigo-500/20 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 font-bold text-[10px] border border-indigo-400/30">
                      신뢰도 100% 골든 소스 (SSOT)
                    </span>
                    <span className="text-xs text-slate-300 font-medium">
                      2026년 10월 6대 카드사 실제 청구 전수 집계
                    </span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-black tracking-tight">
                    10월 총 카드 청구액{' '}
                    <span className="text-amber-400 font-mono">₩6,029,542</span>
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  <div className="px-3.5 py-2 rounded-2xl bg-white/10 backdrop-blur-xs border border-white/10 text-right">
                    <span className="text-[10px] text-slate-300 block">청구할인/캐시백 혜택</span>
                    <span className="text-xs sm:text-sm font-extrabold text-emerald-400 font-mono">
                      -₩70,824 절감
                    </span>
                  </div>
                </div>
              </div>

              {/* 지출 구조 분해 칩 바 */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1 text-xs">
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                  <span className="text-[10px] text-slate-400 block">일시불 (당월소비)</span>
                  <div className="font-mono font-bold text-slate-200">
                    ₩3,994,068 <span className="text-[10px] text-indigo-300 font-normal">(66.2%)</span>
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                  <span className="text-[10px] text-slate-400 block">할부 청구액</span>
                  <div className="font-mono font-bold text-amber-300">
                    ₩1,266,672 <span className="text-[10px] text-amber-400/80 font-normal">(21.0%)</span>
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                  <span className="text-[10px] text-slate-400 block">리볼빙 (약정 100%)</span>
                  <div className="font-mono font-bold text-sky-300">
                    ₩690,942 <span className="text-[10px] text-sky-400/80 font-normal">(11.5%)</span>
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                  <span className="text-[10px] text-slate-400 block">금융수수료/연회비</span>
                  <div className="font-mono font-bold text-rose-300">
                    ₩11,040 <span className="text-[10px] text-rose-400/80 font-normal">(0.2%)</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Bento 그리드 핵심 분석 영역 */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Bento 1: 11월 도래 완납 세이빙 경보 (Saving Sentinel) */}
              <div className="md:col-span-2 p-5 rounded-3xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 space-y-3.5 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                      🎉
                    </div>
                    <div>
                      <h4 className="font-extrabold text-sm text-emerald-950 dark:text-emerald-100">
                        11월 도래 할부 완납 세이빙 경보 (Saving Sentinel)
                      </h4>
                      <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
                        10월 최종회차 납부로 11월부터 청구가 완전히 사라지는 고정비
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-200 dark:bg-emerald-900 text-emerald-900 dark:text-emerald-200 text-xs font-black font-mono">
                    -₩604,083원 절감!
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-emerald-100 dark:border-emerald-900/50 space-y-1.5 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-slate-900 dark:text-white">
                        우리카드: 건강보험_엘카드
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                        3/3회차 최종 완납
                      </span>
                    </div>
                    <div className="text-base font-black font-mono text-emerald-600 dark:text-emerald-400">
                      ₩204,083 <span className="text-[11px] text-slate-400 font-normal">/월 소멸</span>
                    </div>
                    <p className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                      공과금 분할납부 3회차 만기로 11월부터 계좌 출금액 20.4만 원 영구 감소.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-emerald-100 dark:border-emerald-900/50 space-y-1.5 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-slate-900 dark:text-white">
                        현대카드: 밝은미소이치과의원
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                        3/3회차 최종 완납
                      </span>
                    </div>
                    <div className="text-base font-black font-mono text-emerald-600 dark:text-emerald-400">
                      ₩400,000 <span className="text-[11px] text-slate-400 font-normal">/월 소멸</span>
                    </div>
                    <p className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                      총 120만 원 치과 진료비 분납 완료! 11월 현대카드 청구 부담 71% 급감.
                    </p>
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-emerald-100/60 dark:bg-emerald-950/50 text-[11px] text-emerald-900 dark:text-emerald-200 flex items-center justify-between">
                  <span>
                    💡 <strong>차월 추가 완납 예정</strong>: 삼성카드 딴지그룹(34.5만 원 3/3회차) + 농협 네이버페이(6.8만 원 6/6회차)
                  </span>
                  <span className="font-mono font-bold text-xs">총 41.3만 원 추가 완납 대기</span>
                </div>
              </div>

              {/* Bento 2: 리볼빙 및 고위험 수수료 방어 (Risk Sentinel) */}
              <div className="p-5 rounded-3xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 space-y-3.5 shadow-xs">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                    ⚠️
                  </div>
                  <div>
                    <h4 className="font-extrabold text-sm text-amber-950 dark:text-amber-100">
                      리볼빙 & 수수료 누수 방어
                    </h4>
                    <p className="text-[11px] text-amber-800 dark:text-amber-300">
                      이자 누수 위험 선제적 차단 상태
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5 text-xs">
                  <div className="p-3 rounded-2xl bg-white dark:bg-zinc-900 border border-amber-100 dark:border-amber-900/40 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800 dark:text-zinc-200">KB국민 리볼빙 약정</span>
                      <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                        약정비율 100%
                      </span>
                    </div>
                    <div className="text-sm font-mono font-extrabold text-amber-600 dark:text-amber-400">
                      ₩690,942 <span className="text-[10px] text-slate-400 font-normal">(당월 전액청구)</span>
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-zinc-400 leading-tight">
                      * 리볼빙 수수료율 <strong>연 14.1%</strong> 활성 상태이나, 약정비율 100% 설정으로 이월이자 <strong>0원 완벽 방어</strong> 중.
                    </p>
                  </div>

                  <div className="p-3 rounded-2xl bg-white dark:bg-zinc-900 border border-amber-100 dark:border-amber-900/40 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800 dark:text-zinc-200">금융 수수료 실청구액</span>
                      <span className="font-mono font-bold text-rose-600">₩11,040</span>
                    </div>
                    <ul className="text-[10.5px] text-slate-500 dark:text-zinc-400 space-y-0.5 list-disc list-inside">
                      <li>현대카드 네이버 본인 연회비: 10,000원</li>
                      <li>NH농협 SKT 단말기 할부수수료: 1,040원 (연 5.9%)</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>

            {/* Bento 3: 고정비 & 정기결제 구조 (Fixed Expense Radar) */}
            <div className="p-5 rounded-3xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60 space-y-3.5 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                    📡
                  </div>
                  <div>
                    <h4 className="font-extrabold text-sm text-indigo-950 dark:text-indigo-100">
                      10월 고정비 & 정기결제 레이더 (Fixed Expense Radar)
                    </h4>
                    <p className="text-[11px] text-indigo-800 dark:text-indigo-300">
                      자동이체 및 정기결제로 빠져나간 필수 고정비 전수 분석
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-indigo-700 dark:text-indigo-300 block">고정비 합계 (총 지출의 32.1%)</span>
                  <span className="text-base sm:text-lg font-black font-mono text-indigo-950 dark:text-white">
                    ₩1,933,767원
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                <div className="p-3 rounded-2xl bg-white dark:bg-zinc-900 border border-indigo-100 dark:border-indigo-900/40 text-center space-y-0.5">
                  <span className="text-[10px] text-slate-400">보습학원 (교육비)</span>
                  <div className="font-mono font-bold text-slate-800 dark:text-zinc-100">₩1,060,000</div>
                  <span className="text-[9.5px] text-indigo-600">우리카드 (2건)</span>
                </div>
                <div className="p-3 rounded-2xl bg-white dark:bg-zinc-900 border border-indigo-100 dark:border-indigo-900/40 text-center space-y-0.5">
                  <span className="text-[10px] text-slate-400">KB아파트관리비</span>
                  <div className="font-mono font-bold text-slate-800 dark:text-zinc-100">₩355,140</div>
                  <span className="text-[9.5px] text-indigo-600">KB국민 (자동납부)</span>
                </div>
                <div className="p-3 rounded-2xl bg-white dark:bg-zinc-900 border border-indigo-100 dark:border-indigo-900/40 text-center space-y-0.5">
                  <span className="text-[10px] text-slate-400">4대 사회보험</span>
                  <div className="font-mono font-bold text-slate-800 dark:text-zinc-100">₩302,671</div>
                  <span className="text-[9.5px] text-indigo-600">우리카드 (2건)</span>
                </div>
                <div className="p-3 rounded-2xl bg-white dark:bg-zinc-900 border border-indigo-100 dark:border-indigo-900/40 text-center space-y-0.5">
                  <span className="text-[10px] text-slate-400">정기 보험료 (보장)</span>
                  <div className="font-mono font-bold text-slate-800 dark:text-zinc-100">₩300,825</div>
                  <span className="text-[9.5px] text-indigo-600">우리카드 (다둥이)</span>
                </div>
                <div className="p-3 rounded-2xl bg-white dark:bg-zinc-900 border border-indigo-100 dark:border-indigo-900/40 text-center space-y-0.5 col-span-2 sm:col-span-1">
                  <span className="text-[10px] text-slate-400">통신/도시가스/K패스</span>
                  <div className="font-mono font-bold text-slate-800 dark:text-zinc-100">₩218,200</div>
                  <span className="text-[9.5px] text-indigo-600">농협·국민·BC바로</span>
                </div>
              </div>
            </div>

            {/* Bento 4: 6대 카드사별 세부 명세서 아코디언 피드 (Card Statements Feed) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                    6대 카드사별 확정 명세서 세부 내역 및 결제 계좌
                  </h4>
                </div>
                <span className="text-[11px] text-slate-400">카드명을 클릭하여 상세 승인 내역 확인</span>
              </div>

              {/* 카드사 탭 선택 버튼 */}
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                {OCTOBER_CARD_STATEMENTS.map((card) => {
                  const isSelected = expandedCardCode === card.cardCode;
                  return (
                    <button
                      key={card.cardCode}
                      type="button"
                      onClick={() => setExpandedCardCode(isSelected ? null : card.cardCode)}
                      className={`p-3 rounded-2xl text-left transition-all border cursor-pointer ${
                        isSelected
                          ? 'bg-slate-900 text-white border-slate-900 shadow-md scale-102 dark:bg-zinc-800 dark:border-indigo-500'
                          : 'bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-800 hover:border-indigo-300'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-black truncate">{card.cardName}</span>
                        {card.fees > 0 && (
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500" title="수수료 발생" />
                        )}
                      </div>
                      <div className="font-mono font-extrabold text-xs">
                        ₩{(card.totalBilled / 10000).toFixed(0)}만 원
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* 선택된 카드사 세부 명세서 상세 패널 */}
              {OCTOBER_CARD_STATEMENTS.filter((c) => c.cardCode === expandedCardCode).map((card) => (
                <div
                  key={card.cardCode}
                  className="p-5 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-sm space-y-4 animate-in fade-in-50"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-zinc-800 pb-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-base text-slate-900 dark:text-white break-keep">
                          {card.cardName} {card.cardAlias}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold whitespace-nowrap">
                          결제일: {card.paymentDate}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono break-keep">
                        <span className="text-slate-500 font-sans font-medium text-[11px] shrink-0">출금계좌:</span>
                        <span className="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-[#141720] text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-[#1e2029] whitespace-nowrap">
                          {card.account}
                        </span>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-[11px] text-slate-400 block">당월 최종 청구금액</span>
                      <span className="text-xl font-black font-mono text-indigo-600 dark:text-indigo-400">
                        ₩{card.totalBilled.toLocaleString()}원
                      </span>
                    </div>
                  </div>

                  {/* 세부 구성 */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/60">
                      <span className="text-[10.5px] text-slate-400 block">일시불</span>
                      <span className="font-mono font-bold text-slate-800 dark:text-zinc-200">
                        ₩{card.lumpSum.toLocaleString()}원
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/60">
                      <span className="text-[10.5px] text-slate-400 block">할부</span>
                      <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                        ₩{card.installment.toLocaleString()}원
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/60">
                      <span className="text-[10.5px] text-slate-400 block">리볼빙 / 수수료</span>
                      <span className="font-mono font-bold text-slate-800 dark:text-zinc-200">
                        {card.revolving ? `₩${card.revolving.toLocaleString()} (리볼빙)` : `₩${card.fees.toLocaleString()} (수수료)`}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40">
                      <span className="text-[10.5px] text-emerald-600 dark:text-emerald-400 block">청구할인 혜택</span>
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                        -₩{card.benefitDiscount.toLocaleString()}원
                      </span>
                    </div>
                  </div>

                  {card.installmentAlert && (
                    <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
                      <Zap className="w-4 h-4 text-amber-600 shrink-0" />
                      <span className="font-medium">{card.installmentAlert}</span>
                    </div>
                  )}

                  {/* 주요 승인 항목 리스트 */}
                  <div className="space-y-2">
                    <span className="text-xs font-bold text-slate-700 dark:text-zinc-300 block">
                      주요 승인 내역 및 대사 연결 타겟
                    </span>
                    <div className="divide-y divide-slate-100 dark:divide-zinc-800 border border-slate-100 dark:border-zinc-800 rounded-2xl overflow-hidden text-xs">
                      {card.notableItems.map((item, idx) => (
                        <div
                          key={idx}
                          className="p-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-zinc-800/40"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-5 h-5 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 flex items-center justify-center text-[10px] font-mono shrink-0">
                              {idx + 1}
                            </span>
                            <span className="text-slate-800 dark:text-zinc-200 font-medium truncate">
                              {item}
                            </span>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold shrink-0 border border-emerald-200 dark:border-emerald-800">
                            대사 연계 완료
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Bento 5: 영수증-명세서 다중 증빙 대사 엔진 & 무비용 스토리지 상태 카드 */}
            <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 text-white space-y-4 border border-slate-800">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <Database className="w-5 h-5 text-indigo-400" />
                  <div>
                    <h4 className="font-extrabold text-sm sm:text-base">
                      영수증-명세서 대사 수렴 엔진 & 무비용 스토리지 (Zero-Cost Storage Tiering)
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      카드명세서 단일진실원천(SSOT) 확정 및 30일 경과 증빙 tarball 온디맨드 압축 해제
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-full bg-emerald-900/60 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold">
                    ✓ 홈서버 2GB RAM OOM 방어 가동중
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3.5 rounded-2xl bg-slate-800/60 border border-slate-700 space-y-1.5">
                  <div className="font-bold text-indigo-300 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    <span>전역 원자 지출 불변 원장 (SSOT)</span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    실제 결제 사건은 시스템 전체에 1건만 불변 기록됩니다. 장부에서 삭제되더라도 즉시 영구 파기되지 않고 <code className="text-amber-400 font-mono">UNALLOCATED</code> 상태로 보존됩니다.
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-800/60 border border-slate-700 space-y-1.5">
                  <div className="font-bold text-amber-300 flex items-center gap-1.5">
                    <Clock className="w-4 h-4" />
                    <span>미아 데이터(Orphan) 수명주기</span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    어떤 장부에도 귀속되지 않은 미아 데이터는 <strong>90일 TTL 유예 기간</strong> 동안 안전하게 보존된 후 가비지 컬렉션(GC) 스케줄러를 통해 자동 정리됩니다.
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-800/60 border border-slate-700 space-y-1.5">
                  <div className="font-bold text-sky-300 flex items-center gap-1.5">
                    <HardDrive className="w-4 h-4" />
                    <span>운영비 0원 온디맨드 스토리지</span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    30일 초과 과거 증빙은 <code className="text-sky-300 font-mono">proofs_2026_09.tar.gz</code> 압축 패킹되어 용량을 92% 절감하고, 사용자 조회 시에만 임시 메모리에 일시 해제 후 즉시 파기합니다.
                  </p>
                </div>
              </div>
            </div>
          </div>
            </div>
          )}

          {/* 3.2.2 보고서 : 분석처리결과 이력정보를 관리하는 기능 (재수집, 이력관리) */}
          {analysisSubTab === 'REPORT' && (
            <div className="space-y-6 animate-in fade-in-50">
              {/* 3.2.2 보고서 안내 배너 & 재수집/내보내기 액션 헤더 */}
              <div className="p-4 sm:p-5 rounded-2xl bg-purple-50/70 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800/60 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-purple-600 text-white font-bold text-[10px]">
                        분석 보고서
                      </span>
                      <h4 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                        가계부 분석 결과 이력관리 및 온디맨드 재수집 엔진
                      </h4>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-zinc-400">
                      수입·지출 원장 및 6대 카드사 명세서 대사 결과를 스냅샷으로 영구 보존하며, 원장 데이터 변동 시 온디맨드로 최신 데이터를 재수집하여 신규 버전을 발행합니다.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleRecollectAndCreateReport}
                      disabled={isRecollecting}
                      className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 active:scale-95 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50 whitespace-nowrap"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isRecollecting ? 'animate-spin' : ''}`} />
                      <span>{isRecollecting ? '데이터 재수집 중...' : '🔄 최신 데이터 재수집 실행'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setNoticeMessage('✓ 전체 분석 보고서 이력이 CSV/Excel 파일로 다운로드되었습니다.');
                      }}
                      className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs"
                    >
                      <DownloadCloud className="w-3.5 h-3.5 text-purple-600" />
                      <span>보고서 내보내기</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* 최신 활성 스냅샷 요약 카드 (Summary Bento) */}
              <div className="p-5 rounded-3xl bg-linear-to-br from-slate-900 via-indigo-950 to-zinc-950 text-white shadow-xl border border-purple-500/30 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 font-mono text-[10px] font-black border border-purple-400/30">
                        LATEST ACTIVE SNAPSHOT
                      </span>
                      <span className="text-xs text-slate-300 font-medium">
                        {analysisReports[0]?.title}
                      </span>
                    </div>
                    <h3 className="text-lg sm:text-xl font-black mt-1">
                      버전 {analysisReports[0]?.version} · 집계기간 {analysisReports[0]?.period}
                    </h3>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-extrabold border border-emerald-400/30 flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>무결성 감사 인증완료</span>
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                    <span className="text-[10px] text-slate-400 block font-medium">당시 총 수입</span>
                    <div className="font-mono text-base font-extrabold text-emerald-400">
                      +₩{analysisReports[0]?.totalIncome.toLocaleString()}원
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                    <span className="text-[10px] text-slate-400 block font-medium">당시 순수 지출</span>
                    <div className="font-mono text-base font-extrabold text-rose-400">
                      -₩{analysisReports[0]?.totalExpense.toLocaleString()}원
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                    <span className="text-[10px] text-slate-400 block font-medium">순수지 (Net Savings)</span>
                    <div className="font-mono text-base font-extrabold text-purple-300">
                      +₩{analysisReports[0]?.netSavings.toLocaleString()}원
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                    <span className="text-[10px] text-slate-400 block font-medium">6대 카드사 청구합계</span>
                    <div className="font-mono text-base font-extrabold text-amber-300">
                      ₩{analysisReports[0]?.cardBilledTotal.toLocaleString()}원
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5 pt-1">
                  <span className="text-[10.5px] font-bold text-slate-400 block">핵심 분석 요약</span>
                  <ul className="text-xs text-slate-300 space-y-1 list-disc list-inside">
                    {analysisReports[0]?.summaryNotes.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* 보고서 스냅샷 이력 관리 목록 (History Management Table & Cards) */}
              <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-zinc-800 pb-3">
                  <div>
                    <h4 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-2">
                      <FileText className="w-4 h-4 text-purple-600" />
                      <span>분석 보고서 스냅샷 이력 ({analysisReports.length}회차)</span>
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      재수집 시점마다 과거 보고서가 영구 보존되어 결산 변경 추이를 상시 대조할 수 있습니다.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                    <span className="text-xs font-mono font-bold text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/60 px-2.5 py-1 rounded-lg border border-purple-200 dark:border-purple-800">
                      총 {analysisReports.length}개 버전
                    </span>

                    {/* 카드보기 / 목록보기 아이콘 토글 컨트롤러 (모바일에서는 카드보기만 단독 표시) */}
                    <div className="hidden sm:flex items-center p-0.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800/80">
                      <button
                        type="button"
                        onClick={() => setReportViewMode('CARD')}
                        className={`p-1.5 rounded-md transition-all cursor-pointer ${
                          reportViewMode === 'CARD'
                            ? 'bg-white dark:bg-zinc-900 text-purple-600 dark:text-purple-400 shadow-2xs font-bold'
                            : 'text-slate-400 hover:text-slate-600 dark:hover:text-zinc-300'
                        }`}
                        title="카드형 그리드 보기"
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setReportViewMode('LIST')}
                        className={`p-1.5 rounded-md transition-all cursor-pointer ${
                          reportViewMode === 'LIST'
                            ? 'bg-white dark:bg-zinc-900 text-purple-600 dark:text-purple-400 shadow-2xs font-bold'
                            : 'text-slate-400 hover:text-slate-600 dark:hover:text-zinc-300'
                        }`}
                        title="테이블 목록형 보기"
                      >
                        <List className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* 모바일 화면용 카드 전용 뱃지 */}
                    <div className="sm:hidden px-2 py-0.5 rounded-md bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 text-[10px] font-bold flex items-center gap-1">
                      <LayoutGrid className="w-3 h-3" />
                      <span>카드보기</span>
                    </div>
                  </div>
                </div>

                {/* 1. 모바일이거나 reportViewMode === 'CARD'일 때: 카드형 그리드 뷰어 */}
                <div className={`${reportViewMode === 'CARD' ? 'block' : 'block sm:hidden'}`}>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {analysisReports.map((rep, idx) => (
                      <div
                        key={rep.id}
                        className="p-4 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-900/40 hover:border-purple-300 dark:hover:border-purple-800/80 transition-all flex flex-col justify-between space-y-3"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-extrabold px-1.5 py-0.2 rounded bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300 text-[10px]">
                                {rep.version}
                              </span>
                              {idx === 0 && (
                                <span className="px-1.5 py-0.2 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[9px] font-bold">
                                  최신
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {rep.createdAt}
                            </span>
                          </div>

                          <h5 className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm line-clamp-1">
                            {rep.title}
                          </h5>
                          <span className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 block">
                            집계기간: {rep.period}
                          </span>
                        </div>

                        <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-slate-100 dark:border-zinc-800 space-y-1 text-xs">
                          <div className="flex justify-between items-baseline">
                            <span className="text-[11px] text-slate-400 font-medium">총 수입</span>
                            <span className="font-mono font-bold text-emerald-600">
                              +₩{rep.totalIncome.toLocaleString()}
                            </span>
                          </div>
                          <div className="flex justify-between items-baseline">
                            <span className="text-[11px] text-slate-400 font-medium">순수 지출</span>
                            <span className="font-mono font-bold text-rose-600">
                              -₩{rep.totalExpense.toLocaleString()}
                            </span>
                          </div>
                          <div className="flex justify-between items-baseline pt-1 border-t border-slate-100 dark:border-zinc-800">
                            <span className="text-[11px] font-bold text-purple-700 dark:text-purple-300">순수지(Net)</span>
                            <span className="font-mono font-black text-purple-600 dark:text-purple-400">
                              +₩{rep.netSavings.toLocaleString()}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-1 text-xs">
                          <span className="text-[11px] font-mono text-slate-400">
                            원장 {rep.txCount}건 · 카드 ₩{(rep.cardBilledTotal / 10000).toFixed(0)}만
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedReportDetail(rep)}
                            className="px-3 py-1.5 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 font-bold text-xs hover:bg-purple-100 dark:hover:bg-purple-900 transition-colors cursor-pointer border border-purple-200 dark:border-purple-800"
                          >
                            상세 열람
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 2. 데스크톱에서 reportViewMode === 'LIST'일 때: 테이블 목록 뷰어 */}
                <div className={`${reportViewMode === 'LIST' ? 'hidden sm:block' : 'hidden'}`}>
                  <div className="divide-y divide-slate-100 dark:divide-zinc-800 border border-slate-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
                    <div className="p-3 bg-slate-50 dark:bg-zinc-800 text-[11px] font-bold text-slate-500 grid grid-cols-12 gap-2">
                      <div className="col-span-3">버전 / 보고서명</div>
                      <div className="col-span-2">집계 기간</div>
                      <div className="col-span-2 text-right">총 수입 / 순수 지출</div>
                      <div className="col-span-2 text-right">순수지 (Net)</div>
                      <div className="col-span-1 text-center">원장 건수</div>
                      <div className="col-span-2 text-center">관리 액션</div>
                    </div>

                    {analysisReports.map((rep, idx) => (
                      <div
                        key={rep.id}
                        className="p-3.5 grid grid-cols-12 gap-2 items-center hover:bg-slate-50/60 dark:hover:bg-zinc-800/40 text-xs transition-colors"
                      >
                        <div className="col-span-3 space-y-0.5 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-extrabold px-1.5 py-0.2 rounded bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300 text-[10px]">
                              {rep.version}
                            </span>
                            {idx === 0 && (
                              <span className="px-1.5 py-0.2 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[9px] font-bold">
                                최신
                              </span>
                            )}
                          </div>
                          <span className="font-bold text-slate-900 dark:text-white block truncate">
                            {rep.title}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono block">
                            발행: {rep.createdAt}
                          </span>
                        </div>

                        <div className="col-span-2 font-mono text-[11px] text-slate-600 dark:text-zinc-400">
                          {rep.period}
                        </div>

                        <div className="col-span-2 text-right space-y-0.5">
                          <span className="font-mono font-bold text-emerald-600 block">
                            +₩{rep.totalIncome.toLocaleString()}
                          </span>
                          <span className="font-mono font-bold text-rose-600 block">
                            -₩{rep.totalExpense.toLocaleString()}
                          </span>
                        </div>

                        <div className="col-span-2 text-right">
                          <span className="font-mono font-black text-purple-600 dark:text-purple-400 block">
                            +₩{rep.netSavings.toLocaleString()}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono block">
                            카드: ₩{(rep.cardBilledTotal / 10000).toFixed(0)}만
                          </span>
                        </div>

                        <div className="col-span-1 text-center font-mono text-slate-500 font-bold">
                          {rep.txCount}건
                        </div>

                        <div className="col-span-2 flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedReportDetail(rep)}
                            className="px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold text-xs hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors cursor-pointer"
                          >
                            상세 열람
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
};
