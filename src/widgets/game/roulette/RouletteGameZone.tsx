/**
 * [역할] 돌림판(룰렛) 스핀 애니메이션 및 프리셋 관리 위젯 오케스트레이터
 * - 멀티룸 동기화(useRouletteRoomSync), 스핀/가중치(useRouletteSpinAndItems), 프리셋/카드내보내기(useRoulettePresetsAndExport) 훅을 조합합니다.
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Participant, RouletteSliceItem } from '../types';
import { DEFAULT_FIVE_ITEMS_PRESET } from './types';
import {
  RouletteHelpModal,
  RouletteItemSettingModal,
  RouletteIconPickerModal,
  RouletteResultModal,
} from './RouletteModals';
import { LadderShareModal } from '../ladder/LadderModals';
import type { RoulettePreset, UserRoulettePreset } from '../../../contracts';
import { useRepositories } from '../../../app/RepositoryContext';
import { fetchPublicSystemCatalog } from '../../../services/repositories/governanceRepository';
import { useRouletteRoomSync } from './useRouletteRoomSync';
import { useRouletteSpinAndItems } from './useRouletteSpinAndItems';
import { useRoulettePresetsAndExport } from './useRoulettePresetsAndExport';
import { RouletteControlPanel } from './RouletteControlPanel';
import { RouletteBoardPanel } from './RouletteBoardPanel';
import { RouletteGuestCloseModal } from './RouletteGuestCloseModal';

/** [역할] 돌림판(룰렛) 게임 존 위젯 Props */
export interface RouletteGameZoneProps {
  members: Participant[];
  roulettePresetTitle: string;
  setRoulettePresetTitle: (title: string) => void;
  rouletteItems: RouletteSliceItem[];
  setRouletteItems: React.Dispatch<React.SetStateAction<RouletteSliceItem[]>>;
  selectedRouletteWinner: RouletteSliceItem | null;
  setSelectedRouletteWinner: (w: RouletteSliceItem | null) => void;
  useRouletteWeight: boolean;
  setUseRouletteWeight: React.Dispatch<React.SetStateAction<boolean>>;
  excludeWinnerMode: boolean;
  setExcludeWinnerMode: React.Dispatch<React.SetStateAction<boolean>>;
  excludedWinners: Participant[];
  setExcludedWinners: React.Dispatch<React.SetStateAction<Participant[]>>;
  excludedRouletteItems: RouletteSliceItem[];
  setExcludedRouletteItems: React.Dispatch<React.SetStateAction<RouletteSliceItem[]>>;
  currentTabId?: string;
  showToast: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
  resolvedTheme: string;
  isDark: boolean;
  onRegisterShareHandler?: (handler: () => void) => void;
  onRegisterLeaveHandler?: (handler: () => void) => void;
  onRoomModeChange?: (inRoom: boolean, isHost: boolean) => void;
  onNavigateGameTab?: (targetTab: 'SPLIT' | 'LADDER' | 'ROULETTE') => void;
  onRegisterBroadcastTab?: (broadcaster: (tab: 'SPLIT' | 'LADDER' | 'ROULETTE') => void) => void;
  isItemCountDisabled?: boolean;
  isGuestHome?: boolean;
  onAssignToDuty?: () => void;
}

