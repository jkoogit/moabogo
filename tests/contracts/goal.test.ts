import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  goalRepository,
  configureGoalPort,
} from '../../src/services/repositories/goalRepository';
import { localGoalPort } from '../../src/adapters/local/localRepositoryAdapter';
import {
  GOAL_CELEBRATION_PRESET_ITEMS,
  GOAL_PENALTY_PRESET_ITEMS,
} from '../../src/shared/lib/goalPresets';

describe('포트 계약 적합성 테스트: GoalRepository & 정책 6.2', () => {
  beforeEach(() => {
    configureGoalPort(null);
  });

  it('어댑터 미등록 시 listGoals 와 getGoalById 는 예외 없이 빈 결과를 반환한다', () => {
    assert.deepEqual(goalRepository.listGoals({ mode: 'LOCAL_ONLY' }), []);
    assert.equal(goalRepository.getGoalById('goal-1', { mode: 'LOCAL_ONLY' }), null);
  });

  it('정책 6.2: API_ONLY 또는 오프라인 상태에서는 로컬 어댑터가 등록되어도 더미 목록 대신 []을 반환한다', () => {
    configureGoalPort(localGoalPort);
    assert.deepEqual(goalRepository.listGoals({ mode: 'API_ONLY' }), []);
    assert.equal(goalRepository.getGoalById('goal-1', { mode: 'API_ONLY' }), null);
    assert.deepEqual(
      goalRepository.listGoals({ mode: 'API_WITH_LOCAL_FALLBACK', isOffline: true }),
      []
    );
  });

  it('LOCAL_ONLY 또는 온라인 폴백 모드에서는 localGoalPort 를 통해 목표 목록과 단건을 조회한다', () => {
    configureGoalPort(localGoalPort);
    const list = goalRepository.listGoals({ mode: 'LOCAL_ONLY' });
    assert.ok(list.length >= 1);
    const found = goalRepository.getGoalById(list[0].id, { mode: 'LOCAL_ONLY' });
    assert.equal(found?.id, list[0].id);
  });

  it('순수 UI 축하/벌칙 추천 템플릿은 비어 있지 않은 문자열 목록을 제공한다', () => {
    assert.ok(GOAL_CELEBRATION_PRESET_ITEMS.length >= 1);
    assert.ok(GOAL_PENALTY_PRESET_ITEMS.length >= 1);
  });
});
