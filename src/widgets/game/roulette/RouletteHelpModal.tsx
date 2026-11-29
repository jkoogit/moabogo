/**
 * [역할] 행운의 룰렛 이용 안내 모달 컴포넌트
 */

import React from 'react';
import { X, Plus, Trash2, SlidersHorizontal, RotateCcw, Copy, Camera, Download, Sparkles } from 'lucide-react';
import { RouletteSliceItem, ROULETTE_ICONS } from '../types';

/** [역할] 모달 Props */
export interface RouletteHelpModalProps {
  isOpen: boolean;
  onClose: () => void;
  resolvedTheme: string;
  isDark: boolean;
}

/** [역할] 행운의 룰렛 이용 안내 모달 컴포넌트 */
export const RouletteHelpModal: React.FC<RouletteHelpModalProps> = ({
  isOpen,
  onClose,
  resolvedTheme,
  isDark,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="행운의 룰렛 이용 안내 모달 컴포넌트"
        className={`w-full max-w-md p-6 rounded-2xl border shadow-2xl space-y-4 ${
          resolvedTheme === 'dawn'
            ? 'bg-[#f0f7ff] border-[#bfdbfe] text-[#0d2746]'
            : isDark
            ? 'bg-[#18181b] border-[#27272a] text-slate-100'
            : 'bg-white border-slate-200 text-slate-800'
        }`}
      >
        <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-zinc-800">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <span>🎯</span>
            <span>행운의 룰렛 이용 안내</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          <p>
            • <strong>항목 즉시 수정</strong>: 룰렛 상단 칩의 텍스트나 이모지를 클릭하면 이름을 바로 바꿀 수 있습니다.
          </p>
          <p>
            • <strong>중앙 허브 버튼</strong>: 회전 중에도 룰렛 중앙의 <code>SPIN / RESTART</code> 버튼을 누르면 언제든 즉시 다시 회전합니다.
          </p>
          <p>
            • <strong>즉시 결과 (SKIP)</strong>: 결과가 급할 때는 <strong>'즉시 결과'</strong> 버튼을 눌러 회전 대기 없이 당첨 결과를 확정할 수 있습니다.
          </p>
          <p>
            • <strong>당첨자 제외 모드</strong>: 연속 추첨 시 이미 당첨된 항목을 자동으로 제외하고 다음 후보들로 룰렛을 계속 돌릴 수 있습니다.
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs cursor-pointer"
        >
          확인했습니다
        </button>
      </div>
    </div>
  );
};

