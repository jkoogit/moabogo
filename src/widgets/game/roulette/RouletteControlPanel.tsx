/**
 * [역할] 룰렛 상단 프리셋 선택 · 항목 수/가중치/제외 모드 설정 컨트롤 패널
 */

import React from 'react';
import { SlidersHorizontal, HelpCircle, Lock, Dices } from 'lucide-react';
import { ElmRng01, ElmSld03 } from '../../../shared/ui';
import type { RoulettePreset, UserRoulettePreset } from '../../../contracts';
import type { Participant, RouletteSliceItem } from '../types';
import { DEFAULT_FIVE_ITEMS_PRESET } from './types';

/** [역할] 룰렛 컨트롤 패널 Props */
export interface RouletteControlPanelProps {
  roulettePresetTitle: string;
  roomId: string | null;
  systemPresets: RoulettePreset[];
  personalPresets: UserRoulettePreset[];
  members: Participant[];
  rouletteItems: RouletteSliceItem[];
  excludedRouletteItems: RouletteSliceItem[];
  useRouletteWeight: boolean;
  excludeWinnerMode: boolean;
  maxItemLimit: number;
  isGuest: boolean;
  isSpinning: boolean;
  isRoomClosed: boolean;
  isItemCountDisabled: boolean;
  isGuestHome?: boolean;
  resolvedTheme: string;
  isDark: boolean;
  onApplyMembersToRoulette: () => void;
  onSelectPreset: (preset: RoulettePreset) => void;
  onUpdateItemCount: (count: number) => void;
  onAddItemThreshold: () => void;
  onToggleWeight: () => void;
  onToggleExcludeWinnerMode: () => void;
  onShuffleItems: () => void;
  onOpenSettingModal: () => void;
  onOpenHelp: () => void;
}

