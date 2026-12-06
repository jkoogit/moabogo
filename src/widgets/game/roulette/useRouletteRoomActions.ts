/**
 * [역할] 룰렛 멀티룸 방 생성(공유), 마감(Close), 퇴장, 입장 및 결과 모달 동기화 액션 훅
 */

import React, { useCallback, useEffect, useMemo } from 'react';
import { RouletteSliceItem, saveSharedGameHistory } from '../types';
import { apiClient } from '../../../services';
import { generateGameRoomId, buildRoomShareUrl } from '../ladder/ladderSyncChannel';
import { RouletteChannelHandle, RouletteSyncState, saveRouletteRoomSnapshot } from './rouletteSyncChannel';

/** [역할] 룰렛 방 제어 액션 훅 파라미터 */
export interface UseRouletteRoomActionsParams {
  currentTabId: string;
  roomId: string | null;
  setRoomId: React.Dispatch<React.SetStateAction<string | null>>;
  setHostToken: React.Dispatch<React.SetStateAction<string | null>>;
  isRoomHost: boolean;
  setIsRoomHost: React.Dispatch<React.SetStateAction<boolean>>;
  setIsRoomClosed: React.Dispatch<React.SetStateAction<boolean>>;
  setIsShareModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsGuestCloseNoticeOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setConnectedClients: React.Dispatch<React.SetStateAction<number>>;
  roulettePresetTitle: string;
  rouletteItems: RouletteSliceItem[];
  selectedRouletteWinner: RouletteSliceItem | null;
  useRouletteWeight: boolean;
  excludeWinnerMode: boolean;
  setIsSpinning: React.Dispatch<React.SetStateAction<boolean>>;
  setIsResultModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  channelRef: React.MutableRefObject<RouletteChannelHandle | null>;
  roulettePresetTitleRef: React.MutableRefObject<string>;
  rouletteItemsRef: React.MutableRefObject<RouletteSliceItem[]>;
  selectedRouletteWinnerRef: React.MutableRefObject<RouletteSliceItem | null>;
  useRouletteWeightRef: React.MutableRefObject<boolean>;
  excludeWinnerModeRef: React.MutableRefObject<boolean>;
  isSpinningRef: React.MutableRefObject<boolean>;
  hostTokenRef: React.MutableRefObject<string | null>;
  isRoomClosedRef: React.MutableRefObject<boolean>;
  showToastRef: React.MutableRefObject<(msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void>;
  getHostToken: (targetId?: string | null) => string | null;
  clearSpinTimer: () => void;
  onRegisterShareHandler?: (handler: () => void) => void;
  onRegisterLeaveHandler?: (handler: () => void) => void;
  onRoomModeChange?: (inRoom: boolean, isHost: boolean) => void;
  onRegisterBroadcastTab?: (broadcaster: (tab: 'SPLIT' | 'LADDER' | 'ROULETTE') => void) => void;
}

/** [역할] 룰렛 방 공유, 마감, 퇴장 및 결과 모달 동기화 액션들을 반환합니다. */
export function useRouletteRoomActions(params: UseRouletteRoomActionsParams) {
  const {
    currentTabId, roomId, setRoomId, setHostToken, isRoomHost, setIsRoomHost,
    setIsRoomClosed, setIsShareModalOpen, setIsGuestCloseNoticeOpen, setConnectedClients, roulettePresetTitle,
    rouletteItems, selectedRouletteWinner, useRouletteWeight, excludeWinnerMode,
    setIsSpinning, setIsResultModalOpen, channelRef, roulettePresetTitleRef,
    rouletteItemsRef, selectedRouletteWinnerRef, useRouletteWeightRef, excludeWinnerModeRef,
    isSpinningRef, hostTokenRef, isRoomClosedRef, showToastRef, getHostToken,
    clearSpinTimer, onRegisterShareHandler, onRegisterLeaveHandler,
    onRoomModeChange, onRegisterBroadcastTab,
  } = params;

  const handleShareRoom = useCallback(() => {
    let targetRoomId = roomId;
    if (!targetRoomId) {
      targetRoomId = generateGameRoomId('ROULETTE');
      setRoomId(targetRoomId);
      setIsRoomHost(true);

      // 🔑 [보안] URL에 host=1 파라미터를 추가하지 않고 깔끔하게 room만 유지
      const url = new URL(window.location.href);
      url.searchParams.set('game', 'roulette');
      url.searchParams.set('room', targetRoomId);
      url.searchParams.delete('host');
      window.history.replaceState({}, '', url.toString());

      const stateSnapshot: RouletteSyncState = {
        roomId: targetRoomId,
        hostTabId: currentTabId,
        roulettePresetTitle: roulettePresetTitleRef.current,
        rouletteItems: rouletteItemsRef.current,
        selectedWinner: selectedRouletteWinnerRef.current,
        useRouletteWeight: useRouletteWeightRef.current,
        excludeWinnerMode: excludeWinnerModeRef.current,
        timestamp: Date.now(),
      };

      saveRouletteRoomSnapshot(targetRoomId, stateSnapshot);

      apiClient
        .post<{ hostToken?: string }>('/api/v1/games/rooms', {
          roomId: targetRoomId,
          gameType: 'ROULETTE',
          hostTabId: currentTabId,
          hostName: '호스트',
          data: stateSnapshot,
        }, {
          transformRequest: false,
          transformResponse: false,
          skipAuth: true,
        })
        .then((data) => {
          if (data?.hostToken) {
            setHostToken(data.hostToken);
            hostTokenRef.current = data.hostToken;
            try {
              window.sessionStorage.setItem(`moabogo_host_token_${targetRoomId}`, data.hostToken);
            } catch (e) {
              // ignore
            }
          }
        })
        .catch((e) => {
          console.warn('Failed to register roulette room to server', e);
        });
    } else {
      const existingToken = getHostToken(targetRoomId);
      apiClient
        .post<{ hostToken?: string }>('/api/v1/games/rooms', {
          roomId: targetRoomId,
          gameType: 'ROULETTE',
          hostTabId: currentTabId,
          hostToken: existingToken || undefined,
          hostName: '호스트',
          data: {
            roomId: targetRoomId,
            hostTabId: currentTabId,
            roulettePresetTitle: roulettePresetTitleRef.current,
            rouletteItems: rouletteItemsRef.current,
            selectedWinner: selectedRouletteWinnerRef.current,
            useRouletteWeight: useRouletteWeightRef.current,
            excludeWinnerMode: excludeWinnerModeRef.current,
            timestamp: Date.now(),
          },
        }, {
          transformRequest: false,
          transformResponse: false,
          skipAuth: true,
        })
        .then((data) => {
          if (data?.hostToken) {
            setHostToken(data.hostToken);
            hostTokenRef.current = data.hostToken;
            try {
              window.sessionStorage.setItem(`moabogo_host_token_${targetRoomId}`, data.hostToken);
            } catch (e) {
              // ignore
            }
          }
        })
        .catch((e) => {
          console.warn('Failed to re-register roulette room to server', e);
        });
    }

    isRoomClosedRef.current = false;
    setIsRoomClosed(false);
    setIsShareModalOpen(true);
  }, [currentTabId, getHostToken, roomId]);

  useEffect(() => {
    onRegisterShareHandler?.(handleShareRoom);
  }, [handleShareRoom, onRegisterShareHandler]);

  const currentShareUrl = useMemo(() => {
    if (!roomId) return '';
    return buildRoomShareUrl(roomId, 'roulette');
  }, [roomId]);

  const handleCopyShareUrl = () => {
    if (!currentShareUrl) return;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(currentShareUrl).then(() => {
        showToastRef.current('🔗 룰렛 실시간 방 초대 링크가 복사되었습니다!');
      }).catch(() => {
        showToastRef.current(`초대 링크: ${currentShareUrl}`);
      });
    } else {
      showToastRef.current(`초대 링크: ${currentShareUrl}`);
    }
  };

