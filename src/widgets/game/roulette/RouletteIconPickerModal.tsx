/**
 * [역할] 룰렛 항목 대표 이모지 아이콘 선택 모달 컴포넌트
 */

import React from 'react';
import { X, Plus, Trash2, SlidersHorizontal, RotateCcw, Copy, Camera, Download, Sparkles } from 'lucide-react';
import { RouletteSliceItem, ROULETTE_ICONS } from '../types';

/** [역할] 모달 Props */
export interface RouletteIconPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectIcon: (icon: string) => void;
  resolvedTheme: string;
  isDark: boolean;
}

/** [역할] 룰렛 항목 대표 이모지 아이콘 선택 모달 컴포넌트 */
export const RouletteIconPickerModal: React.FC<RouletteIconPickerModalProps> = ({
  isOpen,
  onClose,
  onSelectIcon,
  resolvedTheme,
  isDark,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="룰렛 항목 대표 이모지 아이콘 선택 모달 컴포넌트"
        className={`w-full max-w-xs p-5 rounded-2xl border shadow-2xl space-y-3 ${
          resolvedTheme === 'dawn'
            ? 'bg-[#f0f7ff] border-[#bfdbfe] text-[#0d2746]'
            : isDark
            ? 'bg-[#18181b] border-[#27272a] text-slate-100'
            : 'bg-white border-slate-200 text-slate-800'
        }`}
      >
        <div className="flex items-center justify-between pb-1 border-b border-slate-200 dark:border-zinc-800">
          <h3 className="text-xs font-bold">룰렛 아이콘 선택</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-6 gap-2 max-h-60 overflow-y-auto no-scrollbar py-1">
          {ROULETTE_ICONS.map((icon, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                onSelectIcon(icon);
                onClose();
              }}
              className="p-2 rounded-xl text-lg hover:bg-indigo-100 dark:hover:bg-zinc-800 transition-transform hover:scale-125 cursor-pointer flex items-center justify-center"
            >
              {icon}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

/* =========================================================================
   행운의 룰렛 최종 결과 정보 팝업 레이어 (RouletteResultModal)
   ========================================================================= */
