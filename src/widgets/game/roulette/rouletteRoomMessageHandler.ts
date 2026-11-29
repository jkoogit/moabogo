/**
 * [역할] 돌림판(룰렛) 실시간 멀티룸 BroadcastChannel / SSE 수신 메시지 처리기
 */

import React from 'react';
import type { RouletteSliceItem } from '../types';
import type { RouletteChannelHandle, RouletteSyncMessage } from './rouletteSyncChannel';

/** [역할] 룰렛 메시지 디스패처 컨텍스트 */
export interface RouletteMessageHandlerContext {
  roomId: string;
  currentTabId: string;
  isRoomHost: boolean;
  channel: RouletteChannelHandle;
  clearSpinTimer: () => void;
  setRoulettePresetTitle: (title: string) => void;
  setRouletteItems: React.Dispatch<React.SetStateAction<RouletteSliceItem[]>>;
  setSelectedRouletteWinner: (w: RouletteSliceItem | null) => void;
  setUseRouletteWeight: React.Dispatch<React.SetStateAction<boolean>>;
  setExcludeWinnerMode: React.Dispatch<React.SetStateAction<boolean>>;
  setExcludedRouletteItems: React.Dispatch<React.SetStateAction<RouletteSliceItem[]>>;
  setIsSpinning: React.Dispatch<React.SetStateAction<boolean>>;
  setIsResultModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsRoomClosed: React.Dispatch<React.SetStateAction<boolean>>;
  setIsGuestCloseNoticeOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setConnectedClients: React.Dispatch<React.SetStateAction<number>>;
  onNavigateGameTab?: (targetTab: 'SPLIT' | 'LADDER' | 'ROULETTE') => void;
  roulettePresetTitleRef: React.MutableRefObject<string>;
  rouletteItemsRef: React.MutableRefObject<RouletteSliceItem[]>;
  selectedRouletteWinnerRef: React.MutableRefObject<RouletteSliceItem | null>;
  useRouletteWeightRef: React.MutableRefObject<boolean>;
  excludeWinnerModeRef: React.MutableRefObject<boolean>;
  excludedRouletteItemsRef: React.MutableRefObject<RouletteSliceItem[]>;
  isSpinningRef: React.MutableRefObject<boolean>;
  isRoomClosedRef: React.MutableRefObject<boolean>;
  showToastRef: React.MutableRefObject<(msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void>;
  handleSpinRouletteRef: React.MutableRefObject<
    ((instant?: boolean, overrideChosen?: RouletteSliceItem, forceRestart?: boolean, overrideDuration?: number) => void) | null
  >;
}

/**
 * [역할] 수신된 RouletteSyncMessage 타입에 따라 상태와 Ref를 동기화합니다.
 */
export function dispatchRouletteSyncMessage(
  msg: RouletteSyncMessage,
  ctx: RouletteMessageHandlerContext
): void {
  const {
    roomId,
    currentTabId,
    isRoomHost,
    channel,
    clearSpinTimer,
    setRoulettePresetTitle,
    setRouletteItems,
    setSelectedRouletteWinner,
    setUseRouletteWeight,
    setExcludeWinnerMode,
    setExcludedRouletteItems,
    setIsSpinning,
    setIsResultModalOpen,
    setIsRoomClosed,
    setIsGuestCloseNoticeOpen,
    setConnectedClients,
    onNavigateGameTab,
    roulettePresetTitleRef,
    rouletteItemsRef,
    selectedRouletteWinnerRef,
    useRouletteWeightRef,
    excludeWinnerModeRef,
    excludedRouletteItemsRef,
    isSpinningRef,
    isRoomClosedRef,
    showToastRef,
    handleSpinRouletteRef,
  } = ctx;

      switch (msg.type) {
        case 'ROULETTE_SYNC_REQUEST':
          if (isRoomHost) {
            channel.send({
              type: 'ROULETTE_SYNC_STATE',
              state: {
                roomId,
                hostTabId: currentTabId,
                roulettePresetTitle: roulettePresetTitleRef.current,
                rouletteItems: rouletteItemsRef.current,
                selectedWinner: selectedRouletteWinnerRef.current,
                useRouletteWeight: useRouletteWeightRef.current,
                excludeWinnerMode: excludeWinnerModeRef.current,
                timestamp: Date.now(),
              },
            });
          }
          break;

        case 'ROULETTE_SYNC_STATE':
          if (!isRoomHost && msg.state) {
            if (msg.state.roulettePresetTitle) {
              setRoulettePresetTitle(msg.state.roulettePresetTitle);
              roulettePresetTitleRef.current = msg.state.roulettePresetTitle;
            }
            if (msg.state.rouletteItems && Array.isArray(msg.state.rouletteItems) && msg.state.rouletteItems.length > 0) {
              setRouletteItems(msg.state.rouletteItems);
              rouletteItemsRef.current = msg.state.rouletteItems;
            }
            if (msg.state.selectedWinner && typeof msg.state.selectedWinner === 'object' && 'name' in msg.state.selectedWinner) {
              setSelectedRouletteWinner(msg.state.selectedWinner);
              selectedRouletteWinnerRef.current = msg.state.selectedWinner;
            }
            if (typeof msg.state.useRouletteWeight === 'boolean') {
              setUseRouletteWeight(msg.state.useRouletteWeight);
              useRouletteWeightRef.current = msg.state.useRouletteWeight;
            }
            if (typeof msg.state.excludeWinnerMode === 'boolean') {
              setExcludeWinnerMode(msg.state.excludeWinnerMode);
              excludeWinnerModeRef.current = msg.state.excludeWinnerMode;
            }
          }
          break;

        case 'SPIN_ROULETTE':
          if (!isRoomHost) {
            handleSpinRouletteRef.current?.(false, msg.chosenItem, false, msg.duration);
          }
          break;

        case 'ROULETTE_SPIN_COMPLETE':
          if (!isRoomHost) {
            clearSpinTimer();
            isSpinningRef.current = false;
            setIsSpinning(false);
            setSelectedRouletteWinner(msg.winner);
            selectedRouletteWinnerRef.current = msg.winner;
            if (msg.items) {
              setRouletteItems(msg.items);
              rouletteItemsRef.current = msg.items;
            }
            if (msg.excludedItems) {
              setExcludedRouletteItems(msg.excludedItems);
              excludedRouletteItemsRef.current = msg.excludedItems;
            }
            setIsResultModalOpen(true);
          }
          break;

        case 'SYNC_ROULETTE_ITEMS':
        case 'SHUFFLE_ROULETTE_ITEMS':
          setRouletteItems(msg.items);
          rouletteItemsRef.current = msg.items;
          if (msg.type === 'SYNC_ROULETTE_ITEMS' && msg.presetTitle) {
            setRoulettePresetTitle(msg.presetTitle);
            roulettePresetTitleRef.current = msg.presetTitle;
          }
          setSelectedRouletteWinner(null);
          selectedRouletteWinnerRef.current = null;
          if (msg.type === 'SHUFFLE_ROULETTE_ITEMS') {
            showToastRef.current('🎲 룰렛 항목 순서가 동기화되었습니다.', 'info');
          }
          break;

        case 'UPDATE_ROULETTE_CONFIG':
          if (typeof msg.useRouletteWeight === 'boolean') {
            setUseRouletteWeight(msg.useRouletteWeight);
            useRouletteWeightRef.current = msg.useRouletteWeight;
            if (!msg.useRouletteWeight) {
              const reset = rouletteItemsRef.current.map((it) => ({ ...it, weight: 10 }));
              setRouletteItems(reset);
              rouletteItemsRef.current = reset;
            }
            showToastRef.current(
              msg.useRouletteWeight ? '⚖️ 룰렛 가중치 모드가 켜졌습니다.' : '⚖️ 룰렛 균등 모드로 변경되었습니다.',
              'info'
            );
          }
          if (typeof msg.excludeWinnerMode === 'boolean') {
            setExcludeWinnerMode(msg.excludeWinnerMode);
            excludeWinnerModeRef.current = msg.excludeWinnerMode;
            showToastRef.current(
              msg.excludeWinnerMode ? '🎯 당첨자 제외 모드가 켜졌습니다.' : '🎯 당첨자 제외 모드가 꺼졌습니다.',
              'info'
            );
          }
          break;

        case 'SYNC_ROULETTE_RESULT':
          setSelectedRouletteWinner(msg.winner);
          selectedRouletteWinnerRef.current = msg.winner;
          break;

        case 'RESET_ROULETTE':
          clearSpinTimer();
          isSpinningRef.current = false;
          setIsSpinning(false);
          isRoomClosedRef.current = false;
          setIsRoomClosed(false);
          setIsGuestCloseNoticeOpen(false);
          setSelectedRouletteWinner(null);
          selectedRouletteWinnerRef.current = null;
          setIsResultModalOpen(false);
          break;

        case 'CLOSE_ROOM':
        case 'ROOM_CLOSED':
          if (isRoomClosedRef.current) break;
          clearSpinTimer();
          isSpinningRef.current = false;
          setIsSpinning(false);
          isRoomClosedRef.current = true;
          setIsRoomClosed(true);
          if (msg.finalResult) {
            setSelectedRouletteWinner(msg.finalResult);
            selectedRouletteWinnerRef.current = msg.finalResult;
          }
          if (!isRoomHost) {
            setIsGuestCloseNoticeOpen(true);
          }
          showToastRef.current('🔒 방장이 게임을 종료하였습니다. 개인 플레이 모드로 전환할 수 있습니다.', 'warning');
          break;

        case 'PRESENCE_CHANGE':
          setConnectedClients(msg.connectedClients);
          break;

        case 'NAVIGATE_GAME_TAB':
          if (msg.targetTab) {
            onNavigateGameTab?.(msg.targetTab);
          }
          break;

        case 'SYNC_GAME_MODAL':
          if (msg.modalType === 'RESULT_MODAL') {
            setIsResultModalOpen(msg.isOpen);
          }
          break;
      }
}
