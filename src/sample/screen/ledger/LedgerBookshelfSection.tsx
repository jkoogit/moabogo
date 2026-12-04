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

interface LedgerBookshelfSectionProps {
  state: LedgerDetailState;
}

export const LedgerBookshelfSection: React.FC<LedgerBookshelfSectionProps> = ({ state }) => {
  const {
    activeLedgerId,
    bookStackRef,
    canManageMembers,
    countByType,
    currentLedger,
    currentMembers,
    currentUserRole,
    displayedLedgers,
    dragOverIndex,
    draggedIndex,
    filteredTransactions,
    fixedIncomeRules,
    handleDragEnd,
    handleDragOver,
    handleDragStart,
    handleDrop,
    handleOpenEditCover,
    handleScrollBooks,
    handleToggleAll,
    handleToggleReopen,
    handleToggleType,
    handleTouchEnd,
    handleTouchMove,
    handleTouchStart,
    isAllSelected,
    isBookshelfOpen,
    isLedgerClosed,
    ledgers,
    overallMaxBalance,
    selectedTypes,
    setActiveLedgerId,
    setCurrentUserRole,
    setDragOverIndex,
    setIsBookshelfOpen,
    setMemberModalOpen,
    setNewLedgerModalOpen,
    setNoticeMessage,
    setViewClosingStatement,
    stats,
    viewClosingStatement,
    visibleLedgers,
    bookshelfCompact,
    toggleBookshelfCompact
  } = state;

  return (
    <>
      {/* ==================================================================== */}
      {/* 2. 가계부 책꽂이: 사용자 이미지 기반 카툰 북 스택 (그림처럼 차곡차곡 쌓인 책 더미) */}
      {/* ==================================================================== */}
      <div
        data-bookshelf-density={bookshelfCompact ? 'compact' : 'standard'}
        style={{
          paddingTop: 'var(--moa-bookshelf-pt)',
          paddingBottom: 'var(--moa-bookshelf-pb)',
        }}
        className="relative landscape:py-1 px-1 sm:px-4 transition-all"
      >
        {/* 상단 장부책장 반응형 헤더 (모바일 360px 맞춤 2단 정렬 및 터치영역 확보) */}
        <div
          style={{ rowGap: 'var(--moa-bookshelf-gap)' }}
          className="flex flex-col pb-2 mb-1.5 border-b border-stone-200 dark:border-stone-800"
        >
          {/* 1행: 타이틀 및 컨트롤러 (모바일: 타이틀+건수 & 스크롤버튼 / sm: 1열 전체배치) */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 w-full">
            {/* 타이틀 및 건수 뱃지 */}
            <div className="flex items-center justify-between sm:justify-start gap-2 w-full sm:w-auto">
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-extrabold text-sm sm:text-base text-stone-900 dark:text-stone-100 font-sans tracking-tight">
                  장부책장
                </span>
                <span
                  className="text-[11px] sm:text-xs font-mono px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 font-black shadow-2xs whitespace-nowrap"
                  title="현재 노출된 장부 건수 / 전체 건수"
                >
                  {(() => {
                    const totalCount = ledgers.length;
                    const currentDisplayedCount = isBookshelfOpen ? visibleLedgers.length : 1;
                    return currentDisplayedCount === totalCount ? `${totalCount}건` : `${currentDisplayedCount}/${totalCount}건`;
                  })()}
                </span>
              </div>

              {/* 모바일에서만 우측에 표시되는 방향 이동 버튼 (스택 스크롤) */}
              {isBookshelfOpen && visibleLedgers.length > 1 && (
                <div className="flex sm:hidden items-center gap-0.5 bg-stone-100 dark:bg-stone-800 p-0.5 rounded-xl border border-stone-300 dark:border-stone-700 shadow-2xs">
                  <button
                    type="button"
                    onClick={() => handleScrollBooks('UP')}
                    className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 transition-all cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
                    title="스택 위로 스크롤"
                  >
                    <ChevronUp className="w-3.5 h-3.5 stroke-[2.5]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleScrollBooks('DOWN')}
                    className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 transition-all cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
                    title="스택 아래로 스크롤"
                  >
                    <ChevronDown className="w-3.5 h-3.5 stroke-[2.5]" />
                  </button>
                </div>
              )}
            </div>

            {/* 통합 컨트롤러 (모바일: 2행 가로 100% 2단 분할 버튼 / sm: 인라인 우측 정렬) */}
            <div className="flex items-center gap-1.5 sm:gap-2 w-full sm:w-auto flex-wrap">
              <button
                type="button"
                onClick={toggleBookshelfCompact}
                aria-pressed={bookshelfCompact}
                className={`min-h-[44px] px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all whitespace-nowrap shrink-0 ${
                  bookshelfCompact
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                    : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 border-stone-300 dark:border-stone-700 hover:border-indigo-400'
                }`}
                title="가계부 책꽂이 컴팩트 밀도 모드 전환"
              >
                {bookshelfCompact ? (
                  <Maximize2 className="w-3.5 h-3.5" />
                ) : (
                  <Minimize2 className="w-3.5 h-3.5" />
                )}
                <span>{bookshelfCompact ? '기본 밀도' : '컴팩트'}</span>
              </button>
              {/* 새 장부 등록 버튼 (모바일 min-h-[44px] 터치 영역 보장) */}
              <button
                type="button"
                onClick={() => setNewLedgerModalOpen(true)}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1 sm:gap-1.5 px-3 py-1.5 sm:py-1 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white transition-all shadow-2xs cursor-pointer select-none whitespace-nowrap active:scale-95 min-h-[44px]"
                title="새 장부 개설하기"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>새 장부</span>
              </button>

              {/* 책장 열기 / 닫기 버튼 (모바일 min-h-[44px] 터치 영역 보장) */}
              <button
                type="button"
                onClick={() => setIsBookshelfOpen((prev) => !prev)}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1 sm:gap-1.5 px-3 py-1.5 sm:py-1 text-xs font-bold rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 transition-all shadow-2xs cursor-pointer select-none whitespace-nowrap active:scale-95 min-h-[44px]"
                title={isBookshelfOpen ? "책장을 닫고 선택한 장부만 표시합니다" : "책장을 열어 전체 장부를 표시합니다"}
              >
                {isBookshelfOpen ? (
                  <>
                    <BookOpen className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 stroke-[2.2]" />
                    <span>책장 닫기</span>
                  </>
                ) : (
                  <>
                    <Book className="w-3.5 h-3.5 text-stone-500 dark:text-stone-400 stroke-[2.2]" />
                    <span>책장 열기</span>
                  </>
                )}
              </button>

              {/* 데스크톱 방향 이동 버튼 */}
              {isBookshelfOpen && visibleLedgers.length > 1 && (
                <div className="hidden sm:flex items-center gap-0.5 bg-stone-100 dark:bg-stone-800 p-0.5 rounded-xl border border-stone-300 dark:border-stone-700 shadow-2xs">
                  <button
                    type="button"
                    onClick={() => handleScrollBooks('UP')}
                    className="p-1 rounded-lg hover:bg-white dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 transition-all cursor-pointer"
                    title="스택 위로 스크롤"
                  >
                    <ChevronUp className="w-3 sm:w-3.5 h-3 sm:h-3.5 stroke-[2.5]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleScrollBooks('DOWN')}
                    className="p-1 rounded-lg hover:bg-white dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 transition-all cursor-pointer"
                    title="스택 아래로 스크롤"
                  >
                    <ChevronDown className="w-3 sm:w-3.5 h-3 sm:h-3.5 stroke-[2.5]" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* 2행: 장부구분(전체, 개인, 장기, 단기) 필터 (ElmSld03 공통 슬라이드드래그휠 전파차단 토큰 적용) */}
          <div className="w-full flex items-center justify-start">
            <ElmSld03
              showNavButtons={false}
              className="w-full"
              innerClassName="items-center justify-start gap-1.5 py-0.5"
            >
              {/* 전체 뱃지 */}
              <button
                type="button"
                onClick={handleToggleAll}
                className={`px-3 py-1 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shrink-0 border select-none ${
                  isAllSelected
                    ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 ring-2 ring-stone-900/30 shadow-xs font-black'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-500 dark:text-stone-400 border-stone-200 dark:border-stone-700 hover:bg-stone-200 dark:hover:bg-stone-700'
                }`}
                title="모든 장부 유형 선택/해제"
              >
                <span>전체</span>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                    isAllSelected
                      ? 'bg-white/20 text-white'
                      : 'bg-stone-200 dark:bg-stone-700 text-stone-500 dark:text-stone-400'
                  }`}
                >
                  {countByType.ALL}
                </span>
              </button>

              {/* 개인 뱃지 */}
              <button
                type="button"
                onClick={() => handleToggleType('PERSONAL')}
                className={`px-3 py-1 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shrink-0 border select-none ${
                  selectedTypes.PERSONAL
                    ? 'bg-indigo-600 text-white ring-2 ring-indigo-600/30 shadow-xs font-black'
                    : 'bg-stone-100 dark:bg-stone-800/60 text-stone-400 dark:text-stone-500 border border-dashed border-stone-300 dark:border-stone-700 opacity-60 hover:opacity-90'
                }`}
                title="개인 장부 노출/숨김 토글"
              >
                <span>개인</span>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                    selectedTypes.PERSONAL
                      ? 'bg-white/20 text-white'
                      : 'bg-stone-200/80 dark:bg-stone-700/80 text-stone-400 dark:text-stone-500'
                  }`}
                >
                  {countByType.PERSONAL}
                </span>
              </button>

              {/* 장기 뱃지 */}
              <button
                type="button"
                onClick={() => handleToggleType('GROUP')}
                className={`px-3 py-1 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shrink-0 border select-none ${
                  selectedTypes.GROUP
                    ? 'bg-emerald-600 text-white ring-2 ring-emerald-600/30 shadow-xs font-black'
                    : 'bg-stone-100 dark:bg-stone-800/60 text-stone-400 dark:text-stone-500 border border-dashed border-stone-300 dark:border-stone-700 opacity-60 hover:opacity-90'
                }`}
                title="장기 모임 장부 노출/숨김 토글"
              >
                <span>장기</span>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                    selectedTypes.GROUP
                      ? 'bg-white/20 text-white'
                      : 'bg-stone-200/80 dark:bg-stone-700/80 text-stone-400 dark:text-stone-500'
                  }`}
                >
                  {countByType.GROUP}
                </span>
              </button>

              {/* 단기 뱃지 */}
              <button
                type="button"
                onClick={() => handleToggleType('INSTANCE')}
                className={`px-3 py-1 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shrink-0 border select-none ${
                  selectedTypes.INSTANCE
                    ? 'bg-amber-600 text-white ring-2 ring-amber-600/30 shadow-xs font-black'
                    : 'bg-stone-100 dark:bg-stone-800/60 text-stone-400 dark:text-stone-500 border border-dashed border-stone-300 dark:border-stone-700 opacity-60 hover:opacity-90'
                }`}
                title="단기 모임 장부 노출/숨김 토글"
              >
                <span>단기</span>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                    selectedTypes.INSTANCE
                      ? 'bg-white/20 text-white'
                      : 'bg-stone-200/80 dark:bg-stone-700/80 text-stone-400 dark:text-stone-500'
                  }`}
                >
                  {countByType.INSTANCE}
                </span>
              </button>
            </ElmSld03>
          </div>
        </div>

        {/* 2-1. 순수 일러스트레이션 책 더미 뷰포트 (배경 없이 책 그림들이 차곡차곡 포개져 쌓임) */}
        <div className="relative pt-6 pb-4 px-1 sm:px-4">
          {/* 세로 스크롤 컨테이너 (많은 책이 쌓여도 매끄럽게 탐색) */}
          <div
            ref={bookStackRef}
            className="max-h-[480px] landscape:max-h-[290px] overflow-y-auto pl-1 pr-1 sm:px-3 pt-3 pb-5 landscape:pt-2 landscape:pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden scroll-smooth"
          >
            {displayedLedgers.length === 0 ? (
              <div className="py-12 text-center text-stone-500 dark:text-stone-400 font-bold text-sm bg-stone-50 dark:bg-stone-900/50 rounded-2xl border border-dashed border-stone-300 dark:border-stone-700">
                선택한 구분의 장부가 없습니다.
              </div>
            ) : (
              displayedLedgers.map((book, idx) => {
                // [요구사항 1] 보이는 장부가 아닌 '전체 장부(ledgers)' 기준의 두께 비율 계산 (최고 금액은 2배 두께)
                const thickness = getThicknessScale(book.balance, overallMaxBalance);
                const isDragging = draggedIndex === idx;
                const isDragOver = dragOverIndex === idx && draggedIndex !== idx;

                return (
                  <div
                    key={book.id}
                    data-book-index={idx}
                    onDragOver={(e) => isBookshelfOpen && handleDragOver(idx, e)}
                    onDragLeave={() => {
                      if (dragOverIndex === idx) setDragOverIndex(null);
                    }}
                    onDrop={(e) => isBookshelfOpen && handleDrop(idx, e)}
                    className={`relative select-none group/row transition-all duration-200 ease-out flex items-center gap-2 sm:gap-3 ${
                      idx > 0 ? '-mt-[28px] xs:-mt-[30px] sm:-mt-[22px]' : ''
                    } ${isDragging ? 'opacity-55 scale-[1.01] z-50' : ''} ${
                      isDragOver ? 'ring-2 ring-amber-400 ring-offset-2 z-40 rounded-xl' : ''
                    }`}
                    style={{
                      zIndex: isDragging ? 60 : book.id === activeLedgerId ? 50 : displayedLedgers.length - idx + 10,
                    }}
                  >
                    {/* [요구사항 4] 책 순서변경 핸들 (책장이 열려있을 때만 순서변경 핸들 활성화, 닫혀있을 때는 선택 표시) */}
                    {isBookshelfOpen ? (
                      <div
                        draggable
                        onDragStart={(e) => handleDragStart(idx, e)}
                        onDragEnd={handleDragEnd}
                        onTouchStart={(e) => handleTouchStart(idx, e)}
                        onTouchMove={handleTouchMove}
                        onTouchEnd={handleTouchEnd}
                        onClick={(e) => e.stopPropagation()}
                        className={`shrink-0 w-8.5 sm:w-10 rounded-xl border-2 border-stone-800 dark:border-stone-700 bg-amber-100 hover:bg-amber-200 dark:bg-stone-800 dark:hover:bg-amber-950/60 shadow-xs flex flex-col items-center justify-center gap-0.5 cursor-grab active:cursor-grabbing select-none transition-all ${
                          isDragging ? 'bg-amber-400 ring-2 ring-stone-900 scale-105 shadow-md' : ''
                        }`}
                        style={{
                          height: `${Math.round(40 * Math.min(1.4, thickness))}px`,
                          minHeight: '38px',
                          maxHeight: '62px',
                        }}
                        title={`[${book.title}] 왼쪽 핸들을 위아래로 드래그하여 순서 변경`}
                      >
                        <GripHorizontal className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-stone-900 dark:text-stone-200 stroke-[2.5]" />
                        <span className="text-[8.5px] sm:text-[9.5px] font-black font-mono text-stone-800 dark:text-stone-300 leading-none">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                      </div>
                    ) : (
                      <div
                        className="shrink-0 w-8.5 sm:w-10 rounded-xl border-2 border-indigo-600 dark:border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 shadow-xs flex flex-col items-center justify-center gap-0.5 select-none"
                        style={{
                          height: `${Math.round(40 * Math.min(1.4, thickness))}px`,
                          minHeight: '38px',
                          maxHeight: '62px',
                        }}
                        title="현재 선택된 장부"
                      >
                        <Bookmark className="w-4 h-4 text-indigo-600 dark:text-indigo-400 fill-indigo-600/40" />
                        <span className="text-[8px] font-black text-indigo-700 dark:text-indigo-300">선택</span>
                      </div>
                    )}

                    {/* 책 이미지 본체 (CartoonStackedBookObject) */}
                    <div className="flex-1 min-w-0">
                      <CartoonStackedBookObject
                        book={book}
                        idx={idx}
                        total={displayedLedgers.length}
                        thicknessScale={thickness}
                        isSelected={book.id === activeLedgerId}
                        isDragging={isDragging}
                        isDragOver={isDragOver}
                        onSelect={() => {
                          setActiveLedgerId(book.id);
                          setNoticeMessage(`✓ "${book.title}" 가계부로 전환되었습니다.`);
                        }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* 2-2. 책 더미 바닥의 자연스러운 접촉 타원 그림자 */}
          <div className="relative mx-auto max-w-[680px] -mt-1 pointer-events-none">
            <div className="h-4 bg-gradient-to-r from-transparent via-stone-900/30 dark:via-black/50 to-transparent blur-sm rounded-full" />
          </div>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* 3. [1번 개선] 선택된 가계부의 속성 바 (책꽂이 아래로 자연스럽게 정렬) */}
      {/* ==================================================================== */}
      {/* ==================================================================== */}
      {/* 3. 선택된 가계부의 회계 속성 바 (단장기, 성격, 마감 상태 & 권한) */}
      {/* ==================================================================== */}
      <div className="p-4 sm:p-4.5 rounded-2xl bg-indigo-50/40 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/40 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3 shadow-2xs">
        {/* 좌측: 현재 선택된 장부 명칭 & 결산 주기 & 회계 분류 뱃지 */}
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Bookmark className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
              {currentLedger.title}
            </span>
            {/* 기간 뱃지 */}
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                currentLedger.periodType === 'SHORT_TERM'
                  ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200'
                  : 'bg-blue-100 text-blue-900 dark:bg-blue-900/60 dark:text-blue-200'
              }`}
            >
              {currentLedger.periodType === 'SHORT_TERM' ? '단기 정산형' : '장기 연속형'}
            </span>
            {/* 성격 뱃지 */}
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                currentLedger.subType === 'POCKET_MONEY'
                  ? 'bg-yellow-100 text-yellow-900 dark:bg-yellow-900/60 dark:text-yellow-200'
                  : 'bg-slate-100 text-slate-800 dark:bg-zinc-800 dark:text-zinc-200'
              }`}
            >
              {currentLedger.subType === 'POCKET_MONEY' ? '용돈기입장' : '일반 가계부'}
            </span>
            {/* 마감 상태 뱃지 */}
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1 ${
                currentLedger.closingStatus === 'OPEN'
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200'
                  : currentLedger.closingStatus === 'SETTLED'
                  ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-200'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200'
              }`}
            >
              {currentLedger.closingStatus === 'OPEN' ? (
                <>
                  <Unlock className="w-3 h-3" /> 진행중 (OPEN)
                </>
              ) : currentLedger.closingStatus === 'SETTLED' ? (
                <>
                  <Lock className="w-3 h-3" /> 정산완료 (SETTLED)
                </>
              ) : (
                <>
                  <Lock className="w-3 h-3" /> 마감보관 (CLOSED)
                </>
              )}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
            {currentLedger.description} · <span className="font-semibold text-slate-700 dark:text-zinc-300">{currentLedger.settlementCycle}</span>
          </p>
        </div>

        {/* 우측: 내 권한 시뮬레이터 & 마감 재오픈 토글 & 참여자 관리 버튼 & 커버색상 (태블릿/모바일 줄바꿈 허용) */}
        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-start lg:justify-end">
          {/* 마감 재오픈 토글 버튼 (방장 권한) */}
          {currentLedger.allowReopen && canManageMembers && (
            <button
              type="button"
              onClick={handleToggleReopen}
              className={`flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold shadow-2xs cursor-pointer transition-all ${
                currentLedger.closingStatus === 'OPEN'
                  ? 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 dark:bg-rose-950/40 dark:border-rose-900 dark:text-rose-300'
                  : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-900 dark:text-emerald-300'
              }`}
              title="장부 마감 상태를 전환합니다"
            >
              {currentLedger.closingStatus === 'OPEN' ? (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  <span>장부 마감하기</span>
                </>
              ) : (
                <>
                  <Unlock className="w-3.5 h-3.5" />
                  <span>장부 재오픈</span>
                </>
              )}
            </button>
          )}

          {/* [우선순위 그룹] 내 권한(소유자) & 사용자관리 묶음 (줄바꿈 허용으로 구역 이탈 원천 차단) */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {/* 내 권한 시뮬레이터 */}
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xs text-xs shrink-0">
              <span className="text-slate-400 font-medium text-[11px]">내 권한:</span>
              <select
                value={currentUserRole}
                onChange={(e) => {
                  setCurrentUserRole(e.target.value as LedgerRole);
                  setNoticeMessage(`내 권한이 [${e.target.value}] 역할로 전환되었습니다.`);
                }}
                className="bg-transparent font-extrabold text-indigo-600 dark:text-indigo-400 text-xs focus:outline-hidden cursor-pointer"
                title="현재 가계부의 권한 전환 시뮬레이션"
              >
                <option value="OWNER">👑 소유자 (OWNER)</option>
                <option value="ADMIN">🛡️ 관리자 (ADMIN)</option>
                <option value="MEMBER">👤 멤버 (MEMBER)</option>
                <option value="VIEWER">👁️ 조회전용 (VIEWER)</option>
                <option value="GUEST">🎭 게스트 (GUEST)</option>
              </select>
            </div>

            {/* 1. 사용자 관리 버튼 */}
            <button
              type="button"
              onClick={() => setMemberModalOpen(true)}
              className="flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-800 dark:text-zinc-200 text-xs font-bold shadow-2xs cursor-pointer transition-colors whitespace-nowrap shrink-0"
              title="장부 참여 멤버 및 권한 관리"
            >
              <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span>사용자 관리 ({currentMembers.length}명)</span>
            </button>
          </div>

          {/* 2. 커버색상 버튼 (줄바꿈 시 소유자·사용자관리 다음선으로 유연하게 배치) */}
          <button
            type="button"
            onClick={() => handleOpenEditCover(currentLedger)}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-800 dark:text-zinc-200 text-xs font-bold shadow-2xs cursor-pointer transition-colors whitespace-nowrap shrink-0"
            title="현재 선택된 장부의 북커버 디자인 및 시그니처 색상 변경"
          >
            <Palette className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span>커버색상</span>
          </button>
        </div>
      </div>

      {/* 3-1. [단기 장부 마감 모드] 정산 마감 보관(Read-Only) 배너 & 최종 결산 영수증 토글 */}
      {isLedgerClosed && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-200 space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Lock className="w-4.5 h-4.5 text-amber-600 shrink-0" />
              <div>
                <span className="font-extrabold text-xs sm:text-sm">
                  정산 및 회계 마감 보관 (Read-Only) 원장
                </span>
                <p className="text-[11px] text-amber-800 dark:text-amber-300">
                  {currentLedger.closedAt && `마감일: ${currentLedger.closedAt} · `}
                  본 장부는 정산이 완료되어 신규 거래 입력이 잠금되었습니다. 최종 결산 영수증을 확인하세요.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setViewClosingStatement(!viewClosingStatement)}
              className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors shadow-xs"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>{viewClosingStatement ? '결산서 접기' : '최종 결산 영수증 보기'}</span>
            </button>
          </div>

          {/* 최종 결산 영수증 뷰어 (펼침 시) */}
          {viewClosingStatement && (
            <div className="mt-3 p-4 rounded-xl bg-white dark:bg-zinc-900 border border-amber-200 dark:border-amber-900/60 text-slate-800 dark:text-zinc-200 space-y-3 animate-in fade-in duration-200">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-2">
                <span className="font-black text-xs sm:text-sm flex items-center gap-1.5 text-amber-800 dark:text-amber-400">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  최종 결산 보고서 (Closing Statement)
                </span>
                <span className="text-[10px] font-mono font-bold text-slate-400">
                  STAMP: MOABOGO-AUDIT-CERTIFIED
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-zinc-800">
                  <span className="text-[10px] text-slate-400 block font-bold">총 지출 정산액</span>
                  <span className="font-mono font-black text-rose-600 text-sm">
                    ₩{stats.pureExpense.toLocaleString()}
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-zinc-800">
                  <span className="text-[10px] text-slate-400 block font-bold">회비/자산이동</span>
                  <span className="font-mono font-black text-purple-600 text-sm">
                    ₩{stats.assetTransfer.toLocaleString()}
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-zinc-800">
                  <span className="text-[10px] text-slate-400 block font-bold">대납 및 차액정산</span>
                  <span className="font-mono font-black text-amber-600 text-sm">
                    ₩{stats.reimbursement.toLocaleString()}
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-zinc-800">
                  <span className="text-[10px] text-slate-400 block font-bold">참여 인원</span>
                  <span className="font-mono font-black text-indigo-600 text-sm">
                    {currentMembers.length}명 전원 완료
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                * 모임 인스턴스 정산 규칙에 따라 모든 참가자의 1/N 분담금 및 차액 송금이 완료되었습니다. 정규 회원 및 게스트 데이터는 보관 규정에 따라 무결성이 보증됩니다.
              </p>
            </div>
          )}
        </div>
      )}

      {/* 3-2. [용돈기입장 모드] 한도 소진율 및 예산 차감 게이지 카드 */}
      {currentLedger.subType === 'POCKET_MONEY' && (
        <div className="p-4 sm:p-5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-300/80 dark:border-amber-800/80 shadow-2xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PiggyBank className="w-5 h-5 text-amber-600" />
              <div>
                <span className="font-black text-xs sm:text-sm text-stone-900 dark:text-stone-100">
                  용돈 한도 및 실시간 소진율 모니터링
                </span>
                <p className="text-[11px] text-stone-600 dark:text-stone-400">
                  월간 지정 한도 내에서 지출을 통제하며, 부모 가계부에서 TRANSFER 1:1 페어링으로 충전됩니다.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-extrabold px-2.5 py-1 rounded-lg bg-amber-200 dark:bg-amber-900 text-amber-950 dark:text-amber-100">
                소진율 {Math.round(((currentLedger.spentAmount || 0) / (currentLedger.budgetCap || 1)) * 100)}%
              </span>
            </div>
          </div>

          {/* 프로그레스 바 */}
          <div className="space-y-1">
            <div className="w-full h-3 rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden p-0.5 border border-stone-300 dark:border-stone-700">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 transition-all duration-500"
                style={{
                  width: `${Math.min(100, Math.round(((currentLedger.spentAmount || 0) / (currentLedger.budgetCap || 1)) * 100))}%`,
                }}
              />
            </div>
            <div className="flex justify-between text-[11px] font-mono text-stone-500 dark:text-stone-400">
              <span>누적 지출: ₩{(currentLedger.spentAmount || 0).toLocaleString()}</span>
              <span>월 한도: ₩{(currentLedger.budgetCap || 0).toLocaleString()}</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1 text-center text-xs">
            <div className="p-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-stone-800">
              <span className="text-[10px] text-stone-400 block font-bold">용돈 한도</span>
              <span className="font-mono font-black text-stone-900 dark:text-white">
                ₩{(currentLedger.budgetCap || 0).toLocaleString()}
              </span>
            </div>
            <div className="p-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-stone-800">
              <span className="text-[10px] text-stone-400 block font-bold">사용 금액</span>
              <span className="font-mono font-black text-rose-600">
                ₩{(currentLedger.spentAmount || 0).toLocaleString()}
              </span>
            </div>
            <div className="p-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-stone-800">
              <span className="text-[10px] text-stone-400 block font-bold">남은 용돈</span>
              <span className="font-mono font-black text-emerald-600">
                ₩{(currentLedger.balance || 0).toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* 4. [2.1 고정정보] (총잔액, 수입합계, 지출합계) + [2.2 유동정보 서류철 인덱스 슬라이드 배너] */}
      {/* ==================================================================== */}
      <div className="space-y-3.5">
        {/* 2.1 고정정보: 3대 핵심 회계 지표 (총 잔액, 수입 합계, 지출 합계) - 항상 표시 */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
          {/* 고정 1: 총 잔액 */}
          <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xs space-y-1">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-xs font-bold text-slate-600 dark:text-zinc-400">
                {currentLedger.subType === 'POCKET_MONEY' ? '현재 잔여 용돈' : '가계부 총 잔액'}
              </span>
              <Wallet className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="font-mono text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
              ₩{currentLedger.balance.toLocaleString()}
            </div>
            <div className="text-[10.5px] text-emerald-600 font-semibold truncate flex items-center gap-1">
              <Check className="w-3 h-3 stroke-[2.5]" />
              <span>단일 귀속 계좌 연동 중</span>
            </div>
          </div>

          {/* 고정 2: 수입 합계 금액 */}
          <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xs space-y-1">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                수입 합계 금액
              </span>
              <TrendingUp className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="font-mono text-xl sm:text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
              +₩{stats.income.toLocaleString()}
            </div>
            <div className="text-[10.5px] text-slate-500 font-medium truncate flex items-center justify-between">
              <span>고정 {fixedIncomeRules.length}건 + 통장/일반</span>
              <span className="text-[10px] font-mono font-bold text-emerald-600">입금 확정</span>
            </div>
          </div>

          {/* 고정 3: 지출 합계 금액 (부드러운 분홍 테마 적용) */}
          <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xs space-y-1">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-xs font-bold text-pink-700 dark:text-pink-400">
                지출 합계 금액
              </span>
              <TrendingDown className="w-4 h-4 text-pink-500" />
            </div>
            <div className="font-mono text-xl sm:text-2xl font-extrabold text-pink-600 dark:text-pink-400">
              -₩{stats.pureExpense.toLocaleString()}
            </div>
            <div className="text-[10.5px] text-slate-500 font-medium truncate flex items-center justify-between">
              <span>자산이동 제외 순수 소비</span>
              <span className="text-[10px] font-mono font-bold text-pink-500">
                {filteredTransactions.filter((t) => t.type === 'EXPENSE').length}건 집계
              </span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
