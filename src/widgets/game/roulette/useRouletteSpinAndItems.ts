/**
 * [역할] 돌림판(룰렛) 스핀 실행, 가중치/제외 모드 및 슬라이스 상태 제어 훅
 */

import React, { useMemo, useRef, useEffect, useCallback } from 'react';
import { RouletteSliceItem } from '../types';
import {
  calculateRouletteSlices,
  pickRandomRouletteItem,
  calculateTargetRotation,
  getEffectiveItemWeight,
} from './rouletteEngine';
import type { RouletteChannelHandle } from './rouletteSyncChannel';

/** [역할] 룰렛 스핀·항목 제어 훅 파라미터 */
export interface UseRouletteSpinParams {
  roomId: string | null;
  isRoomHost: boolean;
  isGuest: boolean;
  isRoomClosed: boolean;
  rouletteItems: RouletteSliceItem[];
  setRouletteItems: React.Dispatch<React.SetStateAction<RouletteSliceItem[]>>;
  setRoulettePresetTitle: (title: string) => void;
  setSelectedRouletteWinner: (w: RouletteSliceItem | null) => void;
  setUseRouletteWeight: React.Dispatch<React.SetStateAction<boolean>>;
  setExcludeWinnerMode: React.Dispatch<React.SetStateAction<boolean>>;
  setExcludedRouletteItems: React.Dispatch<React.SetStateAction<RouletteSliceItem[]>>;
  rouletteRotation: number;
  setRouletteRotation: React.Dispatch<React.SetStateAction<number>>;
  setRouletteTransitionDuration: React.Dispatch<React.SetStateAction<number>>;
  setIsSpinning: React.Dispatch<React.SetStateAction<boolean>>;
  setIsResultModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  channelRef: React.MutableRefObject<RouletteChannelHandle | null>;
  roulettePresetTitleRef: React.MutableRefObject<string>;
  rouletteItemsRef: React.MutableRefObject<RouletteSliceItem[]>;
  selectedRouletteWinnerRef: React.MutableRefObject<RouletteSliceItem | null>;
  useRouletteWeightRef: React.MutableRefObject<boolean>;
  excludeWinnerModeRef: React.MutableRefObject<boolean>;
  excludedRouletteItemsRef: React.MutableRefObject<RouletteSliceItem[]>;
  rouletteRotationRef: React.MutableRefObject<number>;
  isSpinningRef: React.MutableRefObject<boolean>;
  spinTimerRef: React.MutableRefObject<NodeJS.Timeout | null>;
  guestSpinFallbackTimerRef: React.MutableRefObject<NodeJS.Timeout | null>;
  currentSpinChosenRef: React.MutableRefObject<RouletteSliceItem | null>;
  handleSpinRouletteRef: React.MutableRefObject<
    ((instant?: boolean, overrideChosen?: RouletteSliceItem, forceRestart?: boolean, overrideDuration?: number) => void) | null
  >;
  getHostToken: (targetId?: string | null) => string | null;
  clearSpinTimer: () => void;
  showToast: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

/** [역할] 룰렛 슬라이스 계산, 가중치 조정, 회전 애니메이션 및 결과 타이머를 제어합니다. */
export function useRouletteSpinAndItems(params: UseRouletteSpinParams) {
  const {
    roomId,
    isRoomHost,
    isGuest,
    isRoomClosed,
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
    channelRef,
    roulettePresetTitleRef,
    rouletteItemsRef,
    selectedRouletteWinnerRef,
    useRouletteWeightRef,
    excludeWinnerModeRef,
    excludedRouletteItemsRef,
    rouletteRotationRef,
    isSpinningRef,
    spinTimerRef,
    guestSpinFallbackTimerRef,
    currentSpinChosenRef,
    handleSpinRouletteRef,
    getHostToken,
    clearSpinTimer,
    showToast,
  } = params;

  const totalRouletteWeight = useMemo(() => {
    const items = Array.isArray(rouletteItems) && rouletteItems.length > 0 ? rouletteItems : [];
    return items.reduce((acc, it) => acc + getEffectiveItemWeight(it, items), 0);
  }, [rouletteItems]);

  const rouletteSlices = useMemo(() => {
    const items = Array.isArray(rouletteItems) && rouletteItems.length > 0 ? rouletteItems : [];
    return calculateRouletteSlices(items, totalRouletteWeight);
  }, [rouletteItems, totalRouletteWeight]);

  const totalRouletteWeightRef = useRef<number>(totalRouletteWeight);
  const rouletteSlicesRef = useRef(rouletteSlices);

  useEffect(() => {
    totalRouletteWeightRef.current = totalRouletteWeight;
  }, [totalRouletteWeight]);

  useEffect(() => {
    rouletteSlicesRef.current = rouletteSlices;
  }, [rouletteSlices]);

  const broadcastRouletteItems = useCallback(
    (newItems: RouletteSliceItem[], presetTitle?: string) => {
      setRouletteItems(newItems);
      rouletteItemsRef.current = newItems;
      if (channelRef.current && isRoomHost) {
        channelRef.current.send(
          {
            type: 'SYNC_ROULETTE_ITEMS',
            items: newItems,
            presetTitle: presetTitle || roulettePresetTitleRef.current,
          },
          getHostToken()
        );
      }
    },
    [getHostToken, isRoomHost, setRouletteItems]
  );

  const handleToggleRouletteWeight = useCallback(() => {
    if (isGuest || isRoomClosed) return;
    const nextVal = !useRouletteWeightRef.current;
    setUseRouletteWeight(nextVal);
    useRouletteWeightRef.current = nextVal;
    if (channelRef.current && isRoomHost) {
      channelRef.current.send(
        {
          type: 'UPDATE_ROULETTE_CONFIG',
          useRouletteWeight: nextVal,
        },
        getHostToken()
      );
    }
    // 🎈 [가중치를 끄면 가중치값 초기화] OFF 전환 시 모든 항목 가중치 10으로 일괄 리셋
    if (!nextVal) {
      const reset = rouletteItemsRef.current.map((it) => ({ ...it, weight: 10 }));
      broadcastRouletteItems(reset);
    }
  }, [broadcastRouletteItems, getHostToken, isGuest, isRoomClosed, isRoomHost, setUseRouletteWeight]);

  const handleToggleExcludeWinnerMode = useCallback(() => {
    if (isGuest || isRoomClosed) return;
    const nextVal = !excludeWinnerModeRef.current;
    setExcludeWinnerMode(nextVal);
    excludeWinnerModeRef.current = nextVal;
    if (channelRef.current && isRoomHost) {
      channelRef.current.send(
        {
          type: 'UPDATE_ROULETTE_CONFIG',
          excludeWinnerMode: nextVal,
        },
        getHostToken()
      );
    }
  }, [excludeWinnerModeRef, getHostToken, isGuest, isRoomClosed, isRoomHost, setExcludeWinnerMode]);

  const handleUpdateRouletteItemCount = (count: number) => {
    setSelectedRouletteWinner(null);
    setIsResultModalOpen(false);
    const prev = rouletteItemsRef.current;
    const diff = count - prev.length;
    if (diff === 0) return;
    let next: RouletteSliceItem[];
    if (diff > 0) {
      const added = Array.from({ length: diff }, (_, i) => {
        const idx = prev.length + i + 1;
        return {
          id: `item_${Date.now()}_${idx}`,
          name: `항목${idx}`,
          avatar: '🎯',
          weight: 10,
        };
      });
      next = [...prev, ...added];
    } else {
      next = prev.slice(0, count);
    }
    broadcastRouletteItems(next);
  };

  const handleUpdateItemName = (id: string, name: string) => {
    const next = rouletteItemsRef.current.map((it) => (it.id === id ? { ...it, name } : it));
    broadcastRouletteItems(next);
  };

  const handleUpdateItemWeight = (id: string, delta: number) => {
    if (isGuest) return;
    const items = rouletteItemsRef.current;
    const target = items.find((it) => it.id === id);
    if (!target) return;
    const current = Math.max(0, target.weight ?? 10);

    if (delta < 0) {
      // 0 이하로는 숫자가 내려가지 않고 0으로 고정
      const nextW = Math.max(0, current + delta);
      // 0에 도달하거나 이미 0에서 감소를 누른 경우: 가중치는 0으로 고정하고 다른 항목들을 비례 증가
      if (current === 0 || nextW === 0) {
        const otherPositive = items.filter((it) => it.id !== id && (it.weight ?? 10) > 0);
        if (otherPositive.length > 0) {
          const minOtherW = Math.min(...otherPositive.map((it) => it.weight ?? 10));
          const updated = items.map((it) => {
            if (it.id === id) return { ...it, weight: 0 };
            const otherW = it.weight ?? 10;
            if (otherW <= 0) return it;
            // 다른 항목들의 현재 가중치 비율에 비례하여 증가
            const proportionalBonus = Math.max(1, Math.round(otherW / minOtherW));
            return { ...it, weight: Math.min(100, otherW + proportionalBonus) };
          });
          showToast('🎈 가중치가 0으로 고정되며 다른 항목들이 비례 증가했습니다! (풍선효과)', 'info');
          broadcastRouletteItems(updated);
          return;
        } else {
          const updated = items.map((it) => (it.id === id ? { ...it, weight: 0 } : { ...it, weight: 10 }));
          broadcastRouletteItems(updated);
          return;
        }
      } else {
        const updated = items.map((it) => (it.id === id ? { ...it, weight: nextW } : it));
        broadcastRouletteItems(updated);
        return;
      }
    } else {
      // 증가 (+)
      const nextW = Math.min(100, current + delta);
      const updated = items.map((it) => (it.id === id ? { ...it, weight: nextW } : it));
      broadcastRouletteItems(updated);
      return;
    }
  };

  const handleSpinRoulette = (
    skip = false,
    overrideChosen?: RouletteSliceItem,
    broadcast = false,
    overrideDuration?: number
  ) => {
    const itemsToUse = rouletteItemsRef.current;
    if (itemsToUse.length === 0) return;

    const totalWeightToUse = itemsToUse.reduce((acc, it) => acc + Math.max(0, it.weight ?? 10), 0);
    const slicesToUse = calculateRouletteSlices(itemsToUse, totalWeightToUse);
    const currentRotation = rouletteRotationRef.current;
    const excludeMode = excludeWinnerModeRef.current;
    const hostTokenToUse = getHostToken();

    if (isSpinningRef.current && skip) {
      clearSpinTimer();
      const chosen = currentSpinChosenRef.current || overrideChosen || itemsToUse[0];
      const { nextRotation, duration } = calculateTargetRotation(chosen, slicesToUse, currentRotation, true);
      setRouletteTransitionDuration(duration);
      setRouletteRotation(nextRotation);
      rouletteRotationRef.current = nextRotation;
      isSpinningRef.current = false;
      setIsSpinning(false);
      setSelectedRouletteWinner(chosen);
      selectedRouletteWinnerRef.current = chosen;
      setIsResultModalOpen(true);

      let nextItems: RouletteSliceItem[] | undefined;
      let nextExcluded: RouletteSliceItem[] | undefined;
      if (excludeMode && itemsToUse.length > 2) {
        nextExcluded = [...excludedRouletteItemsRef.current, chosen];
        nextItems = itemsToUse.filter((it) => it.id !== chosen.id);
        setExcludedRouletteItems(nextExcluded);
        excludedRouletteItemsRef.current = nextExcluded;
        setRouletteItems(nextItems);
        rouletteItemsRef.current = nextItems;
      }

      if (isRoomHost && channelRef.current) {
        channelRef.current.send(
          {
            type: 'ROULETTE_SPIN_COMPLETE',
            winner: chosen,
            items: nextItems,
            excludedItems: nextExcluded,
          },
          hostTokenToUse
        );
      }
      return;
    }

    // 🔑 [호스트 주도 중계 & 중앙 버튼 연속 회전 보장]
    // 회전 중 다시 누르면 이전 타이머를 취소하고 현재 각도 기준 새 랜덤 아이템 및 타겟 회전각으로 즉시 연속 회전
    clearSpinTimer();

    setSelectedRouletteWinner(null);
    selectedRouletteWinnerRef.current = null;
    setIsResultModalOpen(false);
    const chosen = overrideChosen || pickRandomRouletteItem(itemsToUse, totalWeightToUse);
    currentSpinChosenRef.current = chosen;

    const { nextRotation, duration } = calculateTargetRotation(chosen, slicesToUse, currentRotation, skip);
    const effectiveDuration = overrideDuration ?? duration;
    isSpinningRef.current = true;
    setIsSpinning(true);
    setRouletteTransitionDuration(effectiveDuration);
    setRouletteRotation(nextRotation);
    rouletteRotationRef.current = nextRotation;

    if (broadcast && isRoomHost && channelRef.current) {
      channelRef.current.send(
        {
          type: 'SPIN_ROULETTE',
          targetAngle: nextRotation,
          chosenItem: chosen,
          duration: effectiveDuration,
        },
        hostTokenToUse
      );
    }

    if (!isRoomHost && roomId) {
      // 게스트는 방장의 ROULETTE_SPIN_COMPLETE를 기다리되 네트워크 지연 대비 폴백 타이머 유지
      guestSpinFallbackTimerRef.current = setTimeout(() => {
        guestSpinFallbackTimerRef.current = null;
        if (!isSpinningRef.current) return;
        isSpinningRef.current = false;
        setIsSpinning(false);
        setSelectedRouletteWinner(chosen);
        selectedRouletteWinnerRef.current = chosen;
        setIsResultModalOpen(true);
      }, effectiveDuration + 1200);
      return;
    }

    spinTimerRef.current = setTimeout(() => {
      spinTimerRef.current = null;
      isSpinningRef.current = false;
      setIsSpinning(false);
      setSelectedRouletteWinner(chosen);
      selectedRouletteWinnerRef.current = chosen;
      setIsResultModalOpen(true);

      let nextItems: RouletteSliceItem[] | undefined;
      let nextExcluded: RouletteSliceItem[] | undefined;
      if (excludeMode && itemsToUse.length > 2) {
        nextExcluded = [...excludedRouletteItemsRef.current, chosen];
        nextItems = itemsToUse.filter((it) => it.id !== chosen.id);
        setExcludedRouletteItems(nextExcluded);
        excludedRouletteItemsRef.current = nextExcluded;
        setRouletteItems(nextItems);
        rouletteItemsRef.current = nextItems;
      }

      if (broadcast && isRoomHost && channelRef.current) {
        channelRef.current.send(
          {
            type: 'ROULETTE_SPIN_COMPLETE',
            winner: chosen,
            items: nextItems,
            excludedItems: nextExcluded,
          },
          getHostToken()
        );
      }
    }, effectiveDuration);
  };
  handleSpinRouletteRef.current = handleSpinRoulette;


  return {
    totalRouletteWeight,
    rouletteSlices,
    totalRouletteWeightRef,
    rouletteSlicesRef,
    broadcastRouletteItems,
    handleToggleRouletteWeight,
    handleToggleExcludeWinnerMode,
    handleUpdateRouletteItemCount,
    handleUpdateItemName,
    handleUpdateItemWeight,
    handleSpinRoulette,
  };
}
