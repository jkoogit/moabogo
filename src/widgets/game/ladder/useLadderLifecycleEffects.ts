/**
 * [역할] 사다리 보드 Refs, 인원·매장 변경 감시 효과 및 가로 마우스 드래그/휠 스크롤 제어 훅
 */

import React, { useRef, useMemo, useEffect, useCallback } from 'react';
import { PRESET_CHARACTERS, Participant } from '../types';
import type { StorePreset } from '../../../contracts';
import type {
  ArrivalPopupData,
  LadderGoal,
  LadderResultMap,
  LadderRevealedGoalCols,
  LadderRung,
} from './types';
import { generateLadderRungs, generateDefaultLadderGoals } from './ladderEngine';
import type { LadderChannelHandle } from './ladderSyncChannel';

/** [역할] 사다리 라이프사이클 훅 파라미터 */
export interface UseLadderLifecycleEffectsParams {
  members: Participant[];
  setMembers: React.Dispatch<React.SetStateAction<Participant[]>>;
  selectedStore: StorePreset | null;
  winnerCount: number;
  setWinnerCount: React.Dispatch<React.SetStateAction<number>>;
  ladderGoals: LadderGoal[];
  setLadderGoals: React.Dispatch<React.SetStateAction<LadderGoal[]>>;
  ladderSeed: number;
  customLadderRungs: LadderRung[] | null;
  setCustomLadderRungs: React.Dispatch<React.SetStateAction<LadderRung[] | null>>;
  useLadderWeight: boolean;
  ladderSpeed: number;
  ladderResult: LadderResultMap | null;
  setLadderResult: React.Dispatch<React.SetStateAction<LadderResultMap | null>>;
  revealedGoals: Record<string, boolean>;
  setRevealedGoals: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  revealedGoalCols: LadderRevealedGoalCols;
  setRevealedGoalCols: React.Dispatch<React.SetStateAction<LadderRevealedGoalCols>>;
  arrivalPopup: ArrivalPopupData | null;
  setArrivalPopup: React.Dispatch<React.SetStateAction<ArrivalPopupData | null>>;
  setIsResultModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isLadderTracing: boolean;
  roomId: string | null;
  hostToken: string | null;
  isRoomHost: boolean;
  isGuest: boolean;
  isRoomClosed: boolean;
  channelRef: React.MutableRefObject<LadderChannelHandle | null>;
  showToast: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

/**
 * [역할] 사다리 상태 Refs 동기화, 인원/매장 변경 초기화 및 보드 가로 드래그/휠 스크롤을 제공합니다.
 */
export function useLadderLifecycleEffects(params: UseLadderLifecycleEffectsParams) {
  const {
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
  } = params;

  const membersRef = useRef<Participant[]>(members);
  membersRef.current = members;
  const ladderGoalsRef = useRef<LadderGoal[]>(ladderGoals);
  ladderGoalsRef.current = ladderGoals;
  const ladderSeedRef = useRef<number>(ladderSeed);
  ladderSeedRef.current = ladderSeed;
  const winnerCountRef = useRef<number>(winnerCount);
  winnerCountRef.current = winnerCount;
  const useLadderWeightRef = useRef<boolean>(useLadderWeight);
  useLadderWeightRef.current = useLadderWeight;
  const ladderSpeedRef = useRef<number>(ladderSpeed);
  ladderSpeedRef.current = ladderSpeed;
  const selectedStoreRef = useRef<StorePreset | null>(selectedStore);
  selectedStoreRef.current = selectedStore;
  const ladderResultRef = useRef<LadderResultMap | null>(ladderResult);
  ladderResultRef.current = ladderResult;
  const revealedGoalsRef = useRef<Record<string, boolean>>(revealedGoals);
  revealedGoalsRef.current = revealedGoals;
  const revealedGoalColsRef = useRef<LadderRevealedGoalCols>(revealedGoalCols);
  revealedGoalColsRef.current = revealedGoalCols;

  const isRoomClosedRef = useRef<boolean>(isRoomClosed);
  isRoomClosedRef.current = isRoomClosed;

  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  const hostTokenRef = useRef<string | null>(hostToken);
  hostTokenRef.current = hostToken;

  const getHostToken = useCallback(() => {
    if (hostTokenRef.current) return hostTokenRef.current;
    if (hostToken) return hostToken;
    if (roomId && typeof window !== 'undefined') {
      return window.sessionStorage.getItem(`moabogo_host_token_${roomId}`);
    }
    return null;
  }, [hostToken, roomId]);

  const arrivalPopupRef = useRef<ArrivalPopupData | null>(arrivalPopup);
  arrivalPopupRef.current = arrivalPopup;

  const handlePlayLadderRef = useRef<(
    skipTrace?: boolean,
    broadcast?: boolean,
    overrideRungs?: LadderRung[],
    overrideGoals?: LadderGoal[],
    overrideMembers?: Participant[],
    overrideSpeed?: number,
    overrideResults?: LadderResultMap,
    overrideRevealedGoals?: Record<string, boolean>,
    overrideRevealedGoalCols?: LadderRevealedGoalCols
  ) => void>(() => { });
  const handleProceedRef = useRef<(
    nextIdx?: number,
    broadcast?: boolean,
    overrideRungs?: LadderRung[],
    overrideGoals?: LadderGoal[],
    overrideMembers?: Participant[],
    overrideSpeed?: number
  ) => void>(() => { });

  const ladderSliderRef = useRef<HTMLDivElement>(null);
  const stepIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const stepTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const panRafIdRef = useRef<number | null>(null);
  const cameraScrollRef = useRef<number>(0);
  const cameraLookAheadRef = useRef<number>(0);

  const clearTracingTimers = useCallback(() => {
    if (stepTimeoutRef.current) {
      clearTimeout(stepTimeoutRef.current);
      stepTimeoutRef.current = null;
    }
    if (stepIntervalRef.current) {
      clearInterval(stepIntervalRef.current);
      stepIntervalRef.current = null;
    }
    if (rafIdRef.current !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (panRafIdRef.current !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(panRafIdRef.current);
      panRafIdRef.current = null;
    }
  }, []);

  // 참여인원, 당첨인원, 가중치 변경 감지 키
  const membersWeightsKey = useMemo(() => {
    return members.map((m) => `${m.id}:${m.weight ?? 10}`).join(',');
  }, [members]);

  // 사다리 가로줄 동적 생성 및 직접 동기화 상태

  const ladderRungs = useMemo(() => {
    if (customLadderRungs && customLadderRungs.length > 0) {
      const maxCol = Math.max(...customLadderRungs.map((r) => r.col), 0);
      if (maxCol < members.length - 1) {
        return customLadderRungs;
      }
    }
    return generateLadderRungs(members.length, ladderSeed);
  }, [customLadderRungs, members.length, ladderSeed]);

  // 언마운트 시 타이머 정리
  useEffect(() => {
    return () => {
      clearTracingTimers();
    };
  }, [clearTracingTimers]);

  // 🔑 [피드백 1: 초대자/참가자 목표 섞기 보존 - 방장/로컬 모드에서 인원수·당첨인원수 변경 시에만 기본 목표 재설정]
  const prevMembersCountRef = useRef<number>(members.length);
  const prevWinnerCountRef = useRef<number>(winnerCount);
  useEffect(() => {
    const needed = members.length;
    const isCountChanged = prevMembersCountRef.current !== needed;
    const isWinnerChanged = prevWinnerCountRef.current !== winnerCount;

    if (isCountChanged || isWinnerChanged) {
      if (isCountChanged) {
        setCustomLadderRungs(null);
      }
      prevMembersCountRef.current = needed;
      prevWinnerCountRef.current = winnerCount;
      if (isGuest) return;
      const safeWinners = Math.max(1, Math.min(needed - 1, winnerCount));
      setLadderGoals(generateDefaultLadderGoals(needed, safeWinners));
      if (winnerCount >= needed) {
        setWinnerCount(Math.max(1, needed - 1));
      }

      // 방장이고 인원수가 변경된 경우 모든 참가자에게 즉시 동기화
      if (isRoomHost && channelRef.current && isCountChanged) {
        channelRef.current.send({ type: 'SYNC_MEMBERS', members }, getHostToken());
      }
    }
  }, [members.length, winnerCount, setWinnerCount, setLadderGoals, isRoomHost, isGuest, members, getHostToken]);

  // 🔑 [항목 2-f: 실제 인원/당첨수/가중치 설정이 변경되었을 때만 초기화하여 즉시결과 및 최종 결과 영구 보존]
  const prevSettingsKeyRef = useRef<string>(`${members.length}:${winnerCount}:${membersWeightsKey}`);
  useEffect(() => {
    const currentKey = `${members.length}:${winnerCount}:${membersWeightsKey}`;
    if (prevSettingsKeyRef.current !== currentKey) {
      prevSettingsKeyRef.current = currentKey;
      // 사다리가 진행 중이거나 최종 결과가 도출된 후 단순히 팝업을 닫는 경우에는 목표 칸 정보를 절대 지우지 않음
      if (!isLadderTracing) {
        setLadderResult(null);
        setRevealedGoals({});
        setRevealedGoalCols({});
        setArrivalPopup(null);
        setIsResultModalOpen(false);
      }
    }
  }, [members.length, winnerCount, membersWeightsKey, isLadderTracing]);

  // 매장 변경 또는 연동 해제 시 참가자 메뉴 선택 및 아바타 기본값 복원, 게임결과 초기화
  const prevStoreIdRef = useRef<string | undefined>(selectedStore?.id);
  const isInitialMountRef = useRef<boolean>(true);

  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }
    if (prevStoreIdRef.current !== selectedStore?.id) {
      const isActualChange = prevStoreIdRef.current !== undefined;
      prevStoreIdRef.current = selectedStore?.id;
      if (isActualChange) {
        setMembers((prev) =>
          prev.map((m, idx) => {
            const preset = PRESET_CHARACTERS[idx % PRESET_CHARACTERS.length];
            return {
              ...m,
              selectedMenu: undefined,
              avatar: preset.avatar,
            };
          })
        );
        setLadderResult(null);
        setRevealedGoals({});
        setRevealedGoalCols({});
        setArrivalPopup(null);
        setIsResultModalOpen(false);
        if (isRoomHost) {
          if (selectedStore) {
            showToast(`🏪 매장이 '${selectedStore.name}'(으)로 변경되어 참가자 메뉴가 초기화되었습니다.`, 'info');
          } else {
            showToast('🏪 매장 연동이 해제되어 참가자 메뉴가 초기화되었습니다.', 'info');
          }
        }
      }
    }
  }, [selectedStore, isRoomHost, showToast, setMembers]);

  // 슬라이드드래그휠: 가로 마우스 휠 변환 및 배경 전파 차단
  useEffect(() => {
    const el = ladderSliderRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const canScroll = el.scrollWidth > el.clientWidth + 2;
      if (!canScroll) return;
      const rawDelta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (rawDelta === 0) return;
      const isAtStart = el.scrollLeft <= 2;
      const isAtEnd = el.scrollLeft >= Math.floor(el.scrollWidth - el.clientWidth) - 2;
      if ((isAtStart && rawDelta < 0) || (isAtEnd && rawDelta > 0)) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      el.scrollLeft += rawDelta * 1.2;
      cameraScrollRef.current = el.scrollLeft;
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
    };
  }, []);

  // 마우스/터치 드래그 스크롤 핸들러
  const isDraggingLadderRef = useRef<boolean>(false);
  const ladderStartXRef = useRef<number>(0);
  const ladderScrollLeftRef = useRef<number>(0);

  const handleLadderMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, input, select')) return;
    isDraggingLadderRef.current = true;
    if (ladderSliderRef.current) {
      ladderStartXRef.current = e.pageX - ladderSliderRef.current.offsetLeft;
      ladderScrollLeftRef.current = ladderSliderRef.current.scrollLeft;
      cameraScrollRef.current = ladderSliderRef.current.scrollLeft;
    }
  };

  const handleLadderMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDraggingLadderRef.current || !ladderSliderRef.current) return;
    e.preventDefault();
    const x = e.pageX - ladderSliderRef.current.offsetLeft;
    const walk = (x - ladderStartXRef.current) * 1.5;
    ladderSliderRef.current.scrollLeft = ladderScrollLeftRef.current - walk;
    cameraScrollRef.current = ladderSliderRef.current.scrollLeft;
  };

  const handleLadderMouseUpOrLeave = () => {
    isDraggingLadderRef.current = false;
  };

  return {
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
    showToastRef,
    hostTokenRef,
    arrivalPopupRef,
    handlePlayLadderRef,
    handleProceedRef,
    prevMembersCountRef,
    prevWinnerCountRef,
    prevSettingsKeyRef,
    prevStoreIdRef,
    ladderSliderRef,
    stepIntervalRef,
    stepTimeoutRef,
    rafIdRef,
    panRafIdRef,
    cameraScrollRef,
    cameraLookAheadRef,
    isDraggingLadderRef,
    getHostToken,
    clearTracingTimers,
    ladderRungs,
    handleLadderMouseDown,
    handleLadderMouseMove,
    handleLadderMouseUpOrLeave,
  };
}
