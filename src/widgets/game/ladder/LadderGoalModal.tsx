/**
 * [역할] 사다리 기둥별 목표 문구·아이콘 설정 모달 컴포넌트
 */

import React, { useState, useEffect, useRef } from 'react';
import { X, Check, Sparkles, Store, ChevronRight, Copy, Camera, Download, Trophy } from 'lucide-react';
import { TARGET_ICONS, GoalPresetItem, Participant } from '../types';
import { ArrivalPopupData, LadderGoal, LadderResultMap } from './types';
import type { StoreMenuItem, StorePreset } from '../../../contracts';
import { gamePresetRepository } from '../../../services';
import { getStoreMenuEmoji } from './ladderEngine';

/** [역할] 모달 Props */
export interface LadderGoalModalProps {
  isOpen: boolean;
  onClose: () => void;
  colIndex: number;
  currentGoal: LadderGoal;
  onSaveGoal: (colIdx: number, newGoal: LadderGoal) => void;
  presetGoals: GoalPresetItem[];
  resolvedTheme: string;
  isDark: boolean;
}

/** [역할] 사다리 기둥별 목표 문구·아이콘 설정 모달 컴포넌트 */
export const LadderGoalModal: React.FC<LadderGoalModalProps> = ({
  isOpen,
  onClose,
  colIndex,
  currentGoal,
  onSaveGoal,
  presetGoals,
  resolvedTheme,
  isDark,
}) => {
  const [text, setText] = useState<string>(currentGoal.text);
  const [icon, setIcon] = useState<string>(currentGoal.icon);

  if (!isOpen) return null;

  const handleApply = () => {
    onSaveGoal(colIndex, { text: text.trim() || '목표', icon });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="사다리 기둥별 목표 문구·아이콘 설정 모달 컴포넌트"
        className={`w-full max-w-sm p-5 rounded-2xl border shadow-2xl space-y-4 ${
          resolvedTheme === 'dawn'
            ? 'bg-[#f0f7ff] border-[#bfdbfe] text-[#0d2746]'
            : isDark
            ? 'bg-[#18181b] border-[#27272a] text-slate-100'
            : 'bg-white border-slate-200 text-slate-800'
        }`}
      >
        <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-zinc-800">
          <h3 className="text-xs font-bold flex items-center gap-1.5">
            <span>🪜 {colIndex + 1}번 기둥 목표 설정</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 현재 목표 미리보기 및 인풋 */}
        <div className="flex items-center gap-2">
          <div className="text-2xl p-2 rounded-xl bg-slate-100 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 shrink-0">
            {icon}
          </div>
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="목표 문구 (예: 커피 쏘기)"
            className="flex-1 py-2 px-3 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-bold outline-none focus:border-indigo-500"
          />
        </div>

        {/* 퀵 프리셋 버튼들 */}
        <div className="space-y-1.5">
          <span className="text-[11px] font-bold text-slate-500 dark:text-zinc-400">
            추천 목표 프리셋:
          </span>
          <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto no-scrollbar">
            {presetGoals.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setText(p.text);
                  setIcon(p.icon);
                }}
                className="px-2.5 py-1 rounded-lg border text-xs font-semibold bg-white/70 dark:bg-zinc-800/70 border-slate-200 dark:border-zinc-700 hover:border-indigo-500 flex items-center gap-1 cursor-pointer"
              >
                <span>{p.icon}</span>
                <span>{p.text}</span>
              </button>
            ))}
          </div>
        </div>

        {/* 아이콘 선택 */}
        <div className="space-y-1.5">
          <span className="text-[11px] font-bold text-slate-500 dark:text-zinc-400">
            아이콘 선택:
          </span>
          <div className="grid grid-cols-6 gap-1.5 max-h-28 overflow-y-auto no-scrollbar">
            {TARGET_ICONS.map((ic, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setIcon(ic)}
                className={`p-1.5 rounded-lg text-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-zinc-800 transition-transform ${
                  icon === ic ? 'ring-2 ring-indigo-500 scale-110 bg-indigo-50 dark:bg-indigo-950/40' : ''
                }`}
              >
                {ic}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={handleApply}
          className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs cursor-pointer"
        >
          저장하기
        </button>
      </div>
    </div>
  );
};

