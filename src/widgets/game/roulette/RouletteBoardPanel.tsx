/**
 * [역할] 룰렛 휠 보드, 인라인 항목 칩/가중치 조절, 스핀 버튼 및 결과 공유 패널
 */

import React from 'react';
import {
  Sparkles,
  Play,
  RotateCcw,
  Copy,
  Camera,
  Download,
  Plus,
  Minus,
  Trophy,
  Share2,
  Lock,
} from 'lucide-react';
import { ElmSld03 } from '../../../shared/ui';
import type { RouletteSliceItem } from '../types';
import type { RouletteSlice } from './types';
import { getEffectiveItemWeight } from './rouletteEngine';
import { RouletteWheelSvg } from './RouletteWheelSvg';

/** [역할] 룰렛 보드 패널 Props */
export interface RouletteBoardPanelProps {
  roomId: string | null;
  connectedClients: number;
  isRoomHost: boolean;
  isRoomClosed: boolean;
  isGuest: boolean;
  isSpinning: boolean;
  isGeneratingCard: boolean;
  rouletteItems: RouletteSliceItem[];
  rouletteSlices: RouletteSlice[];
  totalRouletteWeight: number;
  rouletteRotation: number;
  rouletteTransitionDuration: number;
  useRouletteWeight: boolean;
  excludeWinnerMode: boolean;
  excludedRouletteItems: RouletteSliceItem[];
  selectedRouletteWinner: RouletteSliceItem | null;
  resolvedTheme: string;
  isDark: boolean;
  onShareRoom: () => void;
  onCloseRoom: () => void;
  onOpenIconPicker: (id: string) => void;
  onUpdateItemName: (id: string, name: string) => void;
  onUpdateItemWeight: (id: string, delta: number) => void;
  onSpinRoulette: (instant?: boolean, overrideChosen?: RouletteSliceItem, forceRestart?: boolean) => void;
  onResetAll: () => void;
  onToggleResultModal: (open: boolean) => void;
  onCopyText: () => void;
  onCopyImageCard: () => void;
  onDownloadImageCard: () => void;
}

