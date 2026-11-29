/**
 * [서비스 검증 테스트] 모아게임(사다리 · 룰렛 · 정산) 도메인 서비스 검증
 * - 게임 엔진이 실제 참가자, 목표, 가중치, 정산 금액을 받아
 *   1) 사다리 1:1 전단사(누락/중복 없는 결과 매핑)와 인접 열 가로줄 비충돌
 *   2) 룰렛 360도 각도 분배, 가중치 0 제외, 12시 상단 핀 조준각 계산
 *   3) 정산 균등/가중치 100원 절사 및 총액 보존(분담금 합 + 잔여금 = 총 결제액)
 *   을 보장하는지 검증한다.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateDefaultLadderGoals,
  generateLadderRungs,
  computeLadderPaths,
  buildPolylineCurve,
  samplePolylineAtDistance,
} from '../../src/widgets/game/ladder/ladderEngine';
import {
  calculateRouletteSlices,
  pickRandomRouletteItem,
  calculateTargetRotation,
} from '../../src/widgets/game/roulette/rouletteEngine';
import {
  calculateSettlementSummary,
  formatSettlementShareText,
} from '../../src/widgets/game/settlement/settlementEngine';
import type { Participant, RouletteSliceItem } from '../../src/widgets/game/types';

describe('서비스 검증: 사다리 · 룰렛 · 정산 게임 엔진', () => {
  const members: Participant[] = [
    { id: 'm1', name: '참가자A', avatar: '🦊', weight: 1 },
    { id: 'm2', name: '참가자B', avatar: '🐼', weight: 2 },
    { id: 'm3', name: '참가자C', avatar: '🦁', weight: 1 },
    { id: 'm4', name: '참가자D', avatar: '🐰', weight: 1 },
  ];

  it('사다리 게임 서비스는 가로줄 인접 충돌 없이 모든 참가자를 1:1 결과로 매핑한다', () => {
    const goals = generateDefaultLadderGoals(members.length, 2);
    assert.equal(goals.length, 4);
    assert.equal(goals.filter((g) => g.text.startsWith('선택')).length, 2);
    assert.equal(goals.filter((g) => g.text.startsWith('통과')).length, 2);

    const rungs = generateLadderRungs(members.length, 42);
    // 동일 행에서 인접한 열(col 과 col+1)에 가로줄이 동시에 존재하면 안 됨
    for (const rung of rungs) {
      const hasRightNeighbor = rungs.some(
        (other) => other.row === rung.row && other.col === rung.col + 1
      );
      assert.equal(hasRightNeighbor, false);
    }

    const { results, waypointsMap } = computeLadderPaths(members, goals, rungs);
    const assignedGoals = Object.values(results).map((g) => g.text);
    assert.equal(assignedGoals.length, members.length);
    // 전단사(Bijection): 모든 참가자는 서로 다른 도착 목표에 매핑되어야 함
    assert.equal(new Set(assignedGoals).size, members.length);

    const curve = buildPolylineCurve(waypointsMap['m1']);
    const startSample = samplePolylineAtDistance(curve, 0);
    const endSample = samplePolylineAtDistance(curve, curve.totalLength + 10);
    assert.equal(startSample.done, false);
    assert.equal(endSample.done, true);
  });

  it('룰렛 게임 서비스는 360도 전체를 가중치 비율로 분할하고 가중치 0 항목은 추첨에서 제외한다', () => {
    const items: RouletteSliceItem[] = [
      { id: 'r1', name: '아메리카노', avatar: '☕', weight: 2 },
      { id: 'r2', name: '카페라떼', avatar: '🥛', weight: 2 },
      { id: 'r3', name: '제외항목', avatar: '🚫', weight: 0 },
    ];

    const slices = calculateRouletteSlices(items);
    const totalAngle = slices.reduce((sum, s) => sum + s.angle, 0);
    assert.ok(Math.abs(totalAngle - 360) < 0.01);
    assert.equal(slices[2].angle, 0);

    for (let i = 0; i < 30; i += 1) {
      const picked = pickRandomRouletteItem(items);
      assert.notEqual(picked.id, 'r3');
    }

    const { nextRotation } = calculateTargetRotation(items[0], slices, 0, true);
    const sliceMid = (slices[0].startAngle + slices[0].endAngle) / 2;
    const pinAngleAfter = (((sliceMid + nextRotation) % 360) + 360) % 360;
    assert.ok(Math.abs(pinAngleAfter - 270) < 0.5);
  });

  it('정산 게임 서비스는 균등/가중치 모드 모두 총 결제액을 100원 절사로 분배하고 잔여금 합이 총액과 일치한다', () => {
    const equalSummary = calculateSettlementSummary('50000', members, false);
    assert.equal(equalSummary.total, 50000);
    assert.equal(equalSummary.perPerson, 12500);
    assert.equal(equalSummary.remainder, 0);

    const weightedSummary = calculateSettlementSummary('50000', members, true);
    const allocatedSum = Object.values(weightedSummary.memberShares).reduce(
      (sum, share) => sum + share.amount,
      0
    );
    assert.equal(allocatedSum + weightedSummary.remainder, weightedSummary.total);
    // 가중치 2인 참가자B는 가중치 1인 참가자A의 2배 분담
    assert.equal(
      weightedSummary.memberShares['m2'].amount,
      weightedSummary.memberShares['m1'].amount * 2
    );

    const shareText = formatSettlementShareText(weightedSummary, members, true);
    assert.ok(shareText.includes('모아보고 가중치 차등 정산'));
    assert.ok(shareText.includes('참가자B'));
  });
});
