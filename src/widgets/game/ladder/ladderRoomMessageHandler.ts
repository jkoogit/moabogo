/**
 * [역할] 사다리 실시간 멀티룸 상태/참가자/가로선/매장 동기화 메시지 디스패처
 */

import React from 'react';
import { PRESET_CHARACTERS, Participant } from '../types';
import type { StorePreset } from '../../../contracts';
import {
  ArrivalPopupData,
  LadderGoal,
  LadderResultMap,
  LadderRevealedGoalCols,
  LadderRung,
} from './types';
import { generateLadderRungs } from './ladderEngine';
import type { LadderChannelHandle, LadderSyncMessage } from './ladderSyncChannel';
import { handleLadderPlayOrLifecycleMessage, type LadderPlayMessageContext } from './ladderPlayMessageHelper';

/** [역할] 사다리 메시지 디스패처 전체 컨텍스트 */
export interface LadderMessageHandlerContext extends LadderPlayMessageContext {
  roomId: string;
  currentTabId: string;
  channel: LadderChannelHandle;
  winnerCount: number;
  useLadderWeight: boolean;
  customLadderRungs: LadderRung[] | null;
  ladderRungs: LadderRung[];
  ladderGoals: LadderGoal[];
  selectedStore: StorePreset | null;
  winnerCountRef: React.MutableRefObject<number>;
  useLadderWeightRef: React.MutableRefObject<boolean>;
  selectedStoreRef: React.MutableRefObject<StorePreset | null>;
  prevMembersCountRef: React.MutableRefObject<number>;
  prevWinnerCountRef: React.MutableRefObject<number>;
  prevStoreIdRef: React.MutableRefObject<string | undefined>;
  prevSettingsKeyRef: React.MutableRefObject<string>;
  handlePlayLadderRef: React.MutableRefObject<
    (skipTrace?: boolean, broadcast?: boolean, overrideRungs?: LadderRung[], overrideGoals?: LadderGoal[], overrideMembers?: Participant[], overrideSpeed?: number, overrideResults?: LadderResultMap, overrideRevealedGoals?: Record<string, boolean>, overrideRevealedGoalCols?: LadderRevealedGoalCols) => void
  >;
  setWinnerCount: React.Dispatch<React.SetStateAction<number>>;
  setUseLadderWeight: React.Dispatch<React.SetStateAction<boolean>>;
  setSelectedStore: (store: StorePreset | null) => void;
  setLadderSeed: React.Dispatch<React.SetStateAction<number>>;
  setCustomLadderRungs: React.Dispatch<React.SetStateAction<LadderRung[] | null>>;
}

/**
 * [역할] 수신된 LadderSyncMessage 를 분기 처리하여 상태와 Ref를 동기화합니다.
 */
