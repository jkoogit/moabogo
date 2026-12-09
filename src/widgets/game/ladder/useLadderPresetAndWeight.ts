/**
 * [역할] 사다리 시스템 프리셋 적용, 가중치/당첨 수/속도 조절 제어 훅
 */

import React, { useState, useEffect } from 'react';
import { PRESET_CHARACTERS, Participant } from '../types';
import type { LadderGoalPreset, StorePreset } from '../../../contracts';
import type { LadderGoal, LadderRung } from './types';
import { generateLadderRungs, generateDefaultLadderGoals, computeLadderPaths } from './ladderEngine';
import { useRepositories } from '../../../app/RepositoryContext';
import { fetchPublicSystemCatalog } from '../../../services/repositories/governanceRepository';
import type { LadderChannelHandle } from './ladderSyncChannel';

/** [역할] 사다리 프리셋·가중치 제어 훅 파라미터 */
export interface UseLadderPresetAndWeightParams {
  members: Participant[];
  setMembers: React.Dispatch<React.SetStateAction<Participant[]>>;
  winnerCount: number;
  setWinnerCount: React.Dispatch<React.SetStateAction<number>>;
  setLadderGoals: React.Dispatch<React.SetStateAction<LadderGoal[]>>;
  setSelectedStore: (store: StorePreset | null) => void;
  setLadderSeed: React.Dispatch<React.SetStateAction<number>>;
  setCustomLadderRungs: React.Dispatch<React.SetStateAction<LadderRung[] | null>>;
  setLadderSpeed: React.Dispatch<React.SetStateAction<number>>;
  setUseLadderWeight: React.Dispatch<React.SetStateAction<boolean>>;
  isGuest: boolean;
  isRoomHost: boolean;
  isRoomClosed: boolean;
  isLadderTracing: boolean;
  membersRef: React.MutableRefObject<Participant[]>;
  ladderGoalsRef: React.MutableRefObject<LadderGoal[]>;
  ladderSeedRef: React.MutableRefObject<number>;
  winnerCountRef: React.MutableRefObject<number>;
  useLadderWeightRef: React.MutableRefObject<boolean>;
  ladderSpeedRef: React.MutableRefObject<number>;
  selectedStoreRef: React.MutableRefObject<StorePreset | null>;
  prevWinnerCountRef: React.MutableRefObject<number>;
  channelRef: React.MutableRefObject<LadderChannelHandle | null>;
  getHostToken: () => string | null;
  showToast: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

/** [역할] 사다리 추천 프리셋 선택, 속도·가중치·당첨 인원 수 조절 기능을 제공합니다. */
export function useLadderPresetAndWeight(params: UseLadderPresetAndWeightParams) {
  const {
    members,
    setMembers,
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
    membersRef,
    ladderGoalsRef,
    ladderSeedRef,
    winnerCountRef,
    useLadderWeightRef,
    ladderSpeedRef,
    selectedStoreRef,
    prevWinnerCountRef,
    channelRef,
    getHostToken,
    showToast,
  } = params;

  const { dataSourceMode, repositories: { gamePreset, governance } } = useRepositories();
  const [systemLadderPresets, setSystemLadderPresets] = useState<LadderGoalPreset[]>(() =>
    dataSourceMode === 'LOCAL_ONLY' ? governance.listSystemLadderPresets() : []
  );
  const [selectedLadderPresetTitle, setSelectedLadderPresetTitle] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    fetchPublicSystemCatalog({ mode: dataSourceMode })
      .then((catalog) => {
        if (!cancelled) {
          setSystemLadderPresets(catalog.ladderPresets);
        }
      })
      .catch(() => {
        if (!cancelled && dataSourceMode === 'LOCAL_ONLY') {
          setSystemLadderPresets(governance.listSystemLadderPresets());
        }
      });
    const handleStorageChange = () => {
      if (dataSourceMode === 'LOCAL_ONLY') {
        setSystemLadderPresets(governance.listSystemLadderPresets());
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => {
      cancelled = true;
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [dataSourceMode, governance]);

  const handleSelectSystemLadderPreset = (preset: LadderGoalPreset) => {
    if (isGuest || isRoomClosed) return;

    setSelectedLadderPresetTitle(preset.title);

    // 1. 참가자 인원수 조정
    const targetCount = Math.max(2, Math.min(10, preset.playerCount));
    let nextMembers = [...members];
    if (nextMembers.length < targetCount) {
      for (let i = nextMembers.length; i < targetCount; i++) {
        const char = PRESET_CHARACTERS[i % PRESET_CHARACTERS.length];
        nextMembers.push({
          id: `m_${Date.now()}_${i}`,
          name: `참가자 ${i + 1}`,
          avatar: char.avatar,
          color: char.color,
          bgLight: char.bgLight,
          weight: 10,
        });
      }
    } else if (nextMembers.length > targetCount) {
      nextMembers = nextMembers.slice(0, targetCount);
    }
    setMembers(nextMembers);
    membersRef.current = nextMembers;

    // 2. 당첨자수 및 목표 설정
    setWinnerCount(preset.winnerCount);
    winnerCountRef.current = preset.winnerCount;
    prevWinnerCountRef.current = preset.winnerCount;

    const mappedGoals: LadderGoal[] = preset.roles.slice(0, targetCount).map((r) => ({
      text: r.label,
      icon: r.badgeText || (r.type === 'PAY' ? '💳' : r.type === 'PICKUP' ? '🏃' : r.type === 'CLEAN' ? '🧹' : '🎉'),
    }));
    // 인원수에 맞게 부족하면 기본 채움
    while (mappedGoals.length < targetCount) {
      mappedGoals.push({ text: '통과 (면제)', icon: '🎉' });
    }
    setLadderGoals(mappedGoals);
    ladderGoalsRef.current = mappedGoals;

    // 3. 연계 매장 자동 매핑
    if (preset.storeId) {
      const storePool = gamePreset.getSystemStorePool();
      const matchedStore = storePool.find((s) => s.id === preset.storeId);
      if (matchedStore) {
        setSelectedStore(matchedStore);
        selectedStoreRef.current = matchedStore;
      }
    }

    // 4. 사다리 가로선 재생성
    const nextSeed = Math.floor(Math.random() * 900000) + 100000;
    const freshRungs = generateLadderRungs(targetCount, nextSeed);
    setLadderSeed(nextSeed);
    ladderSeedRef.current = nextSeed;
    setCustomLadderRungs(freshRungs);

    if (channelRef.current && isRoomHost) {
      channelRef.current.send(
        {
          type: 'SYNC_MEMBERS',
          members: nextMembers,
        },
        getHostToken()
      );
      channelRef.current.send(
        {
          type: 'UPDATE_WINNER_COUNT',
          winnerCount: preset.winnerCount,
          goals: mappedGoals,
        },
        getHostToken()
      );
      channelRef.current.send(
        {
          type: 'SHUFFLE_RUNGS',
          seed: nextSeed,
          rungs: freshRungs,
        },
        getHostToken()
      );
    }

    showToast(`'${preset.title}' 추천 프리셋이 적용되었습니다. (${targetCount}인 / ${preset.winnerCount}당첨)`, 'success');
  };

  const handleChangeLadderSpeed = (nextSpeed: number) => {
    if (isGuest || isRoomClosed) return;
    ladderSpeedRef.current = nextSpeed;
    setLadderSpeed(nextSpeed);
    if (channelRef.current) {
      channelRef.current.send({ type: 'UPDATE_SPEED', speed: nextSpeed }, getHostToken());
    }
  };

  const handleUpdateMemberWeight = (memberId: string, delta: number) => {
    if (isGuest) return;
    const members = membersRef.current;
    const target = members.find((m) => m.id === memberId);
    if (!target) return;
    const current = Math.max(0, target.weight ?? 10);

    if (delta < 0) {
      // 0 이하로는 숫자가 내려가지 않고 0으로 고정
      const nextW = Math.max(0, Math.round((current + delta) * 10) / 10);
      if (current === 0 || nextW === 0) {
        const otherPositive = members.filter((m) => m.id !== memberId && (m.weight ?? 10) > 0);
        if (otherPositive.length > 0) {
          const minOtherW = Math.min(...otherPositive.map((m) => m.weight ?? 10));
          const updated = members.map((m) => {
            if (m.id === memberId) return { ...m, weight: 0 };
            const otherW = m.weight ?? 10;
            if (otherW <= 0) return m;
            // 다른 참가자들의 가중치 비율에 비례하여 증가
            const proportionalBonus = Math.max(1, Math.round((otherW / minOtherW) * 10) / 10);
            return { ...m, weight: Math.min(100, Math.round((otherW + proportionalBonus) * 10) / 10) };
          });
          showToast('🎈 가중치가 0으로 고정되며 다른 참가자들의 가중치가 비례 증가했습니다! (풍선효과)', 'info');
          setMembers(updated);
          membersRef.current = updated;
          if (channelRef.current && isRoomHost) {
            channelRef.current.send({ type: 'SYNC_MEMBERS', members: updated }, getHostToken());
          }
          return;
        } else {
          const updated = members.map((m) => (m.id === memberId ? { ...m, weight: 0 } : { ...m, weight: 10 }));
          setMembers(updated);
          membersRef.current = updated;
          if (channelRef.current && isRoomHost) {
            channelRef.current.send({ type: 'SYNC_MEMBERS', members: updated }, getHostToken());
          }
          return;
        }
      } else {
        const updated = members.map((m) => (m.id === memberId ? { ...m, weight: nextW } : m));
        setMembers(updated);
        membersRef.current = updated;
        if (channelRef.current && isRoomHost) {
          channelRef.current.send({ type: 'SYNC_MEMBERS', members: updated }, getHostToken());
        }
        return;
      }
    } else {
      const nextW = Math.min(100, Math.round((current + delta) * 10) / 10);
      const updated = members.map((m) => (m.id === memberId ? { ...m, weight: nextW } : m));
      setMembers(updated);
      membersRef.current = updated;
      if (channelRef.current && isRoomHost) {
        channelRef.current.send({ type: 'SYNC_MEMBERS', members: updated }, getHostToken());
      }
      return;
    }
  };

  // 🎈 [가중치 기반 사다리 목표 자동 배치] 가중치 ON 시 확률 및 풍선효과에 맞춰 당첨 목표 배치
  const applyWeightedGoals = (
    membersToUse: Participant[],
    goalsToUse: LadderGoal[],
    rungsToUse: LadderRung[]
  ): LadderGoal[] => {
    if (!useLadderWeightRef.current || membersToUse.length === 0 || goalsToUse.length === 0) {
      return goalsToUse;
    }

    const { results } = computeLadderPaths(membersToUse, goalsToUse, rungsToUse);
    const landingMap: Record<string, number> = {};
    Object.entries(results).forEach(([mId, res]) => {
      landingMap[mId] = res.goalIndex;
    });

    const winGoalIndices: number[] = [];
    const passGoalIndices: number[] = [];
    goalsToUse.forEach((g, idx) => {
      const isWin =
        g.icon === '🎁' ||
        g.text.includes('선택') ||
        g.text.includes('당첨') ||
        g.text.includes('1등') ||
        g.text.includes('쏠 사람') ||
        g.text.includes('결제') ||
        g.text.includes('커피') ||
        g.text.includes('점심');
      if (isWin) {
        winGoalIndices.push(idx);
      } else {
        passGoalIndices.push(idx);
      }
    });

    if (winGoalIndices.length === 0) return goalsToUse;

    // 참가자별 유효 가중치 계산 (0 가중치는 0으로 당첨 완전 제외)
    const anyPositive = membersToUse.some((m) => (m.weight ?? 10) > 0);
    const weights = membersToUse.map((m) => {
      const w = Math.max(0, m.weight ?? 10);
      if (!anyPositive) return 10;
      return w > 0 ? w : 0;
    });

    const chosenWinnerIds = new Set<string>();
    const availableMembers = [...membersToUse];
    const availableWeights = [...weights];

    const pickCount = Math.min(winGoalIndices.length, membersToUse.length);
    for (let k = 0; k < pickCount; k++) {
      const totalW = Math.max(0.001, availableWeights.reduce((a, b) => a + b, 0));
      let rand = Math.random() * totalW;
      let pickedIdx = 0;
      for (let i = 0; i < availableMembers.length; i++) {
        if (availableWeights[i] > 0 && rand <= availableWeights[i]) {
          pickedIdx = i;
          break;
        }
        if (availableWeights[i] > 0) rand -= availableWeights[i];
      }
      chosenWinnerIds.add(availableMembers[pickedIdx].id);
      availableMembers.splice(pickedIdx, 1);
      availableWeights.splice(pickedIdx, 1);
    }

    const newGoals = [...goalsToUse];
    const winGoals = winGoalIndices.map((i) => goalsToUse[i]);
    const passGoals = passGoalIndices.map((i) => goalsToUse[i]);
    let winIdx = 0;
    let passIdx = 0;

    membersToUse.forEach((m) => {
      const endCol = landingMap[m.id];
      if (endCol !== undefined && endCol < newGoals.length) {
        if (chosenWinnerIds.has(m.id)) {
          if (winIdx < winGoals.length) {
            newGoals[endCol] = winGoals[winIdx++];
          }
        } else {
          if (passIdx < passGoals.length) {
            newGoals[endCol] = passGoals[passIdx++];
          }
        }
      }
    });

    return newGoals;
  };

  const handleToggleLadderWeight = () => {
    if (isGuest || isRoomClosed) return;
    const nextVal = !useLadderWeightRef.current;
    setUseLadderWeight(nextVal);
    useLadderWeightRef.current = nextVal;
    if (channelRef.current && isRoomHost) {
      channelRef.current.send(
        {
          type: 'UPDATE_LADDER_WEIGHT',
          useLadderWeight: nextVal,
        },
        getHostToken()
      );
    }
    // 🎈 [가중치를 끄면 가중치값 초기화] OFF 전환 시 모든 참가자 가중치 10으로 일괄 리셋
    if (!nextVal) {
      const reset = membersRef.current.map((m) => ({ ...m, weight: 10 }));
      setMembers(reset);
      membersRef.current = reset;
      if (channelRef.current && isRoomHost) {
        channelRef.current.send({ type: 'SYNC_MEMBERS', members: reset }, getHostToken());
      }
    }
  };

  const handleWinnerCountChange = (val: number) => {
    if (isGuest || isRoomClosed) return;
    setWinnerCount(val);
    winnerCountRef.current = val;
    prevWinnerCountRef.current = val;
    const safeWinners = Math.max(1, Math.min(members.length - 1, val));
    const newGoals = generateDefaultLadderGoals(members.length, safeWinners);
    setLadderGoals(newGoals);
    ladderGoalsRef.current = newGoals;
    if (channelRef.current && isRoomHost) {
      channelRef.current.send(
        {
          type: 'UPDATE_WINNER_COUNT',
          winnerCount: val,
          goals: newGoals,
        },
        getHostToken()
      );
    }
  };

  return {
    systemLadderPresets,
    selectedLadderPresetTitle,
    handleSelectSystemLadderPreset,
    handleChangeLadderSpeed,
    handleUpdateMemberWeight,
    handleToggleLadderWeight,
    handleWinnerCountChange,
    applyWeightedGoals,
  };
}
