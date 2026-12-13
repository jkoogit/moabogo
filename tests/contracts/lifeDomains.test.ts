import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { carRepository, configureCarPort } from '../../src/services/repositories/carRepository';
import {
  routineRepository,
  configureRoutinePort,
} from '../../src/services/repositories/routineRepository';
import { dutyRepository, configureDutyPort } from '../../src/services/repositories/dutyRepository';
import {
  localCarPort,
  localDutyPort,
  localRoutinePort,
} from '../../src/adapters/local/localRepositoryAdapter';
import {
  calculateMemberRanks,
  calculateNextAssignee,
  calculateSubstituteNetting,
  resolveSafeDutyLink,
} from '../../src/shared/lib/dutyCalculations';
import type { DutyExecutionLog, DutyParticipant, MoaDuty, SubstituteSettlementItem } from '../../src/contracts';

describe('포트 계약 적합성 테스트: Car · Routine · Duty Repository & 당번 계산 불변식', () => {
  beforeEach(() => {
    configureCarPort(null);
    configureRoutinePort(null);
    configureDutyPort(null);
  });

  it('정책 6.2: 어댑터 미등록 또는 API_ONLY/오프라인 상태에서는 3개 도메인 모두 더미 목록 대신 빈 결과를 반환한다', () => {
    configureCarPort(localCarPort);
    configureRoutinePort(localRoutinePort);
    configureDutyPort(localDutyPort);

    assert.deepEqual(carRepository.listVehicleLogs({ mode: 'API_ONLY' }), []);
    assert.deepEqual(carRepository.listMaintenanceRules({ isOffline: true }), []);
    assert.deepEqual(carRepository.listDuplicateCandidates({ mode: 'API_ONLY' }), []);
    assert.deepEqual(carRepository.listDaySchedulePool({ mode: 'API_ONLY' }), []);
    assert.equal(carRepository.getInsurancePreset({ mode: 'API_ONLY' }), null);

    assert.deepEqual(routineRepository.listRoutines({ mode: 'API_ONLY' }), []);
    assert.deepEqual(routineRepository.listRoutines({ isOffline: true }), []);

    assert.deepEqual(dutyRepository.listDuties({ mode: 'API_ONLY' }), []);
    assert.deepEqual(dutyRepository.listDutyLogs({ isOffline: true }), []);
    assert.deepEqual(dutyRepository.listSubstituteSettlements({ mode: 'API_ONLY' }), []);
    assert.deepEqual(dutyRepository.listInvitations({ mode: 'API_ONLY' }), []);
  });

  it('LOCAL_ONLY 모드에서는 local 어댑터를 통해 차량·루틴·당번 목록을 조회한다', () => {
    configureCarPort(localCarPort);
    configureRoutinePort(localRoutinePort);
    configureDutyPort(localDutyPort);

    assert.ok(carRepository.listVehicleLogs({ mode: 'LOCAL_ONLY' }).length >= 1);
    assert.ok(carRepository.listMaintenanceRules({ mode: 'LOCAL_ONLY' }).length >= 1);
    assert.ok(carRepository.getPaymentTargetDetails({ mode: 'LOCAL_ONLY' }).CREDIT_CARD.length >= 1);

    assert.ok(routineRepository.listRoutines({ mode: 'LOCAL_ONLY' }).length >= 1);

    assert.ok(dutyRepository.listDuties({ mode: 'LOCAL_ONLY' }).length >= 1);
    assert.ok(dutyRepository.listDutyCategories({ mode: 'LOCAL_ONLY' }).length >= 1);
    assert.ok(dutyRepository.listDutyLogs({ mode: 'LOCAL_ONLY' }).length >= 1);
  });

  it('dutyCalculations: 순환 담당자 결정 · 상호 품앗이 상계 · XSS 링크 차단이 불변식을 지킨다', () => {
    const participants: DutyParticipant[] = [
      {
        participant_id: 'p-1',
        name: '나길동',
        role: 'ASSIGNEE',
        is_guest: false,
        order_index: 0,
        invitation_status: 'ACCEPTED',
        birth_date: '1990-01-01',
      },
      {
        participant_id: 'p-2',
        name: '가길동',
        role: 'ASSIGNEE',
        is_guest: false,
        order_index: 1,
        invitation_status: 'ACCEPTED',
        birth_date: '1985-01-01',
      },
    ];

    assert.equal(calculateNextAssignee('NAME_ASC', [], 'p-1'), null);
    assert.equal(calculateNextAssignee('NAME_ASC', participants, 'p-2')?.participant_id, 'p-1');
    assert.equal(calculateNextAssignee('BIRTH_DATE', participants, 'p-2')?.participant_id, 'p-1');

    assert.equal(resolveSafeDutyLink('javascript:alert(1)'), undefined);
    assert.equal(resolveSafeDutyLink('https://toss.me/ok'), 'https://toss.me/ok');

    const settlements: SubstituteSettlementItem[] = [
      {
        settlement_id: 's1',
        duty_id: 'd1',
        duty_title: '청소',
        requester_name: 'A',
        substitute_name: 'B',
        benefit_type: 'ALLOWANCE_MONEY',
        amount: 10000,
        settlement_status: 'UNSETTLED',
        payment_link_url: 'javascript:alert(1)',
        date: '2026-11-29',
      },
      {
        settlement_id: 's2',
        duty_id: 'd1',
        duty_title: '청소',
        requester_name: 'B',
        substitute_name: 'A',
        benefit_type: 'ALLOWANCE_MONEY',
        amount: 4000,
        settlement_status: 'UNSETTLED',
        date: '2026-11-29',
      },
    ];

    const pairs = calculateSubstituteNetting(settlements);
    assert.equal(pairs.length, 1);
    assert.equal(pairs[0].from_name, 'A');
    assert.equal(pairs[0].to_name, 'B');
    assert.equal(pairs[0].netted_amount, 6000);
    assert.equal(pairs[0].payment_link_url, undefined);

    const duties = [{ participants } as MoaDuty];
    const logs = [
      {
        log_id: 'l1',
        duty_id: 'd1',
        duty_title: '청소',
        executed_by_name: '가길동',
        is_substitute: true,
        substitute_for_name: '나길동',
        submitted_at: '2026-11-29',
        evaluation_status: 'AUTO_APPROVED',
        approvals_count: 1,
        approvals_required: 1,
      },
    ] as DutyExecutionLog[];
    const ranks = calculateMemberRanks(duties, logs);
    assert.equal(ranks[0].name, '가길동');
    assert.equal(ranks[0].badge, 'GOLD');
  });
});
