/**
 * [역할] 사다리 게임 메인 보드(참가자 칩·SVG 사다리 뷰어·실행 바·최종 결과 복사 카드) 패널
 */

import React from 'react';
import {
  Share2,
  Lock,
  Check,
  Plus,
  Minus,
  Play,
  SkipForward,
  RotateCcw,
  Trophy,
  Copy,
  Camera,
  Download,
  Smile,
  FastForward,
  Sparkles,
} from 'lucide-react';
import type { Participant } from '../types';
import type { StorePreset } from '../../../contracts';
import type {
  LadderGoal,
  LadderResultMap,
  LadderRevealedGoalCols,
  LadderRung,
} from './types';
import { LADDER_COL_WIDTH } from './types';
import { LadderViewerSvg } from './LadderViewerSvg';
import { MemberNameInput } from './MemberNameInput';

/** [역할] 사다리 보드 패널 Props */
export interface LadderBoardPanelProps {
  ladderSliderRef: React.RefObject<HTMLDivElement | null>;
  roomId: string | null;
  connectedClients: number;
  isGuest: boolean;
  isRoomHost: boolean;
  isRoomClosed: boolean;
  isLadderTracing: boolean;
  isGeneratingCard: boolean;
  currentTabId: string;
  members: Participant[];
  ladderRungs: LadderRung[];
  ladderGoals: LadderGoal[];
  ladderResult: LadderResultMap | null;
  selectedStore: StorePreset | null;
  useLadderWeight: boolean;
  activeTracingMemberIndex: number | null;
  currentTracerPosition: { x: number; y: number } | null;
  currentTracedTrail: { x: number; y: number }[];
  revealedGoals: Record<string, boolean>;
  revealedGoalCols: LadderRevealedGoalCols;
  resolvedTheme: string;
  isDark: boolean;
  onShareRoom: () => void;
  onCloseRoom: () => void;
  onRestartGame: () => void;
  onMouseDown: (e: React.MouseEvent<HTMLDivElement>) => void;
  onMouseMove: (e: React.MouseEvent<HTMLDivElement>) => void;
  onMouseUpOrLeave: () => void;
  onUpdateMemberName: (id: string, name: string) => void;
  onToggleClaimSeat: (id: string) => void;
  onOpenAvatarPicker: (memberId: string) => void;
  onUpdateMemberWeight: (memberId: string, delta: number) => void;
  onOpenStoreMenuPicker: (memberId: string) => void;
  onGoalColClick: (colIdx: number) => void;
  onPlayLadder: (skipTrace?: boolean, broadcast?: boolean) => void;
  onReshuffleRungs: () => void;
  onToggleResultModal: (open: boolean) => void;
  onCopyText: () => void;
  onCopyImageCard: () => void;
  onDownloadImageCard: () => void;
}

