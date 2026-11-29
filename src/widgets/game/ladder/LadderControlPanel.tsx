/**
 * [역할] 사다리 당첨 인원 슬라이더, 가중치 모드 토글, 속도·사다리줄·셔플 컨트롤 패널
 */

import React from 'react';
import { SlidersHorizontal, Dices, Sparkles, Lock, Users } from 'lucide-react';
import { ElmRng01, ElmSld03 } from '../../../shared/ui';
import type { Participant } from '../types';
import { LADDER_SPEED_OPTIONS } from './types';

/** [역할] 사다리 컨트롤 패널 Props */
export interface LadderControlPanelProps {
  members: Participant[];
  winnerCount: number;
  useLadderWeight: boolean;
  ladderSpeed: number;
  isSpeedExpanded: boolean;
  setIsSpeedExpanded: React.Dispatch<React.SetStateAction<boolean>>;
  isLadderTracing: boolean;
  isGuest: boolean;
  isRoomClosed: boolean;
  resolvedTheme: string;
  isDark: boolean;
  onWinnerCountChange: (val: number) => void;
  onToggleLadderWeight: () => void;
  onChangeLadderSpeed: (nextSpeed: number) => void;
  onReshuffleRungs: () => void;
  onShuffleGoals: () => void;
  onShuffleMembers: () => void;
}

/** [역할] 사다리 당첨 수, 속도 및 무작위 셔플 컨트롤러 컴포넌트 */
export const LadderControlPanel: React.FC<LadderControlPanelProps> = ({
  members,
  winnerCount,
  useLadderWeight,
  ladderSpeed,
  isSpeedExpanded,
  setIsSpeedExpanded,
  isLadderTracing,
  isGuest,
  isRoomClosed,
  resolvedTheme,
  isDark,
  onWinnerCountChange: handleWinnerCountChange,
  onToggleLadderWeight: handleToggleLadderWeight,
  onChangeLadderSpeed: handleChangeLadderSpeed,
  onReshuffleRungs: handleReshuffleRungs,
  onShuffleGoals: handleShuffleGoals,
  onShuffleMembers: handleShuffleMembers,
}) => {
  return (
<div
        className={`p-4 rounded-2xl border space-y-4 ${resolvedTheme === 'dawn'
          ? 'bg-[#f0f7ff] border-[#bfdbfe]'
          : isDark
            ? 'bg-[#1a1a1e] border-[#27272a]'
            : 'bg-slate-50 border-slate-200/80'
          }`}
      >
        {/* 당첨 인원 슬라이더 & 가중치 모드 토글 (항목 2-b: 참여인원수와 100% 동일한 헤더 및 인원수 표시) */}
        <div className="w-full">
          <ElmRng01
            label={isGuest ? '당첨 인원수 (방장 제어 · 읽기 전용)' : '당첨 인원수'}
            labelExtra={
              <button
                type="button"
                disabled={isGuest || isRoomClosed}
                onClick={handleToggleLadderWeight}
                className={`text-[11px] px-2 py-0.5 rounded-lg font-bold border transition-all flex items-center gap-1 ${isGuest || isRoomClosed ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                  } ${useLadderWeight
                    ? 'bg-emerald-500 text-white border-emerald-600 shadow-2xs'
                    : resolvedTheme === 'dawn'
                      ? 'bg-white/80 border-[#bfdbfe] text-slate-700 hover:bg-emerald-50 hover:text-emerald-700'
                      : isDark
                        ? 'bg-[#222226] border-[#333338] text-slate-300 hover:bg-[#2c2c32]'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                title={isGuest ? '방장만 가중치를 제어할 수 있습니다' : '가중치 모드 토글'}
              >
                <span className="whitespace-nowrap shrink-0">
                  {useLadderWeight
                    ? `가중치 ON (${members.filter((m) => (m.weight ?? 10) !== 10).length}명)`
                    : '가중치 OFF'}
                </span>
              </button>
            }
            value={winnerCount}
            min={1}
            max={Math.max(1, members.length - 1)}
            step={1}
            unit="명"
            disabled={isGuest || isLadderTracing || isRoomClosed}
            onChange={handleWinnerCountChange}
            colorScheme="indigo"
          />
        </div>

        {/* 퀵 액션 버튼 바: 속도 조절(속도설정/속도접기 토글 지원), 주사위 재배치, 셔플 */}
        <div className="pt-2 border-t border-slate-200/60 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 shrink min-w-0 max-w-full overflow-hidden">
            <span className="text-xs font-bold text-slate-600 dark:text-zinc-300 shrink-0 flex items-center gap-1">
              <span className="whitespace-nowrap">속도:</span>
              <span className="font-mono text-indigo-600 dark:text-indigo-400 font-bold">{ladderSpeed}x</span>
              {isGuest && <Lock className="w-3 h-3 text-slate-400" />}
            </span>
            <button
              type="button"
              onClick={() => setIsSpeedExpanded((prev) => !prev)}
              className="px-2 py-0.5 rounded-lg border text-xs font-medium bg-white dark:bg-zinc-800 border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-700 transition-all cursor-pointer shrink-0"
            >
              {isSpeedExpanded ? '속도접기' : '속도설정'}
            </button>
            {isSpeedExpanded && (
              <ElmSld03
                showNavButtons={false}
                stepWidth={120}
                className="min-w-0 flex-1"
                innerClassName="flex items-center gap-1.5 py-0.5 whitespace-nowrap"
              >
                {LADDER_SPEED_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={isGuest || isRoomClosed}
                    onClick={() => {
                      if (isGuest || isRoomClosed) return;
                      handleChangeLadderSpeed(opt.value);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-all shrink-0 ${isGuest || isRoomClosed ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
                      } ${ladderSpeed === opt.value
                        ? 'bg-indigo-600 text-white border-indigo-700'
                        : 'bg-white dark:bg-zinc-800 border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-slate-300'
                      }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </ElmSld03>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleShuffleMembers}
              disabled={isLadderTracing}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-bold hover:bg-slate-100 dark:hover:bg-zinc-700 disabled:opacity-40 transition-all ${isLadderTracing ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                }`}
              title="참가자 순서 무작위 섞기 (참가자 공통)"
            >
              <Users className="w-3.5 h-3.5 text-sky-500" />
              <span>참가자 섞기</span>
            </button>

            <button
              type="button"
              onClick={handleReshuffleRungs}
              disabled={isLadderTracing}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-bold hover:bg-slate-100 dark:hover:bg-zinc-700 disabled:opacity-40 transition-all ${isLadderTracing ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                }`}
              title="사다리 무작위 섞기 (참가자 공통)"
            >
              <Dices className="w-3.5 h-3.5 text-indigo-500" />
              <span>사다리 섞기</span>
            </button>

            <button
              type="button"
              onClick={handleShuffleGoals}
              disabled={isLadderTracing}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-bold hover:bg-slate-100 dark:hover:bg-zinc-700 disabled:opacity-40 transition-all ${isLadderTracing ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                }`}
              title="사다리 목표 무작위 섞기 (참가자 공통)"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>목표 섞기</span>
            </button>
          </div>
        </div>
      </div>
  );
};
