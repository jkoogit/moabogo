/**
 * [역할] 실시간 사다리 게임 보드 및 멀티플레이어 상태 오케스트레이션 위젯
 * - 라이프사이클/Refs, 카메라 제어, 멀티룸 동기화, 주행 엔진, 프리셋/가중치, 보드/결과 내보내기 훅을 조합합니다.
 */

import React, { useState, useRef } from 'react';
import { Participant } from '../types';
import {
  ArrivalPopupData,
  LadderGoal,
  LadderResultMap,
  LadderRevealedGoalCols,
  LadderRung,
} from './types';
import type { StorePreset } from '../../../contracts';
import type { LadderChannelHandle } from './ladderSyncChannel';
import { createLadderCameraController } from './ladderCameraHelpers';
import { useLadderLifecycleEffects } from './useLadderLifecycleEffects';
import { useLadderRoomSync } from './useLadderRoomSync';
import { useLadderPlayEngine } from './useLadderPlayEngine';
import { useLadderPresetAndWeight } from './useLadderPresetAndWeight';
import { useLadderBoardActions } from './useLadderBoardActions';
import { useLadderResultExport } from './useLadderResultExport';
import { LadderPresetHeader } from './LadderPresetHeader';
import { LadderControlPanel } from './LadderControlPanel';
import { LadderBoardPanel } from './LadderBoardPanel';
import { LadderModalsHost } from './LadderModalsHost';

/** [역할] 사다리 게임 존 위젯 Props */
export interface LadderGameZoneProps {
  members: Participant[];
  setMembers: React.Dispatch<React.SetStateAction<Participant[]>>;
  selectedStore: StorePreset | null;
  setSelectedStore: (store: StorePreset | null) => void;
  winnerCount: number;
  setWinnerCount: React.Dispatch<React.SetStateAction<number>>;
  ladderGoals: LadderGoal[];
  setLadderGoals: React.Dispatch<React.SetStateAction<LadderGoal[]>>;
  currentTabId: string;
  showToast: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
  resolvedTheme: string;
  isDark: boolean;
  onRegisterShareHandler?: (handler: () => void) => void;
  onRegisterLeaveHandler?: (handler: () => void) => void;
  onRoomModeChange?: (inRoom: boolean, isHost: boolean) => void;
  onNavigateGameTab?: (targetTab: 'SPLIT' | 'LADDER' | 'ROULETTE') => void;
  onRegisterBroadcastTab?: (broadcaster: (tab: 'SPLIT' | 'LADDER' | 'ROULETTE') => void) => void;
}

