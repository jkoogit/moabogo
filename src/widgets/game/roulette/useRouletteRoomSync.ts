/**
 * [역할] 돌림판(룰렛) 실시간 멀티룸 생성 · SSE/채널 동기화 · 방 종료/퇴장 훅
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { RouletteSliceItem } from '../types';
import { createRouletteSyncChannel, RouletteChannelHandle, loadRouletteRoomSnapshot } from './rouletteSyncChannel';
import { useRouletteRoomActions } from './useRouletteRoomActions';
import { apiClient } from '../../../services';
import { dispatchRouletteSyncMessage } from './rouletteRoomMessageHandler';

/** [역할] 룰렛 실시간 멀티룸 동기화 훅 입력 파라미터 */
export interface UseRouletteRoomSyncParams {
  currentTabId: string;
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
  excludedRouletteItems: RouletteSliceItem[];
  setExcludedRouletteItems: React.Dispatch<React.SetStateAction<RouletteSliceItem[]>>;
  setIsSpinning: React.Dispatch<React.SetStateAction<boolean>>;
  setIsResultModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isSpinningRef: React.MutableRefObject<boolean>;
  showToast: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
  clearSpinTimer: () => void;
  handleSpinRouletteRef: React.MutableRefObject<
    ((instant?: boolean, overrideChosen?: RouletteSliceItem, forceRestart?: boolean, overrideDuration?: number) => void) | null
  >;
  onRegisterShareHandler?: (handler: () => void) => void;
  onRegisterLeaveHandler?: (handler: () => void) => void;
  onRoomModeChange?: (inRoom: boolean, isHost: boolean) => void;
  onNavigateGameTab?: (targetTab: 'SPLIT' | 'LADDER' | 'ROULETTE') => void;
  onRegisterBroadcastTab?: (broadcaster: (tab: 'SPLIT' | 'LADDER' | 'ROULETTE') => void) => void;
}

interface RouletteRoomSnapshotData {
  roulettePresetTitle?: string;
  rouletteItems?: RouletteSliceItem[];
  selectedWinner?: RouletteSliceItem | null;
  isResultModalOpen?: boolean;
  useRouletteWeight?: boolean;
  excludeWinnerMode?: boolean;
  [key: string]: unknown;
}

interface RouletteRoomFetchResponse {
  room?: {
    isClosed?: boolean;
    finalResult?: RouletteSliceItem | null;
    data?: RouletteRoomSnapshotData;
  };
  isClosed?: boolean;
  finalResult?: RouletteSliceItem | null;
  data?: RouletteRoomSnapshotData;
}

/**
 * [역할] 룰렛 실시간 공유방 상태, BroadcastChannel/SSE 구독 및 방 관리 액션들을 제공합니다.
 */
