/**
 * [역할] 사다리 주자 도착 알림 및 자동 진행 카운트다운 모달 컴포넌트
 */

import React, { useState, useEffect, useRef } from 'react';
import { X, Check, Sparkles, Store, ChevronRight, Copy, Camera, Download, Trophy } from 'lucide-react';
import { TARGET_ICONS, GoalPresetItem, Participant } from '../types';
import { ArrivalPopupData, LadderGoal, LadderResultMap } from './types';
import type { StoreMenuItem, StorePreset } from '../../../contracts';
import { gamePresetRepository } from '../../../services';
import { getStoreMenuEmoji } from './ladderEngine';

/** [역할] 모달 Props */
export interface LadderArrivalModalProps {
  arrivalData: ArrivalPopupData | null;
  onProceed: (targetIdx?: number) => void;
  resolvedTheme: string;
  isDark: boolean;
  isGuest?: boolean;
}

/** [역할] 사다리 주자 도착 알림 및 자동 진행 카운트다운 모달 컴포넌트 */
export const LadderArrivalModal: React.FC<LadderArrivalModalProps> = ({
  arrivalData,
  onProceed,
  resolvedTheme,
  isDark,
  isGuest = false,
}) => {
  const [countdown, setCountdown] = useState<number>(3);
  const onProceedRef = useRef(onProceed);
  onProceedRef.current = onProceed;
  const arrivalDataRef = useRef(arrivalData);
  arrivalDataRef.current = arrivalData;

  useEffect(() => {
    if (!arrivalData) return;
    const initialCountdown = isGuest ? 6 : 3;
    setCountdown(initialCountdown);
    const interval = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          const currentArrival = arrivalDataRef.current;
          const nextIdx = currentArrival ? currentArrival.memberIndex + 1 : undefined;
          onProceedRef.current(nextIdx);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [arrivalData, isGuest]);

  if (!arrivalData) return null;

  const { member, result, memberIndex, totalMembers, nextMemberName } = arrivalData;
  const isLast = memberIndex + 1 >= totalMembers;

  const handleManualProceed = () => {
    onProceed(memberIndex + 1);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="사다리 주자 도착 알림 및 자동 진행 카운트다운 모달 컴포넌트"
        className={`w-full max-w-sm p-6 rounded-2xl border shadow-2xl flex flex-col items-center justify-center gap-4 text-center ${
          result.isWinner
            ? 'bg-gradient-to-b from-amber-50 to-orange-50 dark:from-amber-950/80 dark:to-orange-950/80 border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-100'
            : resolvedTheme === 'dawn'
            ? 'bg-[#f0f7ff] border-[#bfdbfe] text-[#0d2746]'
            : isDark
            ? 'bg-[#18181b] border-[#27272a] text-slate-100'
            : 'bg-white border-slate-200 text-slate-800'
        }`}
      >
        <div className="flex items-center gap-2">
          {result.isWinner ? (
            <Sparkles className="w-6 h-6 text-amber-500 animate-spin" />
          ) : (
            <span className="text-xl">🏃</span>
          )}
          <span className="text-xs font-black tracking-wider uppercase">
            {result.isWinner ? '🎉 당첨 확정!' : '결과 도착'}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-4xl p-2 rounded-2xl bg-black/5 dark:bg-white/10">
            {member.avatar}
          </span>
          <div className="text-left">
            <p className="text-sm font-bold text-slate-500 dark:text-slate-400">
              {memberIndex + 1} / {totalMembers}번 주자
            </p>
            <h4 className="text-lg font-black tracking-tight">{member.name}</h4>
          </div>
        </div>

        <div className="w-full p-4 rounded-xl border border-black/10 dark:border-white/10 bg-white/60 dark:bg-black/20 flex flex-col items-center justify-center gap-1">
          <span className="text-3xl">{result.icon}</span>
          <span className="text-base font-black mt-1">{result.text}</span>
        </div>

        {isGuest ? (
          <div className="w-full flex flex-col gap-2">
            <div className="w-full py-2.5 px-3 rounded-xl bg-purple-50 dark:bg-purple-950/50 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 font-bold text-xs flex items-center justify-center gap-2">
              <span className="w-2 h-2 rounded-full bg-purple-500 animate-ping" />
              <span>
                {isLast
                  ? `방장이 최종 결과를 확인하면 함께 열립니다`
                  : `방장의 진행 신호에 맞춰 함께 출발합니다`}
              </span>
            </div>
            {countdown <= 2 && (
              <button
                type="button"
                onClick={handleManualProceed}
                className="w-full py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-600 dark:text-zinc-300 font-bold text-xs cursor-pointer transition-all border border-slate-300 dark:border-zinc-600"
              >
                신호 지연 시 직접 다음 주자로 넘어가기 ({countdown}초)
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={handleManualProceed}
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md cursor-pointer transition-all active:scale-98 flex items-center justify-center gap-1.5"
          >
            <span>
              {isLast
                ? `최종 결과 확인하기 (${countdown}초 뒤 자동)`
                : `다음 주자 (${nextMemberName || '계속'}) 출발 ➔ (${countdown}초 뒤 자동)`}
            </span>
          </button>
        )}
      </div>
    </div>
  );
};

