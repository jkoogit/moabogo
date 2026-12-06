/**
 * [역할] 사다리 멀티룸 방 생성(공유), 재시작, 마감(Close), 퇴장, 입장 및 결과 모달 동기화 액션 훅
 */

import React, { useCallback, useEffect, useMemo } from 'react';
import { Participant, saveSharedGameHistory } from '../types';
import type { StorePreset } from '../../../contracts';
import { apiClient } from '../../../services';
import type { ArrivalPopupData, LadderGoal, LadderResultMap, LadderRevealedGoalCols, LadderRung } from './types';
import { generateLadderRungs } from './ladderEngine';
import { generateGameRoomId, buildRoomShareUrl, LadderChannelHandle, LadderSyncState, saveRoomSnapshot } from './ladderSyncChannel';

/** [역할] 사다리 방 제어 액션 훅 파라미터 */
export interface UseLadderRoomActionsParams {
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
  members: Participant[];
  setMembers: React.Dispatch<React.SetStateAction<Participant[]>>;
  ladderGoals: LadderGoal[];
  ladderSeed: number;
  setLadderSeed: React.Dispatch<React.SetStateAction<number>>;
  customLadderRungs: LadderRung[] | null;
  setCustomLadderRungs: React.Dispatch<React.SetStateAction<LadderRung[] | null>>;
  ladderRungs: LadderRung[];
  winnerCount: number;
  useLadderWeight: boolean;
  ladderSpeed: number;
  selectedStore: StorePreset | null;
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
  channelRef: React.MutableRefObject<LadderChannelHandle | null>;
  membersRef: React.MutableRefObject<Participant[]>;
  ladderGoalsRef: React.MutableRefObject<LadderGoal[]>;
  ladderSeedRef: React.MutableRefObject<number>;
  winnerCountRef: React.MutableRefObject<number>;
  useLadderWeightRef: React.MutableRefObject<boolean>;
  ladderSpeedRef: React.MutableRefObject<number>;
  selectedStoreRef: React.MutableRefObject<StorePreset | null>;
  ladderResultRef: React.MutableRefObject<LadderResultMap | null>;
  hostTokenRef: React.MutableRefObject<string | null>;
  isRoomClosedRef: React.MutableRefObject<boolean>;
  showToastRef: React.MutableRefObject<(msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void>;
  getHostToken: () => string | null;
  clearTracingTimers: () => void;
  onRegisterShareHandler?: (handler: () => void) => void;
  onRegisterLeaveHandler?: (handler: () => void) => void;
  onRoomModeChange?: (inRoom: boolean, isHost: boolean) => void;
  onRegisterBroadcastTab?: (broadcaster: (tab: 'SPLIT' | 'LADDER' | 'ROULETTE') => void) => void;
}

/** [역할] 사다리 방 공유, 마감, 퇴장 및 탭 브로드캐스트 핸들러 묶음을 반환합니다. */
export function useLadderRoomActions(params: UseLadderRoomActionsParams) {
  const {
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
  } = params;

  const handleShareRoom = useCallback(() => {
    let targetRoomId = roomId;
    if (!targetRoomId) {
      targetRoomId = generateGameRoomId('LADDER');
      setRoomId(targetRoomId);
      setIsRoomHost(true);

      // 🔑 [보안] URL에 host=1 파라미터를 추가하지 않고 깔끔하게 room만 유지
      const url = new URL(window.location.href);
      url.searchParams.set('room', targetRoomId);
      url.searchParams.delete('host');
      window.history.replaceState({}, '', url.toString());

      const stateSnapshot: LadderSyncState = {
        roomId: targetRoomId,
        hostTabId: currentTabId,
        members: membersRef.current,
        ladderGoals: ladderGoalsRef.current,
        ladderSeed: ladderSeedRef.current,
        ladderRungs: customLadderRungs || ladderRungs,
        winnerCount: winnerCountRef.current,
        useLadderWeight: useLadderWeightRef.current,
        ladderSpeed: ladderSpeedRef.current,
        selectedStore: selectedStoreRef.current,
        ladderResult: ladderResultRef.current,
        timestamp: Date.now(),
      };

      saveRoomSnapshot(targetRoomId, stateSnapshot);

      // Register room to server for cross-device SSE & receive hostToken
      apiClient
        .post<{ hostToken?: string }>('/api/v1/games/rooms', {
          roomId: targetRoomId,
          gameType: 'LADDER',
          hostTabId: currentTabId,
          hostName: membersRef.current[0]?.name || '호스트',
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
          console.warn('Failed to register room to server', e);
        });
    } else {
      // 🔑 이미 roomId가 있는 경우에도 최신 토큰 확보 및 서버 동기화
      const existingToken = getHostToken();
      apiClient
        .post<{ hostToken?: string }>('/api/v1/games/rooms', {
          roomId: targetRoomId,
          gameType: 'LADDER',
          hostTabId: currentTabId,
          hostToken: existingToken || undefined,
          hostName: membersRef.current[0]?.name || '호스트',
          data: {
            members: membersRef.current,
            ladderGoals: ladderGoalsRef.current,
            ladderSeed: ladderSeedRef.current,
            ladderRungs: customLadderRungs || ladderRungs,
            winnerCount: winnerCountRef.current,
            useLadderWeight: useLadderWeightRef.current,
            ladderSpeed: ladderSpeedRef.current,
            selectedStore: selectedStoreRef.current,
            ladderResult: ladderResultRef.current,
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
          console.warn('Failed to re-register room to server', e);
        });
    }

    // 🔑 [항목 2-h: 다시 공유 시작한 뒤 '게임 종료' 배너 및 종료 상태 즉시 소거]
    setIsRoomClosed(false);
    setIsShareModalOpen(true);
  }, [currentTabId, customLadderRungs, getHostToken, ladderRungs, roomId]);

  // 🔑 [항목 2-i: 초대자 화면에서 게임 마감 후 새 게임 재시작 핸들러]
  const handleRestartGame = () => {
    setIsRoomClosed(false);
    setLadderResult(null);
    ladderResultRef.current = null;
    setRevealedGoals({});
    setRevealedGoalCols({});
    setArrivalPopup(null);
    setIsResultModalOpen(false);
    const nextSeed = Math.floor(Math.random() * 900000) + 100000;
    const freshRungs = generateLadderRungs(members.length, nextSeed);
    setLadderSeed(nextSeed);
    ladderSeedRef.current = nextSeed;
    setCustomLadderRungs(freshRungs);
    const hostTokenToUse = getHostToken();
    if (channelRef.current) {
      channelRef.current.send({ type: 'RESET_GAME' }, hostTokenToUse);
      channelRef.current.send({ type: 'SHUFFLE_RUNGS', seed: nextSeed, rungs: freshRungs }, hostTokenToUse);
    }
    showToastRef.current('🎮 새 게임이 준비되었습니다! 사다리 타기를 시작하세요.', 'success');
  };

  useEffect(() => {
    onRegisterShareHandler?.(handleShareRoom);
  }, [handleShareRoom, onRegisterShareHandler]);

  const currentShareUrl = useMemo(() => {
    if (!roomId) return '';
    return buildRoomShareUrl(roomId, 'ladder');
  }, [roomId]);

  const handleCopyShareUrl = () => {
    if (!currentShareUrl) return;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(currentShareUrl).then(() => {
        showToastRef.current('🔗 실시간 방 초대 링크가 복사되었습니다!');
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

  // 게임 종료 핸들러 (초대 링크 폐기 및 최종 결과 이력 저장)
  const handleCloseRoom = () => {
    if (!roomId) return;
    const targetRoomId = roomId;
    const hostTokenToUse = getHostToken();
    const finalResultToUse = ladderResultRef.current || ladderResult;

    clearTracingTimers();
    setIsLadderTracing(false);
    setActiveTracingMemberIndex(null);
    setCurrentTracerPosition(null);
    setCurrentTracedTrail([]);
    setArrivalPopup(null);
    setIsShareModalOpen(false);
    isRoomClosedRef.current = true;
    setIsRoomClosed(true);

    // 당일 이력 저장
    const winners = Object.entries(finalResultToUse || {}).filter(([, r]) => r.isWinner);
    const winnerSummary = winners.length > 0
      ? winners.map(([mid, r]) => {
        const m = members.find((item) => item.id === mid);
        return `${m?.name || '참가자'}(${r.text})`;
      }).join(', ')
      : `${members.length}명 참여 완료`;

    saveSharedGameHistory({
      id: `hist_${targetRoomId}_${Date.now()}`,
      roomId: targetRoomId,
      gameType: 'LADDER',
      title: selectedStore ? `${selectedStore.name} 사다리` : '사다리타기 게임',
      dateStr: new Date().toISOString().slice(0, 10),
      timestamp: Date.now(),
      participantsCount: members.length,
      winnerSummary,
      closedAt: Date.now(),
      data: {
        members,
        ladderGoals,
        selectedStore,
        ladderResult: finalResultToUse,
      },
    });

    if (channelRef.current) {
      channelRef.current.send(
        {
          type: 'CLOSE_ROOM',
          finalResult: finalResultToUse,
        },
        hostTokenToUse
      );
      channelRef.current.close();
      channelRef.current = null;
    }

    // 🔑 [피드백 1: 방장 게임종료 시 상태를 완전히 개인 모드로 전환 및 URL room/host 정리]
    try {
      window.sessionStorage.removeItem(`moabogo_host_token_${targetRoomId}`);
    } catch (e) {
      // ignore
    }
    setMembers((prev) => prev.map((m) => ({ ...m, claimedBy: undefined })));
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

    showToastRef.current('🔒 게임이 종료되었습니다. 초대 링크가 폐기되었으며 개인 게임 모드로 전환되었습니다.', 'info');
  };

  // 참가게임 이탈 핸들러 (개인 플레이 모드로 완벽 전환)
  const handleLeaveRoom = useCallback(() => {
    clearTracingTimers();
    setIsLadderTracing(false);
    setActiveTracingMemberIndex(null);
    setCurrentTracerPosition(null);
    setCurrentTracedTrail([]);
    setArrivalPopup(null);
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
    setMembers((prev) => prev.map((m) => ({ ...m, claimedBy: undefined })));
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
  }, [clearTracingTimers, currentTabId, onRoomModeChange, roomId, setMembers]);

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
    handleRestartGame,
    handleCopyShareUrl,
    handleCopyRoomCode,
    handleCloseRoom,
    handleLeaveRoom,
    handleJoinRoomByCode,
    handleToggleResultModal,
  };
}
