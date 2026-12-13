/**
 * [역할] 사다리 게임 실시간 멀티룸 상태 · BroadcastChannel/SSE 구독 · 방 생성/종료/퇴장 제어 훅
 */

import React, { useState, useEffect } from 'react';
import { Participant } from '../types';
import type { StorePreset } from '../../../contracts';
import { apiClient } from '../../../services';
import type {
  ArrivalPopupData,
  LadderGoal,
  LadderResultMap,
  LadderRevealedGoalCols,
  LadderRung,
} from './types';
import { createLadderSyncChannel, LadderChannelHandle, loadRoomSnapshot } from './ladderSyncChannel';
import { useLadderRoomActions } from './useLadderRoomActions';
import { dispatchLadderSyncMessage } from './ladderRoomMessageHandler';

/** [역할] 사다리 실시간 멀티룸 동기화 훅 파라미터 */
export interface UseLadderRoomSyncParams {
  currentTabId: string;
  members: Participant[];
  setMembers: React.Dispatch<React.SetStateAction<Participant[]>>;
  selectedStore: StorePreset | null;
  setSelectedStore: (store: StorePreset | null) => void;
  winnerCount: number;
  setWinnerCount: React.Dispatch<React.SetStateAction<number>>;
  ladderGoals: LadderGoal[];
  setLadderGoals: React.Dispatch<React.SetStateAction<LadderGoal[]>>;
  ladderSeed: number;
  setLadderSeed: React.Dispatch<React.SetStateAction<number>>;
  customLadderRungs: LadderRung[] | null;
  setCustomLadderRungs: React.Dispatch<React.SetStateAction<LadderRung[] | null>>;
  ladderRungs: LadderRung[];
  useLadderWeight: boolean;
  setUseLadderWeight: React.Dispatch<React.SetStateAction<boolean>>;
  ladderSpeed: number;
  setLadderSpeed: React.Dispatch<React.SetStateAction<number>>;
  ladderResult: LadderResultMap | null;
  setLadderResult: React.Dispatch<React.SetStateAction<LadderResultMap | null>>;
  setRevealedGoals: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  setRevealedGoalCols: React.Dispatch<React.SetStateAction<LadderRevealedGoalCols>>;
  setArrivalPopup: React.Dispatch<React.SetStateAction<ArrivalPopupData | null>>;
  setIsResultModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsLadderTracing: React.Dispatch<React.SetStateAction<boolean>>;
  setActiveTracingMemberIndex: React.Dispatch<React.SetStateAction<number | null>>;
  setCurrentTracerPosition: React.Dispatch<React.SetStateAction<{ x: number; y: number } | null>>;
  setCurrentTracedTrail: React.Dispatch<React.SetStateAction<{ x: number; y: number }[]>>;
  roomId: string | null;
  setRoomId: React.Dispatch<React.SetStateAction<string | null>>;
  hostToken: string | null;
  setHostToken: React.Dispatch<React.SetStateAction<string | null>>;
  isRoomHost: boolean;
  setIsRoomHost: React.Dispatch<React.SetStateAction<boolean>>;
  isRoomClosed: boolean;
  setIsRoomClosed: React.Dispatch<React.SetStateAction<boolean>>;
  channelRef: React.MutableRefObject<LadderChannelHandle | null>;
  membersRef: React.MutableRefObject<Participant[]>;
  ladderGoalsRef: React.MutableRefObject<LadderGoal[]>;
  ladderSeedRef: React.MutableRefObject<number>;
  winnerCountRef: React.MutableRefObject<number>;
  useLadderWeightRef: React.MutableRefObject<boolean>;
  ladderSpeedRef: React.MutableRefObject<number>;
  selectedStoreRef: React.MutableRefObject<StorePreset | null>;
  ladderResultRef: React.MutableRefObject<LadderResultMap | null>;
  revealedGoalsRef: React.MutableRefObject<Record<string, boolean>>;
  revealedGoalColsRef: React.MutableRefObject<LadderRevealedGoalCols>;
  hostTokenRef: React.MutableRefObject<string | null>;
  isRoomClosedRef: React.MutableRefObject<boolean>;
  showToastRef: React.MutableRefObject<(msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void>;
  prevMembersCountRef: React.MutableRefObject<number>;
  prevWinnerCountRef: React.MutableRefObject<number>;
  prevStoreIdRef: React.MutableRefObject<string | undefined>;
  prevSettingsKeyRef: React.MutableRefObject<string>;
  handlePlayLadderRef: React.MutableRefObject<
    (skipTrace?: boolean, broadcast?: boolean, overrideRungs?: LadderRung[], overrideGoals?: LadderGoal[], overrideMembers?: Participant[], overrideSpeed?: number, overrideResults?: LadderResultMap, overrideRevealedGoals?: Record<string, boolean>, overrideRevealedGoalCols?: LadderRevealedGoalCols) => void
  >;
  handleProceedRef: React.MutableRefObject<
    (targetIdx?: number, broadcast?: boolean, overrideRungs?: LadderRung[], overrideGoals?: LadderGoal[], overrideMembers?: Participant[], overrideSpeed?: number) => void
  >;
  getHostToken: () => string | null;
  clearTracingTimers: () => void;
  ensureTracerVisible: (ptX: number, nextPtX?: number, immediate?: boolean, isPanning?: boolean, speedOverride?: number) => void;
  onRegisterShareHandler?: (handler: () => void) => void;
  onRegisterLeaveHandler?: (handler: () => void) => void;
  onRoomModeChange?: (inRoom: boolean, isHost: boolean) => void;
  onNavigateGameTab?: (targetTab: 'SPLIT' | 'LADDER' | 'ROULETTE') => void;
  onRegisterBroadcastTab?: (broadcaster: (tab: 'SPLIT' | 'LADDER' | 'ROULETTE') => void) => void;
}

interface LadderRoomSnapshotData {
  selectedStore?: StorePreset | null;
  members?: Participant[];
  ladderRungs?: LadderRung[];
  ladderGoals?: LadderGoal[];
  ladderSeed?: number;
  winnerCount?: number;
  useLadderWeight?: boolean;
  ladderSpeed?: number;
  ladderResult?: LadderResultMap;
  isResultModalOpen?: boolean;
  [key: string]: unknown;
}

interface LadderRoomFetchResponse {
  room?: {
    isClosed?: boolean;
    finalResult?: LadderResultMap;
    data?: LadderRoomSnapshotData;
  };
  isClosed?: boolean;
  finalResult?: LadderResultMap;
  data?: LadderRoomSnapshotData;
}

/**
 * [역할] 사다리 멀티룸 채널 연결, 스냅샷 복원 및 방 생성/종료/퇴장 액션을 관리합니다.
 */
export function useLadderRoomSync(params: UseLadderRoomSyncParams) {
  const {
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
    ladderRungs,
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
    setHostToken,
    isRoomHost,
    setIsRoomHost,
    isRoomClosed,
    setIsRoomClosed,
    channelRef,
    membersRef,
    ladderGoalsRef,
    ladderSeedRef,
    winnerCountRef,
    useLadderWeightRef,
    ladderSpeedRef,
    selectedStoreRef,
    ladderResultRef,
    revealedGoalsRef,
    revealedGoalColsRef,
    hostTokenRef,
    isRoomClosedRef,
    showToastRef,
    prevMembersCountRef,
    prevWinnerCountRef,
    prevStoreIdRef,
    prevSettingsKeyRef,
    handlePlayLadderRef,
    handleProceedRef,
    getHostToken,
    clearTracingTimers,
    ensureTracerVisible,
    onRegisterShareHandler,
    onRegisterLeaveHandler,
    onRoomModeChange,
    onNavigateGameTab,
    onRegisterBroadcastTab,
  } = params;

  const [connectedClients, setConnectedClients] = useState<number>(1);
  const [isShareModalOpen, setIsShareModalOpen] = useState<boolean>(false);
  const [isGuestCloseNoticeOpen, setIsGuestCloseNoticeOpen] = useState<boolean>(false);

  useEffect(() => {
    if (!roomId) {
      if (channelRef.current) {
        channelRef.current.close();
        channelRef.current = null;
      }
      return;
    }

    const channel = createLadderSyncChannel(roomId, currentTabId, (msg) => {
      dispatchLadderSyncMessage(msg, {
        roomId,
        currentTabId,
        channel,
        members,
        isRoomHost,
        winnerCount,
        useLadderWeight,
        customLadderRungs,
        ladderRungs,
        ladderGoals,
        selectedStore,
        clearTracingTimers,
        ensureTracerVisible,
        membersRef,
        ladderGoalsRef,
        ladderSeedRef,
        winnerCountRef,
        useLadderWeightRef,
        ladderSpeedRef,
        selectedStoreRef,
        ladderResultRef,
        revealedGoalsRef,
        revealedGoalColsRef,
        isRoomClosedRef,
        prevMembersCountRef,
        prevWinnerCountRef,
        prevStoreIdRef,
        prevSettingsKeyRef,
        showToastRef,
        handlePlayLadderRef,
        handleProceedRef,
        setMembers,
        setLadderGoals,
        setWinnerCount,
        setUseLadderWeight,
        setLadderSpeed,
        setSelectedStore,
        setLadderSeed,
        setCustomLadderRungs,
        setLadderResult,
        setRevealedGoals,
        setRevealedGoalCols,
        setArrivalPopup,
        setIsResultModalOpen,
        setIsLadderTracing,
        setActiveTracingMemberIndex,
        setCurrentTracerPosition,
        setCurrentTracedTrail,
        setIsRoomClosed,
        setIsGuestCloseNoticeOpen,
        setConnectedClients,
        onNavigateGameTab,
      });
    });

    channelRef.current = channel;

    if (!isRoomHost) {
      const snapshot = loadRoomSnapshot(roomId);
      if (snapshot && Array.isArray(snapshot.ladderGoals) && snapshot.ladderGoals.length > 0) {
        const nextMembers = snapshot.members || membersRef.current;
        const nextWinnerCount = snapshot.winnerCount ?? winnerCountRef.current;
        const nextWeightsKey = nextMembers.map((m) => `${m.id}:${m.weight ?? 10}`).join(',');
        prevMembersCountRef.current = nextMembers.length;
        prevWinnerCountRef.current = nextWinnerCount;
        prevSettingsKeyRef.current = `${nextMembers.length}:${nextWinnerCount}:${nextWeightsKey}`;
        membersRef.current = nextMembers;
        ladderGoalsRef.current = snapshot.ladderGoals;
        ladderSeedRef.current = snapshot.ladderSeed;
        winnerCountRef.current = nextWinnerCount;
        ladderSpeedRef.current = snapshot.ladderSpeed;
        setMembers(nextMembers);
        setLadderGoals(snapshot.ladderGoals);
        setLadderSeed(snapshot.ladderSeed);
        setWinnerCount(nextWinnerCount);
        setUseLadderWeight(snapshot.useLadderWeight);
        setLadderSpeed(snapshot.ladderSpeed);
        setSelectedStore(snapshot.selectedStore);
        if (snapshot.ladderRungs && Array.isArray(snapshot.ladderRungs) && snapshot.ladderRungs.length > 0) {
          setCustomLadderRungs(snapshot.ladderRungs);
        }
      }
      channel.send({ type: 'SYNC_REQUEST', senderTabId: currentTabId });
    }

    return () => {
      channel.close();
      channelRef.current = null;
    };
  }, [roomId, isRoomHost, currentTabId, clearTracingTimers]);

  // 서버로부터 방 정보 패치 (폐기/종료된 방 접속 시 최종 결과 복원)
  useEffect(() => {
    if (!roomId) return;
    // 방장이 방을 막 생성하는 직후(hostToken 발급 전)에는 POST 완료 전 GET 레이스 404를 방지
    if (isRoomHost && !getHostToken()) return;
    apiClient
      .get<LadderRoomFetchResponse>(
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
            if (!isRoomHost) {
              setIsGuestCloseNoticeOpen(true);
            }
            if (roomInfo.finalResult) {
              setLadderResult(roomInfo.finalResult);
              ladderResultRef.current = roomInfo.finalResult;
              setIsResultModalOpen(true);
            }
          } else if (roomInfo.data) {
            const snap = roomInfo.data;
            if (snap.selectedStore !== undefined) {
              setSelectedStore(snap.selectedStore);
              selectedStoreRef.current = snap.selectedStore;
              prevStoreIdRef.current = snap.selectedStore?.id;
            }
            if (snap.members && Array.isArray(snap.members) && snap.members.length > 0) {
              setMembers(snap.members);
              membersRef.current = snap.members;
            }
            if (snap.ladderRungs && Array.isArray(snap.ladderRungs) && snap.ladderRungs.length > 0) {
              setCustomLadderRungs(snap.ladderRungs);
            }
            if (!isRoomHost) {
              const nextMembers = snap.members || membersRef.current;
              const nextWinnerCount = snap.winnerCount || winnerCountRef.current;
              const nextWeightsKey = nextMembers.map((m: Participant) => `${m.id}:${m.weight ?? 10}`).join(',');
              prevMembersCountRef.current = nextMembers.length;
              prevWinnerCountRef.current = nextWinnerCount;
              prevSettingsKeyRef.current = `${nextMembers.length}:${nextWinnerCount}:${nextWeightsKey}`;
              if (snap.ladderGoals && Array.isArray(snap.ladderGoals) && snap.ladderGoals.length > 0) {
                setLadderGoals(snap.ladderGoals);
                ladderGoalsRef.current = snap.ladderGoals;
              }
              if (snap.ladderSeed) {
                setLadderSeed(snap.ladderSeed);
                ladderSeedRef.current = snap.ladderSeed;
              }
              if (snap.winnerCount) {
                setWinnerCount(snap.winnerCount);
                winnerCountRef.current = snap.winnerCount;
              }
              if (snap.useLadderWeight !== undefined) {
                setUseLadderWeight(snap.useLadderWeight);
                useLadderWeightRef.current = snap.useLadderWeight;
              }
              if (snap.ladderSpeed) {
                setLadderSpeed(snap.ladderSpeed);
                ladderSpeedRef.current = snap.ladderSpeed;
              }
              if (snap.ladderResult) {
                setLadderResult(snap.ladderResult);
                ladderResultRef.current = snap.ladderResult;
                if (snap.isResultModalOpen) {
                  setIsResultModalOpen(true);
                }
              }
            }
          }
        }
      })
      .catch((err) => {
        console.warn('Failed to fetch ladder room from server', err);
      });
  }, [roomId, isRoomHost, setLadderGoals, setMembers, setSelectedStore, setWinnerCount]);

  // 상위 SCR_GNT_01에 방 참여/방장 상태 동기화 (개인 모드 전환 시 상단 슬라이더/공유 잠금 즉시 해제)
  useEffect(() => {
    onRoomModeChange?.(!!roomId, isRoomHost);
  }, [roomId, isRoomHost, onRoomModeChange]);


  const actions = useLadderRoomActions({
    currentTabId, roomId, setRoomId, setHostToken, isRoomHost, setIsRoomHost,
    setIsRoomClosed, setIsShareModalOpen, setIsGuestCloseNoticeOpen, setConnectedClients, members, setMembers, ladderGoals,
    ladderSeed, setLadderSeed, customLadderRungs, setCustomLadderRungs, ladderRungs,
    winnerCount, useLadderWeight, ladderSpeed, selectedStore, ladderResult, setLadderResult,
    setRevealedGoals, setRevealedGoalCols, setArrivalPopup, setIsResultModalOpen,
    setIsLadderTracing, setActiveTracingMemberIndex, setCurrentTracerPosition, setCurrentTracedTrail,
    channelRef, membersRef, ladderGoalsRef, ladderSeedRef, winnerCountRef, useLadderWeightRef,
    ladderSpeedRef, selectedStoreRef, ladderResultRef, hostTokenRef, isRoomClosedRef, showToastRef,
    getHostToken, clearTracingTimers, onRegisterShareHandler, onRegisterLeaveHandler,
    onRoomModeChange, onRegisterBroadcastTab,
  });

  return {
    connectedClients,
    isShareModalOpen,
    setIsShareModalOpen,
    isGuestCloseNoticeOpen,
    setIsGuestCloseNoticeOpen,
    ...actions,
  };
}