/** [역할] 사다리 플레이존 및 결과 요약 카드 UI 패널 컴포넌트 */
export const LadderBoardPanel: React.FC<LadderBoardPanelProps> = ({
  ladderSliderRef,
  roomId,
  connectedClients,
  isGuest,
  isRoomHost,
  isRoomClosed,
  isLadderTracing,
  isGeneratingCard,
  currentTabId,
  members,
  ladderRungs,
  ladderGoals,
  ladderResult,
  selectedStore,
  useLadderWeight,
  activeTracingMemberIndex,
  currentTracerPosition,
  currentTracedTrail,
  revealedGoals,
  revealedGoalCols,
  resolvedTheme,
  isDark,
  onShareRoom: handleShareRoom,
  onCloseRoom: handleCloseRoom,
  onRestartGame: handleRestartGame,
  onMouseDown: handleLadderMouseDown,
  onMouseMove: handleLadderMouseMove,
  onMouseUpOrLeave: handleLadderMouseUpOrLeave,
  onUpdateMemberName: handleUpdateMemberName,
  onToggleClaimSeat: handleToggleClaimSeat,
  onOpenAvatarPicker,
  onUpdateMemberWeight: handleUpdateMemberWeight,
  onOpenStoreMenuPicker: handleOpenStoreMenuPicker,
  onGoalColClick: handleGoalColClick,
  onPlayLadder: handlePlayLadder,
  onReshuffleRungs: handleReshuffleRungs,
  onToggleResultModal: handleToggleResultModal,
  onCopyText: handleCopyText,
  onCopyImageCard: handleCopyImageCard,
  onDownloadImageCard: handleDownloadImageCard,
}) => {
  const isRoomJoined = !!roomId;
  const setAvatarPickerMemberId = (id: string) => onOpenAvatarPicker(id);
  return (
<div
        className={`p-4 sm:p-6 rounded-2xl border flex flex-col items-center justify-center gap-5 ${resolvedTheme === 'dawn'
          ? 'bg-white/80 border-[#bfdbfe]'
          : isDark
            ? 'bg-[#18181b] border-[#27272a]'
            : 'bg-white border-slate-200'
          }`}
      >
        {/* 사다리 플레이존 타이틀 헤더 */}
        <div className="w-full flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-slate-200/80 dark:border-zinc-800">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm sm:text-base font-extrabold flex items-center gap-1.5 text-slate-900 dark:text-zinc-100 shrink-0">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 animate-pulse shrink-0" />
              <span className="whitespace-nowrap shrink-0">사다리 플레이존</span>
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
              <span>방장이 게임을 종료하여 신규 참여가 마감되었습니다. 최종 게임 결과는 아래 팝업에서 확인 가능합니다.</span>
            </div>
            {ladderResult && (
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

        {/* 참가자 헤더 칩 (상단 출발점) - 슬라이드드래그휠 복원 */}
        <div
          ref={ladderSliderRef}
          onMouseDown={handleLadderMouseDown}
          onMouseMove={handleLadderMouseMove}
          onMouseUp={handleLadderMouseUpOrLeave}
          onMouseLeave={handleLadderMouseUpOrLeave}
          className="w-full overflow-x-auto no-scrollbar py-2 cursor-grab active:cursor-grabbing select-none"
        >
          <div
            className="flex items-start select-none"
            style={{ width: members.length * LADDER_COL_WIDTH }}
          >
            {members.map((m, idx) => {
              const isClaimedByMe = m.claimedBy === currentTabId;
              const isClaimedByOther = m.claimedBy && !isClaimedByMe;
              const isOdd = idx % 2 === 1;
              return (
                <div
                  key={m.id}
                  style={{ width: LADDER_COL_WIDTH }}
                  className={`flex flex-col items-center justify-start shrink-0 px-1 transition-all ${isOdd ? 'pt-7' : 'pt-0'
                    }`}
                >
                  {/* 2. 아이콘 상단 참가자 이름 직접 수정 입력필드 (항목 2-d: 한글 IME 중복 입력 방어) */}
                  <div className="w-full mb-1">
                    <MemberNameInput
                      initialName={m.name}
                      disabled={isLadderTracing || (isGuest && m.claimedBy !== currentTabId)}
                      onCommit={(newName) => handleUpdateMemberName(m.id, newName)}
                    />
                  </div>

                  {/* 3. 자리 찜하기 및 아바타 아이콘 영역 (높이 동일하게 고정하여 단차 0%) */}
                  <button
                    type="button"
                    onClick={() => handleToggleClaimSeat(m.id)}
                    className={`relative w-full p-2 rounded-xl border flex flex-col items-center justify-center transition-all cursor-pointer ${isClaimedByMe
                      ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200 shadow-xs ring-2 ring-indigo-400'
                      : isClaimedByOther
                        ? 'border-slate-300 dark:border-zinc-700 bg-slate-100/60 dark:bg-zinc-800/40 opacity-75'
                        : 'border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:border-indigo-300'
                      }`}
                    title={isClaimedByMe ? '내 자리 (클릭 시 점유 해제)' : '내 자리로 찜하기'}
                  >
                    {/* 내자리 선택 시 우상단 체크마크 배지 (단차 발생 방지) */}
                    {isClaimedByMe && (
                      <>
                        <span
                          className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow-xs ring-2 ring-white dark:ring-zinc-800 z-10 animate-in zoom-in-75"
                          title="내 자리 선택됨"
                        >
                          <Check className="w-3 h-3 stroke-[3]" />
                        </span>
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            setAvatarPickerMemberId(m.id);
                          }}
                          className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-amber-500 hover:bg-amber-600 text-white flex items-center justify-center shadow-xs ring-2 ring-white dark:ring-zinc-800 z-10 animate-in zoom-in-75 cursor-pointer"
                          title="아이콘 이모티콘 변경"
                        >
                          <Smile className="w-3 h-3" />
                        </span>
                      </>
                    )}

                    <div className="w-10 h-10 rounded-full overflow-hidden flex items-center justify-center bg-slate-100 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 shrink-0 shadow-2xs">
                      {m.selectedMenu?.imageUrl ? (
                        <img
                          src={m.selectedMenu.imageUrl}
                          alt={m.selectedMenu.name}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            (e.currentTarget as HTMLElement).style.display = 'none';
                            const parent = e.currentTarget.parentElement;
                            if (parent) {
                              const span = document.createElement('span');
                              span.className = 'text-xl';
                              span.innerText = m.avatar || '☕';
                              parent.appendChild(span);
                            }
                          }}
                        />
                      ) : (
                        <span className="text-xl">{m.avatar}</span>
                      )}
                    </div>
                  </button>

                  {/* 사다리 가중치 조절 컨트롤 */}
                  {useLadderWeight && (
                    <div
                      className="mt-1 flex items-center justify-center gap-0.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={isGuest}
                        onClick={() => handleUpdateMemberWeight(m.id, -1)}
                        className="p-1 rounded-md bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-600 dark:text-zinc-300 active:scale-95 transition-transform disabled:opacity-40 disabled:cursor-not-allowed"
                        title={isGuest ? '방장만 가중치를 수정할 수 있습니다' : '가중치 1 감소 (0 이하 시 다른 참가자 가중치 풍선효과 증가)'}
                        aria-label="1 감소"
                      >
                        <Minus className="w-2.5 h-2.5" />
                      </button>
                      <span
                        className={`min-w-11 px-1 py-0.5 rounded-md border text-[10px] font-mono font-bold text-center tabular-nums inline-block shadow-2xs select-none ${
                          (m.weight ?? 10) <= 0
                            ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-600 dark:text-amber-400 font-bold'
                            : 'bg-slate-100 dark:bg-zinc-800/90 border-slate-200/90 dark:border-zinc-700 text-indigo-600 dark:text-indigo-400'
                        }`}
                        title={(m.weight ?? 10) <= 0 ? '가중치 0 (당첨 제외, 클릭 시 타 참가자 비례 증가)' : `${m.weight ?? 10}배 가중치`}
                      >
                        {(m.weight ?? 10) <= 0 ? '0x🎈' : `${m.weight ?? 10}x`}
                      </span>
                      <button
                        type="button"
                        disabled={isGuest}
                        onClick={() => handleUpdateMemberWeight(m.id, 1)}
                        className="p-1 rounded-md bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-600 dark:text-zinc-300 active:scale-95 transition-transform disabled:opacity-40 disabled:cursor-not-allowed"
                        title={isGuest ? '방장만 가중치를 수정할 수 있습니다' : '가중치 1 증가'}
                        aria-label="1 증가"
                      >
                        <Plus className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  )}

                  {/* 매장 메뉴 선택 버튼 (매장 선택 시) 또는 내 자리 아이콘 변경 버튼 */}
                  {selectedStore ? (
                    <button
                      type="button"
                      onClick={() => handleOpenStoreMenuPicker(m.id)}
                      className="mt-1 px-1.5 py-0.5 rounded text-[10px] border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-300 truncate max-w-full font-medium hover:bg-amber-100 cursor-pointer"
                    >
                      {m.selectedMenu ? m.selectedMenu.name : '+ 메뉴 선택'}
                    </button>
                  ) : isClaimedByMe ? (
                    <button
                      type="button"
                      onClick={() => setAvatarPickerMemberId(m.id)}
                      className="mt-1 px-1.5 py-0.5 rounded text-[10px] border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 truncate max-w-full font-medium hover:bg-indigo-100 cursor-pointer"
                      title="아바타 아이콘 변경"
                    >
                      아이콘 변경
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>

          {/* 사다리 SVG 및 하단 목표 */}
          <div className="pt-2">
            <LadderViewerSvg
              members={members}
              ladderGoals={ladderGoals}
              ladderRungs={ladderRungs}
              ladderResult={ladderResult}
              revealedGoals={revealedGoals}
              revealedGoalCols={revealedGoalCols}
              isLadderTracing={isLadderTracing}
              activeTracingMemberIndex={activeTracingMemberIndex}
              currentTracerPosition={currentTracerPosition}
              currentTracedTrail={currentTracedTrail}
              onGoalColClick={handleGoalColClick}
              resolvedTheme={resolvedTheme}
              isDark={isDark}
            />
          </div>
        </div>

        {/* 메인 실행 버튼 바 (모바일 버튼 텍스트 줄바꿈 방지 및 요소 단위 줄바꿈) */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 sm:gap-3 w-full max-w-lg">
          {isRoomJoined && !isRoomHost ? (
            <div className="flex-1 py-3 px-4 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 font-bold text-xs text-center flex items-center justify-center gap-2">
              <span className="w-2 h-2 rounded-full bg-purple-500 animate-ping" />
              <span>{isLadderTracing ? '🏁 초대자가 사다리를 시작하여 함께 달리는 중...' : '🎮 초대자가 게임을 시작하면 화면이 동시에 시작됩니다'}</span>
            </div>
          ) : isRoomClosed ? (
            /* 🔑 [항목 2-i: 방장이 게임 종료 후 화면에서 바로 새 게임으로 재시작할 수 있는 액션 제공] */
            <button
              type="button"
              onClick={handleRestartGame}
              className="flex-1 py-3 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap min-w-0"
            >
              <Play className="w-4 h-4 fill-current shrink-0" />
              <span className="whitespace-nowrap">새 게임으로 다시 시작 (방 재활성화)</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => handlePlayLadder(false, true)}
                disabled={isLadderTracing}
                className="flex-1 py-3 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap min-w-0"
              >
                <Play className="w-4 h-4 fill-current shrink-0" />
                <span className="whitespace-nowrap">{isLadderTracing ? '사다리 타는 중...' : (isRoomJoined ? '전체 동시 사다리 타기' : '사다리 타기')}</span>
              </button>

              <button
                type="button"
                onClick={() => handlePlayLadder(true, true)}
                className={`py-3 px-4 rounded-xl border font-bold text-xs shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${resolvedTheme === 'dawn'
                  ? 'bg-blue-100 border-blue-300 text-blue-900 hover:bg-blue-200'
                  : isDark
                    ? 'bg-[#27272a] border-[#3f3f46] text-slate-200 hover:bg-[#323238]'
                    : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
                  }`}
              >
                <FastForward className="w-3.5 h-3.5 shrink-0" />
                <span className="whitespace-nowrap">{isRoomJoined ? '전체 즉시 결과' : '즉시 결과'}</span>
              </button>
            </>
          )}

          {ladderResult && (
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

        {/* 사다리 최종 결과 및 공유 카드 */}
        {ladderResult && (
          <div
            className={`w-full max-w-lg p-5 rounded-2xl border flex flex-col gap-4 animate-in zoom-in-95 ${resolvedTheme === 'dawn'
              ? 'bg-[#f0f7ff] border-[#bfdbfe]'
              : isDark
                ? 'bg-[#18181b] border-[#27272a]'
                : 'bg-slate-50 border-slate-200'
              }`}
          >
            <div className="flex items-center justify-between pb-2 border-b border-black/10 dark:border-white/10">
              <h4 className="text-xs font-bold flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-indigo-500" />
                <span>사다리타기 최종 매칭 결과</span>
              </h4>
              <span className="text-[11px] text-slate-400">{members.length}명 전원 완료</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
              {members.map((m) => {
                const res = ladderResult[m.id];
                return (
                  <div
                    key={m.id}
                    className={`p-2.5 rounded-xl border flex items-center gap-2 ${res?.isWinner
                      ? 'bg-amber-100 dark:bg-amber-950/60 border-amber-400 dark:border-amber-700 text-amber-950 dark:text-amber-200 font-bold'
                      : 'bg-white dark:bg-zinc-800 border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-slate-300'
                      }`}
                  >
                    <span className="text-xl shrink-0">{m.avatar}</span>
                    <div className="truncate min-w-0">
                      <p className="text-xs font-bold truncate">{m.name}</p>
                      <p className="text-[11px] flex items-center gap-1 mt-0.5">
                        <span>{res?.icon}</span>
                        <span className="truncate">{res?.text}</span>
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 결과 복사 타이틀 및 3건의 아이콘 */}
            <div className="flex items-center justify-between pt-1 border-t border-black/5 dark:border-white/5">
              <span className="text-xs font-bold text-slate-600 dark:text-zinc-300">
                결과 복사:
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyText}
                  className="p-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 font-bold text-xs shadow-2xs hover:bg-slate-100 dark:hover:bg-zinc-700 transition-all cursor-pointer flex items-center justify-center"
                  title="사다리 결과 텍스트 복사"
                >
                  <Copy className="w-4 h-4 text-indigo-500" />
                </button>
                <button
                  type="button"
                  onClick={handleCopyImageCard}
                  disabled={isGeneratingCard}
                  className="p-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 font-bold text-xs shadow-2xs hover:bg-slate-100 dark:hover:bg-zinc-700 transition-all cursor-pointer flex items-center justify-center disabled:opacity-40"
                  title="사다리 결과 카드 이미지 복사"
                >
                  <Camera className="w-4 h-4 text-indigo-500" />
                </button>
                <button
                  type="button"
                  onClick={handleDownloadImageCard}
                  disabled={isGeneratingCard}
                  className="p-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 font-bold text-xs shadow-2xs hover:bg-slate-100 dark:hover:bg-zinc-700 transition-all cursor-pointer flex items-center justify-center disabled:opacity-40"
                  title="사다리 결과 카드 이미지 파일 저장"
                >
                  <Download className="w-4 h-4 text-emerald-500" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
  );
};