  const handleCopyRoomCode = () => {
    if (!roomId) return;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(roomId).then(() => {
        showToastRef.current(`📋 방 코드 '${roomId}'가 복사되었습니다!`);
      }).catch(() => {
        showToastRef.current(`방 코드: ${roomId}`);
      });
    } else {
      showToastRef.current(`방 코드: ${roomId}`);
    }
  };

  const handleCloseRoom = () => {
    if (!roomId) return;
    const targetRoomId = roomId;
    const hostTokenToUse = getHostToken(targetRoomId);
    const winnerToUse = selectedRouletteWinnerRef.current || selectedRouletteWinner;

    clearSpinTimer();
    isSpinningRef.current = false;
    setIsSpinning(false);
    setIsShareModalOpen(false);
    isRoomClosedRef.current = true;
    setIsRoomClosed(true);

    const winnerSummary = winnerToUse
      ? `${winnerToUse.avatar} ${winnerToUse.name} 당첨`
      : '룰렛 종료';

    saveSharedGameHistory({
      id: `hist_${targetRoomId}_${Date.now()}`,
      roomId: targetRoomId,
      gameType: 'ROULETTE',
      title: roulettePresetTitleRef.current,
      dateStr: new Date().toISOString().slice(0, 10),
      timestamp: Date.now(),
      participantsCount: rouletteItemsRef.current.length,
      winnerSummary,
      closedAt: Date.now(),
      data: {
        roulettePresetTitle: roulettePresetTitleRef.current,
        rouletteItems: rouletteItemsRef.current,
        selectedWinner: winnerToUse,
      },
    });

    if (channelRef.current) {
      channelRef.current.send(
        {
          type: 'CLOSE_ROOM',
          finalResult: winnerToUse,
        },
        hostTokenToUse
      );
      channelRef.current.close();
      channelRef.current = null;
    }

    try {
      window.sessionStorage.removeItem(`moabogo_host_token_${targetRoomId}`);
    } catch (e) {
      // ignore
    }
    setRoomId(null);
    setHostToken(null);
    hostTokenRef.current = null;
    setIsRoomHost(false);
    isRoomClosedRef.current = false;
    setIsRoomClosed(false);
    setConnectedClients(1);
    onRoomModeChange?.(false, false);

    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    url.searchParams.delete('host');
    window.history.replaceState({}, '', url.pathname + (url.search ? url.search : ''));

    showToastRef.current('🔒 룰렛 게임이 종료되었습니다. 초대 링크가 폐기되었으며 개인 게임 모드로 전환되었습니다.', 'info');
  };

  const handleLeaveRoom = useCallback(() => {
    clearSpinTimer();
    isSpinningRef.current = false;
    setIsSpinning(false);
    setIsGuestCloseNoticeOpen(false);
    setIsShareModalOpen(false);

    if (roomId) {
      try {
        window.sessionStorage.removeItem(`moabogo_host_token_${roomId}`);
      } catch (e) {
        // ignore
      }
    }
    if (roomId && channelRef.current) {
      if (!isRoomClosedRef.current) {
        channelRef.current.send({ type: 'LEAVE_ROOM', tabId: currentTabId });
      }
      channelRef.current.close();
      channelRef.current = null;
    }
    setRoomId(null);
    setHostToken(null);
    hostTokenRef.current = null;
    setIsRoomHost(false);
    isRoomClosedRef.current = false;
    setIsRoomClosed(false);
    setConnectedClients(1);
    onRoomModeChange?.(false, false);

    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    url.searchParams.delete('host');
    window.history.replaceState({}, '', url.pathname + (url.search ? url.search : ''));
    showToastRef.current('개인 플레이 모드로 전환되었습니다. 자유롭게 게임을 계속할 수 있습니다.', 'info');
  }, [clearSpinTimer, currentTabId, onRoomModeChange, roomId]);

  useEffect(() => {
    onRegisterLeaveHandler?.(handleLeaveRoom);
  }, [handleLeaveRoom, onRegisterLeaveHandler]);

  useEffect(() => {
    onRegisterBroadcastTab?.((tab: 'SPLIT' | 'LADDER' | 'ROULETTE') => {
      if (isRoomHost && channelRef.current && (tab === 'LADDER' || tab === 'ROULETTE')) {
        channelRef.current.send({ type: 'NAVIGATE_GAME_TAB', targetTab: tab }, getHostToken());
      }
    });
  }, [getHostToken, isRoomHost, onRegisterBroadcastTab]);

  const handleJoinRoomByCode = useCallback((targetRoomCode: string) => {
    const cleanCode = targetRoomCode.trim().toUpperCase();
    if (!cleanCode) return;
    const targetGame = cleanCode.startsWith('ROU') ? 'ROULETTE' : 'LADDER';
    const url = new URL(window.location.href);
    url.searchParams.set('room', cleanCode);
    url.searchParams.set('game', targetGame);
    window.location.href = url.toString();
  }, []);

  const handleToggleResultModal = (open: boolean) => {
    setIsResultModalOpen(open);
    if (isRoomHost && channelRef.current) {
      channelRef.current.send(
        { type: 'SYNC_GAME_MODAL', modalType: 'RESULT_MODAL', isOpen: open },
        getHostToken()
      );
    }
  };



  return {
    currentShareUrl,
    handleShareRoom,
    handleCopyShareUrl,
    handleCopyRoomCode,
    handleCloseRoom,
    handleLeaveRoom,
    handleJoinRoomByCode,
    handleToggleResultModal,
  };
}