export function dispatchLadderSyncMessage(
  msg: LadderSyncMessage,
  ctx: LadderMessageHandlerContext
): void {
  if (handleLadderPlayOrLifecycleMessage(msg, ctx)) {
    return;
  }

  const {
    roomId,
    currentTabId,
    isRoomHost,
    channel,
    clearTracingTimers,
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
    prevMembersCountRef,
    prevWinnerCountRef,
    prevStoreIdRef,
    prevSettingsKeyRef,
    showToastRef,
    handlePlayLadderRef,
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
    setIsRoomClosed,
    setIsGuestCloseNoticeOpen,
    customLadderRungs,
    ladderRungs,
    ladderGoals,
    winnerCount,
    useLadderWeight,
    selectedStore,
  } = ctx;

  switch (msg.type) {
        case 'SYNC_REQUEST':
          if (isRoomHost) {
            channel.send({
              type: 'SYNC_STATE',
              state: {
                roomId,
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
              },
            });
          }
          break;

        case 'SYNC_STATE':
          if (!isRoomHost && msg.state) {
            const nextMembers = msg.state.members || membersRef.current;
            const nextWinnerCount = msg.state.winnerCount ?? winnerCountRef.current;
            const nextWeightsKey = nextMembers.map((m) => `${m.id}:${m.weight ?? 10}`).join(',');
            prevMembersCountRef.current = nextMembers.length;
            prevWinnerCountRef.current = nextWinnerCount;
            prevSettingsKeyRef.current = `${nextMembers.length}:${nextWinnerCount}:${nextWeightsKey}`;
            prevStoreIdRef.current = msg.state.selectedStore?.id;

            membersRef.current = nextMembers;
            ladderGoalsRef.current = msg.state.ladderGoals;
            ladderSeedRef.current = msg.state.ladderSeed;
            winnerCountRef.current = nextWinnerCount;
            useLadderWeightRef.current = msg.state.useLadderWeight;
            ladderSpeedRef.current = msg.state.ladderSpeed;
            selectedStoreRef.current = msg.state.selectedStore;

            setMembers(nextMembers);
            setLadderGoals(msg.state.ladderGoals);
            setLadderSeed(msg.state.ladderSeed);
            if (msg.state.ladderRungs && Array.isArray(msg.state.ladderRungs) && msg.state.ladderRungs.length > 0) {
              setCustomLadderRungs(msg.state.ladderRungs);
            }
            setWinnerCount(nextWinnerCount);
            setUseLadderWeight(msg.state.useLadderWeight);
            setLadderSpeed(msg.state.ladderSpeed);
            setSelectedStore(msg.state.selectedStore);
            if (msg.state.ladderResult) {
              ladderResultRef.current = msg.state.ladderResult;
              setLadderResult(msg.state.ladderResult);
              const revGoals: Record<string, boolean> = {};
              const revCols: LadderRevealedGoalCols = {};
              nextMembers.forEach((m) => {
                revGoals[m.id] = true;
                const res = msg.state.ladderResult?.[m.id];
                if (res) {
                  revCols[res.goalIndex] = {
                    memberName: m.name,
                    avatar: m.avatar,
                    isWinner: res.isWinner,
                  };
                }
              });
              revealedGoalsRef.current = revGoals;
              setRevealedGoals(revGoals);
              revealedGoalColsRef.current = revCols;
              setRevealedGoalCols(revCols);
            }
          }
          break;

        case 'SYNC_MEMBERS':
          if (!isRoomHost) {
            prevMembersCountRef.current = msg.members.length;
            const nextWeightsKey = msg.members.map((m) => `${m.id}:${m.weight ?? 10}`).join(',');
            prevSettingsKeyRef.current = `${msg.members.length}:${winnerCountRef.current}:${nextWeightsKey}`;
            membersRef.current = msg.members;
            setMembers(msg.members);
            setLadderResult(null);
            setRevealedGoals({});
            setRevealedGoalCols({});
            setArrivalPopup(null);
          }
          break;

        case 'CLAIM_SEAT':
          setMembers((prev) =>
            prev.map((m) => {
              if (m.claimedBy === msg.tabId && m.id !== msg.memberId) {
                return { ...m, claimedBy: undefined };
              }
              if (m.id === msg.memberId) {
                const isAlready = m.claimedBy === msg.tabId;
                return { ...m, claimedBy: isAlready ? undefined : msg.tabId };
              }
              return m;
            })
          );
          break;

        case 'UPDATE_MEMBER_NAME':
          setMembers((prev) =>
            prev.map((m) => (m.id === msg.memberId ? { ...m, name: msg.name } : m))
          );
          break;

        case 'UPDATE_MEMBER_DETAILS':
          setMembers((prev) =>
            prev.map((m) => {
              if (m.id === msg.memberId) {
                return {
                  ...m,
                  name: msg.name !== undefined ? msg.name : m.name,
                  avatar: msg.avatarEmoji !== undefined ? msg.avatarEmoji : m.avatar,
                  selectedMenu: msg.selectedMenu !== undefined ? msg.selectedMenu : m.selectedMenu,
                };
              }
              return m;
            })
          );
          break;

        case 'SHUFFLE_MEMBERS':
          membersRef.current = msg.members;
          setMembers(msg.members);
          setLadderResult(null);
          setRevealedGoals({});
          setRevealedGoalCols({});
          setArrivalPopup(null);
          showToastRef.current('👥 참가자 순서가 동기화되었습니다.', 'info');
          break;

        case 'SHUFFLE_RUNGS':
          ladderSeedRef.current = msg.seed;
          setLadderSeed(msg.seed);
          if (msg.rungs && Array.isArray(msg.rungs) && msg.rungs.length > 0) {
            setCustomLadderRungs(msg.rungs);
          } else {
            setCustomLadderRungs(generateLadderRungs(membersRef.current.length, msg.seed));
          }
          setLadderResult(null);
          setRevealedGoals({});
          setRevealedGoalCols({});
          setArrivalPopup(null);
          showToastRef.current('🎲 사다리가 동기화되었습니다.', 'info');
          break;

        case 'SHUFFLE_GOALS':
          ladderGoalsRef.current = msg.goals;
          setLadderGoals(msg.goals);
          setLadderResult(null);
          setRevealedGoals({});
          setRevealedGoalCols({});
          setArrivalPopup(null);
          showToastRef.current('✨ 사다리 목표가 동기화되었습니다.', 'info');
          break;

        case 'UPDATE_WINNER_COUNT':
          if (typeof msg.winnerCount === 'number') {
            winnerCountRef.current = msg.winnerCount;
            prevWinnerCountRef.current = msg.winnerCount;
            const nextWeightsKey = membersRef.current.map((m) => `${m.id}:${m.weight ?? 10}`).join(',');
            prevSettingsKeyRef.current = `${membersRef.current.length}:${msg.winnerCount}:${nextWeightsKey}`;
            setWinnerCount(msg.winnerCount);
            if (msg.goals) {
              ladderGoalsRef.current = msg.goals;
              setLadderGoals(msg.goals);
            }
            setLadderResult(null);
            setRevealedGoals({});
            setRevealedGoalCols({});
            setArrivalPopup(null);
            showToastRef.current(`🎯 당첨 인원수가 ${msg.winnerCount}명으로 동기화되었습니다.`, 'info');
          }
          break;

        case 'UPDATE_STORE': {
          selectedStoreRef.current = msg.store;
          setSelectedStore(msg.store);
          prevStoreIdRef.current = msg.store?.id;

          // 🔑 [링크 참가자 화면도 메뉴 초기화]
          const clearedMembers = (msg.members || membersRef.current).map((m, idx) => {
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

          showToastRef.current(
            msg.store
              ? `🏪 매장 '${msg.store.name}'(으)로 변경되어 메뉴가 초기화되었습니다.`
              : '🏪 매장 연동이 해제되어 메뉴가 초기화되었습니다.',
            'info'
          );
          break;
        }

        case 'UPDATE_LADDER_WEIGHT':
          useLadderWeightRef.current = msg.useLadderWeight;
          setUseLadderWeight(msg.useLadderWeight);
          if (!msg.useLadderWeight) {
            const reset = membersRef.current.map((m) => ({ ...m, weight: 10 }));
            setMembers(reset);
            membersRef.current = reset;
          }
          showToastRef.current(
            msg.useLadderWeight ? '⚖️ 가중치 모드가 활성화되었습니다.' : '⚖️ 균등 모드가 활성화되었습니다.',
            'info'
          );
          break;

        case 'UPDATE_SPEED':
          if (typeof msg.speed === 'number') {
            ladderSpeedRef.current = msg.speed;
            setLadderSpeed(msg.speed);
          }
          break;

        case 'PLAY_LADDER':
          if (msg.speed) {
            ladderSpeedRef.current = msg.speed;
            setLadderSpeed(msg.speed);
          }
          if (msg.seed !== undefined) {
            ladderSeedRef.current = msg.seed;
            setLadderSeed(msg.seed);
          }
          if (msg.rungs && Array.isArray(msg.rungs) && msg.rungs.length > 0) {
            setCustomLadderRungs(msg.rungs);
          }
          if (msg.goals) {
            ladderGoalsRef.current = msg.goals;
            setLadderGoals(msg.goals);
          }
          if (msg.members && msg.members.length > 0) {
            prevMembersCountRef.current = msg.members.length;
            const nextWeightsKey = msg.members.map((m) => `${m.id}:${m.weight ?? 10}`).join(',');
            prevSettingsKeyRef.current = `${msg.members.length}:${winnerCountRef.current}:${nextWeightsKey}`;
            membersRef.current = msg.members;
            setMembers(msg.members);
          }
          handlePlayLadderRef.current(
            msg.skipTrace,
            false,
            msg.rungs,
            msg.goals,
            msg.members,
            msg.speed,
            msg.results,
            msg.revealedGoals,
            msg.revealedGoalCols
          );
          break;

  }
}