export function useRouletteRoomSync(params: UseRouletteRoomSyncParams) {
  const {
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
  } = params;

  const [roomId, setRoomId] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      const r = p.get('room');
      return r && !p.get('game')?.includes('ladder') ? r : null;
    }
    return null;
  });
  const [hostToken, setHostToken] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      const r = p.get('room');
      if (r) {
        try {
          return window.sessionStorage.getItem(`moabogo_host_token_${r}`);
        } catch (e) {
          return null;
        }
      }
    }
    return null;
  });
  const [isRoomHost, setIsRoomHost] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      const r = p.get('room');
      if (r) {
        try {
          if (window.sessionStorage.getItem(`moabogo_host_token_${r}`)) return true;
        } catch (e) {
          // ignore
        }
      }
      return p.get('host') === '1';
    }
    return false;
  });

  const [connectedClients, setConnectedClients] = useState<number>(1);
  const [isShareModalOpen, setIsShareModalOpen] = useState<boolean>(false);
  const [isRoomClosed, setIsRoomClosed] = useState<boolean>(false);
  const [isGuestCloseNoticeOpen, setIsGuestCloseNoticeOpen] = useState<boolean>(false);
  const channelRef = useRef<RouletteChannelHandle | null>(null);
  const isGuest = !!roomId && !isRoomHost;

  const roulettePresetTitleRef = useRef<string>(roulettePresetTitle);
  const rouletteItemsRef = useRef<RouletteSliceItem[]>(rouletteItems);
  const selectedRouletteWinnerRef = useRef<RouletteSliceItem | null>(selectedRouletteWinner);
  const useRouletteWeightRef = useRef<boolean>(useRouletteWeight);
  const excludeWinnerModeRef = useRef<boolean>(excludeWinnerMode);
  const excludedRouletteItemsRef = useRef<RouletteSliceItem[]>(excludedRouletteItems);
  const hostTokenRef = useRef<string | null>(hostToken);
  const isRoomClosedRef = useRef<boolean>(isRoomClosed);
  const showToastRef = useRef(showToast);

  useEffect(() => { roulettePresetTitleRef.current = roulettePresetTitle; }, [roulettePresetTitle]);
  useEffect(() => { rouletteItemsRef.current = rouletteItems; }, [rouletteItems]);
  useEffect(() => { selectedRouletteWinnerRef.current = selectedRouletteWinner; }, [selectedRouletteWinner]);
  useEffect(() => { useRouletteWeightRef.current = useRouletteWeight; }, [useRouletteWeight]);
  useEffect(() => { excludeWinnerModeRef.current = excludeWinnerMode; }, [excludeWinnerMode]);
  useEffect(() => { excludedRouletteItemsRef.current = excludedRouletteItems; }, [excludedRouletteItems]);
  useEffect(() => { hostTokenRef.current = hostToken; }, [hostToken]);
  useEffect(() => { isRoomClosedRef.current = isRoomClosed; }, [isRoomClosed]);
  useEffect(() => { showToastRef.current = showToast; }, [showToast]);

  const getHostToken = useCallback(
    (targetId?: string | null): string | null => {
      if (hostTokenRef.current) return hostTokenRef.current;
      const rid = targetId || roomId;
      if (rid && typeof window !== 'undefined') {
        try {
          const stored = window.sessionStorage.getItem(`moabogo_host_token_${rid}`);
          if (stored) {
            hostTokenRef.current = stored;
            return stored;
          }
        } catch (e) {
          // ignore
        }
      }
      return null;
    },
    [roomId]
  );

  useEffect(() => {
    if (!roomId) {
      if (channelRef.current) {
        channelRef.current.close();
        channelRef.current = null;
      }
      return;
    }

    const channel = createRouletteSyncChannel(roomId, currentTabId, (msg) => {
      dispatchRouletteSyncMessage(msg, {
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
      });
    });

    channelRef.current = channel;

    if (!isRoomHost) {
      const snapshot = loadRouletteRoomSnapshot(roomId);
      if (snapshot && Array.isArray(snapshot.rouletteItems) && snapshot.rouletteItems.length > 0) {
        if (snapshot.roulettePresetTitle) {
          setRoulettePresetTitle(snapshot.roulettePresetTitle);
          roulettePresetTitleRef.current = snapshot.roulettePresetTitle;
        }
        setRouletteItems(snapshot.rouletteItems);
        rouletteItemsRef.current = snapshot.rouletteItems;
        if (snapshot.selectedWinner && typeof snapshot.selectedWinner === 'object' && 'name' in snapshot.selectedWinner) {
          setSelectedRouletteWinner(snapshot.selectedWinner);
          selectedRouletteWinnerRef.current = snapshot.selectedWinner;
        }
        if (typeof snapshot.useRouletteWeight === 'boolean') {
          setUseRouletteWeight(snapshot.useRouletteWeight);
          useRouletteWeightRef.current = snapshot.useRouletteWeight;
        }
        if (typeof snapshot.excludeWinnerMode === 'boolean') {
          setExcludeWinnerMode(snapshot.excludeWinnerMode);
          excludeWinnerModeRef.current = snapshot.excludeWinnerMode;
        }
      }
      channel.send({ type: 'ROULETTE_SYNC_REQUEST', senderTabId: currentTabId });
    }

    return () => {
      clearSpinTimer();
      channel.close();
      channelRef.current = null;
    };
  }, [roomId, isRoomHost, currentTabId, clearSpinTimer, onNavigateGameTab, isSpinningRef, handleSpinRouletteRef, setExcludeWinnerMode, setExcludedRouletteItems, setIsResultModalOpen, setIsSpinning, setRouletteItems, setRoulettePresetTitle, setSelectedRouletteWinner, setUseRouletteWeight]);

  useEffect(() => {
    if (!roomId) return;
    // 방장이 방을 막 생성하는 직후(hostToken 발급 전)에는 POST 완료 전 GET 레이스 404를 방지
    if (isRoomHost && !getHostToken(roomId)) return;
    apiClient
      .get<RouletteRoomFetchResponse>(
        `/api/v1/games/rooms/${roomId}`,
        {
          transformRequest: false,
          transformResponse: false,
          skipAuth: true,
        }
      )
      .then((data) => {
        const roomInfo = data?.room || data;
        if (roomInfo) {
          if (roomInfo.isClosed) {
            isRoomClosedRef.current = true;
            setIsRoomClosed(true);
            if (!isRoomHost) setIsGuestCloseNoticeOpen(true);
            if (roomInfo.finalResult && typeof roomInfo.finalResult === 'object' && 'name' in roomInfo.finalResult) {
              setSelectedRouletteWinner(roomInfo.finalResult);
              selectedRouletteWinnerRef.current = roomInfo.finalResult;
            }
          } else if (roomInfo.data && !isRoomHost) {
            const snap = roomInfo.data;
            if (snap.roulettePresetTitle) {
              setRoulettePresetTitle(snap.roulettePresetTitle);
              roulettePresetTitleRef.current = snap.roulettePresetTitle;
            }
            if (snap.rouletteItems && Array.isArray(snap.rouletteItems) && snap.rouletteItems.length > 0) {
              setRouletteItems(snap.rouletteItems);
              rouletteItemsRef.current = snap.rouletteItems;
            }
            if (snap.selectedWinner && typeof snap.selectedWinner === 'object' && 'name' in snap.selectedWinner) {
              setSelectedRouletteWinner(snap.selectedWinner);
              selectedRouletteWinnerRef.current = snap.selectedWinner;
              if (snap.isResultModalOpen) setIsResultModalOpen(true);
            }
            if (typeof snap.useRouletteWeight === 'boolean') {
              setUseRouletteWeight(snap.useRouletteWeight);
              useRouletteWeightRef.current = snap.useRouletteWeight;
            }
            if (typeof snap.excludeWinnerMode === 'boolean') {
              setExcludeWinnerMode(snap.excludeWinnerMode);
              excludeWinnerModeRef.current = snap.excludeWinnerMode;
            }
          }
        }
      })
      .catch((err) => {
        console.warn('Failed to fetch roulette room from server', err);
      });
  }, [roomId, isRoomHost, setExcludeWinnerMode, setIsResultModalOpen, setRouletteItems, setRoulettePresetTitle, setSelectedRouletteWinner, setUseRouletteWeight]);

  useEffect(() => {
    onRoomModeChange?.(!!roomId, isRoomHost);
  }, [roomId, isRoomHost, onRoomModeChange]);


  const actions = useRouletteRoomActions({
    currentTabId, roomId, setRoomId, setHostToken, isRoomHost, setIsRoomHost,
    setIsRoomClosed, setIsShareModalOpen, setIsGuestCloseNoticeOpen, setConnectedClients, roulettePresetTitle,
    rouletteItems, selectedRouletteWinner, useRouletteWeight, excludeWinnerMode,
    setIsSpinning, setIsResultModalOpen, channelRef, roulettePresetTitleRef,
    rouletteItemsRef, selectedRouletteWinnerRef, useRouletteWeightRef, excludeWinnerModeRef,
    isSpinningRef, hostTokenRef, isRoomClosedRef, showToastRef, getHostToken,
    clearSpinTimer, onRegisterShareHandler, onRegisterLeaveHandler,
    onRoomModeChange, onRegisterBroadcastTab,
  });

  return {
    roomId,
    isRoomHost,
    isGuest,
    connectedClients,
    isShareModalOpen,
    setIsShareModalOpen,
    isRoomClosed,
    isGuestCloseNoticeOpen,
    setIsGuestCloseNoticeOpen,
    channelRef,
    roulettePresetTitleRef,
    rouletteItemsRef,
    selectedRouletteWinnerRef,
    useRouletteWeightRef,
    excludeWinnerModeRef,
    excludedRouletteItemsRef,
    isRoomClosedRef,
    showToastRef,
    getHostToken,
    ...actions,
  };
}
