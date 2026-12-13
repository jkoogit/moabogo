/**
 * [역할] 사다리 매장 연동 상태 바 및 시스템 사다리 프리셋 슬라이더 헤더
 */

import React from 'react';
import { HelpCircle, Store, Lock } from 'lucide-react';
import { ElmSld03 } from '../../../shared/ui';
import type { Participant } from '../types';
import type { LadderGoalPreset, StorePreset } from '../../../contracts';

/** [역할] 사다리 프리셋 헤더 Props */
export interface LadderPresetHeaderProps {
  selectedStore: StorePreset | null;
  setSelectedStore: (store: StorePreset | null) => void;
  members: Participant[];
  isGuest: boolean;
  showStoreHelp: boolean;
  setShowStoreHelp: React.Dispatch<React.SetStateAction<boolean>>;
  isPresetExpanded: boolean;
  setIsPresetExpanded: React.Dispatch<React.SetStateAction<boolean>>;
  systemLadderPresets: LadderGoalPreset[];
  selectedLadderPresetTitle: string;
  resolvedTheme: string;
  isDark: boolean;
  onOpenStoreOnlyModal: () => void;
  onSelectPreset: (preset: LadderGoalPreset) => void;
}

/** [역할] 사다리 게임 상단 매장 연계 및 프리셋 선택 바 컴포넌트 */
export const LadderPresetHeader: React.FC<LadderPresetHeaderProps> = ({
  selectedStore,
  setSelectedStore,
  members,
  isGuest,
  showStoreHelp,
  setShowStoreHelp,
  isPresetExpanded,
  setIsPresetExpanded,
  systemLadderPresets,
  selectedLadderPresetTitle,
  resolvedTheme,
  isDark,
  onOpenStoreOnlyModal,
  onSelectPreset: handleSelectSystemLadderPreset,
}) => {
  const handleOpenStorePicker = onOpenStoreOnlyModal;
  return (
<div
        className={`p-4 rounded-2xl border space-y-3.5 transition-all ${
          resolvedTheme === 'dawn'
            ? 'bg-[#f0f7ff] border-[#bfdbfe]'
            : isDark
            ? 'bg-[#1a1a1e] border-[#27272a]'
            : 'bg-slate-50 border-slate-200/80'
        }`}
      >
        {/* Row 1: 매장 선택 및 연동 상태 바 */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="text-xl shrink-0">☕</span>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-xs font-bold flex items-center gap-1.5 shrink-0">
                <span className="whitespace-nowrap">{selectedStore ? selectedStore.name : '매장 미선택'}</span>
                {selectedStore && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 font-semibold shrink-0">
                    주문서 자동 생성
                  </span>
                )}
              </h4>
              {/* ? 아이콘 레이어드 팝업 */}
              <div className="relative inline-flex items-center">
                <button
                  type="button"
                  onClick={() => setShowStoreHelp((prev) => !prev)}
                  className="p-1 rounded-lg text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors cursor-pointer"
                  title="매장 연동 안내"
                  aria-label="매장 연동 안내"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                </button>
                {showStoreHelp && (
                  <div className="absolute left-0 top-full mt-1.5 z-40 w-72 max-w-[85vw] p-3 rounded-xl border shadow-xl bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-700 text-[11px] leading-relaxed text-slate-700 dark:text-zinc-300 animate-in fade-in zoom-in-95">
                    <div className="flex items-center justify-between gap-1 pb-1 mb-1 border-b border-slate-100 dark:border-zinc-800 font-bold text-xs text-indigo-600 dark:text-indigo-400">
                      <span>🏪 매장 연계 사다리 설정 안내</span>
                      <button
                        type="button"
                        onClick={() => setShowStoreHelp(false)}
                        className="text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 px-1"
                      >
                        ✕
                      </button>
                    </div>
                    <p>
                      • <b>매장 종속 프리셋</b>: 사내카페/단골식당 등 특정 매장의 메뉴 주문서와 결제 당첨자 산출이 함께 연동됩니다.<br />
                      • <b>매장 없는 프리셋</b>: 참가 인원과 벌칙/청소 등 순수 역할 분담에 최적화된 사다리입니다.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {selectedStore && !isGuest && (
              <button
                type="button"
                onClick={() => setSelectedStore(null)}
                className="px-2.5 py-1 text-xs text-slate-500 hover:text-rose-600 font-medium cursor-pointer"
              >
                매장 해제
              </button>
            )}
            <button
              type="button"
              disabled={isGuest}
              onClick={handleOpenStorePicker}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 text-xs font-bold transition-all ${
                isGuest
                  ? 'opacity-50 cursor-not-allowed bg-slate-100 dark:bg-zinc-800'
                  : 'hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer'
              }`}
              title={isGuest ? '방장만 매장 메뉴를 변경할 수 있습니다 (읽기 전용)' : undefined}
            >
              {isGuest ? <Lock className="w-3.5 h-3.5 text-slate-400" /> : <Store className="w-3.5 h-3.5" />}
              <span>{selectedStore ? '매장 변경' : '매장메뉴 연동'}</span>
              {isGuest && <span className="text-[10px] text-slate-400 font-normal">(방장 전용)</span>}
            </button>
            {systemLadderPresets.length > 0 && (
              <button
                type="button"
                onClick={() => setIsPresetExpanded((prev) => !prev)}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 text-xs font-bold hover:bg-slate-50 dark:hover:bg-zinc-700 transition-all cursor-pointer"
                title="설정 프리셋 목록 펴기/접기"
              >
                <span>{isPresetExpanded ? '프리셋 접기' : '프리셋 펴기'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Row 2: 사다리 게임설정 프리셋 슬라이더 바 (ElmSld03 드래그 휠) */}
        {systemLadderPresets.length > 0 && isPresetExpanded && (
          <div className="pt-2.5 border-t border-slate-200/60 dark:border-zinc-800/60 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400 px-0.5">
              <span className="font-bold flex items-center gap-1 text-slate-700 dark:text-zinc-300">
                <span>🪜</span>
                <span>설정 프리셋</span>
              </span>
            </div>

            <ElmSld03
              showNavButtons={false}
              stepWidth={170}
              className="w-full"
              innerClassName="flex items-center gap-2 py-1 px-0.5"
            >
              {systemLadderPresets.map((preset) => {
                const isSelected = selectedLadderPresetTitle === preset.title;
                const hasStore = !!preset.storeId;
                const isCurrentStoreMatched = selectedStore && preset.storeId === selectedStore.id;

                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={isGuest}
                    onClick={() => handleSelectSystemLadderPreset(preset)}
                    className={`px-3 py-2 rounded-xl border text-xs font-bold transition-all shrink-0 flex items-center gap-2 text-left cursor-pointer ${
                      isGuest ? 'opacity-50 cursor-not-allowed' : ''
                    } ${
                      isSelected
                        ? 'bg-indigo-600 text-white border-indigo-700 shadow-xs'
                        : isCurrentStoreMatched
                        ? 'bg-indigo-50/80 border-indigo-300 text-indigo-900 dark:bg-indigo-950/40 dark:border-indigo-800 dark:text-indigo-200'
                        : resolvedTheme === 'dawn'
                        ? 'bg-white border-[#bfdbfe] text-[#0d2746] hover:bg-blue-50'
                        : isDark
                        ? 'bg-[#18181b] border-zinc-700 text-zinc-300 hover:bg-zinc-800'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                    title={`${preset.description} (${preset.playerCount}인 / ${preset.winnerCount}당첨 / ${preset.storeName || '매장 없음'})`}
                  >
                    <span className="text-base">{preset.category === 'COFFEE' ? '☕' : preset.category === 'LUNCH' ? '🍱' : '🧹'}</span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="truncate max-w-[120px] block font-bold leading-tight">
                          {preset.title.replace(/^[^\s]+\s*/, '')}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-[10px] opacity-75 font-normal mt-0.5">
                        <span>{preset.playerCount}인({preset.winnerCount}당첨)</span>
                        <span>•</span>
                        <span className="truncate max-w-[70px]">
                          {hasStore ? (preset.storeName ? preset.storeName.split(' ')[0] : '매장연동') : '매장없음'}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </ElmSld03>
          </div>
        )}
      </div>
  );
};
