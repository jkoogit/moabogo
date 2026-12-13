/**
 * [역할] 사다리 실시간 멀티룸 주자 도착 · 다음 주자 · 완료 · 종료 메시지 보조 처리기
 */

import React from 'react';
import { Participant } from '../types';
import {
  ArrivalPopupData,
  LadderGoal,
  LadderResultMap,
  LadderRevealedGoalCols,
  LadderRung,
} from './types';
import { generateLadderRungs, computeLadderPaths } from './ladderEngine';
import type { LadderSyncMessage } from './ladderSyncChannel';

/** [역할] 주행/종료 메시지 처리 컨텍스트 */
export interface LadderPlayMessageContext {
  members: Participant[];
  isRoomHost: boolean;
  clearTracingTimers: () => void;
  ensureTracerVisible: (ptX: number, nextPtX?: number, immediate?: boolean, isPanning?: boolean, speedOverride?: number) => void;
  membersRef: React.MutableRefObject<Participant[]>;
  ladderGoalsRef: React.MutableRefObject<LadderGoal[]>;
  ladderSeedRef: React.MutableRefObject<number>;
  ladderSpeedRef: React.MutableRefObject<number>;
  ladderResultRef: React.MutableRefObject<LadderResultMap | null>;
  revealedGoalsRef: React.MutableRefObject<Record<string, boolean>>;
  revealedGoalColsRef: React.MutableRefObject<LadderRevealedGoalCols>;
  isRoomClosedRef: React.MutableRefObject<boolean>;
  showToastRef: React.MutableRefObject<(msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void>;
  handleProceedRef: React.MutableRefObject<
    (targetIdx?: number, broadcast?: boolean, overrideRungs?: LadderRung[], overrideGoals?: LadderGoal[], overrideMembers?: Participant[], overrideSpeed?: number) => void
  >;
  setMembers: React.Dispatch<React.SetStateAction<Participant[]>>;
  setLadderGoals: React.Dispatch<React.SetStateAction<LadderGoal[]>>;
  setLadderSpeed: React.Dispatch<React.SetStateAction<number>>;
  setLadderResult: React.Dispatch<React.SetStateAction<LadderResultMap | null>>;
  setIsLadderTracing: React.Dispatch<React.SetStateAction<boolean>>;
  setActiveTracingMemberIndex: React.Dispatch<React.SetStateAction<number | null>>;
  setCurrentTracerPosition: React.Dispatch<React.SetStateAction<{ x: number; y: number } | null>>;
  setCurrentTracedTrail: React.Dispatch<React.SetStateAction<{ x: number; y: number }[]>>;
  setArrivalPopup: React.Dispatch<React.SetStateAction<ArrivalPopupData | null>>;
  setRevealedGoals: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  setRevealedGoalCols: React.Dispatch<React.SetStateAction<LadderRevealedGoalCols>>;
  setIsResultModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsRoomClosed: React.Dispatch<React.SetStateAction<boolean>>;
  setIsGuestCloseNoticeOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setConnectedClients: React.Dispatch<React.SetStateAction<number>>;
  onNavigateGameTab?: (targetTab: 'SPLIT' | 'LADDER' | 'ROULETTE') => void;
}

/**
 * [역할] 주자 진행 및 게임 완료/방 종료 계열 메시지를 처리하고 처리 여부를 반환합니다.
 */
export function handleLadderPlayOrLifecycleMessage(
  msg: LadderSyncMessage,
  ctx: LadderPlayMessageContext
): boolean {
  const {
    members,
    isRoomHost,
    clearTracingTimers,
    ensureTracerVisible,
    membersRef,
    ladderGoalsRef,
    ladderSeedRef,
    ladderSpeedRef,
    ladderResultRef,
    revealedGoalsRef,
    revealedGoalColsRef,
    isRoomClosedRef,
    showToastRef,
    handleProceedRef,
    setMembers,
    setLadderGoals,
    setLadderSpeed,
    setLadderResult,
    setIsLadderTracing,
    setActiveTracingMemberIndex,
    setCurrentTracerPosition,
    setCurrentTracedTrail,
    setArrivalPopup,
    setRevealedGoals,
    setRevealedGoalCols,
    setIsResultModalOpen,
    setIsRoomClosed,
    setIsGuestCloseNoticeOpen,
    setConnectedClients,
    onNavigateGameTab,
  } = ctx;

  switch (msg.type) {
        case 'LADDER_RUNNER_ARRIVED': {
          // 🔑 [호스트 주도 중계] 전체 즉시 결과 등으로 이미 최종 결과가 확정된 경우 지연 도착한 주자 도착 패킷 무시
          if (ladderResultRef.current !== null) break;
          // 🔑 [호스트 주도 중계] 방장이 목표 도달 시 게스트도 로컬 타이머를 즉시 정리하고 골인 지점으로 스냅 및 팝업 오픈
          clearTracingTimers();
          const activeMembers = membersRef.current;
          const activeGoals = ladderGoalsRef.current;
          const activeRungs = generateLadderRungs(activeMembers.length, ladderSeedRef.current);
          const { waypointsMap } = computeLadderPaths(activeMembers, activeGoals, activeRungs);
          const memberPath = waypointsMap[msg.member.id];
          if (memberPath && memberPath.length > 0) {
            const finalPt = memberPath[memberPath.length - 1];
            setCurrentTracerPosition(finalPt);
            setCurrentTracedTrail(memberPath);
            ensureTracerVisible(finalPt.x, undefined, false, false, ladderSpeedRef.current);
          }
          if (msg.revealedGoals) {
            setRevealedGoals(msg.revealedGoals);
            revealedGoalsRef.current = msg.revealedGoals;
          }
          if (msg.revealedGoalCols) {
            setRevealedGoalCols(msg.revealedGoalCols);
            revealedGoalColsRef.current = msg.revealedGoalCols;
          }
          setArrivalPopup({
            member: msg.member,
            result: msg.result,
            memberIndex: msg.memberIndex,
            totalMembers: msg.totalMembers,
            nextMemberName: msg.nextMemberName,
          });
          break;
        }

        case 'LADDER_PROCEED_NEXT':
          if (msg.speed) {
            ladderSpeedRef.current = msg.speed;
            setLadderSpeed(msg.speed);
          }
          if (msg.goals) {
            ladderGoalsRef.current = msg.goals;
            setLadderGoals(msg.goals);
          }
          if (msg.members && msg.members.length > 0) {
            membersRef.current = msg.members;
            setMembers(msg.members);
          }
          setArrivalPopup(null);
          handleProceedRef.current(
            msg.nextMemberIndex,
            false,
            msg.rungs,
            msg.goals,
            msg.members,
            msg.speed
          );
          break;

        case 'LADDER_COMPLETE':
          clearTracingTimers();
          if (msg.results) {
            setLadderResult(msg.results);
            ladderResultRef.current = msg.results;
            setIsLadderTracing(false);
            setActiveTracingMemberIndex(null);
            setCurrentTracerPosition(null);
            setCurrentTracedTrail([]);
            setArrivalPopup(null);

            // 🔑 [항목 2-f: 팝업을 닫은 뒤에도 목표 칸 하단에 참가자명/아바타 표시 영구 유지]
            if (msg.revealedGoals) {
              setRevealedGoals(msg.revealedGoals);
              revealedGoalsRef.current = msg.revealedGoals;
            } else {
              const currentMembers = membersRef.current.length > 0 ? membersRef.current : members;
              const revGoals: Record<string, boolean> = {};
              currentMembers.forEach((m) => {
                revGoals[m.id] = true;
              });
              setRevealedGoals(revGoals);
              revealedGoalsRef.current = revGoals;
            }

            if (msg.revealedGoalCols) {
              setRevealedGoalCols(msg.revealedGoalCols);
              revealedGoalColsRef.current = msg.revealedGoalCols;
            } else {
              const currentMembers = membersRef.current.length > 0 ? membersRef.current : members;
              const revCols: LadderRevealedGoalCols = {};
              currentMembers.forEach((m) => {
                const res = msg.results[m.id];
                if (res) {
                  revCols[res.goalIndex] = {
                    memberName: m.name,
                    avatar: m.avatar,
                    isWinner: res.isWinner,
                  };
                }
              });
              setRevealedGoalCols(revCols);
              revealedGoalColsRef.current = revCols;
            }

            setIsResultModalOpen(true);
          }
          break;

        case 'RESET_GAME':
          clearTracingTimers();
          setIsLadderTracing(false);
          setActiveTracingMemberIndex(null);
          setCurrentTracerPosition(null);
          setCurrentTracedTrail([]);
          setLadderResult(null);
          ladderResultRef.current = null;
          setRevealedGoals({});
          setRevealedGoalCols({});
          setArrivalPopup(null);
          setIsResultModalOpen(false);
          break;

        case 'LEAVE_ROOM':
          if (msg.tabId) {
            setMembers((prev) =>
              prev.map((m) => (m.claimedBy === msg.tabId ? { ...m, claimedBy: undefined } : m))
            );
          }
          showToastRef.current('참여자가 게임에서 퇴장했습니다.', 'info');
          break;

        case 'CLOSE_ROOM':
        case 'ROOM_CLOSED':
          clearTracingTimers();
          setIsLadderTracing(false);
          setActiveTracingMemberIndex(null);
          setCurrentTracerPosition(null);
          setCurrentTracedTrail([]);
          setArrivalPopup(null);
          isRoomClosedRef.current = true;
          setIsRoomClosed(true);
          if (msg.finalResult) {
            const finalRes = msg.finalResult;
            setLadderResult(finalRes);
            ladderResultRef.current = finalRes;
            const currentMembers = membersRef.current;
            const revGoals: Record<string, boolean> = {};
            const revCols: LadderRevealedGoalCols = {};
            currentMembers.forEach((m) => {
              revGoals[m.id] = true;
              const res = finalRes[m.id];
              if (res) {
                revCols[res.goalIndex] = {
                  memberName: m.name,
                  avatar: m.avatar,
                  isWinner: res.isWinner,
                };
              }
            });
            setRevealedGoals(revGoals);
            setRevealedGoalCols(revCols);
          }
          if (!isRoomHost) {
            // 🔑 [항목 2-g: 게임 종료 시 링크 참가자 화면 인터랙션 팝업 오픈 -> 개인 플레이 모드 전환 안내]
            setIsGuestCloseNoticeOpen(true);
          }
          showToastRef.current('🔒 방장이 게임을 종료하였습니다. 개인 플레이 모드로 전환할 수 있습니다.', 'warning');
          break;

        case 'PRESENCE_CHANGE':
          setConnectedClients(msg.connectedClients);
          if (msg.members) {
            membersRef.current = msg.members;
            setMembers(msg.members);
          } else if (msg.seatReleasedTabId) {
            setMembers((prev) =>
              prev.map((m) =>
                m.claimedBy === msg.seatReleasedTabId ? { ...m, claimedBy: undefined } : m
              )
            );
          }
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
    default:
      return false;
  }
  return true;
}