/** [역할] 룰렛 휠 SVG, 인라인 칩 제어 및 결과 요약 카드 컴포넌트 */
export const RouletteBoardPanel: React.FC<RouletteBoardPanelProps> = ({
  roomId,
  connectedClients,
  isRoomHost,
  isRoomClosed,
  isGuest,
  isSpinning,
  isGeneratingCard,
  rouletteItems,
  rouletteSlices,
  totalRouletteWeight,
  rouletteRotation,
  rouletteTransitionDuration,
  useRouletteWeight,
  excludeWinnerMode,
  excludedRouletteItems,
  selectedRouletteWinner,
  resolvedTheme,
  isDark,
  onShareRoom: handleShareRoom,
  onCloseRoom: handleCloseRoom,
  onOpenIconPicker: handleOpenIconPicker,
  onUpdateItemName: handleUpdateItemName,
  onUpdateItemWeight: handleUpdateItemWeight,
  onSpinRoulette: handleSpinRoulette,
  onResetAll,
  onToggleResultModal: handleToggleResultModal,
  onCopyText: handleCopyText,
  onCopyImageCard: handleCopyImageCard,
  onDownloadImageCard: handleDownloadImageCard,
}) => {
  const handleResetClick = onResetAll;
  return (
<div
        className={`p-4 sm:p-6 rounded-2xl border flex flex-col items-center justify-center gap-6 ${
          resolvedTheme === 'dawn'
            ? 'bg-white/80 border-[#bfdbfe]'
            : isDark
            ? 'bg-[#18181b] border-[#27272a]'
            : 'bg-white border-slate-200'
        }`}
      >
        {/* 룰렛 플레이존 타이틀 헤더 */}
        <div className="w-full flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-slate-200/80 dark:border-zinc-800">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm sm:text-base font-extrabold flex items-center gap-1.5 text-slate-900 dark:text-zinc-100 shrink-0">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 animate-pulse shrink-0" />
              <span className="whitespace-nowrap shrink-0">룰렛 플레이존</span>
            </h3>
            {roomId && (
              <span className="px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-950/70 border border-indigo-200 dark:border-indigo-800 text-[10px] font-mono font-bold text-indigo-700 dark:text-indigo-300 shrink-0">
                {roomId}
              </span>
            )}
            {isRoomClosed ? (
              <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[10px] font-bold border border-rose-200 dark:border-rose-900 flex items-center gap-1 shrink-0">
                <Lock className="w-3 h-3" />
                <span className="whitespace-nowrap">종료됨 (초대 폐기)</span>
              </span>
            ) : roomId ? (
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold flex items-center gap-1 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <span className="whitespace-nowrap">{connectedClients}명 동시 접속</span>
              </span>
            ) : null}
            {roomId && isRoomHost && !isRoomClosed && (
              <button
                type="button"
                onClick={handleCloseRoom}
                className="flex items-center gap-1 px-2.5 py-1 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-xs font-bold transition-all cursor-pointer shadow-2xs shrink-0"
                title="초대 링크를 폐기하고 신규 유입을 차단합니다"
              >
                <Lock className="w-3.5 h-3.5 text-rose-600" />
                <span className="whitespace-nowrap">게임 종료</span>
              </button>
            )}
          </div>
        </div>

        {/* 닫힌 방 알림 배너 */}
        {isRoomClosed && (
          <div className="w-full p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 flex items-center justify-between text-xs font-semibold">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-600 shrink-0" />
              <span>방장이 게임을 종료하여 신규 참여가 마감되었습니다. 최종 당첨 결과는 아래 팝업에서 확인 가능합니다.</span>
            </div>
            {selectedRouletteWinner && (
              <button
                type="button"
                onClick={() => handleToggleResultModal(true)}
                className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shrink-0 cursor-pointer"
              >
                결과 팝업 보기
              </button>
            )}
          </div>
        )}

        {/* 상단 인라인 슬라이스 칩들 */}
        <div className="flex flex-wrap items-center justify-center gap-2 max-w-xl">
          {(Array.isArray(rouletteItems) ? rouletteItems : []).map((item, idx) => {
            const rawWeight = item.weight ?? 10;
            const effWeight = getEffectiveItemWeight(item, rouletteItems);
            const pct = rawWeight <= 0 ? 0 : Math.round((effWeight / Math.max(0.001, totalRouletteWeight)) * 100);
            return (
              <div
                key={item.id}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-semibold ${
                  resolvedTheme === 'dawn'
                    ? 'bg-blue-50/70 border-blue-200 text-blue-950'
                    : isDark
                    ? 'bg-[#242429] border-[#34343a] text-slate-200'
                    : 'bg-slate-50 border-slate-200 text-slate-800'
                }`}
              >
                <button
                  type="button"
                  disabled={isGuest}
                  onClick={() => handleOpenIconPicker(item.id)}
                  className={`transition-transform shrink-0 ${
                    isGuest ? 'cursor-not-allowed opacity-80' : 'hover:scale-125 cursor-pointer'
                  }`}
                  title={isGuest ? '방장만 아이콘을 변경할 수 있습니다' : '아이콘 변경'}
                >
                  {item.avatar}
                </button>
                <input
                  type="text"
                  value={item.name}
                  readOnly={isGuest}
                  onChange={(e) => {
                    if (isGuest) return;
                    handleUpdateItemName(item.id, e.target.value);
                  }}
                  placeholder={`항목${idx + 1}`}
                  className="bg-transparent border-b border-transparent hover:border-current focus:border-current outline-none text-xs font-bold w-16 sm:w-20 px-0.5 text-center transition-colors truncate"
                  title={isGuest ? '방장만 항목명을 수정할 수 있습니다' : '클릭하여 항목명 바로 수정'}
                />
                <span className="text-[10px] opacity-60 font-mono shrink-0">{pct}%</span>
                {/* 룰렛 가중치 인라인 조절 컨트롤 */}
                {useRouletteWeight && (
                  <div className="flex items-center gap-0.5 ml-0.5" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      disabled={isGuest}
                      onClick={() => handleUpdateItemWeight(item.id, -1)}
                      className="p-0.5 rounded bg-slate-200 dark:bg-zinc-700 hover:bg-slate-300 dark:hover:bg-zinc-600 text-slate-600 dark:text-zinc-300 active:scale-95 transition-transform disabled:opacity-40 disabled:cursor-not-allowed"
                      title={isGuest ? '방장만 가중치를 수정할 수 있습니다' : '가중치 1 감소 (0 이하 시 다른 항목 가중치 풍선효과 증가)'}
                      aria-label="1 감소"
                    >
                      <Minus className="w-2.5 h-2.5" />
                    </button>
                    <span
                      className={`w-9 py-0.2 rounded border text-[10px] font-mono font-bold text-center tabular-nums select-none ${
                        rawWeight <= 0
                          ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-600 dark:text-amber-400 font-bold'
                          : 'bg-white dark:bg-zinc-800 border-slate-200/90 dark:border-zinc-700 text-indigo-600 dark:text-indigo-400'
                      }`}
                      title={rawWeight <= 0 ? '가중치 0 (회전판 제외, 클릭 시 타 항목 비례 증가)' : `${rawWeight}배 가중치`}
                    >
                      {rawWeight <= 0 ? '0x🎈' : `${rawWeight}x`}
                    </span>
                    <button
                      type="button"
                      disabled={isGuest}
                      onClick={() => handleUpdateItemWeight(item.id, 1)}
                      className="p-0.5 rounded bg-slate-200 dark:bg-zinc-700 hover:bg-slate-300 dark:hover:bg-zinc-600 text-slate-600 dark:text-zinc-300 active:scale-95 transition-transform disabled:opacity-40 disabled:cursor-not-allowed"
                      title={isGuest ? '방장만 가중치를 수정할 수 있습니다' : '가중치 1 증가'}
                      aria-label="1 증가"
                    >
                      <Plus className="w-2.5 h-2.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* 룰렛 휠 본체 (SVG) */}
        <RouletteWheelSvg
          slices={rouletteSlices}
          rotation={rouletteRotation}
          duration={rouletteTransitionDuration}
          isSpinning={isSpinning}
          onCenterClick={isGuest ? undefined : () => handleSpinRoulette(false, undefined, true)}
        />

        {/* 룰렛 메인 컨트롤 버튼 바 (모바일 줄바꿈 방지 및 요소 단위 줄바꿈, 재실행 및 회전중 텍스트 제거) */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 sm:gap-3 w-full max-w-lg">
          {isGuest ? (
            <div className="flex-1 py-3 px-4 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 font-bold text-xs text-center flex items-center justify-center gap-2">
              <span className="w-2 h-2 rounded-full bg-purple-500 animate-ping" />
              <span>
                {isSpinning
                  ? '🏁 초대자가 룰렛을 돌려 함께 회전하는 중...'
                  : '🎮 초대자가 룰렛을 돌리면 모든 화면에서 함께 회전합니다'}
              </span>
            </div>
          ) : (
            <>
              <button
                type="button"
                disabled={isRoomClosed}
                onClick={() => handleSpinRoulette(false, undefined, true)}
                className="flex-1 py-3 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-sm shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap min-w-0"
              >
                <Play className="w-4 h-4 fill-current shrink-0" />
                <span className="whitespace-nowrap">{isRoomClosed ? '게임 마감됨' : '룰렛 돌리기'}</span>
              </button>

              <button
                type="button"
                disabled={isRoomClosed}
                onClick={() => handleSpinRoulette(true, undefined, true)}
                className={`py-3 px-4 rounded-xl border font-bold text-xs shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${
                  resolvedTheme === 'dawn'
                    ? 'bg-blue-100 border-blue-300 text-blue-900 hover:bg-blue-200'
                    : isDark
                    ? 'bg-[#27272a] border-[#3f3f46] text-slate-200 hover:bg-[#323238]'
                    : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <span className="whitespace-nowrap">⚡ 즉시 결과</span>
              </button>
            </>
          )}

          {selectedRouletteWinner && (
            <button
              type="button"
              onClick={() => handleToggleResultModal(true)}
              className="py-3 px-4 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold text-xs shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Trophy className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span className="whitespace-nowrap">결과 팝업 보기</span>
            </button>
          )}
        </div>

        {/* 당첨 결과 알림 카드 */}
        {selectedRouletteWinner && (
          <div
            className={`w-full max-w-md p-4 rounded-2xl border flex flex-col items-center justify-center gap-3 animate-in zoom-in-95 ${
              resolvedTheme === 'dawn'
                ? 'bg-gradient-to-r from-amber-50 to-orange-50 border-amber-300 text-amber-950'
                : isDark
                ? 'bg-gradient-to-r from-amber-950/40 to-orange-950/40 border-amber-700/60 text-amber-200'
                : 'bg-amber-50/80 border-amber-200 text-amber-900'
            }`}
          >
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-500 animate-pulse" />
              <span className="text-xs font-bold">당첨을 축하합니다!</span>
            </div>
            <div className="text-xl sm:text-2xl font-black flex items-center gap-2 tracking-tight">
              <span className="text-3xl">{selectedRouletteWinner.avatar}</span>
              <span>{selectedRouletteWinner.name}</span>
            </div>

            {/* 결과 복사 타이틀 및 3건의 아이콘 */}
            <div className="flex items-center justify-between w-full pt-1 border-t border-amber-200/60 dark:border-amber-800/60">
              <span className="text-xs font-bold text-amber-900/80 dark:text-amber-200/80">
                결과 복사:
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyText}
                  className="p-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-zinc-800 font-bold text-xs shadow-2xs hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-all cursor-pointer flex items-center justify-center"
                  title="룰렛 결과 텍스트 복사"
                >
                  <Copy className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                </button>
                <button
                  type="button"
                  onClick={handleCopyImageCard}
                  disabled={isGeneratingCard}
                  className="p-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-zinc-800 font-bold text-xs shadow-2xs hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-all cursor-pointer flex items-center justify-center disabled:opacity-40"
                  title="룰렛 카드 이미지 복사"
                >
                  <Camera className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                </button>
                <button
                  type="button"
                  onClick={handleDownloadImageCard}
                  disabled={isGeneratingCard}
                  className="p-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-zinc-800 font-bold text-xs shadow-2xs hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-all cursor-pointer flex items-center justify-center disabled:opacity-40"
                  title="룰렛 카드 이미지 파일 저장"
                >
                  <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
  );
};
