import React, { useState, useMemo } from 'react';
import {
  ElmTyp01,
  ElmInp01,
  ElmSel01,
  ElmFlt01,
  ElmStt01,
  ElmChk01,
  ElmBsh01,
} from '../../shared/ui';
import {
  Coins,
  Send,
  Calendar,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Plus,
  ExternalLink,
  RotateCcw,
  AlertCircle,
  X,
  CreditCard,
  ChevronLeft,
  ArrowUpRight,
  ArrowDownLeft,
  PieChart,
  User,
  Sparkles,
  TrendingUp,
  Receipt,
  Wallet,
  Check,
  Smartphone,
  BookOpen,
  HelpCircle,
} from 'lucide-react';

// 가계부 메타데이터 인터페이스
export interface LedgerRef {
  id: string;
  name: string;
  type: 'GROUP' | 'INSTANCE';
  icon: string;
  badgeColor: string;
  members: string[];
}

export interface RepaymentRecord {
  id: string;
  date: string;
  amount: number;
  method: string;
}

export interface DemandedMoneyItem {
  id: string;
  ledgerId?: string; // 미지급 시 미정, 지급 시 부모/관리자가 확정
  ledgerName?: string;
  requester: string;
  amount: number;
  reason: string;
  deductAllowance: boolean;
  status: 'APPROVED' | 'PAID' | 'REJECTED';
  date: string;
  category: string;
}

export interface LoanMoneyItem {
  id: string;
  ledgerId: string; // 이미 지급된 대여금은 가계부 확정 상태
  ledgerName: string;
  debtor: string;
  amount: number;
  repaid: number;
  remaining: number;
  dueDate: string;
  status: 'PENDING' | 'PARTIAL_PAID' | 'COMPLETED';
  type: string;
  history: RepaymentRecord[];
}

// 모아보고 등록 가계부 목록 (SSOT: 가계부 = 회계 경계선)
export const AVAILABLE_LEDGERS: LedgerRef[] = [
  {
    id: 'led-family',
    name: '우리집 생활비 가계부',
    type: 'GROUP',
    icon: '🏠',
    badgeColor: 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
    members: ['구본영(나)', '이서영(배우자)', '구민우(자녀)'],
  },
  {
    id: 'led-vacation',
    name: '2026 가족 제주여행',
    type: 'INSTANCE',
    icon: '🏖️',
    badgeColor: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    members: ['구본영(나)', '이서영(배우자)', '구민우(자녀)', '박준혁(동창)'],
  },
  {
    id: 'led-relatives',
    name: '친가·외가 명절모임',
    type: 'INSTANCE',
    icon: '👨‍👩‍👧‍👦',
    badgeColor: 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
    members: ['구본영(나)', '이서영(배우자)', '구민우(자녀)', '박준혁(동창)'],
  },
];

import { useMoneyTransferState } from './money/useMoneyTransferState';
import { MoneyTransferModals } from './money/MoneyTransferModals';