/** [역할] 룰렛 주제 헤더, 프리셋 슬라이더 및 설정 바 컴포넌트 */
export const RouletteControlPanel: React.FC<RouletteControlPanelProps> = ({
  roulettePresetTitle,
  roomId,
  systemPresets,
  personalPresets,
  members,
  rouletteItems,
  excludedRouletteItems,
  useRouletteWeight,
  excludeWinnerMode,
  maxItemLimit,
  isGuest,
  isSpinning,
  isRoomClosed,
  isItemCountDisabled,
  isGuestHome = false,
  resolvedTheme,
  isDark,
  onApplyMembersToRoulette: handleApplyMembersToRoulette,
  onSelectPreset: handleSelectPreset,
  onUpdateItemCount: handleUpdateRouletteItemCount,
  onAddItemThreshold: handleAddItemThreshold,
  onToggleWeight: handleToggleRouletteWeight,
  onToggleExcludeWinnerMode: handleToggleExcludeWinnerMode,
  onShuffleItems: handleShuffleRouletteItems,
  onOpenSettingModal,
  onOpenHelp,
}) => {
  const setIsSettingModalOpen = (_: boolean) => onOpenSettingModal();
  const setIsHelpOpen = (_: boolean) => onOpenHelp();
  return (
      <div
        className={`p-4 rounded-2xl border space-y-3 ${
          resolvedTheme === 'dawn'
            ? 'bg-[#f0f7ff] border-[#bfdbfe]'
            : isDark
            ? 'bg-[#1a1a1e] border-[#27272a]'
            : 'bg-slate-50 border-slate-200/80'
        }`}
      >
        {/* 1. 현재 룰렛 주제 헤더 바 */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pb-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-slate-700 dark:text-zinc-300">
              설정 룰렛 :
            </span>
            <span className="text-xs font-black text-indigo-600 dark:text-indigo-400">
              {roulettePresetTitle}
            </span>
            {roomId && (
              <span className="px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-950/70 border border-indigo-200 dark:border-indigo-800 text-[10px] font-mono font-bold text-indigo-700 dark:text-indigo-300">
                {roomId}
              </span>
            )}
            {excludedRouletteItems.length > 0 && (
              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30">
                {excludedRouletteItems.length}개 항목 제외 중
              </span>
            )}
            <button
              type="button"
              onClick={() => setIsHelpOpen(true)}
              className="p-1 rounded-lg text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors cursor-pointer"
              title="룰렛 이용 안내"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 2. 추천 프리셋 원터치 슬라이드 (시스템/개인 프리셋 미등록 시 숨김) */}
        {(systemPresets.length > 0 || (!isGuestHome && personalPresets.length > 0)) && (
        <div className="pt-2 border-t border-slate-200/60 dark:border-zinc-800/80 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 dark:text-zinc-400">
              📌 추천 프리셋:
            </span>
            <button
              type="button"
              disabled={isSpinning}
              onClick={() => {
                if (isSpinning) return;
                handleApplyMembersToRoulette();
              }}
              className={`text-[11px] font-bold flex items-center gap-1 shrink-0 ${
                isSpinning
                  ? 'text-slate-400 cursor-not-allowed opacity-50'
                  : 'text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer'
              }`}
            >
              <span>👥</span>
              <span>참여 멤버 ({members.length}명) 반영</span>
            </button>
          </div>
          <ElmSld03
            showNavButtons={false}
            stepWidth={160}
            className="w-full"
            innerClassName="flex items-center gap-1.5 py-1 px-0.5"
          >
            {(isGuestHome
              ? systemPresets
              : [DEFAULT_FIVE_ITEMS_PRESET, ...personalPresets, ...systemPresets]
            ).map((preset) => {
              const isSelected = roulettePresetTitle === preset.title;
              const userPreset = 'sourceType' in preset ? (preset as UserRoulettePreset) : undefined;
              const hasSource = Boolean(userPreset?.sourceType && userPreset.sourceType !== 'DIRECT');
              return (
                <button
                  key={preset.id}
                  type="button"
                  disabled={isSpinning}
                  onClick={() => {
                    if (isSpinning) return;
                    handleSelectPreset(preset);
                  }}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 whitespace-nowrap ${
                    isSpinning ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                  } ${
                    isSelected
                      ? 'bg-indigo-600 text-white border-indigo-700 shadow-xs'
                      : resolvedTheme === 'dawn'
                      ? 'bg-white border-[#bfdbfe] text-[#0d2746] hover:bg-blue-50'
                      : isDark
                      ? 'bg-[#222226] border-[#333338] text-slate-300 hover:bg-[#2c2c32]'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>{preset.icon || '🎯'}</span>
                  <span className="whitespace-nowrap">{preset.title.replace(/^[^\s]+\s*/, '')}</span>
                  {hasSource && (
                    <span
                      className={`text-[9px] px-1.5 py-0.2 rounded font-semibold whitespace-nowrap ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                      }`}
                    >
                      {(preset as UserRoulettePreset).sourceType === 'GOAL' ? '🎯 목표' : '🧹 당번'}
                    </span>
                  )}
                </button>
              );
            })}
          </ElmSld03>
        </div>
        )}

        {/* 3. 룰렛 항목 인디케이터 & 가중치 모드 토글 (사다리와 동일하게 가중치 OFF 다음에 우측 인원수 입력요소 연동) */}
        <div className="w-full pt-2 border-t border-slate-200/60 dark:border-zinc-800/80">
          <ElmRng01
            label={isGuest ? '설정 항목 수 (방장 제어 · 읽기 전용)' : '설정 항목 수'}
            labelExtra={
              <div className="flex items-center gap-1.5 flex-wrap">
                {isGuest && (
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-200 dark:bg-zinc-700 text-slate-600 dark:text-zinc-300 font-normal flex items-center gap-1">
                    <Lock className="w-3 h-3" /> 방장 제어
                  </span>
                )}
                {isItemCountDisabled && (
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold flex items-center gap-1">
                    <Lock className="w-3 h-3" /> 참여모임 인원 유지
                  </span>
                )}
                <button
                  type="button"
                  disabled={isGuest}
                  onClick={handleToggleRouletteWeight}
                  className={`text-xs px-2.5 py-1 rounded-lg font-bold border transition-all flex items-center gap-1.5 shrink-0 ${
                    isGuest ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                  } ${
                    useRouletteWeight
                      ? 'bg-emerald-500 text-white border-emerald-600 shadow-2xs'
                      : resolvedTheme === 'dawn'
                      ? 'bg-white/80 border-[#bfdbfe] text-slate-700 hover:bg-emerald-50 hover:text-emerald-700'
                      : isDark
                      ? 'bg-[#222226] border-[#333338] text-slate-300 hover:bg-[#2c2c32]'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span>{useRouletteWeight ? '가중치 ON' : '가중치 OFF'}</span>
                </button>
              </div>
            }
            value={rouletteItems.length}
            min={2}
            max={maxItemLimit}
            step={1}
            unit="개"
            onAddThreshold={isGuest || isItemCountDisabled ? undefined : handleAddItemThreshold}
            disabled={isGuest || isSpinning || isItemCountDisabled}
            title={isItemCountDisabled ? '참여모임 인원으로 고정되어 있습니다 (수동설정 시 변경 가능)' : undefined}
            onChange={(val: number) => {
              if (isGuest || isItemCountDisabled) return;
              handleUpdateRouletteItemCount(val);
            }}
            colorScheme="indigo"
          />
        </div>

        {/* 4. 항목 조정 & 프리셋 설정 버튼 + 항목 섞기 */}
        <div className="pt-2 border-t border-slate-200/60 dark:border-zinc-800/80 flex items-center justify-between gap-2.5 flex-wrap">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-slate-600 dark:text-zinc-300">항목 조정:</span>
            <span className="text-[11px] text-slate-400">
              {isGuest ? '방장만 항목 및 가중치를 변경할 수 있습니다' : '개별 명칭 및 가중치 세부 설정'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSpinning}
              onClick={handleShuffleRouletteItems}
              className={`flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-bold transition-all ${
                isSpinning ? 'opacity-50 cursor-not-allowed' : 'hover:bg-slate-100 dark:hover:bg-zinc-700 cursor-pointer'
              }`}
              title="룰렛 항목 순서 무작위 섞기 (참가자 공통)"
            >
              <Dices className="w-3.5 h-3.5 text-indigo-500" />
              <span>항목 섞기</span>
            </button>

            <button
              type="button"
              disabled={isGuest}
              onClick={() => {
                if (isGuest) return;
                setIsSettingModalOpen(true);
              }}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-white text-xs font-bold transition-all shadow-xs shrink-0 ${
                isGuest
                  ? 'bg-slate-400 dark:bg-zinc-700 cursor-not-allowed opacity-60'
                  : 'bg-indigo-600 hover:bg-indigo-700 cursor-pointer'
              }`}
            >
              {isGuest ? <Lock className="w-3.5 h-3.5" /> : <SlidersHorizontal className="w-3.5 h-3.5" />}
              <span>{isGuest ? '항목 설정 (방장 전용)' : '항목 상세설정'}</span>
            </button>
          </div>
        </div>
      </div>
  );
};
