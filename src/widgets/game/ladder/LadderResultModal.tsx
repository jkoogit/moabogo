/**
 * [역할] 사다리 게임 최종 당첨·주문 요약 결과 모달 컴포넌트
 */

import React, { useState, useEffect, useRef } from 'react';
import { X, Check, Sparkles, Store, ChevronRight, Copy, Camera, Download, Trophy } from 'lucide-react';
import { TARGET_ICONS, GoalPresetItem, Participant } from '../types';
import { ArrivalPopupData, LadderGoal, LadderResultMap } from './types';
import type { StoreMenuItem, StorePreset } from '../../../contracts';
import { gamePresetRepository } from '../../../services';
import { getStoreMenuEmoji } from './ladderEngine';

/** [역할] 모달 Props */
export interface LadderResultModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: Participant[];
  results: LadderResultMap | null;
  selectedStore: StorePreset | null;
  onCopyText: () => void;
  onCopyImageCard: () => void;
  onDownloadImageCard: () => void;
  resolvedTheme: string;
  isDark: boolean;
  onRegisterToLedger?: () => void;
}

/** [역할] 사다리 게임 최종 당첨·주문 요약 결과 모달 컴포넌트 */
export const LadderResultModal: React.FC<LadderResultModalProps> = ({
  isOpen,
  onClose,
  members,
  results,
  selectedStore,
  onCopyText,
  onCopyImageCard,
  onDownloadImageCard,
  resolvedTheme,
  isDark,
  onRegisterToLedger,
}) => {
  if (!isOpen || !results) return null;

  const winners = members.filter((m) => results[m.id]?.isWinner);
  const totalAmount = selectedStore
    ? members.reduce((sum, m) => sum + (m.selectedMenu?.price || 0), 0)
    : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="사다리 게임 최종 당첨·주문 요약 결과 모달 컴포넌트"
        className={`w-full max-w-lg max-h-[90vh] p-5 sm:p-6 rounded-2xl border shadow-2xl flex flex-col gap-4 overflow-hidden ${
          resolvedTheme === 'dawn'
            ? 'bg-[#f0f7ff] border-[#bfdbfe] text-[#0d2746]'
            : isDark
            ? 'bg-[#18181b] border-[#27272a] text-slate-100'
            : 'bg-white border-slate-200 text-slate-800'
        }`}
      >
        {/* 모달 상단 헤더 */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-zinc-800 shrink-0">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 text-lg">
              🏆
            </span>
            <div>
              <h3 className="text-sm sm:text-base font-bold flex items-center gap-1.5">
                <span>사다리타기 최종 결과</span>
                {selectedStore && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 font-semibold">
                    {selectedStore.name} 주문서
                  </span>
                )}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                총 {members.length}명 참여 • 당첨 {winners.length}명
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 당첨자 하이라이트 요약 */}
        {winners.length > 0 && (
          <div
            className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 shrink-0 ${
              resolvedTheme === 'dawn'
                ? 'bg-amber-50/80 border-amber-300 text-amber-950'
                : isDark
                ? 'bg-amber-950/40 border-amber-800 text-amber-200'
                : 'bg-amber-50/70 border-amber-200 text-amber-900'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <span className="text-2xl">🎉</span>
              <div>
                <p className="text-xs font-black">오늘의 당첨자</p>
                <p className="text-xs font-semibold mt-0.5">
                  {winners.map((w) => `${w.avatar} ${w.name}${w.selectedMenu ? ` (${getStoreMenuEmoji(w.selectedMenu)} ${w.selectedMenu.name})` : ''}`).join(', ')}
                </p>
              </div>
            </div>
            {totalAmount > 0 && (
              <div className="text-right shrink-0">
                <span className="text-[10px] opacity-75">결제 예상 총액</span>
                <p className="text-sm font-black font-mono">₩{totalAmount.toLocaleString()}원</p>
              </div>
            )}
          </div>
        )}

        {/* 참가자별 결과 리스트 */}
        <div className="flex-1 overflow-y-auto space-y-2 pr-1 no-scrollbar">
          <span className="text-[11px] font-bold text-slate-500 dark:text-zinc-400">
            참가자별 도착 결과 상세:
          </span>
          {members.map((m) => {
            const res = results[m.id];
            const isWinner = res?.isWinner;
            return (
              <div
                key={m.id}
                className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-all ${
                  isWinner
                    ? 'border-rose-300 dark:border-rose-800 bg-rose-50/60 dark:bg-rose-950/30'
                    : 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-800/40'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-lg p-1.5 rounded-lg bg-black/5 dark:bg-white/5 shrink-0">
                    {m.avatar}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate flex items-center gap-1.5">
                      <span>{m.name}</span>
                      {typeof m.weight === 'number' && m.weight !== 10 && (
                        <span
                          className={`text-[9px] px-1 rounded font-mono ${
                            m.weight <= 0
                              ? 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                              : 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300'
                          }`}
                        >
                          {m.weight <= 0 ? '0x🎈' : `${m.weight}x`}
                        </span>
                      )}
                    </p>
                    {m.selectedMenu && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-400 font-medium truncate mt-0.5 flex items-center gap-1">
                        <span>{getStoreMenuEmoji(m.selectedMenu)}</span>
                        <span>{m.selectedMenu.name}</span>
                        <span className="font-mono opacity-80">(₩{m.selectedMenu.price.toLocaleString()}원)</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`px-2 py-1 rounded-lg text-xs font-bold flex items-center gap-1 ${
                      isWinner
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-zinc-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <span>{res?.icon || '❓'}</span>
                    <span>{res?.text || '대기'}</span>
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* 3대 결과 공유 액션 버튼 바 */}
        {/* 결과 복사 3대 아이콘 및 팝업 닫기 버튼 */}
        <div className="pt-2 border-t border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-slate-600 dark:text-zinc-300 mr-1">
              결과 복사:
            </span>
            <button
              type="button"
              onClick={onCopyText}
              className={`p-2.5 rounded-xl border font-bold text-xs shadow-2xs transition-all flex items-center justify-center cursor-pointer ${
                resolvedTheme === 'dawn'
                  ? 'bg-white border-[#bfdbfe] text-indigo-700 hover:bg-indigo-50'
                  : isDark
                  ? 'bg-[#222226] border-[#333338] text-indigo-400 hover:bg-[#2c2c32]'
                  : 'bg-white border-slate-200 text-indigo-600 hover:bg-slate-50'
              }`}
              title="결과 텍스트 클립보드 복사"
            >
              <Copy className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onCopyImageCard}
              className={`p-2.5 rounded-xl border font-bold text-xs shadow-2xs transition-all flex items-center justify-center cursor-pointer ${
                resolvedTheme === 'dawn'
                  ? 'bg-white border-[#bfdbfe] text-indigo-700 hover:bg-indigo-50'
                  : isDark
                  ? 'bg-[#222226] border-[#333338] text-indigo-400 hover:bg-[#2c2c32]'
                  : 'bg-white border-slate-200 text-indigo-600 hover:bg-slate-50'
              }`}
              title="결과 카드 이미지 클립보드 복사"
            >
              <Camera className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onDownloadImageCard}
              className={`p-2.5 rounded-xl border font-bold text-xs shadow-2xs transition-all flex items-center justify-center cursor-pointer ${
                resolvedTheme === 'dawn'
                  ? 'bg-white border-[#bfdbfe] text-emerald-700 hover:bg-emerald-50'
                  : isDark
                  ? 'bg-[#222226] border-[#333338] text-emerald-400 hover:bg-[#2c2c32]'
                  : 'bg-white border-slate-200 text-emerald-600 hover:bg-slate-50'
              }`}
              title="결과 카드 이미지 파일 다운로드"
            >
              <Download className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            {onRegisterToLedger && (
              <button
                type="button"
                onClick={onRegisterToLedger}
                className="py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                title="모임 가계부에 당첨 지출 원터치 등록 기안"
              >
                <span>💳 가계부 지출 등록</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="py-2.5 px-4 rounded-xl bg-slate-200 dark:bg-zinc-700 hover:bg-slate-300 dark:hover:bg-zinc-600 text-slate-800 dark:text-slate-100 font-bold text-xs shadow-2xs transition-all cursor-pointer whitespace-nowrap"
            >
              닫기
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 5. 실시간 다자간 방 공유 및 크로스 디바이스 QR 코드 모달 (LadderShareModal) */
/* -------------------------------------------------------------------------- */
