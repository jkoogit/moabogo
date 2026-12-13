/**
 * [역할] 방장이 룰렛 실시간 공유방을 종료했을 때 게스트에게 표시되는 안내 모달
 */

import React from 'react';
import { Lock } from 'lucide-react';

/** [역할] 게스트 종료 안내 모달 Props */
export interface RouletteGuestCloseModalProps {
  isOpen: boolean;
  hasWinner: boolean;
  resolvedTheme: string;
  isDark: boolean;
  onViewResult: () => void;
  onLeaveToSolo: () => void;
}

/** [역할] 방 종료 시 게스트용 개인 모드 전환 안내 모달 컴포넌트 */
export const RouletteGuestCloseModal: React.FC<RouletteGuestCloseModalProps> = ({
  isOpen,
  hasWinner,
  resolvedTheme,
  isDark,
  onViewResult,
  onLeaveToSolo,
}) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="방장이 게임을 종료하였습니다"
        className={`w-full max-w-sm rounded-2xl border p-6 shadow-2xl flex flex-col items-center justify-center gap-4 text-center ${
          resolvedTheme === 'dawn'
            ? 'bg-white border-[#bfdbfe]'
            : isDark
            ? 'bg-[#1e1e22] border-[#2e2e34]'
            : 'bg-white border-slate-200'
        }`}
      >
        <div className="w-12 h-12 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center text-2xl">
          <Lock className="w-6 h-6" />
        </div>
        <div>
          <h3 className="text-base font-bold text-slate-800 dark:text-zinc-100">
            방장이 게임을 종료하였습니다
          </h3>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
            방장이 공유 방을 마감하여 실시간 참여가 종료되었습니다.<br />
            최종 결과를 확인하거나 <strong>[참여종료 및 혼자 게임 계속하기]</strong>로 현재 항목들과 함께 자유롭게 게임을 이어갈 수 있습니다.
          </p>
        </div>
        <div className="w-full flex flex-col gap-2 pt-2">
          {hasWinner && (
            <button
              type="button"
              onClick={onViewResult}
              className="min-h-[44px] w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md cursor-pointer transition-all"
            >
              최종 결과 팝업 보기
            </button>
          )}
          <button
            type="button"
            onClick={onLeaveToSolo}
            className="min-h-[44px] w-full py-2.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-bold text-xs cursor-pointer transition-all shadow-2xs"
          >
            참여종료 및 혼자 게임 계속하기
          </button>
        </div>
      </div>
    </div>
  );
};
