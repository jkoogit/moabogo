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
} from '../../shared/ui';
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
} from "../../widgets/ledger/modals";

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
} from '../../widgets/ledger/types';

export {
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
};

interface SCR_LED_01_Props {
  onBack?: () => void;
}


import {
  COVER_COLOR_PRESETS,
  CartoonStackedBookObject,
  adjustBrightness,
  getThicknessScale,
  type CartoonBookObjectProps,
} from '../../widgets/ledger/CartoonBookObject';

export {
  COVER_COLOR_PRESETS,
  CartoonStackedBookObject,
  adjustBrightness,
  getThicknessScale,
  type CartoonBookObjectProps,
};


import { OCTOBER_CARD_STATEMENTS } from './ledger/ledgerSampleConstants';
import { useLedgerDetail } from './ledger/useLedgerDetail';
import { LedgerBookshelfSection } from './ledger/LedgerBookshelfSection';
import { LedgerWriteTabSection } from './ledger/LedgerWriteTabSection';
import { LedgerAnalysisTabSection } from './ledger/LedgerAnalysisTabSection';

export { OCTOBER_CARD_STATEMENTS };

export const SCR_LED_01_그룹가계부관리상세: React.FC<SCR_LED_01_Props> = ({ onBack: _onBack }) => {
  const state = useLedgerDetail();
  const {
    activeEditingStatement,
    activeLedgerId,
    activeSpecialSheet,
    analysisReports,
    analysisSubTab,
    analyticsPeriod,
    bankImportModalOpen,
    bankParsedItems,
    canManageMembers,
    currentLedger,
    currentMembers,
    currentTransactions,
    detectedAutoAccount,
    editCoverColor,
    editCoverDesignStyle,
    editCoverModalOpen,
    editCoverTitle,
    editingLedgerId,
    fixedIncomeModalOpen,
    fixedIncomeRules,
    handleAddMemberDirect,
    handleBatchImportBankTransactions,
    handleDeleteRule,
    handleMapToPrimaryAccount,
    handleRecollectAndCreateReport,
    handleRegisterNewAccount,
    handleRemoveMember,
    handleRoleChange,
    handleSaveRuleDirect,
    handleSimulateBankUpload,
    handleToggleBankItemSelect,
    handleToggleSelectAllBankItems,
    handleUpdateBankItem,
    infoModalOpen,
    isDirtyAggregation,
    isRecollecting,
    mainAxisTab,
    memberModalOpen,
    newLedgerModalOpen,
    newTxModalOpen,
    newTxType,
    recalculating,
    registeredBankAccounts,
    selectedReportDetail,
    selectedTxForProofs,
    setActiveDeckTab,
    setActiveEditingStatement,
    setActiveLedgerId,
    setActiveSpecialSheet,
    setAnalysisSubTab,
    setAnalyticsPeriod,
    setBankImportModalOpen,
    setEditCoverModalOpen,
    setFixedIncomeModalOpen,
    setFixedIncomeRules,
    setInfoModalOpen,
    setIsDirtyAggregation,
    setLedgers,
    setMainAxisTab,
    setMemberModalOpen,
    setMembersMap,
    setNewLedgerModalOpen,
    setNewTxModalOpen,
    setNoticeMessage,
    setRecalculating,
    setSelectedProofItemId,
    setSelectedReportDetail,
    setSelectedTxForProofs,
    setStatementEditModalOpen,
    setStatementIntakeReviews,
    setTransactionsMap,
    statementEditModalOpen,
    statementIntakeReviews,
    unregisteredAccounts,
    writeSubTab
  } = state;

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-2 sm:pt-3.5 pb-8 landscape:p-3 space-y-4 sm:space-y-5 landscape:space-y-3 bg-slate-50 dark:bg-zinc-950 min-h-screen text-slate-900 dark:text-zinc-100 transition-colors">
      {/* ==================================================================== */}
      {/* 1. 표준 상단 헤더 (화면타이틀 반응형 처리 표준 규칙 준수) */}
      {/* ==================================================================== */}
      <section className="border-b pb-3.5 border-slate-200 dark:border-zinc-800">
        <ElmTyp01
          title="통합 장부 · 지출내역 종합관리"
          badge="SCR-LED-01"
          subtitle="장부 책장 & 3대 뷰(타임라인/카테고리/캘린더) & SSOT 원장 관리"
          actions={
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setNewLedgerModalOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm cursor-pointer transition-all active:scale-95 whitespace-nowrap shrink-0"
                title="새 장부 개설하기"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>새 장부 개설</span>
              </button>
            </div>
          }
        />
      </section>


      <LedgerBookshelfSection state={state} />

      {/* ==================================================================== */}
      {/* 5. 거래 내역 리스트 & 새 거래 등록 메인 액션 */}
      {/* ==================================================================== */}
      <div className="p-4 sm:p-6 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-sm space-y-6">
        {/* ==================================================================== */}
        {/* [시안 B] 3대 대메뉴 덱 탭 헤더: [지출(일반/명세)] · [수입(고정/통장)] · [분석(일간/명세Bento)] */}
        {/* ==================================================================== */}
        {/* ==================================================================== */}
        {/* 2대 대메뉴 대축: [1. ✍️ 장부작성 (수입·지출)] · [2. 📊 분석 (현황·보고서)] */}
        {/* ==================================================================== */}
        <div className="space-y-3.5 border-b border-slate-100 dark:border-zinc-800 pb-4">
          {/* Level 1: 2대 대축 (장부작성 vs 분석) 스위치 & Level 2 툴바 */}
          <div className="flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-2.5 sm:gap-3">
            <ElmSld03
              showNavButtons={false}
              className="w-full 2xl:w-auto"
              innerClassName="items-center gap-1.5 sm:gap-2 bg-slate-100 dark:bg-zinc-800/90 p-1.5 rounded-2xl border border-slate-200 dark:border-zinc-700/80 shrink-0 max-w-full py-1.5 flex-nowrap"
            >
              {/* 축 1: 장부작성 */}
              <button
                type="button"
                onClick={() => {
                  setMainAxisTab('WRITE');
                  setActiveDeckTab(writeSubTab);
                }}
                className={`flex items-center gap-2 px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  mainAxisTab === 'WRITE'
                    ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs border border-indigo-100 dark:border-indigo-900/50'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>장부작성 (수입·지출)</span>
                <span className="px-1.5 py-0.2 rounded-full bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 text-[10px] font-mono font-bold shrink-0">
                  {currentTransactions.length}건
                </span>
              </button>

              {/* 축 2: 분석 */}
              <button
                type="button"
                onClick={() => {
                  setMainAxisTab('ANALYSIS');
                  setActiveDeckTab('ANALYTICS');
                }}
                className={`flex items-center gap-2 px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  mainAxisTab === 'ANALYSIS'
                    ? 'bg-white dark:bg-zinc-900 text-purple-600 dark:text-purple-400 shadow-xs border border-purple-100 dark:border-purple-900/50'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <PieChart className="w-4 h-4 text-purple-500 shrink-0" />
                <span>분석 (현황·보고서)</span>
                {isDirtyAggregation && (
                  <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black animate-pulse shrink-0">
                    재집계 필요
                  </span>
                )}
              </button>
            </ElmSld03>

            {/* Level 2 툴바 & 특화 도구 (가로넓이 초과 시 앞의 장부작성, 분석 버튼 다음줄로 [카드명세서대사, 고정수입관리, 통장내역일괄등록, ?] 한줄 버튼 표시 배치) */}
            {mainAxisTab === 'WRITE' ? (
              <ElmSld03
                showNavButtons={false}
                className="w-full 2xl:w-auto"
                innerClassName="justify-start 2xl:justify-end py-1 flex-nowrap"
              >
                {/* 특화 도구 1: 카드명세서 대사 서브시트 토글 */}
                <button
                  type="button"
                  onClick={() =>
                    setActiveSpecialSheet((prev) => (prev === 'STATEMENT' ? 'NONE' : 'STATEMENT'))
                  }
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap flex items-center gap-1.5 ${
                    activeSpecialSheet === 'STATEMENT'
                      ? 'bg-indigo-600 text-white shadow-xs font-black'
                      : 'bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-zinc-700'
                  }`}
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>카드명세서 대사</span>
                  {statementIntakeReviews.some((r) => r.needsReview) && (
                    <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" title="수집 검토 필요 건 존재" />
                  )}
                </button>

                {/* 특화 도구 2: 고정수입 관리 독립 팝업 오픈 (요구사항 3) */}
                <button
                  type="button"
                  onClick={() => setFixedIncomeModalOpen(true)}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap flex items-center gap-1.5 bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-zinc-700 hover:text-emerald-600 dark:hover:text-emerald-400"
                >
                  <Bell className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>고정수입 관리</span>
                  <span className="px-1.5 py-0.2 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[10px] font-mono">
                    {fixedIncomeRules.length}건
                  </span>
                </button>

                {/* 특화 도구 3: 통장 엑셀 일괄등록 모달 오픈 */}
                <button
                  type="button"
                  onClick={() => setBankImportModalOpen(true)}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>통장내역 일괄등록</span>
                </button>

                {/* [ELM-HLP-01] 반응형 기능안내 [?] 팝업레이어 토큰 적용 */}
                <ElmHlp01
                  title="통합 시계열 원장 (Cash Flow) 안내"
                  buttonText="원장 안내"
                  tooltip="시계열 통합 원장 및 3대 원칙 안내보기"
                  colorScheme="indigo"
                  align="right"
                >
                  <p className="text-[11px] leading-relaxed">
                    수입과 지출, 자산이동의 모든 입출금 흐름을 하나의 시간 순서대로 파악할 수 있는 단일 진실 공급원(SSOT)입니다.
                  </p>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#141720] text-[10.5px] space-y-1 font-medium border border-slate-100 dark:border-[#1e2029]">
                    <div className="flex items-start gap-1">
                      <span className="text-pink-600 dark:text-pink-400 font-bold shrink-0">① 지출:</span>
                      <span>모임/개인 배타적 귀속 원칙 준수</span>
                    </div>
                    <div className="flex items-start gap-1">
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold shrink-0">② 수입:</span>
                      <span>확정 입금 및 정기 고정수입 자동 집계</span>
                    </div>
                    <div className="flex items-start gap-1">
                      <span className="text-purple-600 dark:text-purple-400 font-bold shrink-0">③ 자산이동:</span>
                      <span>생활비 왜곡 방지를 위해 순수 지출에서 배타적 제외</span>
                    </div>
                  </div>
                </ElmHlp01>
              </ElmSld03>
            ) : (
              <ElmSld03
                showNavButtons={false}
                className="w-full 2xl:w-auto"
                innerClassName="justify-start 2xl:justify-end py-1 flex-nowrap"
              >
                <div className="flex items-center bg-slate-100 dark:bg-zinc-800 p-1 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setAnalysisSubTab('STATUS');
                      setActiveDeckTab('ANALYTICS');
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                      analysisSubTab === 'STATUS'
                        ? 'bg-white dark:bg-zinc-900 text-purple-600 dark:text-purple-400 shadow-2xs font-black'
                        : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <PieChart className="w-3.5 h-3.5 text-purple-500" />
                    <span>현황 (타임라인)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAnalysisSubTab('REPORT');
                      setActiveDeckTab('ANALYTICS');
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                      analysisSubTab === 'REPORT'
                        ? 'bg-white dark:bg-zinc-900 text-purple-600 dark:text-purple-400 shadow-2xs font-black'
                        : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5 text-purple-500" />
                    <span>보고서 (이력)</span>
                    <span className="px-1.5 py-0.2 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 text-[10px] font-mono font-bold">
                      {analysisReports.length}건
                    </span>
                  </button>
                </div>
              </ElmSld03>
            )}
          </div>

          {mainAxisTab === 'ANALYSIS' && analysisSubTab === 'STATUS' && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100 dark:border-zinc-800/80">
              <ElmSld03
                showNavButtons={false}
                className="w-full sm:w-auto"
                innerClassName="items-center gap-2 py-0.5 flex-nowrap"
              >
                <span className="text-xs font-bold text-purple-700 dark:text-purple-300 shrink-0 whitespace-nowrap">
                  현황 집계 기간:
                </span>
                <div className="flex items-center bg-slate-100 dark:bg-zinc-800 p-0.5 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs shrink-0">
                  {(['MONTH', 'QUARTER', 'YEAR'] as const).map((period) => (
                    <button
                      key={period}
                      type="button"
                      onClick={() => setAnalyticsPeriod(period)}
                      className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                        analyticsPeriod === period
                          ? 'bg-white dark:bg-zinc-900 text-purple-600 dark:text-purple-400 shadow-2xs'
                          : 'text-slate-500 hover:text-slate-900 dark:text-zinc-400'
                      }`}
                    >
                      {period === 'MONTH' ? '월간 (10월)' : period === 'QUARTER' ? '분기 (4Q)' : '연간 (2026)'}
                    </button>
                  ))}
                </div>
              </ElmSld03>

              {isDirtyAggregation && (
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
                  className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 active:scale-95 text-slate-950 font-black text-xs flex items-center gap-1 cursor-pointer shadow-xs disabled:opacity-50 shrink-0 whitespace-nowrap"
                  title="과거 데이터 변동에 따른 온디맨드 경량 재집계"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${recalculating ? 'animate-spin' : ''}`} />
                  <span>{recalculating ? '집계 중...' : '재집계 실행'}</span>
                </button>
              )}
            </div>
          )}

          {mainAxisTab === 'ANALYSIS' && analysisSubTab === 'REPORT' && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-100 dark:border-zinc-800/80">
              <div className="text-xs text-slate-600 dark:text-zinc-400">
                <strong>보고서 관리:</strong> 분석 처리 결과의 스냅샷 이력을 관리하고 최신 원장 데이터로 재수집을 수행합니다.
              </div>
              <button
                type="button"
                onClick={handleRecollectAndCreateReport}
                disabled={isRecollecting}
                className="px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 active:scale-95 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50 shrink-0 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRecollecting ? 'animate-spin' : ''}`} />
                <span>{isRecollecting ? '데이터 재수집 중...' : '🔄 최신 데이터 재수집 & 새 보고서 생성'}</span>
              </button>
            </div>
          )}
        </div>


        <LedgerWriteTabSection state={state} />

        <LedgerAnalysisTabSection state={state} />
      </div>

      {/* ==================================================================== */}
      {/* 8대 핵심 독립 모달 레이어 (src/widgets/ledger/modals/ 모듈화) */}
      {/* ==================================================================== */}
      {/* 1. Bento 멀티증빙 원자 대사 및 고해상도 라이트박스 뷰어 모달 */}
      <LedgerProofReconcileModal
        selectedTx={selectedTxForProofs}
        onClose={() => {
          setSelectedTxForProofs(null);
          setSelectedProofItemId(null);
        }}
        currentLedger={currentLedger}
        onCopyNotice={setNoticeMessage}
      />

      {/* 2. [3.2.2 보고서] 분석 스냅샷 상세 열람 모달 */}
      <LedgerReportDetailModal
        report={selectedReportDetail}
        onClose={() => setSelectedReportDetail(null)}
        onExportPdf={(rep) => {
          setNoticeMessage(`✓ [${rep.version}] 보고서가 PDF/인쇄 형식으로 변환되었습니다.`);
        }}
      />

      {/* 3. 모아보고 금전관리 3대 원칙 안내 레이어 모달 */}
      <LedgerDomainPrinciplesModal
        isOpen={infoModalOpen}
        onClose={() => setInfoModalOpen(false)}
      />

      {/* 4. 참여자 관리 및 RBAC 권한 설정 바텀시트 / 모달 */}
      <LedgerMemberManageModal
        isOpen={memberModalOpen}
        onClose={() => setMemberModalOpen(false)}
        currentLedger={currentLedger}
        members={currentMembers}
        canManageMembers={canManageMembers}
        onRoleChange={handleRoleChange}
        onRemoveMember={handleRemoveMember}
        onAddMember={handleAddMemberDirect}
      />

      {/* 5. 새 거래(수입/지출/자산이동) 등록 모달 */}
      <LedgerNewTransactionModal
        isOpen={newTxModalOpen}
        onClose={() => setNewTxModalOpen(false)}
        currentLedger={currentLedger}
        initialType={newTxType}
        onAddTransaction={(tx) => {
          setTransactionsMap((prev) => ({
            ...prev,
            [activeLedgerId]: [tx, ...(prev[activeLedgerId] || [])],
          }));
          setNoticeMessage(
            `✓ "${currentLedger.title}"에 ${tx.type === "EXPENSE" ? "지출" : tx.type === "INCOME" ? "수입" : "자산이동"} 내역(₩${tx.amount.toLocaleString()})이 성공적으로 기록되었습니다.`
          );
        }}
        onAddFixedIncomeRule={(rule) => {
          setFixedIncomeRules((prev) => [...prev, rule]);
        }}
        onNotice={setNoticeMessage}
      />

      {/* 6. 고정수입 관리 & 자동 입금 규칙 전용 독립 팝업 모달 */}
      <LedgerFixedIncomeModal
        isOpen={fixedIncomeModalOpen}
        rules={fixedIncomeRules}
        onClose={() => setFixedIncomeModalOpen(false)}
        currentLedgerTitle={currentLedger.title}
        currentLedgerId={currentLedger.id}
        onSaveRule={handleSaveRuleDirect}
        onDeleteRule={handleDeleteRule}
        onToggleNotify={(ruleId) => {
          setFixedIncomeRules((prev) =>
            prev.map((r) => (r.id === ruleId ? { ...r, notifyEnabled: !r.notifyEnabled } : r))
          );
          setNoticeMessage("✓ 고정수입 알림 상태가 변경되었습니다.");
        }}
        onCopyNotice={setNoticeMessage}
      />

      {/* 7. 카드 이용대금 명세서 등록정보 편집 및 보정 모달 */}
      <LedgerStatementEditModal
        isOpen={statementEditModalOpen}
        statement={activeEditingStatement}
        onClose={() => setStatementEditModalOpen(false)}
        onSave={(updated) => {
          setStatementIntakeReviews((prev) =>
            prev.map((item) => (item.id === updated.id ? updated : item))
          );
          setActiveEditingStatement(null);
          setStatementEditModalOpen(false);
          setNoticeMessage(`✓ [${updated.cardName}] 명세서 보정 정보가 안전하게 저장되었습니다.`);
        }}
      />

      {/* 8. 통장 거래내역 일괄등록 및 대사 관리 팝업 모달 */}
      <LedgerBankImportModal
        isOpen={bankImportModalOpen}
        onClose={() => setBankImportModalOpen(false)}
        bankParsedItems={bankParsedItems}
        registeredBankAccounts={registeredBankAccounts}
        detectedAutoAccount={detectedAutoAccount}
        unregisteredAccounts={unregisteredAccounts}
        onSimulateBankUpload={handleSimulateBankUpload}
        onSyncRefresh={() => setNoticeMessage("✓ 최신 계좌 거래내역을 성공적으로 동기화하였습니다.")}
        onRegisterNewAccount={handleRegisterNewAccount}
        onMapToPrimaryAccount={handleMapToPrimaryAccount}
        onToggleSelectAll={() => {
          const allSelected = bankParsedItems.length > 0 && bankParsedItems.every((i) => i.selected);
          handleToggleSelectAllBankItems(!allSelected);
        }}
        onToggleSelectItem={handleToggleBankItemSelect}
        onUpdateBankItem={(id, field, value) => {
          handleUpdateBankItem(id, field, value);
        }}
        onBatchImport={handleBatchImportBankTransactions}
      />

      {/* 9. 새 장부 개설 모달 (회계 프로세스 & 디자인 설정) */}
      <LedgerNewLedgerModal
        isOpen={newLedgerModalOpen}
        onClose={() => setNewLedgerModalOpen(false)}
        onCreateLedger={(newBook) => {
          setLedgers((prev) => [newBook, ...prev]);
          setActiveLedgerId(newBook.id);
          setMembersMap((prev) => ({
            ...prev,
            [newBook.id]: [
              {
                id: `m-${Date.now()}`,
                name: "모아 호스트(나)",
                role: "OWNER",
                isGuest: false,
                joinedAt: new Date().toISOString().slice(0, 10),
                avatar: "👨‍💼",
              },
            ],
          }));
          setTransactionsMap((prev) => ({
            ...prev,
            [newBook.id]: [],
          }));
          setNoticeMessage(`✓ 새 장부 "${newBook.title}"이(가) 책꽂이에 등록되었습니다.`);
        }}
      />

      {/* 10. 북커버 및 색상 변경 모달 */}
      <LedgerEditCoverModal
        isOpen={editCoverModalOpen}
        onClose={() => setEditCoverModalOpen(false)}
        initialTitle={editCoverTitle}
        initialDesignStyle={editCoverDesignStyle}
        initialColor={editCoverColor}
        onSave={({ title, designStyle, color }) => {
          setLedgers((prev) =>
            prev.map((book) =>
              book.id === editingLedgerId
                ? {
                    ...book,
                    title,
                    designStyle,
                    customCoverColor: color,
                  }
                : book
            )
          );
          setEditCoverModalOpen(false);
          setNoticeMessage(`✓ 장부 북커버 디자인이 성공적으로 업데이트되었습니다.`);
        }}
      />
    </div>
  );
};
