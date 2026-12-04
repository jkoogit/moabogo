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

interface LedgerWriteTabSectionProps {
  state: LedgerDetailState;
}

export const LedgerWriteTabSection: React.FC<LedgerWriteTabSectionProps> = ({ state }) => {
  const {
    activeSpecialSheet,
    availableCategories,
    canAddTransaction,
    categoryFilter,
    currentTransactions,
    excludeAssetTransfer,
    filteredStatementLines,
    filteredTransactions,
    isLedgerClosed,
    isSimulatingOcrUpload,
    mainAxisTab,
    searchWord,
    setActiveEditingStatement,
    setActiveSpecialSheet,
    setCategoryFilter,
    setExcludeAssetTransfer,
    setIsSimulatingOcrUpload,
    setNewTxIsAssetTransfer,
    setNewTxModalOpen,
    setNewTxType,
    setNoticeMessage,
    setOcrScanResult,
    setSearchWord,
    setSelectedTxForProofs,
    setStatementEditModalOpen,
    setStatementFilterCard,
    setStatementFilterFixed,
    setStatementFilterInstallment,
    setStatementSearchKeyword,
    setTxTypeFilter,
    setTxViewMode,
    statementFilterCard,
    statementFilterFixed,
    statementFilterInstallment,
    statementIntakeReviews,
    statementSearchKeyword,
    txTypeFilter,
    txViewMode
  } = state;

  return (
    <>
        {mainAxisTab === 'WRITE' && (
          <div className="space-y-6 animate-in fade-in-50">
            {/* 특화 서브시트 1: 카드명세서 일괄 대사 및 수집 관리 패널 (토글 시 슬라이드 노출) */}
            {activeSpecialSheet === 'STATEMENT' && (
              <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-zinc-900 border-2 border-indigo-300 dark:border-indigo-800 shadow-md space-y-5 animate-in slide-in-from-top-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-indigo-100 dark:border-zinc-800">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                      <CreditCard className="w-4 h-4" />
                    </div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                        카드 이용대금 명세서 첨부 등록
                      </h4>

                      {/* [ELM-HLP-01] 카드지출내역 관리 안내 */}
                      <ElmHlp01
                        title="카드지출내역 관리 안내"
                        tooltip="카드지출내역 및 명세서 대사 안내"
                        colorScheme="indigo"
                        headerIcon={CreditCard}
                        align="left"
                      >
                        <p className="text-[11px] leading-relaxed">
                          카드지출내역은 <strong>통합 시계열 원장(SSOT)</strong>의 한 구분정보를 카드사 명세서를 통해 일괄 등록하면서, 6대 카드사 청구서 대사 및 분할납부 관리를 지원하는 <strong>지출내역의 부분정보</strong>입니다.
                        </p>
                      </ElmHlp01>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveSpecialSheet('NONE')}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap self-end sm:self-auto"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>패널 닫기</span>
                  </button>
                </div>

                {/* 명세서 파일 선택 및 OCR 분석 버튼 영역 */}
                <div className="p-4 sm:p-5 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white font-bold text-[10px] shrink-0">
                        카드명세서 일괄등록
                      </span>
                      <h5 className="font-extrabold text-sm text-slate-900 dark:text-white">
                        청구 명세서 파일 첨부 및 OCR 분석
                      </h5>

                      {/* [ELM-HLP-01] 명세서 첨부 및 OCR 파싱 안내 */}
                      <ElmHlp01
                        title="명세서 첨부 및 OCR 파싱 안내"
                        tooltip="명세서 첨부 및 OCR 파싱 안내"
                        colorScheme="indigo"
                        headerIcon={CreditCard}
                        align="left"
                        width="sm:w-80"
                      >
                        <p className="text-[11px] leading-relaxed">
                          카드사별 규격에 구애받지 않고 청구 명세서 파일(이미지, PDF, HTML)을 첨부하면 OCR과 파싱 엔진이 자동으로 승인 일자, 가맹점, 금액, 할부 정보를 추출합니다.
                        </p>
                      </ElmHlp01>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setIsSimulatingOcrUpload(true);
                        setTimeout(() => {
                          setIsSimulatingOcrUpload(false);
                          setNoticeMessage('✓ 우리카드 10월 청구명세서 파싱 완료: 총 38건 중 검토 필요 1건이 수집 리뷰 목록에 추가되었습니다.');
                        }, 800);
                      }}
                      disabled={isSimulatingOcrUpload}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <Upload className={`w-3.5 h-3.5 ${isSimulatingOcrUpload ? 'animate-bounce' : ''}`} />
                      <span>{isSimulatingOcrUpload ? '명세서 분석 중...' : '명세서 파일 선택 및 OCR 분석'}</span>
                    </button>
                  </div>

                  {/* 수집 리뷰 요약 목록 */}
                  <div className="space-y-2">
                    <span className="text-xs font-bold text-indigo-950 dark:text-indigo-200 block">
                      수집 리뷰 요약 목록 (OCR 보정 및 원장 반영 대기 현황)
                    </span>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {statementIntakeReviews.map((rev) => (
                        <div
                          key={rev.id}
                          className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-2.5 shadow-2xs"
                        >
                          <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-2">
                            <div className="flex items-center gap-1.5">
                              <span className="font-extrabold text-xs text-slate-900 dark:text-white">
                                {rev.cardName}
                              </span>
                              <span className="px-1.5 py-0.2 rounded text-[10px] font-mono bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400">
                                {rev.statementMonth}
                              </span>
                            </div>
                            {rev.needsReview ? (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 text-[10px] font-bold border border-amber-300 flex items-center gap-1">
                                <AlertCircle className="w-3 h-3 text-amber-600" />
                                <span>OCR 보정 필요</span>
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 text-[10px] font-bold border border-emerald-300 flex items-center gap-1">
                                <Check className="w-3 h-3 text-emerald-600" />
                                <span>수집 완료</span>
                              </span>
                            )}
                          </div>

                          {/* [요구사항 2.3] 월 결제금액, 건수, 할부 등 요소 기준 flex-wrap 줄바꿈 지원 */}
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-zinc-800/60 border border-slate-100 dark:border-zinc-700/60 shrink-0">
                              <span className="text-[10px] text-slate-400 whitespace-nowrap">청구월</span>
                              <span className="font-mono font-bold text-slate-800 dark:text-zinc-200 whitespace-nowrap">
                                {rev.statementMonth}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-zinc-800/60 border border-slate-100 dark:border-zinc-700/60 shrink-0">
                              <span className="text-[10px] text-slate-400 whitespace-nowrap">결제금액</span>
                              <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                                ₩{rev.totalBilled.toLocaleString()}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-zinc-800/60 border border-slate-100 dark:border-zinc-700/60 shrink-0">
                              <span className="text-[10px] text-slate-400 whitespace-nowrap">결제건수</span>
                              <span className="font-mono font-bold text-slate-800 dark:text-zinc-200 whitespace-nowrap">
                                {rev.txCount}건
                              </span>
                            </div>
                            <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-zinc-800/60 border border-slate-100 dark:border-zinc-700/60 shrink-0">
                              <span className="text-[10px] text-slate-400 whitespace-nowrap">일시불/할부</span>
                              <span className="font-mono font-bold text-slate-800 dark:text-zinc-200 whitespace-nowrap">
                                {rev.lumpSumCount} / {rev.installmentCount}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-zinc-800">
                            <span className="text-[10.5px] text-slate-400 font-mono truncate max-w-full sm:max-w-xs shrink-0">
                              첨부: {rev.rawFileName}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveEditingStatement(JSON.parse(JSON.stringify(rev)));
                                setStatementEditModalOpen(true);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 text-xs font-bold transition-colors cursor-pointer border border-indigo-200 dark:border-indigo-800 whitespace-nowrap shrink-0"
                            >
                              등록정보 편집 및 보정 ➔
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* [요구사항 2.4 & 2.5] 명세서 등록정보 간소화 및 검색결과 타이틀 */}
                <div className="space-y-3.5">
                  <div className="flex items-center gap-2">
                    <FileSearch className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <h5 className="font-extrabold text-sm text-slate-900 dark:text-white">
                      명세서 등록정보
                    </h5>

                    {/* [ELM-HLP-01] 명세서 등록정보 필터 안내 */}
                    <ElmHlp01
                      title="명세서 등록정보 안내"
                      tooltip="명세서 등록정보 필터 안내"
                      colorScheme="indigo"
                      headerIcon={FileSearch}
                      align="left"
                      width="sm:w-80"
                    >
                      <p className="text-[11px] leading-relaxed">
                        수집된 각 카드사의 청구 승인 라인을 카드사, 할부 구분, 고정비 유형, 가맹점별로 다차원 검색하고 대사 현황을 조회할 수 있습니다.
                      </p>
                    </ElmHlp01>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-200 dark:border-zinc-800 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 block font-semibold mb-1">카드사 선택</span>
                      <select
                        value={statementFilterCard}
                        onChange={(e) => setStatementFilterCard(e.target.value)}
                        className="w-full p-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium focus:outline-hidden"
                      >
                        <option value="ALL">전체 카드사</option>
                        <option value="신한">신한카드</option>
                        <option value="현대">현대카드</option>
                        <option value="우리">우리카드</option>
                        <option value="국민">KB국민카드</option>
                      </select>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-400 block font-semibold mb-1">할부 여부</span>
                      <select
                        value={statementFilterInstallment}
                        onChange={(e) => setStatementFilterInstallment(e.target.value as any)}
                        className="w-full p-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium focus:outline-hidden"
                      >
                        <option value="ALL">전체 구분</option>
                        <option value="LUMP">일시불만</option>
                        <option value="INSTALLMENT">할부만</option>
                      </select>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-400 block font-semibold mb-1">비용 유형</span>
                      <select
                        value={statementFilterFixed}
                        onChange={(e) => setStatementFilterFixed(e.target.value as any)}
                        className="w-full p-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium focus:outline-hidden"
                      >
                        <option value="ALL">전체 비용</option>
                        <option value="FIXED">고정비만</option>
                        <option value="VARIABLE">변동비만</option>
                      </select>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-400 block font-semibold mb-1">가맹점 / 이용자</span>
                      <input
                        type="text"
                        value={statementSearchKeyword}
                        onChange={(e) => setStatementSearchKeyword(e.target.value)}
                        placeholder="검색어 입력..."
                        className="w-full p-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs focus:outline-hidden"
                      />
                    </div>
                  </div>

                  {/* 검색결과 타이틀 및 명세서 승인라인 테이블 */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold text-slate-800 dark:text-zinc-200">
                          명세서 세부 내역
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-[10px] font-mono font-bold">
                          {filteredStatementLines.length}건
                        </span>
                      </div>
                    </div>

                    <div className="divide-y divide-slate-100 dark:divide-zinc-800 border border-slate-200 dark:border-zinc-800 rounded-2xl overflow-hidden text-xs">
                      {filteredStatementLines.length === 0 ? (
                        <div className="p-8 text-center text-slate-400 text-xs font-medium">
                          조건에 해당하는 명세서 승인 내역이 없습니다.
                        </div>
                      ) : (
                        filteredStatementLines.map((line) => (
                          <div
                            key={line.id}
                            className="p-3 hover:bg-slate-50 dark:hover:bg-zinc-800/40 transition-colors flex flex-wrap items-center justify-between gap-2.5"
                          >
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <span className="font-mono text-slate-400 text-[11px] whitespace-nowrap px-1.5 py-0.5 rounded bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700">
                                {line.date}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold text-[10px] whitespace-nowrap border border-indigo-100 dark:border-indigo-900">
                                {line.cardName}
                              </span>
                              <strong className="text-slate-800 dark:text-zinc-200 whitespace-nowrap text-xs">
                                {line.merchant}
                              </strong>
                              {line.installment && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 whitespace-nowrap">
                                  {line.installment}
                                </span>
                              )}
                              {line.isFixedExpense && (
                                <span className="px-1.5 py-0.5 rounded bg-purple-50 dark:bg-purple-950 text-purple-700 dark:text-purple-300 text-[10px] font-bold whitespace-nowrap">
                                  고정비
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0 text-right">
                              <span className="font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                                ₩{line.amount.toLocaleString()}
                              </span>
                              {line.discount > 0 && (
                                <span className="text-[10px] text-emerald-600 font-bold whitespace-nowrap">
                                  (-₩{line.discount.toLocaleString()} 할인)
                                </span>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 통합 장부작성 툴바: 검색 + [카드보기 | 목록보기] + [+ 새 거래 등록] */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="w-full sm:w-72">
                <ElmInp04
                  value={searchWord}
                  onChange={setSearchWord}
                  placeholder="가맹점, 입출금자, 태그 검색..."
                />
              </div>

              <div className="flex items-center gap-2">
                {/* [요구사항 3] 카드보기 / 목록보기 뷰 모드 전환 토글 (가로너비 초과 뭉개짐 방지) */}
                <div className="flex items-center bg-slate-100 dark:bg-zinc-800 p-1 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs shrink-0">
                  <button
                    type="button"
                    onClick={() => setTxViewMode('CARD')}
                    className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer whitespace-nowrap ${
                      txViewMode === 'CARD'
                        ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-2xs font-black'
                        : 'text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                    }`}
                    title="카드형 그리드 보기 (너비 초과 시 자연스러운 줄바꿈)"
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>카드보기</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTxViewMode('LIST')}
                    className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer whitespace-nowrap ${
                      txViewMode === 'LIST'
                        ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-2xs font-black'
                        : 'text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                    }`}
                    title="테이블 목록보기"
                  >
                    <List className="w-3.5 h-3.5" />
                    <span>목록보기</span>
                  </button>
                </div>

                {/* [요구사항 6 & 7] 새 거래 등록 메인 액션 버튼 */}
                <button
                  type="button"
                  onClick={() => {
                    if (isLedgerClosed) {
                      setNoticeMessage('[마감 제한] 정산 및 회계가 마감된 장부에는 신규 거래를 등록할 수 없습니다.');
                      return;
                    }
                    if (!canAddTransaction) {
                      setNoticeMessage('[권한 제한] 조회 전용(VIEWER) 권한은 거래를 추가할 수 없습니다.');
                      return;
                    }
                    if (txTypeFilter === 'INCOME') {
                      setNewTxType('INCOME');
                      setNewTxIsAssetTransfer(false);
                    } else if (txTypeFilter === 'TRANSFER') {
                      setNewTxType('TRANSFER');
                      setNewTxIsAssetTransfer(true);
                    } else {
                      setNewTxType('EXPENSE');
                      setNewTxIsAssetTransfer(false);
                    }
                    setOcrScanResult(null);
                    setNewTxModalOpen(true);
                  }}
                  disabled={!canAddTransaction}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-bold shadow-xs transition-all whitespace-nowrap shrink-0 ${
                    canAddTransaction
                      ? 'bg-indigo-600 hover:bg-indigo-700 active:scale-95 cursor-pointer shadow-indigo-600/20'
                      : 'bg-stone-400 dark:bg-stone-700 cursor-not-allowed opacity-60'
                  }`}
                >
                  {isLedgerClosed ? (
                    <>
                      <Lock className="w-4 h-4" />
                      <span>마감됨 (입력 잠금)</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4 stroke-[2.5]" />
                      <span>새 거래 등록</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* 통합 필터 바: 거래 유형 퀵 필터 세그먼트 + 동적 카테고리 필터 + 자산이동 분리 옵션 */}
            <div className="space-y-2.5 border-y border-slate-100 dark:border-zinc-800/80 py-3">
              {/* 1행: 거래 유형 퀵 필터 세그먼트 칩 */}
              <ElmSld03
                showNavButtons={false}
                className="w-full"
                innerClassName="items-center gap-1.5 sm:gap-2 pb-0.5 flex-nowrap"
              >
                <button
                  type="button"
                  onClick={() => setTxTypeFilter('ALL')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap flex items-center gap-1.5 ${
                    txTypeFilter === 'ALL'
                      ? 'bg-indigo-600 text-white shadow-xs font-black'
                      : 'bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-zinc-700'
                  }`}
                >
                  <span>전체</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                    txTypeFilter === 'ALL' ? 'bg-indigo-700 text-indigo-100' : 'bg-slate-200 dark:bg-zinc-700 text-slate-600 dark:text-zinc-300'
                  }`}>
                    {currentTransactions.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setTxTypeFilter('EXPENSE')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap flex items-center gap-1.5 ${
                    txTypeFilter === 'EXPENSE'
                      ? 'bg-pink-600 text-white shadow-xs font-black'
                      : 'bg-pink-50 dark:bg-pink-950/40 text-pink-700 dark:text-pink-300 hover:bg-pink-100 dark:hover:bg-pink-950/70 border border-pink-200 dark:border-pink-900/60'
                  }`}
                >
                  <TrendingDown className="w-3.5 h-3.5" />
                  <span>지출</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                    txTypeFilter === 'EXPENSE' ? 'bg-pink-700 text-pink-100' : 'bg-pink-100 dark:bg-pink-900 text-pink-700 dark:text-pink-300'
                  }`}>
                    {currentTransactions.filter((t) => t.type === 'EXPENSE' && !t.isAssetTransfer).length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setTxTypeFilter('INCOME')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap flex items-center gap-1.5 ${
                    txTypeFilter === 'INCOME'
                      ? 'bg-emerald-600 text-white shadow-xs font-black'
                      : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-900/60'
                  }`}
                >
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>수입</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                    txTypeFilter === 'INCOME' ? 'bg-emerald-700 text-emerald-100' : 'bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-300'
                  }`}>
                    {currentTransactions.filter((t) => t.type === 'INCOME' && !t.isAssetTransfer).length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setTxTypeFilter('TRANSFER')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap flex items-center gap-1.5 ${
                    txTypeFilter === 'TRANSFER'
                      ? 'bg-purple-600 text-white shadow-xs font-black'
                      : 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-950/70 border border-purple-200 dark:border-purple-900/60'
                  }`}
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>자산이동</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                    txTypeFilter === 'TRANSFER' ? 'bg-purple-700 text-purple-100' : 'bg-purple-100 dark:bg-purple-900 text-purple-700 dark:text-purple-300'
                  }`}>
                    {currentTransactions.filter((t) => t.isAssetTransfer || t.type === 'TRANSFER').length}
                  </span>
                </button>
              </ElmSld03>

              {/* 2행: 동적 카테고리 필터 + 자산이동 분리 체크박스 */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100/80 dark:border-zinc-800/60">
                <ElmSld03
                  showNavButtons={false}
                  className="flex-1 min-w-0"
                  innerClassName="items-center gap-1.5 py-0.5 flex-nowrap"
                >
                  <ElmFlt01
                    label="전체 카테고리"
                    selected={categoryFilter === 'ALL'}
                    onClick={() => setCategoryFilter('ALL')}
                  />
                  {availableCategories.map((cat) => (
                    <ElmFlt01
                      key={cat}
                      label={cat}
                      selected={categoryFilter === cat}
                      onClick={() => setCategoryFilter(cat)}
                    />
                  ))}
                </ElmSld03>

                <label
                  className="flex items-center gap-1.5 text-xs font-semibold text-purple-700 dark:text-purple-300 cursor-pointer select-none shrink-0"
                  title="생활비 지출 집계에서 자산이동 내역을 분리합니다"
                >
                  <input
                    type="checkbox"
                    checked={excludeAssetTransfer}
                    onChange={(e) => setExcludeAssetTransfer(e.target.checked)}
                    className="rounded text-purple-600 focus:ring-purple-500 w-3.5 h-3.5"
                  />
                  <span>자산이동</span>
                </label>
              </div>
            </div>

            {/* [요구사항 3] 가로너비 초과 뭉개짐 방지: 카드형 그리드 뷰 (CARD) vs 테이블 목록 뷰 (LIST) 분기 */}
            {txViewMode === 'CARD' ? (
              filteredTransactions.length === 0 ? (
                <div className="p-8 text-center text-slate-400 text-xs font-medium border border-slate-200 dark:border-zinc-800 rounded-2xl">
                  조건에 해당하는 거래 내역이 없습니다.
                </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                      {filteredTransactions.map((tx) => (
                        <div
                          key={tx.id}
                          onClick={() => setSelectedTxForProofs(tx)}
                          className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 hover:border-pink-300 dark:hover:border-pink-700/60 shadow-2xs hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between gap-3 relative"
                        >
                          {/* 카드 상단: 아이콘 + 일자 + 카테고리 뱃지 */}
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <div
                                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-2xs ${
                                  tx.isAssetTransfer
                                    ? 'bg-purple-100 text-purple-600 dark:bg-purple-950/80 dark:text-purple-300'
                                    : tx.type === 'EXPENSE'
                                    ? 'bg-pink-100 text-pink-600 dark:bg-pink-950/80 dark:text-pink-300'
                                    : tx.type === 'INCOME'
                                    ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/80 dark:text-emerald-300'
                                    : 'bg-indigo-100 text-indigo-600 dark:bg-indigo-950/80 dark:text-indigo-300'
                                }`}
                              >
                                {tx.isAssetTransfer ? (
                                  <ArrowRightLeft className="w-4 h-4" />
                                ) : tx.type === 'EXPENSE' ? (
                                  <TrendingDown className="w-4 h-4" />
                                ) : tx.type === 'INCOME' ? (
                                  <TrendingUp className="w-4 h-4" />
                                ) : (
                                  <ArrowRightLeft className="w-4 h-4" />
                                )}
                              </div>
                              <span className="font-mono text-xs text-slate-400">{tx.date}</span>
                            </div>

                            {tx.category && (
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-800 text-[11px] text-slate-700 dark:text-zinc-300 font-bold shrink-0">
                                {tx.category}
                              </span>
                            )}
                          </div>

                          {/* 카드 중단: 제목 & 금액 */}
                          <div className="space-y-1">
                            <h4 className="font-extrabold text-sm text-slate-900 dark:text-white line-clamp-2 group-hover:text-pink-600 dark:group-hover:text-pink-400 transition-colors">
                              {tx.title}
                            </h4>
                            <div
                              className={`font-mono font-black text-lg ${
                                tx.isAssetTransfer
                                  ? 'text-purple-600 dark:text-purple-400'
                                  : tx.type === 'EXPENSE'
                                  ? 'text-pink-600 dark:text-pink-400'
                                  : tx.type === 'INCOME'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-indigo-600 dark:text-indigo-400'
                              }`}
                            >
                              {tx.type === 'EXPENSE' ? '-' : tx.type === 'INCOME' ? '+' : '↔'}₩{tx.amount.toLocaleString()}
                            </div>
                          </div>

                          {/* 결제자 및 명세서 카드 정보 */}
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 flex items-center justify-between gap-2 border-t border-slate-100 dark:border-zinc-800/80 pt-2">
                            <span>결제: <strong className="text-slate-700 dark:text-zinc-200">{tx.payerName}</strong></span>
                            {tx.statementCardName && (
                              <span className="text-[10px] text-slate-500 dark:text-zinc-400 font-medium truncate">
                                {tx.statementCardName}
                              </span>
                            )}
                          </div>

                          {/* 뱃지 및 상태 (자산이동, 명세서 대사, 증빙) - 자연스러운 줄바꿈 flex-wrap */}
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {tx.isAssetTransfer && (
                              <span className="px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950/80 text-purple-700 dark:text-purple-300 font-bold text-[10px] border border-purple-200 dark:border-purple-800 flex items-center gap-1">
                                <ArrowRightLeft className="w-2.5 h-2.5" />
                                <span>자산이동</span>
                              </span>
                            )}

                            {tx.reconciliationStatus === 'CONFIRMED' && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 text-[10px] font-bold">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                <span>대사 확정</span>
                              </span>
                            )}

                            {tx.reconciliationStatus === 'PENDING' && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800 text-[10px] font-bold">
                                <Clock className="w-3 h-3 text-amber-600" />
                                <span>대사 대기</span>
                              </span>
                            )}

                            {tx.proofs && tx.proofs.length > 0 && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[10px] font-bold">
                                <Layers className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                                <span>증빙 {tx.proofs.length}건</span>
                              </span>
                            )}

                            {tx.tagNames.map((tag) => (
                              <span
                                key={tag}
                                className={`px-1.5 py-0.2 rounded text-[10px] font-semibold ${
                                  tag.includes('대납') || tag.includes('정산')
                                    ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                                    : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400'
                                }`}
                              >
                                #{tag}
                              </span>
                            ))}
                          </div>

                          {/* 카드 하단 링크 */}
                          <div className="pt-2 border-t border-slate-100 dark:border-zinc-800/80 flex items-center justify-between text-[11px] text-slate-400">
                            <span>상세 및 영수증 확인</span>
                            <span className="text-pink-600 dark:text-pink-400 font-bold flex items-center gap-0.5 group-hover:translate-x-0.5 transition-transform">
                              <span>거래상세</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                ) : (
                  /* 지출내역 목록 테이블 (클릭 시 단일 지출 3단 상세조회 모달 연결) */
                  <div className="divide-y divide-slate-100 dark:divide-zinc-800 border border-slate-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
                  {filteredTransactions.length === 0 ? (
                    <div className="p-8 text-center text-slate-400 text-xs font-medium">
                      조건에 해당하는 지출 내역이 없습니다.
                    </div>
                  ) : (
                    filteredTransactions.map((tx) => (
                      <div
                        key={tx.id}
                        onClick={() => setSelectedTxForProofs(tx)}
                        className="p-3.5 sm:p-4 hover:bg-indigo-50/40 dark:hover:bg-zinc-800/50 transition-colors cursor-pointer group flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-4"
                      >
                        {/* 상단/좌측: 아이콘 + 제목 + 메타데이터 + 뱃지 (모바일 가로깨짐 방지 및 줄바꿈 지원) */}
                        <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                          {/* 거래 유형 아이콘 */}
                          <div
                            className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 shadow-2xs mt-0.5 sm:mt-0 ${
                              tx.isAssetTransfer
                                ? 'bg-purple-100 text-purple-600 dark:bg-purple-950/80 dark:text-purple-300'
                                : tx.type === 'EXPENSE'
                                ? 'bg-rose-100 text-rose-600 dark:bg-rose-950/80 dark:text-rose-300'
                                : tx.type === 'INCOME'
                                ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/80 dark:text-emerald-300'
                                : 'bg-indigo-100 text-indigo-600 dark:bg-indigo-950/80 dark:text-indigo-300'
                            }`}
                          >
                            {tx.isAssetTransfer ? (
                              <ArrowRightLeft className="w-4 h-4 sm:w-5 sm:h-5" />
                            ) : tx.type === 'EXPENSE' ? (
                              <TrendingDown className="w-4 h-4 sm:w-5 sm:h-5" />
                            ) : tx.type === 'INCOME' ? (
                              <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5" />
                            ) : (
                              <ArrowRightLeft className="w-4 h-4 sm:w-5 sm:h-5" />
                            )}
                          </div>

                          {/* 텍스트 및 속성 정보 영역 */}
                          <div className="min-w-0 flex-1 space-y-1.5">
                            {/* [요구사항 4] 1행: 항목명 + 모바일 전용 금액 (모바일에서 넘침 없이 우측 끝 정렬) */}
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-extrabold text-xs sm:text-sm text-slate-900 dark:text-white truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                                {tx.title}
                              </span>

                              {/* 모바일 전용 금액 표시 (sm:hidden) */}
                              <div className="sm:hidden text-right shrink-0">
                                <span
                                  className={`font-mono font-black text-sm block ${
                                    tx.isAssetTransfer
                                      ? 'text-purple-600 dark:text-purple-400'
                                      : tx.type === 'EXPENSE'
                                      ? 'text-pink-600 dark:text-pink-400'
                                      : tx.type === 'INCOME'
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-indigo-600 dark:text-indigo-400'
                                  }`}
                                >
                                  {tx.type === 'EXPENSE' ? '-' : tx.type === 'INCOME' ? '+' : '↔'}₩
                                  {tx.amount.toLocaleString()}
                                </span>
                              </div>
                            </div>

                            {/* [요구사항 4] 2행: 속성별 줄바꿈 1 (일자, 결제자, 카테고리/결제수단, 메모) */}
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                              <span className="font-mono text-slate-400">{tx.date}</span>
                              <span>•</span>
                              <span>
                                결제: <strong className="text-slate-700 dark:text-zinc-300 font-semibold">{tx.payerName}</strong>
                              </span>
                              {tx.category && (
                                <>
                                  <span>•</span>
                                  <span className="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-zinc-800 text-[10px] text-slate-600 dark:text-zinc-300 font-medium">
                                    {tx.category}
                                  </span>
                                </>
                              )}
                              {tx.statementCardName && (
                                <>
                                  <span>•</span>
                                  <span className="text-slate-600 dark:text-zinc-300 text-[10px]">
                                    {tx.statementCardName}
                                  </span>
                                </>
                              )}
                              {tx.note && (
                                <>
                                  <span>•</span>
                                  <span className="text-slate-400 dark:text-zinc-400 truncate max-w-[180px] sm:max-w-xs">
                                    {tx.note}
                                  </span>
                                </>
                              )}
                            </div>

                            {/* [요구사항 4] 3행: 속성별 줄바꿈 2 (대사 상태 뱃지, 증빙 연결, 자산이동, 태그) */}
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              {tx.isAssetTransfer && (
                                <span className="px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950/80 text-purple-700 dark:text-purple-300 font-extrabold text-[10px] border border-purple-200 dark:border-purple-800 flex items-center gap-1">
                                  <ArrowRightLeft className="w-2.5 h-2.5" />
                                  <span>자산이동 (생활비제외)</span>
                                  {tx.relatedTransferId && (
                                    <span className="text-[9px] font-mono text-purple-500 dark:text-purple-400">
                                      · 1:1 페어링
                                    </span>
                                  )}
                                </span>
                              )}

                              {tx.reconciliationStatus === 'CONFIRMED' && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 text-[10px] font-bold">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                  <span>명세서 대사 확정</span>
                                  {tx.statementDiscount && tx.statementDiscount > 0 && (
                                    <span className="text-emerald-700 dark:text-emerald-300 font-extrabold font-mono ml-0.5">
                                      -₩{tx.statementDiscount.toLocaleString()} 할인
                                    </span>
                                  )}
                                </span>
                              )}

                              {tx.reconciliationStatus === 'PENDING' && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800 text-[10px] font-bold">
                                  <Clock className="w-3 h-3 text-amber-600" />
                                  <span>영수증 선등록 (명세서 대사 대기)</span>
                                </span>
                              )}

                              {tx.proofs && tx.proofs.length > 0 && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[10px] font-bold">
                                  <Layers className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                                  <span>수집방법 {tx.proofs.length}건 연결</span>
                                </span>
                              )}

                              {/* 태그 목록 */}
                              {tx.tagNames.map((tag) => (
                                <span
                                  key={tag}
                                  className={`px-1.5 py-0.2 rounded text-[10px] font-semibold ${
                                    tag.includes('대납') || tag.includes('정산')
                                      ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                                      : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400'
                                  }`}
                                >
                                  #{tag}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* [요구사항 4] 데스크톱 금액 표시 영역: 속성별 줄바꿈 (금액, 카테고리, 상세링크) */}
                        <div className="hidden sm:flex flex-col items-end justify-center shrink-0 text-right space-y-0.5">
                          <div
                            className={`font-mono font-black text-base lg:text-lg ${
                              tx.isAssetTransfer
                                ? 'text-purple-600 dark:text-purple-400'
                                : tx.type === 'EXPENSE'
                                ? 'text-pink-600 dark:text-pink-400'
                                : tx.type === 'INCOME'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-indigo-600 dark:text-indigo-400'
                            }`}
                          >
                            {tx.type === 'EXPENSE' ? '-' : tx.type === 'INCOME' ? '+' : '↔'} ₩
                            {tx.amount.toLocaleString()}
                          </div>
                          <div className="text-[10px] text-slate-400 flex items-center justify-end gap-1">
                            <span className="font-semibold text-slate-600 dark:text-zinc-400">{tx.category}</span>
                            <span>•</span>
                            <span className="text-indigo-600 dark:text-indigo-400 font-semibold group-hover:underline">
                              지출상세 조회 ➔
                            </span>
                          </div>
                        </div>

                        {/* 모바일 전용 상세조회 링크 줄바꿈 */}
                        <div className="sm:hidden flex items-center justify-between pt-1 border-t border-slate-100 dark:border-zinc-800/60 text-[10px] text-slate-400">
                          <span>클릭하여 멀티 증빙·카드 대사 확인</span>
                          <span className="text-indigo-600 dark:text-indigo-400 font-bold flex items-center gap-0.5">
                            <span>거래상세</span>
                            <ChevronRight className="w-3 h-3" />
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
    </>
  );
};