/** [역할] 사다리 게임 메인 위젯 오케스트레이터 컴포넌트 */
export const LadderGameZone: React.FC<LadderGameZoneProps> = ({
  members,
  setMembers,
  selectedStore,
  setSelectedStore,
  winnerCount,
  setWinnerCount,
  ladderGoals,
  setLadderGoals,
  currentTabId,
  showToast,
  resolvedTheme,
  isDark,
  onRegisterShareHandler,
  onRegisterLeaveHandler,
  onRoomModeChange,
  onNavigateGameTab,
  onRegisterBroadcastTab,
}) => {
  const [ladderSeed, setLadderSeed] = useState<number>(() => Math.floor(Math.random() * 9999) + 1);
  const [ladderSpeed, setLadderSpeed] = useState<number>(1.0);
  const [isSpeedExpanded, setIsSpeedExpanded] = useState<boolean>(false);
  const [isPresetExpanded, setIsPresetExpanded] = useState<boolean>(true);
  const [isLadderTracing, setIsLadderTracing] = useState<boolean>(false);
  const [activeTracingMemberIndex, setActiveTracingMemberIndex] = useState<number | null>(null);
  const [currentTracerPosition, setCurrentTracerPosition] = useState<{ x: number; y: number } | null>(null);
  const [currentTracedTrail, setCurrentTracedTrail] = useState<{ x: number; y: number }[]>([]);
  const [revealedGoals, setRevealedGoals] = useState<Record<string, boolean>>({});
  const [revealedGoalCols, setRevealedGoalCols] = useState<LadderRevealedGoalCols>({});
  const [ladderResult, setLadderResult] = useState<LadderResultMap | null>(null);
  const [arrivalPopup, setArrivalPopup] = useState<ArrivalPopupData | null>(null);
  const [isGeneratingCard, setIsGeneratingCard] = useState<boolean>(false);
  const [useLadderWeight, setUseLadderWeight] = useState<boolean>(false);
  const [isResultModalOpen, setIsResultModalOpen] = useState<boolean>(false);
  const [customLadderRungs, setCustomLadderRungs] = useState<LadderRung[] | null>(null);

  const [isGoalModalOpen, setIsGoalModalOpen] = useState<boolean>(false);
  const [editingGoalCol, setEditingGoalCol] = useState<number>(0);
  const [isStoreModalOpen, setIsStoreModalOpen] = useState<boolean>(false);
  const [storeModalMemberId, setStoreModalMemberId] = useState<string>('');
  const [storeModalMode, setStoreModalMode] = useState<'STORE_ONLY' | 'MEMBER_MENU'>('STORE_ONLY');
  const [avatarPickerMemberId, setAvatarPickerMemberId] = useState<string | null>(null);
  const [showStoreHelp, setShowStoreHelp] = useState<boolean>(false);

  const [roomId, setRoomId] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('room');
    }
    return null;
  });
  const [hostToken, setHostToken] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      const rId = new URLSearchParams(window.location.search).get('room');
      if (rId) return window.sessionStorage.getItem(`moabogo_host_token_${rId}`);
    }
    return null;
  });
  const [isRoomHost, setIsRoomHost] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const rId = new URLSearchParams(window.location.search).get('room');
      if (rId) return !!window.sessionStorage.getItem(`moabogo_host_token_${rId}`);
    }
    return false;
  });
  const [isRoomClosed, setIsRoomClosed] = useState<boolean>(false);
  const channelRef = useRef<LadderChannelHandle | null>(null);
  const isGuest = !!roomId && !isRoomHost;

  const lifecycle = useLadderLifecycleEffects({
    members,
    setMembers,
    selectedStore,
    winnerCount,
    setWinnerCount,
    ladderGoals,
    setLadderGoals,
    ladderSeed,
    customLadderRungs,
    setCustomLadderRungs,
    useLadderWeight,
    ladderSpeed,
    ladderResult,
    setLadderResult,
    revealedGoals,
    setRevealedGoals,
    revealedGoalCols,
    setRevealedGoalCols,
    arrivalPopup,
    setArrivalPopup,
    setIsResultModalOpen,
    isLadderTracing,
    roomId,
    hostToken,
    isRoomHost,
    isGuest,
    isRoomClosed,
    channelRef,
    showToast,
  });

  const camera = createLadderCameraController({
    ladderSliderRef: lifecycle.ladderSliderRef,
    isDraggingLadderRef: lifecycle.isDraggingLadderRef,
    cameraScrollRef: lifecycle.cameraScrollRef,
    cameraLookAheadRef: lifecycle.cameraLookAheadRef,
    panRafIdRef: lifecycle.panRafIdRef,
    ladderSpeedRef: lifecycle.ladderSpeedRef,
  });

  const sync = useLadderRoomSync({
    currentTabId,
    members,
    setMembers,
    selectedStore,
    setSelectedStore,
    winnerCount,
    setWinnerCount,
    ladderGoals,
    setLadderGoals,
    ladderSeed,
    setLadderSeed,
    customLadderRungs,
    setCustomLadderRungs,
    ladderRungs: lifecycle.ladderRungs,
    useLadderWeight,
    setUseLadderWeight,
    ladderSpeed,
    setLadderSpeed,
    ladderResult,
    setLadderResult,
    setRevealedGoals,
    setRevealedGoalCols,
    setArrivalPopup,
    setIsResultModalOpen,
    setIsLadderTracing,
    setActiveTracingMemberIndex,
    setCurrentTracerPosition,
    setCurrentTracedTrail,
    roomId,
    setRoomId,
    hostToken,
    setHostToken,
    isRoomHost,
    setIsRoomHost,
    isRoomClosed,
    setIsRoomClosed,
    channelRef,
    membersRef: lifecycle.membersRef,
    ladderGoalsRef: lifecycle.ladderGoalsRef,
    ladderSeedRef: lifecycle.ladderSeedRef,
    winnerCountRef: lifecycle.winnerCountRef,
    useLadderWeightRef: lifecycle.useLadderWeightRef,
    ladderSpeedRef: lifecycle.ladderSpeedRef,
    selectedStoreRef: lifecycle.selectedStoreRef,
    ladderResultRef: lifecycle.ladderResultRef,
    revealedGoalsRef: lifecycle.revealedGoalsRef,
    revealedGoalColsRef: lifecycle.revealedGoalColsRef,
    hostTokenRef: lifecycle.hostTokenRef,
    isRoomClosedRef: lifecycle.isRoomClosedRef,
    showToastRef: lifecycle.showToastRef,
    prevMembersCountRef: lifecycle.prevMembersCountRef,
    prevWinnerCountRef: lifecycle.prevWinnerCountRef,
    prevStoreIdRef: lifecycle.prevStoreIdRef,
    prevSettingsKeyRef: lifecycle.prevSettingsKeyRef,
    handlePlayLadderRef: lifecycle.handlePlayLadderRef,
    handleProceedRef: lifecycle.handleProceedRef,
    getHostToken: lifecycle.getHostToken,
    clearTracingTimers: lifecycle.clearTracingTimers,
    ensureTracerVisible: camera.ensureTracerVisible,
    onRegisterShareHandler,
    onRegisterLeaveHandler,
    onRoomModeChange,
    onNavigateGameTab,
    onRegisterBroadcastTab,
  });

  const presetCtrl = useLadderPresetAndWeight({
    members,
    setMembers,
    winnerCount,
    setWinnerCount,
    setLadderGoals,
    setSelectedStore,
    setLadderSeed,
    setCustomLadderRungs,
    setLadderSpeed,
    setUseLadderWeight,
    isGuest,
    isRoomHost,
    isRoomClosed,
    isLadderTracing,
    membersRef: lifecycle.membersRef,
    ladderGoalsRef: lifecycle.ladderGoalsRef,
    ladderSeedRef: lifecycle.ladderSeedRef,
    winnerCountRef: lifecycle.winnerCountRef,
    useLadderWeightRef: lifecycle.useLadderWeightRef,
    ladderSpeedRef: lifecycle.ladderSpeedRef,
    selectedStoreRef: lifecycle.selectedStoreRef,
    prevWinnerCountRef: lifecycle.prevWinnerCountRef,
    channelRef,
    getHostToken: lifecycle.getHostToken,
    showToast,
  });

  const playEngine = useLadderPlayEngine({
    ladderRungs: lifecycle.ladderRungs,
    ladderResult,
    arrivalPopup,
    isRoomClosed,
    isRoomHost,
    membersRef: lifecycle.membersRef,
    ladderGoalsRef: lifecycle.ladderGoalsRef,
    ladderSeedRef: lifecycle.ladderSeedRef,
    useLadderWeightRef: lifecycle.useLadderWeightRef,
    ladderSpeedRef: lifecycle.ladderSpeedRef,
    ladderResultRef: lifecycle.ladderResultRef,
    revealedGoalsRef: lifecycle.revealedGoalsRef,
    revealedGoalColsRef: lifecycle.revealedGoalColsRef,
    arrivalPopupRef: lifecycle.arrivalPopupRef,
    panRafIdRef: lifecycle.panRafIdRef,
    ladderSliderRef: lifecycle.ladderSliderRef,
    cameraScrollRef: lifecycle.cameraScrollRef,
    cameraLookAheadRef: lifecycle.cameraLookAheadRef,
    channelRef,
    handlePlayLadderRef: lifecycle.handlePlayLadderRef,
    handleProceedRef: lifecycle.handleProceedRef,
    getHostToken: lifecycle.getHostToken,
    applyWeightedGoals: presetCtrl.applyWeightedGoals,
    clearTracingTimers: lifecycle.clearTracingTimers,
    ensureTracerVisible: camera.ensureTracerVisible,
    smoothPanToStartX: camera.smoothPanToStartX,
    updateCameraDuringTrace: camera.updateCameraDuringTrace,
    stepTimeoutRef: lifecycle.stepTimeoutRef,
    rafIdRef: lifecycle.rafIdRef,
    setLadderSeed,
    setLadderGoals,
    setIsLadderTracing,
    setActiveTracingMemberIndex,
    setCurrentTracerPosition,
    setCurrentTracedTrail,
    setRevealedGoals,
    setRevealedGoalCols,
    setLadderResult,
    setArrivalPopup,
    setIsResultModalOpen,
    showToast,
  });



  const boardActions = useLadderBoardActions({
    members,
    setMembers,
    ladderGoals,
    setLadderGoals,
    setSelectedStore,
    setLadderSeed,
    setCustomLadderRungs,
    setLadderResult,
    setRevealedGoals,
    setRevealedGoalCols,
    setArrivalPopup,
    setEditingGoalCol,
    setIsGoalModalOpen,
    setStoreModalMemberId,
    setStoreModalMode,
    setIsStoreModalOpen,
    setIsResultModalOpen,
    setAvatarPickerMemberId,
    currentTabId,
    isRoomHost,
    isGuest,
    isRoomClosed,
    isLadderTracing,
    membersRef: lifecycle.membersRef,
    ladderGoalsRef: lifecycle.ladderGoalsRef,
    ladderSeedRef: lifecycle.ladderSeedRef,
    selectedStoreRef: lifecycle.selectedStoreRef,
    prevStoreIdRef: lifecycle.prevStoreIdRef,
    ladderResultRef: lifecycle.ladderResultRef,
    revealedGoalsRef: lifecycle.revealedGoalsRef,
    revealedGoalColsRef: lifecycle.revealedGoalColsRef,
    channelRef,
    getHostToken: lifecycle.getHostToken,
    showToast,
  });

  const resultExport = useLadderResultExport({
    members,
    ladderResult,
    selectedStore,
    resolvedTheme,
    setIsGeneratingCard,
    showToast,
  });

  return (
    <div className="space-y-6">
      <LadderPresetHeader
        selectedStore={selectedStore}
        setSelectedStore={setSelectedStore}
        members={members}
        isGuest={isGuest}
        showStoreHelp={showStoreHelp}
        setShowStoreHelp={setShowStoreHelp}
        isPresetExpanded={isPresetExpanded}
        setIsPresetExpanded={setIsPresetExpanded}
        systemLadderPresets={presetCtrl.systemLadderPresets}
        selectedLadderPresetTitle={presetCtrl.selectedLadderPresetTitle}
        resolvedTheme={resolvedTheme}
        isDark={isDark}
        onOpenStoreOnlyModal={() => {
          if (isGuest) return;
          setStoreModalMemberId(members[0]?.id || '');
          setStoreModalMode('STORE_ONLY');
          setIsStoreModalOpen(true);
        }}
        onSelectPreset={presetCtrl.handleSelectSystemLadderPreset}
      />

      <LadderControlPanel
        members={members}
        winnerCount={winnerCount}
        useLadderWeight={useLadderWeight}
        ladderSpeed={ladderSpeed}
        isSpeedExpanded={isSpeedExpanded}
        setIsSpeedExpanded={setIsSpeedExpanded}
        isLadderTracing={isLadderTracing}
        isGuest={isGuest}
        isRoomClosed={isRoomClosed}
        resolvedTheme={resolvedTheme}
        isDark={isDark}
        onWinnerCountChange={presetCtrl.handleWinnerCountChange}
        onToggleLadderWeight={presetCtrl.handleToggleLadderWeight}
        onChangeLadderSpeed={presetCtrl.handleChangeLadderSpeed}
        onReshuffleRungs={boardActions.handleReshuffleRungs}
        onShuffleGoals={boardActions.handleShuffleGoals}
        onShuffleMembers={boardActions.handleShuffleMembers}
      />

      <LadderBoardPanel
        ladderSliderRef={lifecycle.ladderSliderRef}
        roomId={roomId}
        connectedClients={sync.connectedClients}
        isGuest={isGuest}
        isRoomHost={isRoomHost}
        isRoomClosed={isRoomClosed}
        isLadderTracing={isLadderTracing}
        isGeneratingCard={isGeneratingCard}
        currentTabId={currentTabId}
        members={members}
        ladderRungs={lifecycle.ladderRungs}
        ladderGoals={ladderGoals}
        ladderResult={ladderResult}
        selectedStore={selectedStore}
        useLadderWeight={useLadderWeight}
        activeTracingMemberIndex={activeTracingMemberIndex}
        currentTracerPosition={currentTracerPosition}
        currentTracedTrail={currentTracedTrail}
        revealedGoals={revealedGoals}
        revealedGoalCols={revealedGoalCols}
        resolvedTheme={resolvedTheme}
        isDark={isDark}
        onShareRoom={sync.handleShareRoom}
        onCloseRoom={sync.handleCloseRoom}
        onRestartGame={sync.handleRestartGame}
        onMouseDown={lifecycle.handleLadderMouseDown}
        onMouseMove={lifecycle.handleLadderMouseMove}
        onMouseUpOrLeave={lifecycle.handleLadderMouseUpOrLeave}
        onUpdateMemberName={boardActions.handleUpdateMemberName}
        onToggleClaimSeat={boardActions.handleToggleClaimSeat}
        onOpenAvatarPicker={setAvatarPickerMemberId}
        onUpdateMemberWeight={presetCtrl.handleUpdateMemberWeight}
        onOpenStoreMenuPicker={boardActions.handleOpenStoreMenuPicker}
        onGoalColClick={boardActions.handleGoalColClick}
        onPlayLadder={playEngine.handlePlayLadder}
        onReshuffleRungs={boardActions.handleReshuffleRungs}
        onToggleResultModal={sync.handleToggleResultModal}
        onCopyText={resultExport.handleCopyText}
        onCopyImageCard={resultExport.handleCopyImageCard}
        onDownloadImageCard={resultExport.handleDownloadImageCard}
      />

      <LadderModalsHost
        isGoalModalOpen={isGoalModalOpen}
        setIsGoalModalOpen={setIsGoalModalOpen}
        editingGoalCol={editingGoalCol}
        ladderGoals={ladderGoals}
        onSaveGoal={boardActions.handleSaveGoal}
        arrivalPopup={arrivalPopup}
        onProceedAfterArrival={playEngine.handleProceedAfterArrival}
        onSkipToResult={playEngine.handleSkipToResult}
        isGuest={isGuest}
        isStoreModalOpen={isStoreModalOpen}
        setIsStoreModalOpen={setIsStoreModalOpen}
        storeModalMode={storeModalMode}
        storeModalMemberId={storeModalMemberId}
        selectedStore={selectedStore}
        onSelectStore={boardActions.handleSelectStore}
        onSelectMenuForMember={boardActions.handleSelectMenuForMember}
        members={members}
        isResultModalOpen={isResultModalOpen}
        onToggleResultModal={sync.handleToggleResultModal}
        ladderResult={ladderResult}
        onCopyText={resultExport.handleCopyText}
        onCopyImageCard={resultExport.handleCopyImageCard}
        onDownloadImageCard={resultExport.handleDownloadImageCard}
        isShareModalOpen={sync.isShareModalOpen}
        setIsShareModalOpen={sync.setIsShareModalOpen}
        roomId={roomId}
        currentShareUrl={sync.currentShareUrl}
        connectedClients={sync.connectedClients}
        isRoomHost={isRoomHost}
        isRoomClosed={isRoomClosed}
        onCopyShareUrl={sync.handleCopyShareUrl}
        onCopyRoomCode={sync.handleCopyRoomCode}
        onLeaveRoom={sync.handleLeaveRoom}
        onJoinRoomByCode={sync.handleJoinRoomByCode}
        onCloseRoom={sync.handleCloseRoom}
        onRestartGame={sync.handleRestartGame}
        avatarPickerMemberId={avatarPickerMemberId}
        setAvatarPickerMemberId={setAvatarPickerMemberId}
        onSelectAvatarForMember={boardActions.handleSelectAvatarForMember}
        isGuestCloseNoticeOpen={sync.isGuestCloseNoticeOpen}
        setIsGuestCloseNoticeOpen={sync.setIsGuestCloseNoticeOpen}
        setIsResultModalOpen={setIsResultModalOpen}
        resolvedTheme={resolvedTheme}
        isDark={isDark}
      />
    </div>
  );
};
