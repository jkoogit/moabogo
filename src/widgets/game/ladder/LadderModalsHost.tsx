/**
 * [역할] 사다리 게임 내 목표 편집, 도착 안내, 매장 메뉴, 결과, 방 공유, 게스트 아바타/종료 모달 호스트
 */

import React from 'react';
import { Lock, Smile } from 'lucide-react';
import { loadUserGoalPresets, Participant } from '../types';
import type { StoreMenuItem, StorePreset } from '../../../contracts';
import type { ArrivalPopupData, LadderGoal, LadderResultMap } from './types';
import {
  LadderGoalModal,
  LadderArrivalModal,
  StoreMenuSelectModal,
  LadderResultModal,
  LadderShareModal,
} from './LadderModals';

const PRESET_AVATAR_EMOJIS = [
  '🐱', '🐶', '🦊', '🐼', '🦁', '🐻', '🐰', '🐨', '🐯', '🐧', '🐵', '🐸',
  '🦄', '🐲', '🐮', '🐷', '🐭', '🐹', '🐺', '🦝', '🐤', '🦉', '🦈', '🐙',
];

/** [역할] 사다리 모달 호스트 Props */
export interface LadderModalsHostProps {
  isGoalModalOpen: boolean;
  setIsGoalModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  editingGoalCol: number;
  ladderGoals: LadderGoal[];
  onSaveGoal: (colIdx: number, newGoal: LadderGoal) => void;
  arrivalPopup: ArrivalPopupData | null;
  onProceedAfterArrival: (targetIdx?: number) => void;
  onSkipToResult: () => void;
  isGuest: boolean;
  isStoreModalOpen: boolean;
  setIsStoreModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  storeModalMode: 'STORE_ONLY' | 'MEMBER_MENU';
  storeModalMemberId: string;
  selectedStore: StorePreset | null;
  onSelectStore: (store: StorePreset | null) => void;
  onSelectMenuForMember: (memberId: string, item: StoreMenuItem) => void;
  members: Participant[];
  isResultModalOpen: boolean;
  onToggleResultModal: (open: boolean) => void;
  ladderResult: LadderResultMap | null;
  onCopyText: () => void;
  onCopyImageCard: () => void;
  onDownloadImageCard: () => void;
  isShareModalOpen: boolean;
  setIsShareModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  roomId: string | null;
  currentShareUrl: string;
  connectedClients: number;
  isRoomHost: boolean;
  isRoomClosed: boolean;
  onCopyShareUrl: () => void;
  onCopyRoomCode: () => void;
  onLeaveRoom: () => void;
  onJoinRoomByCode: (code: string) => void;
  onCloseRoom: () => void;
  onRestartGame: () => void;
  avatarPickerMemberId: string | null;
  setAvatarPickerMemberId: React.Dispatch<React.SetStateAction<string | null>>;
  onSelectAvatarForMember: (memberId: string, emoji: string) => void;
  isGuestCloseNoticeOpen: boolean;
  setIsGuestCloseNoticeOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsResultModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  resolvedTheme: string;
  isDark: boolean;
}