export const SCR_MON_01_모아머니이동관리: React.FC<{ onBack?: () => void }> = ({ onBack }) => {
  const state = useMoneyTransferState();
  const {
    availableMembers,
    balanceSheet,
    feedbackNotice,
    filteredDemanded,
    filteredLoans,
    getLedgerBadge,
    handleOpenDeepLink,
    handleOpenRepayModal,
    handleSelectLedger,
    memberFilter,
    selectedLedgerId,
    setFeedbackNotice,
    setMemberFilter,
    setRequestModalOpen,
    setStatusFilter,
    setViewMode,
    statusFilter,
    viewMode
  } = state;

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-2 sm:pt-3.5 pb-10 space-y-4 sm:space-y-5 bg-slate-50 dark:bg-[#0B0F17] min-h-screen text-slate-900 dark:text-zinc-100 transition-colors">
      {/* ────────────────────────────────────────────────────────── */}
      {/* 1. 상단 헤더 & 원클릭 머니 요청 버튼 */}
      {/* ────────────────────────────────────────────────────────── */}
      <section className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4 border-b border-slate-200 dark:border-zinc-800 pb-3.5">
        <div className="flex items-center gap-2.5 flex-wrap">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] min-w-[44px] p-2.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 transition-colors flex items-center justify-center cursor-pointer shadow-2xs shrink-0"
              title="메인 대시보드로 돌아가기"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}
          <ElmTyp01
            title="모아머니 통합 이동관리"
            badge="SCR-MON-01"
            subtitle="요청은 가볍게, 출금 주머니는 지급 시 결정 • 가족 대차대조표 • 1초 송금 딥링크"
          />
        </div>

        <button
          type="button"
          onClick={() => setRequestModalOpen(true)}
          className="min-h-[44px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white text-xs font-bold shadow-xs shrink-0 cursor-pointer transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>새 머니 요청 등록</span>
        </button>
      </section>

      {/* ────────────────────────────────────────────────────────── */}
      {/* 2. 인앱 피드백 알림 배너 (토스트) */}
      {/* ────────────────────────────────────────────────────────── */}
      {feedbackNotice && (
        <aside
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 shadow-xs transition-all animate-in fade-in ${
            feedbackNotice.isTransfer
              ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-200 dark:border-purple-800 text-purple-900 dark:text-purple-200'
              : 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="break-keep">{feedbackNotice.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackNotice(null)}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200"
          >
            ✕
          </button>
        </aside>
      )}

      {/* ────────────────────────────────────────────────────────── */}
      {/* 3. 인간 중심 주머니(가계부) 분리 가이드 배너 */}
      {/* ────────────────────────────────────────────────────────── */}
      <section className="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-r from-purple-50 to-indigo-50 dark:from-[#1a1429] dark:to-[#131b2e] border border-purple-200/80 dark:border-purple-900/50 text-xs text-purple-900 dark:text-purple-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shadow-xs">
        <div className="flex items-start gap-2.5 flex-1">
          <ShieldCheck className="w-5 h-5 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <span className="font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
              <span>스마트 주머니 원칙: 요청은 부담 없이, 출금 가계부는 줄 때 결정!</span>
            </span>
            <p className="text-[11px] text-purple-800 dark:text-purple-300 break-keep leading-relaxed">
              아이/요청자는 복잡한 가계부 구조를 몰라도 자유롭게 요청할 수 있습니다. <strong>돈을 지급하는 부모(관리자)가 어떤 주머니(가계부)에서 지출할지 송금 시점에 유연하게 결정</strong>하며, 결정 즉시 해당 장부에 <code>TRANSFER</code>로 자동 기장됩니다.
            </p>
          </div>
        </div>
        <div className="shrink-0 self-start sm:self-auto flex items-center gap-1.5">
          <ElmStt01 type="PURPLE" label="생활비 왜곡 0건 방어" />
        </div>
      </section>

      {/* ────────────────────────────────────────────────────────── */}
      {/* 4. 가계부(ledgerId) 스위처 & 구성원 동적 필터 바 */}
      {/* ────────────────────────────────────────────────────────── */}
      <section className="space-y-2.5 bg-white dark:bg-[#131B2E] p-3 sm:p-4 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-2xs">
        {/* 가계부 1차 필터 */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          <span className="text-[11px] font-bold text-slate-400 dark:text-zinc-500 shrink-0 mr-1 flex items-center gap-1">
            <BookOpen className="w-3.5 h-3.5" />
            <span>가계부:</span>
          </span>
          <button
            type="button"
            onClick={() => handleSelectLedger('ALL')}
            className={`min-h-[36px] px-3 py-1 rounded-xl text-xs font-semibold shrink-0 transition-all cursor-pointer ${
              selectedLedgerId === 'ALL'
                ? 'bg-indigo-600 text-white shadow-xs font-bold'
                : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-zinc-700'
            }`}
          >
            전체 가계부
          </button>
          {AVAILABLE_LEDGERS.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => handleSelectLedger(l.id)}
              className={`min-h-[36px] px-3 py-1 rounded-xl text-xs font-semibold shrink-0 transition-all cursor-pointer flex items-center gap-1.5 ${
                selectedLedgerId === l.id
                  ? 'bg-indigo-600 text-white shadow-xs font-bold'
                  : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-zinc-700'
              }`}
            >
              <span>{l.icon}</span>
              <span>{l.name}</span>
            </button>
          ))}
        </div>

        {/* 2차: 구성원 필터 & 상태 필터 */}
        <div className="pt-2 border-t border-slate-100 dark:border-zinc-800/80 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
            <span className="text-[11px] font-bold text-slate-400 dark:text-zinc-500 shrink-0 mr-1 flex items-center gap-1">
              <User className="w-3.5 h-3.5" />
              <span>구성원:</span>
            </span>
            <button
              type="button"
              onClick={() => setMemberFilter('ALL')}
              className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-medium shrink-0 transition-all cursor-pointer ${
                memberFilter === 'ALL'
                  ? 'bg-slate-800 dark:bg-zinc-200 text-white dark:text-slate-900 font-bold'
                  : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 hover:bg-slate-200'
              }`}
            >
              전체
            </button>
            {availableMembers.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMemberFilter(m)}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-medium shrink-0 transition-all cursor-pointer ${
                  memberFilter === m
                    ? 'bg-slate-800 dark:bg-zinc-200 text-white dark:text-slate-900 font-bold'
                    : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 hover:bg-slate-200'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
            <span className="text-[11px] font-bold text-slate-400 dark:text-zinc-500">상태:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="min-h-[34px] px-2.5 py-1 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 border border-slate-200 dark:border-zinc-700 focus:outline-hidden"
            >
              <option value="ALL">전체 상태</option>
              <option value="PENDING">대기 / 미상환</option>
              <option value="COMPLETED">지급완료 / 전액상환</option>
            </select>
          </div>
        </div>
      </section>

      {/* ────────────────────────────────────────────────────────── */}
      {/* 5. 가족 간 머니 대차대조표 (Family Money Balance Sheet) KPI */}
      {/* ────────────────────────────────────────────────────────── */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* KPI 1: 지급 대기 요구머니 */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#131B2E] border border-amber-200 dark:border-amber-900/60 shadow-2xs space-y-2">
          <div className="flex items-center justify-between text-xs text-amber-700 dark:text-amber-400 font-bold">
            <span className="flex items-center gap-1.5">
              <ArrowDownLeft className="w-4 h-4 text-amber-600" />
              <span>지급 대기 요구</span>
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 font-mono">
              {balanceSheet.activeDemandsCount}건
            </span>
          </div>
          <div>
            <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-zinc-100 font-mono">
              ₩{balanceSheet.pendingDemanded.toLocaleString()}
            </div>
            <p className="text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5">
              승인 요구 총액: ₩{balanceSheet.totalDemanded.toLocaleString()}
            </p>
          </div>
        </div>

        {/* KPI 2: 총 대여 원금 */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#131B2E] border border-indigo-200 dark:border-indigo-900/60 shadow-2xs space-y-2">
          <div className="flex items-center justify-between text-xs text-indigo-700 dark:text-indigo-400 font-bold">
            <span className="flex items-center gap-1.5">
              <Wallet className="w-4 h-4 text-indigo-600" />
              <span>총 대여/선지급 원금</span>
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 font-mono">
              누적
            </span>
          </div>
          <div>
            <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-zinc-100 font-mono">
              ₩{balanceSheet.totalLoanPrincipal.toLocaleString()}
            </div>
            <p className="text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5">
              상환 회수율: <strong className="text-indigo-600 dark:text-indigo-400">{balanceSheet.repaymentRate}%</strong>
            </p>
          </div>
        </div>

        {/* KPI 3: 회수 완료액 */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#131B2E] border border-emerald-200 dark:border-emerald-900/60 shadow-2xs space-y-2">
          <div className="flex items-center justify-between text-xs text-emerald-700 dark:text-emerald-400 font-bold">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>기상환 회수 완료</span>
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 font-mono">
              정상회수
            </span>
          </div>
          <div>
            <div className="text-xl sm:text-2xl font-black text-emerald-700 dark:text-emerald-300 font-mono">
              ₩{balanceSheet.totalLoanRepaid.toLocaleString()}
            </div>
            <p className="text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5">
              용돈 공제 및 직접 분납 합산
            </p>
          </div>
        </div>

        {/* KPI 4: 미상환 잔액 (순 채권) */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#131B2E] border border-purple-200 dark:border-purple-900/60 shadow-2xs space-y-2">
          <div className="flex items-center justify-between text-xs text-purple-700 dark:text-purple-400 font-bold">
            <span className="flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-purple-600" />
              <span>미상환 채권 순 잔액</span>
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950 font-mono">
              {balanceSheet.activeLoansCount}건 진행중
            </span>
          </div>
          <div>
            <div className="text-xl sm:text-2xl font-black text-rose-600 dark:text-rose-400 font-mono">
              ₩{balanceSheet.totalLoanRemaining.toLocaleString()}
            </div>
            <p className="text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5">
              회수 대기중인 순 자산 잔액
            </p>
          </div>
        </div>
      </section>

      {/* ────────────────────────────────────────────────────────── */}
      {/* 6. 3단 뷰 세그먼트 탭 전환 (전체 / 요구머니 / 요청머니) */}
      {/* ────────────────────────────────────────────────────────── */}
      <section className="flex flex-wrap items-center gap-2">
        <ElmFlt01
          label="전체 대차 요약"
          selected={viewMode === 'OVERVIEW'}
          count={filteredDemanded.length + filteredLoans.length}
          onClick={() => setViewMode('OVERVIEW')}
        />
        <ElmFlt01
          label="요구머니 (자금긴급/용돈선급)"
          selected={viewMode === 'URGENT_REQUEST'}
          count={filteredDemanded.length}
          onClick={() => setViewMode('URGENT_REQUEST')}
        />
        <ElmFlt01
          label="요청머니 (상환/분납관리)"
          selected={viewMode === 'LOAN_REQUEST'}
          count={filteredLoans.length}
          onClick={() => setViewMode('LOAN_REQUEST')}
        />
      </section>

      {/* ────────────────────────────────────────────────────────── */}
      {/* 7. 요구머니 섹션 (viewMode === 'OVERVIEW' 또는 'URGENT_REQUEST') */}
      {/* ────────────────────────────────────────────────────────── */}
      {(viewMode === 'OVERVIEW' || viewMode === 'URGENT_REQUEST') && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
              <ArrowDownLeft className="w-4 h-4 text-amber-600" />
              <span>요구머니 내역 (자금 지원 요청)</span>
              <span className="text-xs font-normal text-slate-400 font-mono">({filteredDemanded.length}건)</span>
            </h3>
            {viewMode === 'OVERVIEW' && (
              <button
                type="button"
                onClick={() => setViewMode('URGENT_REQUEST')}
                className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                더보기 →
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredDemanded.length === 0 ? (
              <div className="col-span-full p-8 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-zinc-800 text-center text-xs text-slate-400">
                선택한 가계부 및 구성원의 요구머니 내역이 없습니다.
              </div>
            ) : (
              filteredDemanded.map((item) => (
                <div
                  key={item.id}
                  className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-zinc-800 shadow-xs flex flex-col justify-between space-y-3.5"
                >
                  <div className="space-y-2.5">
                    {/* 상단 귀속 가계부 배지 및 요청자 정보 */}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 text-xs text-slate-400 dark:text-zinc-500 flex-wrap">
                          {getLedgerBadge(item.ledgerId)}
                          <span>•</span>
                          <span className="font-semibold text-slate-700 dark:text-zinc-300">{item.requester}</span>
                          <span>•</span>
                          <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-800 text-[10px]">
                            {item.category}
                          </span>
                        </div>
                        <h4 className="text-xl font-black text-slate-900 dark:text-zinc-100 font-mono mt-1">
                          ₩{item.amount.toLocaleString()}원
                        </h4>
                      </div>
                      <ElmStt01
                        type={item.status === 'PAID' ? 'EMERALD' : 'AMBER'}
                        label={item.status === 'PAID' ? '지급완료 ✓' : '승인 (송금대기)'}
                      />
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200/80 dark:border-zinc-800 text-xs text-slate-600 dark:text-zinc-300 space-y-1">
                      <span className="text-[11px] font-bold text-slate-700 dark:text-zinc-300">요청 사유:</span>
                      <p className="break-keep">{item.reason}</p>
                      <div className="pt-1 flex items-center gap-1.5 text-[11px] text-indigo-700 dark:text-indigo-400 font-medium">
                        {item.deductAllowance ? (
                          <span>✓ 지급 시 익월 용돈 차감 (요청머니 상환 자동 연계)</span>
                        ) : (
                          <span>• 순수 지원금 (용돈 차감 없음)</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 1초 송금 딥링크 액션 바 */}
                  <div className="pt-3 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs text-slate-400 font-mono">{item.date}</span>
                    <div className="flex items-center gap-2">
                      {item.status === 'APPROVED' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenDeepLink(item, 'TOSS')}
                            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0064FF] hover:bg-[#0052d4] active:scale-95 text-white text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer transition-all"
                            title="토스 1초 간편이체 딥링크 호출 (출금 가계부 지정)"
                          >
                            <Smartphone className="w-3.5 h-3.5" />
                            <span>토스 1초 이체</span>
                            <ExternalLink className="w-3 h-3 opacity-80" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenDeepLink(item, 'KAKAO')}
                            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FEE500] hover:bg-[#ebd300] active:scale-95 text-slate-900 text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer transition-all"
                            title="카카오페이 송금 링크 호출 (출금 가계부 지정)"
                          >
                            <span>카톡 송금</span>
                            <ExternalLink className="w-3 h-3 opacity-80" />
                          </button>
                        </>
                      ) : (
                        <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-semibold py-2">
                          <Check className="w-4 h-4" />
                          <span>TRANSFER 기장 완료 ({item.ledgerName})</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* ────────────────────────────────────────────────────────── */}
      {/* 8. 요청머니 섹션 (viewMode === 'OVERVIEW' 또는 'LOAN_REQUEST') */}
      {/* ────────────────────────────────────────────────────────── */}
      {(viewMode === 'OVERVIEW' || viewMode === 'LOAN_REQUEST') && (
        <section className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-purple-600" />
              <span>요청머니 내역 (대여금 / 용돈선급 분납 상환)</span>
              <span className="text-xs font-normal text-slate-400 font-mono">({filteredLoans.length}건)</span>
            </h3>
            {viewMode === 'OVERVIEW' && (
              <button
                type="button"
                onClick={() => setViewMode('LOAN_REQUEST')}
                className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                더보기 →
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredLoans.length === 0 ? (
              <div className="col-span-full p-8 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-zinc-800 text-center text-xs text-slate-400">
                선택한 가계부 및 구성원의 요청머니 상환 내역이 없습니다.
              </div>
            ) : (
              filteredLoans.map((item) => {
                const pct = Math.round((item.repaid / item.amount) * 100);
                return (
                  <div
                    key={item.id}
                    className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-zinc-800 shadow-xs flex flex-col justify-between space-y-3.5"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5 text-xs text-slate-400 dark:text-zinc-500 flex-wrap">
                            {getLedgerBadge(item.ledgerId)}
                            <span>•</span>
                            <span className="font-semibold text-slate-700 dark:text-zinc-300">상환 대상: {item.debtor}</span>
                          </div>
                          <h4 className="text-xl font-black text-slate-900 dark:text-zinc-100 font-mono mt-1">
                            원금 ₩{item.amount.toLocaleString()}원
                          </h4>
                        </div>
                        <ElmStt01
                          type={item.remaining === 0 ? 'EMERALD' : 'PURPLE'}
                          label={item.remaining === 0 ? '전액상환 ✓' : `상환중 (${pct}%)`}
                        />
                      </div>

                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200/80 dark:border-zinc-800 space-y-2">
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-slate-500 dark:text-zinc-400">잔여 상환금:</span>
                          <span className="font-mono font-bold text-rose-600 dark:text-rose-400 text-sm">
                            ₩{item.remaining.toLocaleString()}원
                          </span>
                        </div>

                        {/* 프로그레스 바 */}
                        <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-zinc-800 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-purple-500 to-indigo-600 rounded-full transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>

                        <div className="flex justify-between items-center text-[11px] text-slate-400 dark:text-zinc-500 pt-0.5">
                          <span>{item.type}</span>
                          <span className="font-semibold text-slate-700 dark:text-zinc-300">
                            상환일: {item.dueDate}
                          </span>
                        </div>

                        {/* 최근 분납 이력 요약 */}
                        {item.history.length > 0 && (
                          <div className="pt-1.5 border-t border-slate-200/60 dark:border-zinc-800/80 text-[10px] text-slate-500 dark:text-zinc-400 space-y-0.5">
                            <span className="font-semibold">최근 상환:</span>
                            {item.history.slice(0, 2).map((h) => (
                              <div key={h.id} className="flex justify-between">
                                <span>{h.date} ({h.method})</span>
                                <span className="font-mono font-bold text-purple-600 dark:text-purple-400">
                                  +₩{h.amount.toLocaleString()}원
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold">
                        {item.remaining === 0 ? '상환 완결' : '상환 알림 예약중'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleOpenRepayModal(item)}
                        disabled={item.remaining === 0}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 active:scale-95 disabled:opacity-40 disabled:pointer-events-none text-white text-xs font-bold shadow-xs cursor-pointer transition-all flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{item.remaining === 0 ? '상환 완료' : '부분/전액 상환 접수'}</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}


      <MoneyTransferModals state={state} />
    </div>
  );
};
