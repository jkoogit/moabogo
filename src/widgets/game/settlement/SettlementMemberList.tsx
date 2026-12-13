/**
 * [역할] 정산 게임 참가자별 부담 금액 · 가중치 조절 · 송금 완료 및 결과 복사 패널
 */

import React from 'react';
import { SlidersHorizontal, Check, Plus, Minus, Copy, Camera, Download } from 'lucide-react';
import { Participant } from '../types';
import { SettlementSummary } from './types';

/** [역할] 정산 참가자 분담금 목록 Props */
export interface SettlementMemberListProps {
  members: Participant[];
  useSplitWeight: boolean;
  settlementSummary: SettlementSummary;
  isGeneratingCard: boolean;
  resolvedTheme: string;
  isDark: boolean;
  remainderMode?: 'discard' | 'assign';
  remainderAssigneeId?: string | null;
  remainderAmount?: number;
  onSelectRemainderAssignee?: (id: string) => void;
  onToggleSentStatus: (id: string) => void;
  onUpdateSplitMemberWeight: (id: string, delta: number, isAbsolute?: boolean) => void;
  onCopyText: () => void;
  onCopyImageCard: () => void;
  onDownloadImageCard: () => void;
  showToast: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

/** [역할] 정산 참가자 카드 목록 및 결과 공유 바 컴포넌트 */
export const SettlementMemberList: React.FC<SettlementMemberListProps> = ({
  members,
  useSplitWeight,
  settlementSummary,
  isGeneratingCard,
  resolvedTheme,
  isDark,
  remainderMode = 'discard',
  remainderAssigneeId = null,
  remainderAmount = 0,
  onSelectRemainderAssignee,
  onToggleSentStatus: toggleSentStatus,
  onUpdateSplitMemberWeight: updateSplitMemberWeight,
  onCopyText: handleCopyText,
  onCopyImageCard: handleCopyImageCard,
  onDownloadImageCard: handleDownloadImageCard,
  showToast,
}) => {
  return (
    <>
      {/* 참가자 송금 현황 및 가중치 목록 */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <span>참가자별 부담 금액 & 완료 체크</span>
            <span className="text-[10px] text-slate-400">({members.length}명)</span>
          </h4>
          <span className="text-[10px] text-slate-400">카드 클릭 시 송금 완료 토글</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
          {members.map((m) => {
            const share = settlementSummary.memberShares[m.id];
            const memberAmount = share ? share.amount : settlementSummary.perPerson;
            const memberWeight = m.weight !== undefined ? m.weight : (share ? share.weight : 1);
            const isExempt = memberWeight === 0;
            const isAmountEmpty = settlementSummary.total === 0;

            return (
              <div
                key={m.id}
                className={`p-3 rounded-xl border transition-all flex flex-col justify-between gap-2 ${
                  m.isSent
                    ? resolvedTheme === 'dawn'
                      ? 'bg-emerald-50/70 border-emerald-300 text-emerald-900'
                      : isDark
                      ? 'bg-emerald-950/20 border-emerald-800 text-emerald-300'
                      : 'bg-emerald-50/60 border-emerald-200 text-emerald-900'
                    : resolvedTheme === 'dawn'
                    ? 'bg-white/90 border-[#bfdbfe] hover:border-blue-400'
                    : isDark
                    ? 'bg-[#1a1a1e] border-[#27272a] hover:border-[#38383e]'
                    : 'bg-white border-slate-200 hover:border-indigo-300 text-slate-800'
                }`}
              >
                <div
                  onClick={() => toggleSentStatus(m.id)}
                  className="flex items-center justify-between cursor-pointer select-none"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-lg p-1.5 rounded-lg bg-black/10 dark:bg-white/10 shrink-0">
                      {m.avatar}
                    </span>
                    <div className="truncate min-w-0">
                      <div className="flex items-center gap-1.5">
                        {remainderMode === 'assign' && (
                          <input
                            type="checkbox"
                            checked={remainderAssigneeId === m.id}
                            onChange={() => onSelectRemainderAssignee?.(m.id)}
                            onClick={(e) => e.stopPropagation()}
                            title="자투리 금액 배정 대상 선택"
                            aria-label={`${m.name} 자투리 배정`}
                            className="w-3.5 h-3.5 accent-amber-500 rounded cursor-pointer shrink-0"
                          />
                        )}
                        <p className={`text-xs font-bold truncate ${m.isSent ? 'line-through text-slate-400' : ''}`}>
                          {m.name}
                        </p>
                        {remainderMode === 'assign' && remainderAssigneeId === m.id && remainderAmount > 0 && (
                          <span className="text-[9px] px-1.5 py-0.2 rounded-full font-bold shrink-0 bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                            +자투리
                          </span>
                        )}
                        {useSplitWeight && (
                          <span
                            className={`text-[9px] px-1.5 py-0.2 rounded-full font-bold shrink-0 ${
                              isExempt
                                ? 'bg-slate-200 text-slate-600 dark:bg-zinc-800 dark:text-zinc-400'
                                : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                            }`}
                          >
                            {isExempt ? '면제' : `${memberWeight}배`}
                          </span>
                        )}
                      </div>
                      <p
                        className={`text-xs font-semibold mt-0.5 ${
                          isExempt
                            ? 'text-slate-400'
                            : 'text-slate-700 dark:text-slate-300 font-mono font-bold'
                        }`}
                      >
                        ₩{memberAmount.toLocaleString()}원
                      </p>
                    </div>
                  </div>

                  <span
                    className={`p-1 rounded-full text-xs shrink-0 ${
                      m.isSent ? 'bg-emerald-600 text-white' : 'bg-black/10 text-slate-400'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </span>
                </div>

                {/* 가중치 변경 컨트롤 (useSplitWeight 활성화 시) */}
                {useSplitWeight && (
                  <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-1 text-[11px]">
                    <span className="text-slate-400 text-[10px]">배율 조정:</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={isAmountEmpty}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isAmountEmpty) {
                            showToast('정산 금액을 먼저 입력해 주세요.', 'warning');
                            return;
                          }
                          updateSplitMemberWeight(m.id, -0.5);
                        }}
                        className="p-1 rounded-md bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-zinc-700 active:scale-95 transition-transform disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                        title={isAmountEmpty ? '정산 금액을 먼저 입력해 주세요' : '0.5배 감소'}
                        aria-label="0.5배 감소"
                      >
                        <Minus className="w-2.5 h-2.5" />
                      </button>
                      {/* 가중치 3자리x 고정 폭 및 독립 값표시 영역 뱃지 */}
                      <span
                        className={`w-14 py-0.5 rounded-md border text-center font-bold font-mono text-[11px] tabular-nums inline-block shadow-2xs select-none ${
                          isAmountEmpty
                            ? 'bg-slate-100/50 dark:bg-zinc-800/40 border-slate-200/50 dark:border-zinc-800 text-slate-400'
                            : 'bg-slate-100 dark:bg-zinc-800/90 border-slate-200/90 dark:border-zinc-700 text-indigo-600 dark:text-indigo-400'
                        }`}
                      >
                        {memberWeight.toFixed(1)}x
                      </span>
                      <button
                        type="button"
                        disabled={isAmountEmpty}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isAmountEmpty) {
                            showToast('정산 금액을 먼저 입력해 주세요.', 'warning');
                            return;
                          }
                          updateSplitMemberWeight(m.id, 0.5);
                        }}
                        className="p-1 rounded-md bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-zinc-700 active:scale-95 transition-transform disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                        title={isAmountEmpty ? '정산 금액을 먼저 입력해 주세요' : '0.5배 증가'}
                        aria-label="0.5배 증가"
                      >
                        <Plus className="w-2.5 h-2.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isAmountEmpty}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isAmountEmpty) {
                            showToast('정산 금액을 먼저 입력해 주세요.', 'warning');
                            return;
                          }
                          updateSplitMemberWeight(m.id, 0, true);
                        }}
                        className="px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 dark:bg-zinc-800 text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-transparent hover:border-rose-200 dark:hover:border-rose-900 transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                        title={isAmountEmpty ? '정산 금액을 먼저 입력해 주세요' : '면제(0.0배)'}
                      >
                        면제
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* 결과 복사 타이틀 및 3건의 아이콘 */}
        <div className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-800/40">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-slate-700 dark:text-zinc-300">
              정산 결과 복사:
            </span>
            <span className="text-[11px] text-slate-400 hidden sm:inline">
              (텍스트 · 카드 이미지 · 파일 저장)
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyText}
              disabled={settlementSummary.total === 0}
              className="p-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 font-bold text-xs shadow-2xs hover:bg-slate-100 dark:hover:bg-zinc-700 transition-all cursor-pointer flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed"
              title="정산 결과 텍스트 클립보드 복사"
            >
              <Copy className="w-4 h-4 text-indigo-500" />
            </button>
            <button
              type="button"
              onClick={handleCopyImageCard}
              disabled={settlementSummary.total === 0 || isGeneratingCard}
              className="p-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 font-bold text-xs shadow-2xs hover:bg-slate-100 dark:hover:bg-zinc-700 transition-all cursor-pointer flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed"
              title="정산 결과 이미지 카드 클립보드 복사"
            >
              <Camera className="w-4 h-4 text-indigo-500" />
            </button>
            <button
              type="button"
              onClick={handleDownloadImageCard}
              disabled={settlementSummary.total === 0 || isGeneratingCard}
              className="p-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 font-bold text-xs shadow-2xs hover:bg-slate-100 dark:hover:bg-zinc-700 transition-all cursor-pointer flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed"
              title="정산 결과 이미지 파일 다운로드"
            >
              <Download className="w-4 h-4 text-emerald-500" />
            </button>
          </div>
        </div>
      </div>
    </>
  );
};
