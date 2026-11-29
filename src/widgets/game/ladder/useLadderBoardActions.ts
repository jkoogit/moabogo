/**
 * [역할] 사다리 참가자 이름/아바타/자리찜/매장메뉴 편집 및 목표·가로줄 무작위 셔플 훅
 */

import React from 'react';
import { PRESET_CHARACTERS, Participant } from '../types';
import type { StoreMenuItem, StorePreset } from '../../../contracts';
import type {
  ArrivalPopupData,
  LadderGoal,
  LadderResultMap,
  LadderRevealedGoalCols,
  LadderRung,
} from './types';
import { generateLadderRungs, getStoreMenuEmoji } from './ladderEngine';
import type { LadderChannelHandle } from './ladderSyncChannel';

/** [역할] 사다리 보드 편집·셔플 액션 훅 파라미터 */
export interface UseLadderBoardActionsParams {
  members: Participant[];
  setMembers: React.Dispatch<React.SetStateAction<Participant[]>>;
  ladderGoals: LadderGoal[];
  setLadderGoals: React.Dispatch<React.SetStateAction<LadderGoal[]>>;
  setSelectedStore: (store: StorePreset | null) => void;
  setLadderSeed: React.Dispatch<React.SetStateAction<number>>;
  setCustomLadderRungs: React.Dispatch<React.SetStateAction<LadderRung[] | null>>;
  setLadderResult: React.Dispatch<React.SetStateAction<LadderResultMap | null>>;
  setRevealedGoals: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  setRevealedGoalCols: React.Dispatch<React.SetStateAction<LadderRevealedGoalCols>>;
  setArrivalPopup: React.Dispatch<React.SetStateAction<ArrivalPopupData | null>>;
  setEditingGoalCol: React.Dispatch<React.SetStateAction<number>>;
  setIsGoalModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setStoreModalMemberId: React.Dispatch<React.SetStateAction<string>>;
  setStoreModalMode: React.Dispatch<React.SetStateAction<'STORE_ONLY' | 'MEMBER_MENU'>>;
  setIsStoreModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsResultModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setAvatarPickerMemberId: React.Dispatch<React.SetStateAction<string | null>>;
  currentTabId: string;
  isRoomHost: boolean;
  isGuest: boolean;
  isRoomClosed: boolean;
  isLadderTracing: boolean;
  membersRef: React.MutableRefObject<Participant[]>;
  ladderGoalsRef: React.MutableRefObject<LadderGoal[]>;
  ladderSeedRef: React.MutableRefObject<number>;
  selectedStoreRef: React.MutableRefObject<StorePreset | null>;
  prevStoreIdRef: React.MutableRefObject<string | undefined>;
  ladderResultRef: React.MutableRefObject<LadderResultMap | null>;
  revealedGoalsRef: React.MutableRefObject<Record<string, boolean>>;
  revealedGoalColsRef: React.MutableRefObject<LadderRevealedGoalCols>;
  channelRef: React.MutableRefObject<LadderChannelHandle | null>;
  getHostToken: () => string | null;
  showToast: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

/** [역할] 사다리 보드의 셔플 및 참가자/매장/목표 편집 액션을 반환합니다. */
export function useLadderBoardActions(params: UseLadderBoardActionsParams) {
  const {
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
    membersRef,
    ladderGoalsRef,
    ladderSeedRef,
    selectedStoreRef,
    prevStoreIdRef,
    ladderResultRef,
    revealedGoalsRef,
    revealedGoalColsRef,
    channelRef,
    getHostToken,
    showToast,
  } = params;

  const handleReshuffleRungs = () => {
    if (isLadderTracing) return;
    const nextSeed = Math.floor(Math.random() * 900000) + 100000;
    const freshRungs = generateLadderRungs(members.length, nextSeed);
    setLadderSeed(nextSeed);
    ladderSeedRef.current = nextSeed;
    setCustomLadderRungs(freshRungs);
    setLadderResult(null);
    setRevealedGoals({});
    setRevealedGoalCols({});
    setArrivalPopup(null);
    if (channelRef.current) {
      channelRef.current.send(
        { type: 'SHUFFLE_RUNGS', seed: nextSeed, rungs: freshRungs },
        getHostToken()
      );
    }
    showToast('🎲 사다리가 무작위로 재배치되었습니다!', 'info');
  };

  const handleShuffleGoals = () => {
    if (isLadderTracing) return;
    const shuffled = [...ladderGoals].sort(() => Math.random() - 0.5);
    setLadderGoals(shuffled);
    setLadderResult(null);
    setRevealedGoals({});
    setRevealedGoalCols({});
    setArrivalPopup(null);
    if (channelRef.current) {
      channelRef.current.send({ type: 'SHUFFLE_GOALS', goals: shuffled }, getHostToken());
    }
    showToast('🎯 목표 위치가 무작위로 재배치되었습니다!', 'info');
  };

  const handleShuffleMembers = () => {
    // 🔑 [피드백 2: 링크 참가자 모드에서도 참가자 섞기 허용 & 완전 교란(Derangement) 셔플 적용]
    if (isLadderTracing) return;
    let shuffled = [...members];
    if (shuffled.length > 1) {
      let attempts = 0;
      while (attempts < 15) {
        for (let i = shuffled.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        // 어떤 원소도 기존 위치(id)에 고정되지 않았는지 검사
        const hasFixedPoint = shuffled.some((m, idx) => m.id === members[idx].id);
        if (!hasFixedPoint) break;
        attempts++;
      }
    }
    setMembers(shuffled);
    membersRef.current = shuffled;
    setLadderResult(null);
    setRevealedGoals({});
    setRevealedGoalCols({});
    setArrivalPopup(null);
    if (channelRef.current) {
      channelRef.current.send({ type: 'SHUFFLE_MEMBERS', members: shuffled }, getHostToken());
    }
    showToast('👥 참가자 순서가 무작위로 재배치되었습니다!', 'info');
  };

  const handleGoalColClick = (colIdx: number) => {
    if (isLadderTracing || isRoomClosed) return;
    if (isGuest) {
      showToast('방장만 사다리 목표를 직접 편집할 수 있습니다.', 'warning');
      return;
    }
    setEditingGoalCol(colIdx);
    setIsGoalModalOpen(true);
  };

  const handleSaveGoal = (colIdx: number, newGoal: LadderGoal) => {
    const updatedGoals = ladderGoalsRef.current.map((g, idx) => (idx === colIdx ? newGoal : g));
    setLadderGoals(updatedGoals);
    ladderGoalsRef.current = updatedGoals;
    if (channelRef.current && isRoomHost) {
      channelRef.current.send(
        {
          type: 'SHUFFLE_GOALS',
          goals: updatedGoals,
        },
        getHostToken()
      );
    }
    showToast(`${colIdx + 1}번 기둥 목표가 '${newGoal.text}'(으)로 변경되었습니다.`);
  };

  const handleSelectStore = (store: StorePreset | null) => {
    setSelectedStore(store);
    selectedStoreRef.current = store;
    prevStoreIdRef.current = store?.id;

    // 🔑 [매장 변경 시 참가자 메뉴 초기화 및 실시간 브로드캐스트]
    const clearedMembers = membersRef.current.map((m, idx) => {
      const preset = PRESET_CHARACTERS[idx % PRESET_CHARACTERS.length];
      return {
        ...m,
        selectedMenu: undefined,
        avatar: preset.avatar,
      };
    });
    setMembers(clearedMembers);
    membersRef.current = clearedMembers;
    setLadderResult(null);
    ladderResultRef.current = null;
    setRevealedGoals({});
    revealedGoalsRef.current = {};
    setRevealedGoalCols({});
    revealedGoalColsRef.current = {};
    setArrivalPopup(null);
    setIsResultModalOpen(false);

    if (channelRef.current && isRoomHost) {
      channelRef.current.send(
        {
          type: 'UPDATE_STORE',
          store,
          members: clearedMembers,
        },
        getHostToken()
      );
    }
    if (store) {
      showToast(`🏪 매장이 '${store.name}'(으)로 변경되어 참가자 메뉴가 초기화되었습니다.`, 'info');
    } else {
      showToast('🏪 매장 연동이 해제되어 참가자 메뉴가 초기화되었습니다.', 'info');
    }
  };

  const handleOpenStoreMenuPicker = (memberId: string) => {
    if (isRoomClosed) return;
    const target = members.find((m) => m.id === memberId);
    if (isGuest && target?.claimedBy !== currentTabId) {
      showToast('본인이 점유(찜)한 참가자의 메뉴만 선택할 수 있습니다.', 'warning');
      return;
    }
    setStoreModalMemberId(memberId);
    setStoreModalMode('MEMBER_MENU');
    setIsStoreModalOpen(true);
  };

  const handleSelectMenuForMember = (memberId: string, item: StoreMenuItem) => {
    if (isLadderTracing || isRoomClosed) {
      showToast('사다리가 진행 중이거나 마감된 게임에서는 메뉴를 변경할 수 없습니다.', 'warning');
      return;
    }
    const menuEmoji = getStoreMenuEmoji(item);
    setMembers((prev) =>
      prev.map((m) =>
        m.id === memberId
          ? {
            ...m,
            selectedMenu: item,
            avatar: menuEmoji, // 선택된 메뉴 아이콘을 참가자 이미지에 교체
          }
          : m
      )
    );
    if (channelRef.current) {
      channelRef.current.send({
        type: 'UPDATE_MEMBER_DETAILS',
        memberId,
        avatarEmoji: menuEmoji,
        selectedMenu: item,
      });
    }
    showToast(`'${item.name}' 메뉴가 선택되어 참가자 아이콘이 교체되었습니다.`);
  };

  // 🔑 [게스트 아이콘 변경] 참가자 아바타 이모티콘 변경 핸들러 및 실시간 동기화
  const handleSelectAvatarForMember = (memberId: string, emoji: string) => {
    if (isLadderTracing || isRoomClosed) {
      showToast('사다리가 진행 중이거나 마감된 게임에서는 아이콘을 변경할 수 없습니다.', 'warning');
      return;
    }
    const target = members.find((m) => m.id === memberId);
    if (isGuest && target?.claimedBy !== currentTabId) {
      showToast('본인이 점유(찜)한 참가자의 아이콘만 변경할 수 있습니다.', 'warning');
      return;
    }
    setMembers((prev) =>
      prev.map((m) =>
        m.id === memberId
          ? { ...m, avatar: emoji, selectedMenu: undefined }
          : m
      )
    );
    if (channelRef.current) {
      channelRef.current.send({
        type: 'UPDATE_MEMBER_DETAILS',
        memberId,
        avatarEmoji: emoji,
        selectedMenu: undefined,
      });
    }
    setAvatarPickerMemberId(null);
    showToast(`참가자 아이콘이 '${emoji}'(으)로 변경되었습니다.`);
  };

  // 참가자 이름 직접 수정 핸들러
  const handleUpdateMemberName = (id: string, newName: string) => {
    if (isLadderTracing || isRoomClosed) {
      showToast('사다리가 진행 중이거나 마감된 게임에서는 이름을 변경할 수 없습니다.', 'warning');
      return;
    }
    const target = members.find((m) => m.id === id);
    if (isGuest && target?.claimedBy !== currentTabId) {
      showToast('본인이 점유(찜)한 참가자의 이름만 변경할 수 있습니다.', 'warning');
      return;
    }
    setMembers((prev) =>
      prev.map((m) => (m.id === id ? { ...m, name: newName } : m))
    );
    if (channelRef.current) {
      channelRef.current.send({
        type: 'UPDATE_MEMBER_DETAILS',
        memberId: id,
        name: newName,
      });
    }
  };

  // 내 자리 찜하기 토글 (단일 선택 및 이전 선택 초기화 보장)
  const handleToggleClaimSeat = (memberId: string) => {
    if (isLadderTracing || isRoomClosed) {
      showToast('사다리가 진행 중이거나 마감된 게임에서는 자리를 변경할 수 없습니다.', 'warning');
      return;
    }
    const targetMember = members.find((m) => m.id === memberId);
    if (targetMember && targetMember.claimedBy && targetMember.claimedBy !== currentTabId) {
      showToast('이미 다른 참가자가 선택한 자리입니다.', 'warning');
      return;
    }

    setMembers((prev) => {
      const isAlreadyClaimedByMe = targetMember?.claimedBy === currentTabId;

      return prev.map((m) => {
        // 기존에 내가 점유한 다른 자리는 모두 해제 (단일 선택)
        if (m.claimedBy === currentTabId && m.id !== memberId) {
          return { ...m, claimedBy: undefined };
        }
        if (m.id === memberId) {
          return {
            ...m,
            claimedBy: isAlreadyClaimedByMe ? undefined : currentTabId,
          };
        }
        return m;
      });
    });

    if (channelRef.current) {
      channelRef.current.send({
        type: 'CLAIM_SEAT',
        memberId,
        tabId: currentTabId,
      });
    }
  };

  return {
    handleReshuffleRungs,
    handleShuffleGoals,
    handleShuffleMembers,
    handleGoalColClick,
    handleSaveGoal,
    handleSelectStore,
    handleOpenStoreMenuPicker,
    handleSelectMenuForMember,
    handleSelectAvatarForMember,
    handleUpdateMemberName,
    handleToggleClaimSeat,
  };
}
