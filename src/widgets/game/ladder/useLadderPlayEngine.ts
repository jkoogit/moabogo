/**
 * [역할] 사다리 주행 애니메이션(RAF 보간), 즉시 결과 산출, 도착 팝업 및 다음 주자 진행 제어 훅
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
import {
  generateLadderRungs,
  computeLadderPaths,
  buildPolylineCurve,
  samplePolylineAtDistance,
} from './ladderEngine';
import type { LadderChannelHandle } from './ladderSyncChannel';

/** [역할] 사다리 실행·애니메이션 훅 파라미터 */
export interface UseLadderPlayEngineParams {
  ladderRungs: LadderRung[];
  ladderResult: LadderResultMap | null;
  arrivalPopup: ArrivalPopupData | null;
  isRoomClosed: boolean;
  isRoomHost: boolean;
  membersRef: React.MutableRefObject<Participant[]>;
  ladderGoalsRef: React.MutableRefObject<LadderGoal[]>;
  ladderSeedRef: React.MutableRefObject<number>;
  useLadderWeightRef: React.MutableRefObject<boolean>;
  panRafIdRef: React.MutableRefObject<number | null>;
  ladderSliderRef: React.RefObject<HTMLDivElement | null>;
  cameraScrollRef: React.MutableRefObject<number>;
  cameraLookAheadRef: React.MutableRefObject<number>;
  ladderSpeedRef: React.MutableRefObject<number>;
  ladderResultRef: React.MutableRefObject<LadderResultMap | null>;
  revealedGoalsRef: React.MutableRefObject<Record<string, boolean>>;
  revealedGoalColsRef: React.MutableRefObject<LadderRevealedGoalCols>;
  arrivalPopupRef: React.MutableRefObject<ArrivalPopupData | null>;
  channelRef: React.MutableRefObject<LadderChannelHandle | null>;
  handlePlayLadderRef: React.MutableRefObject<
    (skipTrace?: boolean, broadcast?: boolean, overrideRungs?: LadderRung[], overrideGoals?: LadderGoal[], overrideMembers?: Participant[], overrideSpeed?: number, overrideResults?: LadderResultMap, overrideRevealedGoals?: Record<string, boolean>, overrideRevealedGoalCols?: LadderRevealedGoalCols) => void
  >;
  handleProceedRef: React.MutableRefObject<
    (targetIdx?: number, broadcast?: boolean, overrideRungs?: LadderRung[], overrideGoals?: LadderGoal[], overrideMembers?: Participant[], overrideSpeed?: number) => void
  >;
  getHostToken: () => string | null;
  applyWeightedGoals: (targetMembers: Participant[], baseGoals: LadderGoal[], rungs: LadderRung[]) => LadderGoal[];
  clearTracingTimers: () => void;
  ensureTracerVisible: (ptX: number, nextPtX?: number, immediate?: boolean, isPanning?: boolean, speedOverride?: number) => void;
  smoothPanToStartX: (startX: number) => void;
  updateCameraDuringTrace: (ptX: number, vx: number, dt: number, activeSpeed: number) => void;
  stepTimeoutRef: React.MutableRefObject<NodeJS.Timeout | null>;
  rafIdRef: React.MutableRefObject<number | null>;
  setIsLadderTracing: React.Dispatch<React.SetStateAction<boolean>>;
  setActiveTracingMemberIndex: React.Dispatch<React.SetStateAction<number | null>>;
  setCurrentTracerPosition: React.Dispatch<React.SetStateAction<{ x: number; y: number } | null>>;
  setCurrentTracedTrail: React.Dispatch<React.SetStateAction<{ x: number; y: number }[]>>;
  setRevealedGoals: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  setRevealedGoalCols: React.Dispatch<React.SetStateAction<LadderRevealedGoalCols>>;
  setLadderSeed: React.Dispatch<React.SetStateAction<number>>;
  setLadderGoals: React.Dispatch<React.SetStateAction<LadderGoal[]>>;
  setLadderResult: React.Dispatch<React.SetStateAction<LadderResultMap | null>>;
  setArrivalPopup: React.Dispatch<React.SetStateAction<ArrivalPopupData | null>>;
  setIsResultModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  showToast: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

/**
 * [역할] 사다리 경로 추적 주행, 즉시 스킵, 도착 모달 및 후속 주자 연쇄 실행을 담당합니다.
 */
export function useLadderPlayEngine(params: UseLadderPlayEngineParams) {
  const {
    ladderRungs,
    ladderResult,
    arrivalPopup,
    isRoomClosed,
    isRoomHost,
    membersRef,
    ladderGoalsRef,
    ladderSeedRef,
    useLadderWeightRef,
    panRafIdRef,
    ladderSliderRef,
    cameraScrollRef,
    cameraLookAheadRef,
    ladderSpeedRef,
    ladderResultRef,
    revealedGoalsRef,
    revealedGoalColsRef,
    arrivalPopupRef,
    channelRef,
    handlePlayLadderRef,
    handleProceedRef,
    getHostToken,
    applyWeightedGoals,
    clearTracingTimers,
    ensureTracerVisible,
    smoothPanToStartX,
    updateCameraDuringTrace,
    stepTimeoutRef,
    rafIdRef,
    setIsLadderTracing,
    setActiveTracingMemberIndex,
    setCurrentTracerPosition,
    setCurrentTracedTrail,
    setRevealedGoals,
    setRevealedGoalCols,
    setLadderSeed,
    setLadderGoals,
    setLadderResult,
    setArrivalPopup,
    setIsResultModalOpen,
    showToast,
  } = params;

  const handleSkipToResult = (
    overrideRungs?: LadderRung[],
    overrideGoals?: LadderGoal[],
    overrideMembers?: Participant[],
    overrideResults?: LadderResultMap,
    overrideRevealedGoals?: Record<string, boolean>,
    overrideRevealedGoalCols?: LadderRevealedGoalCols
  ) => {
    clearTracingTimers();
    setIsLadderTracing(false);
    setActiveTracingMemberIndex(null);
    setCurrentTracerPosition(null);
    setCurrentTracedTrail([]);
    setArrivalPopup(null);

    const membersToUse = overrideMembers || membersRef.current;
    const rungsToUse = overrideRungs || ladderRungs;
    const goalsToUse = overrideGoals || ladderGoalsRef.current;
    const results = overrideResults || computeLadderPaths(membersToUse, goalsToUse, rungsToUse).results;

    const revGoals: Record<string, boolean> = overrideRevealedGoals ? { ...overrideRevealedGoals } : {};
    const revCols: LadderRevealedGoalCols = overrideRevealedGoalCols ? { ...overrideRevealedGoalCols } : {};
    if (!overrideRevealedGoals || !overrideRevealedGoalCols) {
      membersToUse.forEach((m) => {
        if (!overrideRevealedGoals) revGoals[m.id] = true;
        const res = results[m.id];
        if (res && !overrideRevealedGoalCols) {
          revCols[res.goalIndex] = {
            memberName: m.name,
            avatar: m.avatar,
            isWinner: res.isWinner,
          };
        }
      });
    }

    setLadderResult(results);
    ladderResultRef.current = results;
    setRevealedGoals(revGoals);
    revealedGoalsRef.current = revGoals;
    setRevealedGoalCols(revCols);
    revealedGoalColsRef.current = revCols;
    setIsResultModalOpen(true);

    return { results, revGoals, revCols };
  };

  // 통합 requestAnimationFrame 연속 보간 주행 엔진 (주자 1 및 후속 주자 공통)
  const startRunnerTraceAnimation = (
    member: Participant,
    memberIdx: number,
    totalMembers: number,
    waypoints: { x: number; y: number }[],
    results: LadderResultMap,
    membersToUse: Participant[],
    broadcast: boolean,
    hostTokenToUse: string | null
  ) => {
    clearTracingTimers();
    const startPt = waypoints[0] || null;
    setActiveTracingMemberIndex(memberIdx);
    setCurrentTracerPosition(startPt);
    setCurrentTracedTrail(startPt ? [startPt] : []);

    if (startPt) {
      smoothPanToStartX(startPt.x);
    }

    const curve = buildPolylineCurve(waypoints);
    const BASE_PX_PER_SEC = 300; // 1.0x 기준 초당 300px

    stepTimeoutRef.current = setTimeout(() => {
      stepTimeoutRef.current = null;
      if (panRafIdRef.current !== null && typeof cancelAnimationFrame !== 'undefined') {
        cancelAnimationFrame(panRafIdRef.current);
        panRafIdRef.current = null;
      }
      if (ladderSliderRef.current) {
        cameraScrollRef.current = ladderSliderRef.current.scrollLeft;
      }
      cameraLookAheadRef.current = 0;

      let traveledDist = 0;
      let lastTimestamp: number | null = null;

      const stepFrame = (now: number) => {
        if (lastTimestamp === null) {
          lastTimestamp = now;
        }
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTimestamp) / 1000));
        lastTimestamp = now;

        const activeSpeed = ladderSpeedRef.current;
        traveledDist += BASE_PX_PER_SEC * activeSpeed * dt;

        const sample = samplePolylineAtDistance(curve, traveledDist);
        setCurrentTracerPosition(sample.pos);
        setCurrentTracedTrail(sample.trail);
        updateCameraDuringTrace(sample.pos.x, sample.vx, dt, activeSpeed);

        if (!sample.done) {
          rafIdRef.current = requestAnimationFrame(stepFrame);
          return;
        }

        rafIdRef.current = null;
        const finalPt = waypoints[waypoints.length - 1] || null;
        setCurrentTracerPosition(finalPt);
        setCurrentTracedTrail(waypoints);
        if (finalPt) {
          ensureTracerVisible(finalPt.x, undefined, false, false, activeSpeed);
        }

        const newRevealedGoals = { ...revealedGoalsRef.current, [member.id]: true };
        revealedGoalsRef.current = newRevealedGoals;
        setRevealedGoals(newRevealedGoals);

        let newRevealedGoalCols = { ...revealedGoalColsRef.current };
        const currentResult = results[member.id];
        if (currentResult) {
          newRevealedGoalCols = {
            ...newRevealedGoalCols,
            [currentResult.goalIndex]: {
              memberName: member.name,
              avatar: member.avatar,
              isWinner: currentResult.isWinner,
            },
          };
          revealedGoalColsRef.current = newRevealedGoalCols;
          setRevealedGoalCols(newRevealedGoalCols);
        }

        const nextIdx = memberIdx + 1;
        const isLast = nextIdx >= totalMembers;
        const nextMember = !isLast ? membersToUse[nextIdx] : undefined;

        setArrivalPopup({
          member,
          result: currentResult,
          memberIndex: memberIdx,
          totalMembers,
          nextMemberName: nextMember?.name,
        });

        // 🔑 [호스트 주도 이벤트 방송]: 주자 도착 팝업 및 주자 매핑 결과를 모든 참가자에게 즉시 방송
        if (broadcast && isRoomHost && channelRef.current) {
          channelRef.current.send(
            {
              type: 'LADDER_RUNNER_ARRIVED',
              memberIndex: memberIdx,
              member,
              result: currentResult,
              isLast,
              totalMembers,
              nextMemberName: nextMember?.name,
              revealedGoals: newRevealedGoals,
              revealedGoalCols: newRevealedGoalCols,
            },
            hostTokenToUse
          );
        }
      };

      rafIdRef.current = requestAnimationFrame(stepFrame);
    }, 250);
  };

  const handlePlayLadder = (
    skipTrace = false,
    broadcast = true,
    overrideRungs?: LadderRung[],
    overrideGoals?: LadderGoal[],
    overrideMembers?: Participant[],
    overrideSpeed?: number,
    overrideResults?: LadderResultMap,
    overrideRevealedGoals?: Record<string, boolean>,
    overrideRevealedGoalCols?: LadderRevealedGoalCols
  ) => {
    const membersToUse = overrideMembers || membersRef.current;
    const speedToUse = overrideSpeed ?? ladderSpeedRef.current;
    const hostTokenToUse = getHostToken();

    if (skipTrace) {
      // 🔑 [원자적 즉시결과 동기화] SHUFFLE_RUNGS 별도 송신 시 HTTP 레이스로 게스트 결과가 덮어써지는 문제 원천 차단
      let targetSeed = ladderSeedRef.current;
      if (broadcast) {
        targetSeed = ladderSeedRef.current + 1;
        ladderSeedRef.current = targetSeed;
        setLadderSeed(targetSeed);
      }
      const freshRungs = overrideRungs || generateLadderRungs(membersToUse.length, targetSeed);
      let goalsForSkip = overrideGoals || ladderGoalsRef.current;
      if (broadcast && useLadderWeightRef.current && !overrideGoals) {
        goalsForSkip = applyWeightedGoals(membersToUse, goalsForSkip, freshRungs);
        setLadderGoals(goalsForSkip);
        ladderGoalsRef.current = goalsForSkip;
      }

      const skipOutcome = handleSkipToResult(
        freshRungs,
        goalsForSkip,
        membersToUse,
        overrideResults,
        overrideRevealedGoals,
        overrideRevealedGoalCols
      );

      if (broadcast && channelRef.current) {
        channelRef.current.send(
          {
            type: 'PLAY_LADDER',
            skipTrace: true,
            speed: speedToUse,
            seed: targetSeed,
            rungs: freshRungs,
            goals: goalsForSkip,
            members: membersToUse,
            results: skipOutcome.results,
            revealedGoals: skipOutcome.revGoals,
            revealedGoalCols: skipOutcome.revCols,
          },
          hostTokenToUse
        );
      }
      return;
    }

    const rungsToUse = overrideRungs || ladderRungs;
    let goalsToUse = overrideGoals || ladderGoalsRef.current;
    if (broadcast && useLadderWeightRef.current && !overrideGoals) {
      goalsToUse = applyWeightedGoals(membersToUse, goalsToUse, rungsToUse);
      setLadderGoals(goalsToUse);
      ladderGoalsRef.current = goalsToUse;
    }

    if (broadcast && channelRef.current) {
      channelRef.current.send(
        {
          type: 'PLAY_LADDER',
          skipTrace,
          speed: speedToUse,
          seed: ladderSeedRef.current,
          rungs: rungsToUse,
          goals: goalsToUse,
          members: membersToUse,
        },
        hostTokenToUse
      );
    }

    clearTracingTimers();

    setArrivalPopup(null);
    const { results, waypointsMap } = computeLadderPaths(membersToUse, goalsToUse, rungsToUse);
    setIsLadderTracing(true);
    setLadderResult(null);
    ladderResultRef.current = null;
    setCurrentTracedTrail([]);
    setRevealedGoals({});
    revealedGoalsRef.current = {};
    setRevealedGoalCols({});
    revealedGoalColsRef.current = {};

    const firstMember = membersToUse[0];
    if (!firstMember) {
      setIsLadderTracing(false);
      return;
    }

    startRunnerTraceAnimation(
      firstMember,
      0,
      membersToUse.length,
      waypointsMap[firstMember.id] || [],
      results,
      membersToUse,
      broadcast,
      hostTokenToUse
    );
  };
  handlePlayLadderRef.current = handlePlayLadder;

  const handleProceedAfterArrival = (
    targetIdx?: number,
    broadcast = true,
    overrideRungs?: LadderRung[],
    overrideGoals?: LadderGoal[],
    overrideMembers?: Participant[],
    overrideSpeed?: number
  ) => {
    const membersToUse = overrideMembers || membersRef.current;
    const rungsToUse = overrideRungs || ladderRungs;
    const goalsToUse = overrideGoals || ladderGoalsRef.current;
    const speedToUse = overrideSpeed ?? ladderSpeedRef.current;

    const currentArrival = arrivalPopupRef.current || arrivalPopup;
    const nextIdx = targetIdx !== undefined ? targetIdx : (currentArrival ? currentArrival.memberIndex + 1 : 0);
    const isLast = nextIdx >= membersToUse.length;
    clearTracingTimers();
    setArrivalPopup(null);
    setCurrentTracerPosition(null);
    setCurrentTracedTrail([]);

    const { results, waypointsMap } = computeLadderPaths(membersToUse, goalsToUse, rungsToUse);
    const hostTokenToUse = getHostToken();

    if (isLast) {
      setIsLadderTracing(false);
      setActiveTracingMemberIndex(null);
      setCurrentTracerPosition(null);
      setLadderResult(results);
      ladderResultRef.current = results;
      setIsResultModalOpen(true);

      if (broadcast && isRoomHost && channelRef.current) {
        channelRef.current.send(
          {
            type: 'LADDER_COMPLETE',
            results,
            revealedGoals: revealedGoalsRef.current,
            revealedGoalCols: revealedGoalColsRef.current,
          },
          hostTokenToUse
        );
      }
    } else {
      if (broadcast && isRoomHost && channelRef.current) {
        channelRef.current.send(
          {
            type: 'LADDER_PROCEED_NEXT',
            nextMemberIndex: nextIdx,
            speed: speedToUse,
            rungs: rungsToUse,
            goals: goalsToUse,
            members: membersToUse,
          },
          hostTokenToUse
        );
      }

      setIsLadderTracing(true);
      const nextMember = membersToUse[nextIdx];
      startRunnerTraceAnimation(
        nextMember,
        nextIdx,
        membersToUse.length,
        waypointsMap[nextMember.id] || [],
        results,
        membersToUse,
        broadcast,
        hostTokenToUse
      );
    }
  };
  handleProceedRef.current = handleProceedAfterArrival;

  return {
    handleSkipToResult,
    handlePlayLadder,
    handleProceedAfterArrival,
  };
}