/** [역할] 돌림판(룰렛) 메인 위젯 컴포넌트 */
export const RouletteGameZone: React.FC<RouletteGameZoneProps> = ({
  members,
  roulettePresetTitle,
  setRoulettePresetTitle,
  rouletteItems,
  setRouletteItems,
  selectedRouletteWinner,
  setSelectedRouletteWinner,
  useRouletteWeight,
  setUseRouletteWeight,
  excludeWinnerMode,
  setExcludeWinnerMode,
  excludedRouletteItems,
  setExcludedRouletteItems,
  currentTabId = 'tab_roulette',
  showToast,
  resolvedTheme,
  isDark,
  onRegisterShareHandler,
  onRegisterLeaveHandler,
  onRoomModeChange,
  onNavigateGameTab,
  onRegisterBroadcastTab,
  isItemCountDisabled = false,
  isGuestHome = false,
  onAssignToDuty,
}) => {
  const { dataSourceMode, repositories: { gamePreset, governance } } = useRepositories();
  const [rouletteRotation, setRouletteRotation] = useState<number>(0);
  const [rouletteTransitionDuration, setRouletteTransitionDuration] = useState<number>(3500);
  const [isSpinning, setIsSpinning] = useState<boolean>(false);
  const [isGeneratingCard, setIsGeneratingCard] = useState<boolean>(false);
  const [isResultModalOpen, setIsResultModalOpen] = useState<boolean>(false);
  const [maxItemLimit, setMaxItemLimit] = useState<number>(20);

  const [systemPresets, setSystemPresets] = useState<RoulettePreset[]>(() =>
    dataSourceMode === 'LOCAL_ONLY' ? governance.listSystemRoulettePresets() : []
  );
  const [personalPresets, setPersonalPresets] = useState<UserRoulettePreset[]>(() =>
    isGuestHome ? [] : gamePreset.getUserPersonalRoulettePresets()
  );

  useEffect(() => {
    let cancelled = false;
    fetchPublicSystemCatalog({ mode: dataSourceMode })
      .then((catalog) => {
        if (!cancelled) {
          setSystemPresets(catalog.roulettePresets);
        }
      })
      .catch(() => {
        if (!cancelled && dataSourceMode === 'LOCAL_ONLY') {
          setSystemPresets(governance.listSystemRoulettePresets());
        }
      });
    const handleStorageChange = () => {
      if (dataSourceMode === 'LOCAL_ONLY') {
        setSystemPresets(governance.listSystemRoulettePresets());
      }
      if (!isGuestHome) {
        setPersonalPresets(gamePreset.getUserPersonalRoulettePresets());
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => {
      cancelled = true;
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [dataSourceMode, governance, gamePreset, isGuestHome]);

  const [isHelpOpen, setIsHelpOpen] = useState<boolean>(false);
  const [isSettingModalOpen, setIsSettingModalOpen] = useState<boolean>(false);
  const [isIconPickerOpen, setIsIconPickerOpen] = useState<boolean>(false);
  const [iconPickerTargetId, setIconPickerTargetId] = useState<string | null>(null);
  const [newItemName, setNewItemName] = useState<string>('');
  const [newItemIcon, setNewItemIcon] = useState<string>('🎯');

  const spinTimerRef = useRef<NodeJS.Timeout | null>(null);
  const guestSpinFallbackTimerRef = useRef<NodeJS.Timeout | null>(null);
  const currentSpinChosenRef = useRef<RouletteSliceItem | null>(null);
  const rouletteRotationRef = useRef<number>(rouletteRotation);
  const isSpinningRef = useRef<boolean>(isSpinning);
  const handleSpinRouletteRef = useRef<
    ((instant?: boolean, overrideChosen?: RouletteSliceItem, forceRestart?: boolean, overrideDuration?: number) => void) | null
  >(null);

  useEffect(() => { rouletteRotationRef.current = rouletteRotation; }, [rouletteRotation]);
  useEffect(() => { isSpinningRef.current = isSpinning; }, [isSpinning]);

  const clearSpinTimer = useCallback(() => {
    if (spinTimerRef.current) {
      clearTimeout(spinTimerRef.current);
      spinTimerRef.current = null;
    }
    if (guestSpinFallbackTimerRef.current) {
      clearTimeout(guestSpinFallbackTimerRef.current);
      guestSpinFallbackTimerRef.current = null;
    }
  }, []);

  const sync = useRouletteRoomSync({
    currentTabId,
    roulettePresetTitle,
    setRoulettePresetTitle,
    rouletteItems,
    setRouletteItems,
    selectedRouletteWinner,
    setSelectedRouletteWinner,
    useRouletteWeight,
    setUseRouletteWeight,
    excludeWinnerMode,
    setExcludeWinnerMode,
    excludedRouletteItems,
    setExcludedRouletteItems,
    setIsSpinning,
    setIsResultModalOpen,
    isSpinningRef,
    showToast,
    clearSpinTimer,
    handleSpinRouletteRef,
    onRegisterShareHandler,
    onRegisterLeaveHandler,
    onRoomModeChange,
    onNavigateGameTab,
    onRegisterBroadcastTab,
  });

  const spinCtrl = useRouletteSpinAndItems({
    roomId: sync.roomId,
    isRoomHost: sync.isRoomHost,
    isGuest: sync.isGuest,
    isRoomClosed: sync.isRoomClosed,
    rouletteItems,
    setRouletteItems,
    setRoulettePresetTitle,
    setSelectedRouletteWinner,
    setUseRouletteWeight,
    setExcludeWinnerMode,
    setExcludedRouletteItems,
    rouletteRotation,
    setRouletteRotation,
    setRouletteTransitionDuration,
    setIsSpinning,
    setIsResultModalOpen,
    channelRef: sync.channelRef,
    roulettePresetTitleRef: sync.roulettePresetTitleRef,
    rouletteItemsRef: sync.rouletteItemsRef,
    selectedRouletteWinnerRef: sync.selectedRouletteWinnerRef,
    useRouletteWeightRef: sync.useRouletteWeightRef,
    excludeWinnerModeRef: sync.excludeWinnerModeRef,
    excludedRouletteItemsRef: sync.excludedRouletteItemsRef,
    rouletteRotationRef,
    isSpinningRef,
    spinTimerRef,
    guestSpinFallbackTimerRef,
    currentSpinChosenRef,
    handleSpinRouletteRef,
    getHostToken: sync.getHostToken,
    clearSpinTimer,
    showToast,
  });

  const presetsAndExport = useRoulettePresetsAndExport({
    members,
    isGuest: sync.isGuest,
    isRoomHost: sync.isRoomHost,
    isRoomClosed: sync.isRoomClosed,
    roulettePresetTitle,
    setRoulettePresetTitle,
    rouletteItems,
    setRouletteItems,
    selectedRouletteWinner,
    setSelectedRouletteWinner,
    totalRouletteWeight: spinCtrl.totalRouletteWeight,
    isSpinning,
    resolvedTheme,
    setExcludedRouletteItems,
    setIsResultModalOpen,
    setIsGeneratingCard,
    iconPickerTargetId,
    setIconPickerTargetId,
    setIsIconPickerOpen,
    newItemName,
    setNewItemName,
    newItemIcon,
    setNewItemIcon,
    setRouletteTransitionDuration,
    setRouletteRotation,
    setIsSpinning,
    channelRef: sync.channelRef,
    rouletteItemsRef: sync.rouletteItemsRef,
    selectedRouletteWinnerRef: sync.selectedRouletteWinnerRef,
    excludedRouletteItemsRef: sync.excludedRouletteItemsRef,
    excludeWinnerModeRef: sync.excludeWinnerModeRef,
    rouletteRotationRef,
    isSpinningRef,
    broadcastRouletteItems: spinCtrl.broadcastRouletteItems,
    clearSpinTimer,
    getHostToken: sync.getHostToken,
    showToast,
  });

  const handleAddItemThreshold = () => {
    if (sync.isGuest || isItemCountDisabled) return;
    setMaxItemLimit((prev) => {
      const next = prev + 5;
      showToast(`최대 항목 수가 5개 추가되었습니다. (최대 ${next}개)`, 'info');
      return next;
    });
  };

  const handleResetAll = () => {
    clearSpinTimer();
    isSpinningRef.current = false;
    setIsSpinning(false);
    setSelectedRouletteWinner(null);
    sync.selectedRouletteWinnerRef.current = null;
    if (excludedRouletteItems.length > 0) {
      const restored = [...rouletteItems, ...excludedRouletteItems];
      setExcludedRouletteItems([]);
      sync.excludedRouletteItemsRef.current = [];
      setRouletteItems(restored);
      sync.rouletteItemsRef.current = restored;
    }
    if (sync.isRoomHost && sync.channelRef.current) {
      sync.channelRef.current.send({ type: 'RESET_ROULETTE' }, sync.getHostToken());
    }
    showToast('룰렛 결과와 제외된 항목들이 초기화되었습니다.');
  };

  return (
    <div className="space-y-6">
      <RouletteControlPanel
        members={members}
        roulettePresetTitle={roulettePresetTitle}
        roomId={sync.roomId}
        systemPresets={systemPresets}
        personalPresets={personalPresets}
        rouletteItems={rouletteItems}
        excludedRouletteItems={excludedRouletteItems}
        useRouletteWeight={useRouletteWeight}
        excludeWinnerMode={excludeWinnerMode}
        maxItemLimit={maxItemLimit}
        isGuest={sync.isGuest}
        isSpinning={isSpinning}
        isRoomClosed={sync.isRoomClosed}
        isItemCountDisabled={isItemCountDisabled}
        isGuestHome={isGuestHome}
        resolvedTheme={resolvedTheme}
        isDark={isDark}
        onApplyMembersToRoulette={presetsAndExport.handleApplyMembersToRoulette}
        onSelectPreset={presetsAndExport.handleSelectPreset}
        onUpdateItemCount={spinCtrl.handleUpdateRouletteItemCount}
        onAddItemThreshold={handleAddItemThreshold}
        onToggleWeight={spinCtrl.handleToggleRouletteWeight}
        onToggleExcludeWinnerMode={spinCtrl.handleToggleExcludeWinnerMode}
        onShuffleItems={presetsAndExport.handleShuffleRouletteItems}
        onOpenSettingModal={() => setIsSettingModalOpen(true)}
        onOpenHelp={() => setIsHelpOpen(true)}
      />

      <RouletteBoardPanel
        roomId={sync.roomId}
        connectedClients={sync.connectedClients}
        isRoomHost={sync.isRoomHost}
        isRoomClosed={sync.isRoomClosed}
        isGuest={sync.isGuest}
        isSpinning={isSpinning}
        isGeneratingCard={isGeneratingCard}
        rouletteItems={rouletteItems}
        rouletteSlices={spinCtrl.rouletteSlices}
        totalRouletteWeight={spinCtrl.totalRouletteWeight}
        rouletteRotation={rouletteRotation}
        rouletteTransitionDuration={rouletteTransitionDuration}
        useRouletteWeight={useRouletteWeight}
        excludeWinnerMode={excludeWinnerMode}
        excludedRouletteItems={excludedRouletteItems}
        selectedRouletteWinner={selectedRouletteWinner}
        resolvedTheme={resolvedTheme}
        isDark={isDark}
        onShareRoom={sync.handleShareRoom}
        onCloseRoom={sync.handleCloseRoom}
        onOpenIconPicker={presetsAndExport.handleOpenIconPicker}
        onUpdateItemName={spinCtrl.handleUpdateItemName}
        onUpdateItemWeight={spinCtrl.handleUpdateItemWeight}
        onSpinRoulette={spinCtrl.handleSpinRoulette}
        onResetAll={handleResetAll}
        onToggleResultModal={sync.handleToggleResultModal}
        onCopyText={presetsAndExport.handleCopyText}
        onCopyImageCard={presetsAndExport.handleCopyImageCard}
        onDownloadImageCard={presetsAndExport.handleDownloadImageCard}
      />

      <RouletteHelpModal
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        resolvedTheme={resolvedTheme}
        isDark={isDark}
      />
      <RouletteItemSettingModal
        isOpen={isSettingModalOpen}
        onClose={() => setIsSettingModalOpen(false)}
        items={rouletteItems}
        setItems={setRouletteItems}
        onUpdateItems={spinCtrl.broadcastRouletteItems}
        useWeight={useRouletteWeight}
        setUseWeight={setUseRouletteWeight}
        newItemName={newItemName}
        setNewItemName={setNewItemName}
        newItemIcon={newItemIcon}
        setNewItemIcon={setNewItemIcon}
        onAddItem={presetsAndExport.handleAddNewItem}
        resolvedTheme={resolvedTheme}
        isDark={isDark}
        isGuest={sync.isGuest}
        onSelectIconTrigger={presetsAndExport.handleOpenIconPicker}
      />
      <RouletteIconPickerModal
        isOpen={isIconPickerOpen}
        onClose={() => setIsIconPickerOpen(false)}
        onSelectIcon={presetsAndExport.handleSelectIcon}
        resolvedTheme={resolvedTheme}
        isDark={isDark}
      />
      <RouletteResultModal
        isOpen={isResultModalOpen}
        onClose={() => sync.handleToggleResultModal(false)}
        winner={selectedRouletteWinner}
        presetTitle={roulettePresetTitle}
        items={rouletteItems}
        onSpinAgain={() => spinCtrl.handleSpinRoulette(false, undefined, true)}
        onInstantResult={presetsAndExport.handleInstantResultInModal}
        onCopyText={presetsAndExport.handleCopyText}
        onCopyImageCard={presetsAndExport.handleCopyImageCard}
        onDownloadImageCard={presetsAndExport.handleDownloadImageCard}
        resolvedTheme={resolvedTheme}
        isDark={isDark}
        isGuest={sync.isGuest}
        onAssignToDuty={onAssignToDuty}
      />
      <LadderShareModal
        isOpen={sync.isShareModalOpen}
        onClose={() => sync.setIsShareModalOpen(false)}
        roomId={sync.roomId || ''}
        gameTitle="룰렛 게임"
        shareUrl={sync.currentShareUrl}
        connectedClients={sync.connectedClients}
        isHost={sync.isRoomHost}
        isClosed={sync.isRoomClosed}
        onCopyUrl={sync.handleCopyShareUrl}
        onCopyCode={sync.handleCopyRoomCode}
        onLeaveRoom={sync.handleLeaveRoom}
        onJoinRoom={sync.handleJoinRoomByCode}
        onCloseRoom={sync.handleCloseRoom}
        resolvedTheme={resolvedTheme}
        isDark={isDark}
      />
      <RouletteGuestCloseModal
        isOpen={sync.isGuestCloseNoticeOpen}
        hasWinner={!!selectedRouletteWinner}
        resolvedTheme={resolvedTheme}
        isDark={isDark}
        onViewResult={() => {
          sync.setIsGuestCloseNoticeOpen(false);
          setIsResultModalOpen(true);
        }}
        onLeaveToSolo={() => {
          sync.setIsGuestCloseNoticeOpen(false);
          sync.handleLeaveRoom();
        }}
      />
    </div>
  );
};
