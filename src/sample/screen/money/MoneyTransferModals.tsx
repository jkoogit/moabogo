import React, { useState, useMemo } from 'react';
import {
  ElmTyp01,
  ElmInp01,
  ElmSel01,
  ElmFlt01,
  ElmStt01,
  ElmChk01,
  ElmBsh01,
} from '../../../shared/ui';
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

import { AVAILABLE_LEDGERS } from '../SCR_MON_01_모아머니이동관리';
import type { MoneyTransferState } from './useMoneyTransferState';

export const MoneyTransferModals: React.FC<{ state: MoneyTransferState }> = ({ state }) => {
  const {
    deductFromAllowance,
    deepLinkModal,
    handleConfirmTransfer,
    handleExecuteRepay,
    handleSubmitNewRequest,
    partialRepayAmount,
    repayModalItem,
    reqAmount,
    reqCategory,
    reqMember,
    reqReason,
    requestModalOpen,
    setDeductFromAllowance,
    setDeepLinkModal,
    setPartialRepayAmount,
    setRepayModalItem,
    setReqAmount,
    setReqCategory,
    setReqMember,
    setReqReason,
    setRequestModalOpen
  } = state;

  return (
    <>
      {/* ────────────────────────────────────────────────────────── */}
      {/* 9. 1초 송금 딥링크 모달 시뮬레이션 (지급 시 출금 가계부 지정!) */}
      {/* ────────────────────────────────────────────────────────── */}
      {deepLinkModal && (
        <aside className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-zinc-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-3">
              <span className="font-bold text-sm text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-indigo-600" />
                <span>{deepLinkModal.platform === 'TOSS' ? '토스(Toss) 1초 이체' : '카카오페이 송금'}</span>
              </span>
              <button
                type="button"
                onClick={() => setDeepLinkModal(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-600 dark:text-zinc-300">
              {/* 핵심: 지급자가 출금할 가계부(주머니) 선택 */}
              <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900 space-y-1.5">
                <label className="block text-[11px] font-bold text-indigo-900 dark:text-indigo-200 flex items-center gap-1">
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>출금 가계부 지정 (어느 주머니에서 줄까요?):</span>
                </label>
                <select
                  value={deepLinkModal.selectedPayoutLedgerId}
                  onChange={(e) =>
                    setDeepLinkModal({
                      ...deepLinkModal,
                      selectedPayoutLedgerId: e.target.value,
                    })
                  }
                  className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-zinc-800 border border-indigo-200 dark:border-indigo-700 text-slate-900 dark:text-zinc-100 font-bold focus:outline-hidden"
                >
                  {AVAILABLE_LEDGERS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.icon} {l.name}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-indigo-600 dark:text-indigo-400">
                  * 선택한 가계부의 내부 자산이동(TRANSFER)으로 즉시 회계 기장됩니다.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0F17] space-y-1.5 border border-slate-100 dark:border-zinc-800">
                <div className="flex justify-between">
                  <span className="text-slate-400">수취인:</span>
                  <span className="font-bold text-slate-900 dark:text-zinc-100">{deepLinkModal.item.requester}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">요청 사유:</span>
                  <span className="font-medium text-slate-700 dark:text-zinc-300">{deepLinkModal.item.reason}</span>
                </div>
                <div className="flex justify-between pt-1 border-t border-slate-200/60 dark:border-zinc-800">
                  <span className="text-slate-400">이체 금액:</span>
                  <span className="font-black font-mono text-base text-indigo-600 dark:text-indigo-400">
                    ₩{deepLinkModal.item.amount.toLocaleString()}원
                  </span>
                </div>
              </div>

              {deepLinkModal.item.deductAllowance && (
                <div className="p-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-[11px] text-purple-700 dark:text-purple-300">
                  <p className="font-bold">✓ 용돈 차감 연계:</p>
                  <p className="break-keep">
                    선택한 가계부의 익월 정기용돈 차감(요청머니 상환) 항목으로 자동 등록됩니다.
                  </p>
                </div>
              )}
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeepLinkModal(null)}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-500 dark:text-zinc-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer"
              >
                취소
              </button>
              <button
                type="button"
                onClick={handleConfirmTransfer}
                className="min-h-[44px] px-5 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white rounded-xl shadow-sm cursor-pointer transition-all flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>주머니 확정 및 송금 실행</span>
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* ────────────────────────────────────────────────────────── */}
      {/* 10. 부분 분할 상환 바텀시트 (ElmBsh01) */}
      {/* ────────────────────────────────────────────────────────── */}
      <ElmBsh01
        isOpen={Boolean(repayModalItem)}
        onClose={() => setRepayModalItem(null)}
        title="요청머니 분할 상환 접수"
      >
        {repayModalItem && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-zinc-800 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-400">귀속 가계부:</span>
                <span className="font-bold text-indigo-600 dark:text-indigo-400">{repayModalItem.ledgerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">상환 대상자:</span>
                <span className="font-bold text-slate-800 dark:text-zinc-200">{repayModalItem.debtor}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">원금 대비 잔여액:</span>
                <span className="font-mono font-bold text-rose-600">
                  ₩{repayModalItem.remaining.toLocaleString()}원 / ₩{repayModalItem.amount.toLocaleString()}원
                </span>
              </div>
            </div>

            <ElmInp01
              label="상환 접수 금액 (원)"
              type="number"
              value={partialRepayAmount}
              onChange={setPartialRepayAmount}
            />

            {/* 퀵 금액 증감 칩 */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] text-slate-400">빠른 선택:</span>
              {[10000, 30000, 50000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setPartialRepayAmount(String(amt))}
                  className="min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-zinc-800 text-[11px] font-semibold text-slate-700 dark:text-zinc-300 hover:bg-slate-200 cursor-pointer"
                >
                  +{amt.toLocaleString()}원
                </button>
              ))}
              <button
                type="button"
                onClick={() => setPartialRepayAmount(String(repayModalItem.remaining))}
                className="min-h-[36px] px-2.5 py-1 rounded-lg bg-purple-100 dark:bg-purple-950/60 text-[11px] font-bold text-purple-700 dark:text-purple-300 hover:bg-purple-200 cursor-pointer"
              >
                잔액 전액 (₩{repayModalItem.remaining.toLocaleString()})
              </button>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRepayModalItem(null)}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-500 dark:text-zinc-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer"
              >
                닫기
              </button>
              <button
                type="button"
                onClick={handleExecuteRepay}
                className="min-h-[44px] px-5 py-2 text-xs font-bold bg-purple-600 hover:bg-purple-700 active:scale-95 text-white rounded-xl shadow-sm cursor-pointer transition-all"
              >
                상환 반영하기
              </button>
            </div>
          </div>
        )}
      </ElmBsh01>

      {/* ────────────────────────────────────────────────────────── */}
      {/* 11. 새 머니 요청 등록 바텀시트 (요청자는 순수 요청 내용만 작성!) */}
      {/* ────────────────────────────────────────────────────────── */}
      <ElmBsh01
        isOpen={requestModalOpen}
        onClose={() => setRequestModalOpen(false)}
        title="새 모아머니 요청서 작성"
      >
        <div className="space-y-4">
          {/* 가이드 배너: 요청자는 가계부를 몰라도 됨 */}
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
            <HelpCircle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
            <p className="break-keep leading-relaxed text-[11px]">
              필요한 금액과 사유만 적어주세요. <strong>어느 주머니(가계부)에서 지출할지는 지급할 때 부모님이 결정</strong>합니다.
            </p>
          </div>

          {/* 요청 구성원 선택 */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
              요청자 (수취인)
            </label>
            <select
              value={reqMember}
              onChange={(e) => setReqMember(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 focus:outline-hidden"
            >
              {['구민우(자녀)', '이서영(배우자)', '구본영(나)'].map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <ElmInp01
            label="요청 금액 (원)"
            type="number"
            value={reqAmount}
            onChange={setReqAmount}
          />

          <ElmInp01
            label="사용 사유"
            value={reqReason}
            onChange={setReqReason}
            placeholder="자세한 구매 또는 지출 사유를 입력하세요 (예: 문제집, 독서실비 등)..."
          />

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
              카테고리 분류
            </label>
            <select
              value={reqCategory}
              onChange={(e) => setReqCategory(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 focus:outline-hidden"
            >
              <option value="학용품/교재">학용품/교재</option>
              <option value="교통/식비">교통/식비</option>
              <option value="생활비">생활비</option>
              <option value="여행경비">여행경비</option>
              <option value="긴급비상금">긴급비상금</option>
            </select>
          </div>

          <ElmChk01
            checked={deductFromAllowance}
            onChange={setDeductFromAllowance}
            label="지급 시 다음달 정기 용돈에서 차감 (요청머니 상환 연계)"
            description="체크 시 부모님이 지급할 때 요청머니 상환 목록으로 자동 등록되어 체계적인 용돈 관리를 돕습니다."
          />

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRequestModalOpen(false)}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-500 dark:text-zinc-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer"
            >
              취소
            </button>
            <button
              type="button"
              onClick={handleSubmitNewRequest}
              className="min-h-[44px] px-5 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white rounded-xl shadow-sm cursor-pointer transition-all"
            >
              요청서 전송
            </button>
          </div>
        </div>
      </ElmBsh01>
    </>
  );
};