/** [역할] 사다리 게임의 모든 모달 오버레이를 일괄 렌더링하는 호스트 컴포넌트 */
export const LadderModalsHost: React.FC<LadderModalsHostProps> = ({
  isGoalModalOpen,
  setIsGoalModalOpen,
  editingGoalCol,
  ladderGoals,
  onSaveGoal: handleSaveGoal,
  arrivalPopup,
  onProceedAfterArrival: handleProceedAfterArrival,
  onSkipToResult: handleSkipToResult,
  isGuest,
  isStoreModalOpen,
  setIsStoreModalOpen,
  storeModalMode,
  storeModalMemberId,
  selectedStore,
  onSelectStore: handleSelectStore,
  onSelectMenuForMember: handleSelectMenuForMember,
  members,
  isResultModalOpen,
  onToggleResultModal: handleToggleResultModal,
  ladderResult,
  onCopyText: handleCopyText,
  onCopyImageCard: handleCopyImageCard,
  onDownloadImageCard: handleDownloadImageCard,
  isShareModalOpen,
  setIsShareModalOpen,
  roomId,
  currentShareUrl,
  connectedClients,
  isRoomHost,
  isRoomClosed,
  onCopyShareUrl: handleCopyShareUrl,
  onCopyRoomCode: handleCopyRoomCode,
  onLeaveRoom: handleLeaveRoom,
  onJoinRoomByCode: handleJoinRoomByCode,
  onCloseRoom: handleCloseRoom,
  onRestartGame: handleRestartGame,
  avatarPickerMemberId,
  setAvatarPickerMemberId,
  onSelectAvatarForMember: handleSelectAvatarForMember,
  isGuestCloseNoticeOpen,
  setIsGuestCloseNoticeOpen,
  setIsResultModalOpen,
  resolvedTheme,
  isDark,
}) => {
  return (
    <>
      {/* 목표 수정 모달 */}
      <LadderGoalModal
        isOpen={isGoalModalOpen}
        onClose={() => setIsGoalModalOpen(false)}
        colIndex={editingGoalCol}
        currentGoal={ladderGoals[editingGoalCol] || { text: '통과', icon: '💨' }}
        onSaveGoal={handleSaveGoal}
        presetGoals={loadUserGoalPresets()}
        resolvedTheme={resolvedTheme}
        isDark={isDark}
      />

      {/* 도착 팝업 모달 */}
      <LadderArrivalModal
        arrivalData={arrivalPopup}
        onProceed={handleProceedAfterArrival}
        resolvedTheme={resolvedTheme}
        isDark={isDark}
        isGuest={isGuest}
      />

      {/* 매장 메뉴 선택 모달 */}
      <StoreMenuSelectModal
        isOpen={isStoreModalOpen}
        onClose={() => setIsStoreModalOpen(false)}
        selectedStore={selectedStore}
        onSelectStore={handleSelectStore}
        members={members}
        currentMemberId={storeModalMemberId}
        onSelectMenuForMember={handleSelectMenuForMember}
        mode={storeModalMode}
        resolvedTheme={resolvedTheme}
        isDark={isDark}
      />

      {/* 사다리 최종 결과 전폭 팝업 모달 */}
      <LadderResultModal
        isOpen={isResultModalOpen}
        onClose={() => handleToggleResultModal(false)}
        members={members}
        results={ladderResult}
        selectedStore={selectedStore}
        onCopyText={handleCopyText}
        onCopyImageCard={handleCopyImageCard}
        onDownloadImageCard={handleDownloadImageCard}
        resolvedTheme={resolvedTheme}
        isDark={isDark}
      />

      {/* 실시간 다자간 방 공유 및 크로스 디바이스 QR 코드 모달 */}
      <LadderShareModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        roomId={roomId || ''}
        gameTitle="사다리 게임"
        shareUrl={currentShareUrl}
        connectedClients={connectedClients}
        isHost={isRoomHost}
        isClosed={isRoomClosed}
        onCopyUrl={handleCopyShareUrl}
        onCopyCode={handleCopyRoomCode}
        onLeaveRoom={handleLeaveRoom}
        onJoinRoom={handleJoinRoomByCode}
        onCloseRoom={handleCloseRoom}
        resolvedTheme={resolvedTheme}
        isDark={isDark}
      />

      {/* 🔑 [게스트 아이콘 변경] 참가자 아바타 이모티콘 선택 모달 */}
      {avatarPickerMemberId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div
            className={`w-full max-w-sm rounded-2xl border p-5 shadow-2xl flex flex-col gap-4 ${resolvedTheme === 'dawn'
              ? 'bg-white border-[#bfdbfe]'
              : isDark
                ? 'bg-[#1e1e22] border-[#2e2e34]'
                : 'bg-white border-slate-200'
              }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-800 dark:text-zinc-100 flex items-center gap-1.5">
                <Smile className="w-4 h-4 text-amber-500" />
                <span>참가자 아이콘(이모티콘) 선택</span>
              </h3>
              <button
                type="button"
                onClick={() => setAvatarPickerMemberId(null)}
                className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 p-1 cursor-pointer"
              >
                닫기
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              선택한 아이콘이 실시간으로 참가자들에게 공유됩니다.
            </p>
            <div className="grid grid-cols-6 gap-2 py-2">
              {PRESET_AVATAR_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => handleSelectAvatarForMember(avatarPickerMemberId, emoji)}
                  className="w-11 h-11 text-2xl rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 hover:border-indigo-400 flex items-center justify-center transition-all cursor-pointer active:scale-95"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 🔑 [항목 2-g: 방장이 게임을 종료했을 때 게스트 화면 인터랙션 알림 모달] */}
      {isGuestCloseNoticeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div
            className={`w-full max-w-sm rounded-2xl border p-6 shadow-2xl flex flex-col items-center justify-center gap-4 text-center ${resolvedTheme === 'dawn'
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
                최종 결과를 확인하거나 <strong>[참여종료 및 게임 계속하기]</strong>로 현재 참가자들과 함께 자유롭게 게임을 이어갈 수 있습니다.
              </p>
            </div>
            <div className="w-full flex flex-col gap-2 pt-2">
              {ladderResult && (
                <button
                  type="button"
                  onClick={() => {
                    setIsGuestCloseNoticeOpen(false);
                    setIsResultModalOpen(true);
                  }}
                  className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md cursor-pointer transition-all"
                >
                  최종 결과 팝업 보기
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setIsGuestCloseNoticeOpen(false);
                  handleLeaveRoom();
                }}
                className="w-full py-2.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-bold text-xs cursor-pointer transition-all shadow-2xs"
              >
                참여종료 및 혼자 게임 계속하기
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
