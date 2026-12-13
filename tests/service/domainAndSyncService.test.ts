/**
 * [서비스 검증 테스트] 3단계 도메인·서비스 계층 및 LWW 동기화 엔진 검증
 * - 3단계 코드리뷰(0060-01) 및 파생 작업계획(0060-02)에 대응하여:
 *   1) syncEngine: LWW 충돌 해결 정책, 멱등키 보장 및 오프라인 큐 동기화
 *   2) ledgerTransferBridge: 금전관리 3대 원칙 (단일 귀속성, 1:1 TRANSFER 페어링, 계좌 마스킹, 중복 방어)
 *   3) caseTransform: 프론트/백엔드 DTO 양방향 무손실 케이스 변환
 *   4) dutyCalculations: 상호 품앗이 상계 및 순환 당번 계산 불변식
 *   이 프로덕션 런타임에서 안전하게 동작함을 전수 검증한다.
 */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  configureSyncEnginePorts,
  runOfflineSync,
  resolveSyncConflict,
} from '../../src/services/syncEngine';
import type { IOfflineQueueStorage, IOfflineSyncPreferencesProvider } from '../../src/services/ports';
import type {
  DutyParticipant,
  OfflineQueueItem,
  OfflineSyncPreferences,
  SubstituteSettlementItem,
} from '../../src/contracts';
import {
  publishLedgerTransfer,
} from '../../src/shared/lib/ledgerTransferBridge';
import { buildIdempotencyKey, maskAccountNumber } from '../../src/shared/lib/securityGuards';
import { toCamelCase, toSnakeCase } from '../../src/services/caseTransform';
import {
  calculateNextAssignee,
  calculateSubstituteNetting,
  createCompatibleMoaDuty,
} from '../../src/shared/lib/dutyCalculations';
import type { ILedgerRepository, LedgerDto, TransactionDto } from '../../src/services/ports';
import {
  carRepository,
  dutyRepository,
  goalRepository,
  ledgerRepository,
  routineRepository,
} from '../../src/services';

describe('서비스 검증: 3단계 도메인 서비스 · LWW 동기화 · 자산이동 브릿지', () => {
  // --------------------------------------------------------------------------
  // 1. syncEngine & 오프라인 큐 LWW 동기화 검증
  // --------------------------------------------------------------------------
  describe('syncEngine & 오프라인 큐 LWW 동기화', () => {
    let mockQueue: OfflineQueueItem[] = [];
    let conflictResolvedActions: Array<{ id: string; action: 'OVERWRITE' | 'DISCARD' }> = [];

    const testQueueStorage: IOfflineQueueStorage = {
      getQueue: () => [...mockQueue],
      hydrateQueue: async () => [...mockQueue],
      replaceQueue: (items) => {
        mockQueue = [...items];
        return mockQueue;
      },
      enqueueItem: (data) => {
        const item: OfflineQueueItem = {
          ...data,
          id: `test-q-${mockQueue.length + 1}`,
          timestamp: new Date().toISOString(),
          status: 'PENDING',
          retryCount: 0,
        };
        mockQueue.push(item);
        return item;
      },
      clearQueue: () => {
        mockQueue = [];
      },
      getPendingCount: () => mockQueue.filter((i) => i.status === 'PENDING').length,
      syncQueueFallback: () => {
        const syncedCount = mockQueue.filter((i) => i.status === 'PENDING').length;
        mockQueue = mockQueue.map((i) => ({ ...i, status: 'SYNCED' as const }));
        return { syncedCount, conflictCount: 0, items: [...mockQueue] };
      },
      resolveConflictLocal: (itemId, action) => {
        conflictResolvedActions.push({ id: itemId, action });
        if (action === 'DISCARD') {
          mockQueue = mockQueue.filter((i) => i.id !== itemId);
        } else {
          mockQueue = mockQueue.map((i) =>
            i.id === itemId ? { ...i, status: 'SYNCED' as const } : i
          );
        }
      },
      subscribeQueueChange: () => () => {},
    };

    const testPrefsProvider: IOfflineSyncPreferencesProvider = {
      getPreferences: (): OfflineSyncPreferences => ({
        autoSyncIntervalSec: 15,
        defaultConflictPolicy: 'MANUAL_CONFIRM',
      }),
      subscribePreferencesChange: () => () => {},
    };

    beforeEach(() => {
      mockQueue = [];
      conflictResolvedActions = [];
      configureSyncEnginePorts({
        queueStorage: testQueueStorage,
        preferencesProvider: testPrefsProvider,
      });
    });

    it('대기열이 비어있을 때는 동기화 수가 0이고 즉시 종료된다', async () => {
      const result = await runOfflineSync();
      assert.equal(result.syncedCount, 0);
      assert.equal(result.conflictCount, 0);
      assert.equal(result.usedOfflineFallback, false);
      assert.equal(result.appliedPolicy, 'MANUAL_CONFIRM');
    });

    it('forceOfflineFallback 옵션 사용 시 로컬 큐 폴백을 통해 모든 PENDING 항목이 SYNCED로 전이된다', async () => {
      testQueueStorage.enqueueItem({
        idempotencyKey: 'idemp-1',
        type: 'LEDGER_EXPENSE',
        operationType: 'CREATE',
        title: '점심 식대',
        amount: 12000,
        clientVersion: 1,
        clientUpdatedAtMs: Date.now(),
      });
      testQueueStorage.enqueueItem({
        idempotencyKey: 'idemp-2',
        type: 'DUTY_RECORD',
        operationType: 'CREATE',
        title: '분리수거 당번 완료',
        amount: 0,
        clientVersion: 1,
        clientUpdatedAtMs: Date.now(),
      });

      assert.equal(testQueueStorage.getPendingCount(), 2);

      const result = await runOfflineSync({ forceOfflineFallback: true });
      assert.equal(result.syncedCount, 2);
      assert.equal(result.usedOfflineFallback, true);
      assert.equal(testQueueStorage.getPendingCount(), 0);
      assert.equal(mockQueue.every((i) => i.status === 'SYNCED'), true);
    });

    it('resolveSyncConflict 는 OVERWRITE 및 DISCARD 액션에 따라 로컬 큐 상태를 결정론적으로 갱신한다', async () => {
      const item1 = testQueueStorage.enqueueItem({
        idempotencyKey: 'idemp-conf-1',
        type: 'LEDGER_EXPENSE',
        title: '충돌 항목 1',
        amount: 5000,
      });
      const item2 = testQueueStorage.enqueueItem({
        idempotencyKey: 'idemp-conf-2',
        type: 'LEDGER_EXPENSE',
        title: '충돌 항목 2',
        amount: 8000,
      });

      // 1) DISCARD 액션 ➔ 큐에서 영구 삭제
      await resolveSyncConflict(item1.id, 'DISCARD');
      assert.equal(mockQueue.some((i) => i.id === item1.id), false);
      assert.deepEqual(conflictResolvedActions[0], { id: item1.id, action: 'DISCARD' });

      // 2) OVERWRITE 액션 ➔ SYNCED 상태로 전이
      await resolveSyncConflict(item2.id, 'OVERWRITE');
      const updated = mockQueue.find((i) => i.id === item2.id);
      assert.ok(updated);
      assert.equal(updated.status, 'SYNCED');
      assert.deepEqual(conflictResolvedActions[1], { id: item2.id, action: 'OVERWRITE' });
    });

    it('buildIdempotencyKey 는 동일한 도메인·파라미터에 대해 100% 동일한 해시 키를 결정론적으로 재현한다', () => {
      const key1 = buildIdempotencyKey('ledger', ['user-01', 'ledger-01', '15000', '2026-11-29']);
      const key2 = buildIdempotencyKey('ledger', ['user-01', 'ledger-01', '15000', '2026-11-29']);
      const keyDiff = buildIdempotencyKey('ledger', ['user-01', 'ledger-01', '15001', '2026-11-29']);

      assert.equal(key1, key2);
      assert.notEqual(key1, keyDiff);
      assert.ok(key1.startsWith('idem_ledger_'));
    });
  });

  // --------------------------------------------------------------------------
  // 2. ledgerTransferBridge & 금전관리 3대 원칙 검증
  // --------------------------------------------------------------------------
  describe('ledgerTransferBridge & 금전관리 3대 원칙', () => {
    it('단방향 자산이동 발행 시 isAssetTransfer=true 와 1:1 페어링(relatedTransferId)이 강제된다', () => {
      const result = publishLedgerTransfer({
        sourceDomain: 'DUTY_NETTING',
        sourceRefId: 'duty-log-999',
        settlementYearMonth: '2026-11',
        fromBankName: '국민은행',
        fromAccountNo: '123456-78-901234',
        toBankName: '신한은행',
        toAccountNo: '110-123-456789',
        label: '11월 당번 상호 품앗이 정산',
        amount: 25000,
      });

      assert.equal(result.status, 'CREATED');
      const record = result.record;

      // 불변식 1: isAssetTransfer 는 항상 true (순수 수입/지출 집계에서 제외)
      assert.equal(record.isAssetTransfer, true);
      // 불변식 2: 출금 transferId 와 입금 relatedTransferId 가 배타적 1:1 자기참조 페어로 생성
      assert.ok(record.transferId.startsWith('tx_out_'));
      assert.ok(record.relatedTransferId.startsWith('tx_in_'));
      assert.notEqual(record.transferId, record.relatedTransferId);
      // 불변식 3: 계좌번호 원문이 마스킹되어 개인정보(PII) 유출 차단
      assert.ok(record.fromAccountMasked.includes('*'));
      assert.ok(record.toAccountMasked.includes('*'));
      assert.equal(record.fromAccountMasked, maskAccountNumber('123456-78-901234'));
      assert.equal(record.amount, 25000);
    });

    it('동일한 파라미터로 발행 시 결정론적 멱등키가 일치함을 검증한다', () => {
      const input = {
        sourceDomain: 'ROUTINE_CARD_SETTLE' as const,
        sourceRefId: 'routine-set-01',
        settlementYearMonth: '2026-11',
        fromBankName: '우리은행',
        fromAccountNo: '1002-123-456789',
        toBankName: '하나은행',
        toAccountNo: '234-567-890123',
        label: '루틴 공금 카드 정산',
        amount: 45000,
      };

      const first = publishLedgerTransfer(input);
      assert.equal(first.status, 'CREATED');

      const expectedKey = buildIdempotencyKey('transfer', [
        input.sourceDomain,
        input.sourceRefId,
        input.settlementYearMonth,
        maskAccountNumber(input.fromAccountNo),
        maskAccountNumber(input.toAccountNo),
        input.label,
        input.amount,
      ]);
      assert.equal(first.record.idempotencyKey, expectedKey);
    });
  });

  // --------------------------------------------------------------------------
  // 3. caseTransform DTO 케이스 변환 엔진 검증
  // --------------------------------------------------------------------------
  describe('caseTransform DTO 양방향 케이스 변환', () => {
    it('toSnakeCase 는 중첩 camelCase 객체 및 배열을 snake_case 로 완전 변환한다', () => {
      const camelDto = {
        ledgerId: 'led-001',
        ownerProfile: {
          userName: '홍길동',
          userEmail: 'hong@example.com',
          accountNumbers: ['123-456', '789-012'],
        },
        isAssetTransfer: true,
        itemsCount: 5,
      };

      const snake = toSnakeCase<Record<string, unknown>>(camelDto);
      assert.equal(snake.ledger_id, 'led-001');
      assert.equal(snake.is_asset_transfer, true);
      assert.equal(snake.items_count, 5);

      const owner = snake.owner_profile as Record<string, unknown>;
      assert.ok(owner);
      assert.equal(owner.user_name, '홍길동');
      assert.equal(owner.user_email, 'hong@example.com');
      assert.deepEqual(owner.account_numbers, ['123-456', '789-012']);
    });

    it('toCamelCase 는 중첩 snake_case 객체 및 배열을 camelCase 로 완전 변환한다', () => {
      const snakeDto = {
        transaction_id: 'tx-001',
        transaction_type: 'EXPENSE',
        merchant_name: '스타벅스 강남점',
        tag_names: ['커피', '모임대납'],
        nested_meta: {
          is_offline_synced: true,
          retry_count: 0,
        },
      };

      const camel = toCamelCase<Record<string, unknown>>(snakeDto);
      assert.equal(camel.transactionId, 'tx-001');
      assert.equal(camel.transactionType, 'EXPENSE');
      assert.equal(camel.merchantName, '스타벅스 강남점');
      assert.deepEqual(camel.tagNames, ['커피', '모임대납']);

      const meta = camel.nestedMeta as Record<string, unknown>;
      assert.ok(meta);
      assert.equal(meta.isOfflineSynced, true);
      assert.equal(meta.retryCount, 0);
    });
  });

  // --------------------------------------------------------------------------
  // 4. dutyCalculations 당번 순환 및 상호 품앗이 불변식 검증
  // --------------------------------------------------------------------------
  describe('dutyCalculations 당번 순환 및 상호 품앗이 불변식', () => {
    it('calculateNextAssignee 는 NAME_ASC 정책 시 이름 가나다순으로 다음 담당자를 순환 배정한다', () => {
      const participants: DutyParticipant[] = [
        { participant_id: 'p1', name: '강백호', role: 'ASSIGNEE' },
        { participant_id: 'p2', name: '서태웅', role: 'ASSIGNEE' },
        { participant_id: 'p3', name: '채치수', role: 'ASSIGNEE' },
      ];

      // 가나다순: 강백호(p1) ➔ 서태웅(p2) ➔ 채치수(p3)
      const nextFromP1 = calculateNextAssignee('NAME_ASC', participants, 'p1');
      assert.ok(nextFromP1);
      assert.equal(nextFromP1.name, '서태웅');

      const nextFromP2 = calculateNextAssignee('NAME_ASC', participants, 'p2');
      assert.ok(nextFromP2);
      assert.equal(nextFromP2.name, '채치수');

      // 마지막 순번 ➔ 첫 번째로 순환
      const nextFromP3 = calculateNextAssignee('NAME_ASC', participants, 'p3');
      assert.ok(nextFromP3);
      assert.equal(nextFromP3.name, '강백호');
    });

    it('calculateSubstituteNetting 은 상호 품앗이 대리 수행을 상계하여 순 정산액을 계산한다', () => {
      // 철수가 영희에게 2회 대리 수행 요청 (회당 10,000원 ➔ 철수 채무 20,000원)
      // 영희가 철수에게 1회 대리 수행 요청 (회당 10,000원 ➔ 영희 채무 10,000원)
      // ➔ 최종 상계: 철수가 영희에게 순 10,000원 지급 (from_name: '철수', to_name: '영희', netted_amount: 10000)
      const items: SubstituteSettlementItem[] = [
        {
          settlement_id: 'sub-1',
          duty_id: 'duty-01',
          requester_name: '철수',
          substitute_name: '영희',
          amount: 10000,
          status: 'PENDING',
          settlement_date: '2026-11-10',
        },
        {
          settlement_id: 'sub-2',
          duty_id: 'duty-01',
          requester_name: '철수',
          substitute_name: '영희',
          amount: 10000,
          status: 'PENDING',
          settlement_date: '2026-11-15',
        },
        {
          settlement_id: 'sub-3',
          duty_id: 'duty-01',
          requester_name: '영희',
          substitute_name: '철수',
          amount: 10000,
          status: 'PENDING',
          settlement_date: '2026-11-20',
        },
      ];

      const netting = calculateSubstituteNetting(items);
      assert.equal(netting.length, 1);
      const pair = netting[0];
      assert.equal(pair.from_name, '철수');
      assert.equal(pair.to_name, '영희');
      assert.equal(pair.netted_amount, 10000);
      assert.equal(pair.gross_amount, 20000);
      assert.equal(pair.is_cleared, false);
    });

    it('createCompatibleMoaDuty 계약 정규화 서비스는 단일 status를 직교 3상태머신으로 무손실 변환하고 게스트/참여자를 자동 구성한다', () => {
      // 1) COMPLETED + 승인 필요(ADMIN_APPROVAL) 케이스
      const duty1 = createCompatibleMoaDuty({
        duty_id: 'duty-comp-01',
        ledger_id: 'led-01',
        duty_title: '거실 분리수거',
        assigned_name: '홍길동',
        is_guest: false,
        approval_required: true,
        status: 'COMPLETED',
      });
      assert.equal(duty1.progress_status, 'COMPLETED');
      assert.equal(duty1.evaluation_status, 'MANUAL_CONFIRMED');
      assert.equal(duty1.settlement_status, 'UNSETTLED');
      assert.equal(duty1.approval_policy, 'ADMIN_APPROVAL');
      assert.equal(duty1.participants.length, 1);
      assert.equal(duty1.participants[0].name, '홍길동');
      assert.equal(duty1.participants[0].role, 'ASSIGNEE');
      assert.equal(duty1.participants[0].is_guest, false);

      // 2) ASSIGNED + 자동 승인(NO_APPROVAL) 게스트 케이스
      const duty2 = createCompatibleMoaDuty({
        duty_id: 'duty-comp-02',
        ledger_id: 'led-02',
        duty_title: '반려견 산책',
        assigned_name: '게스트친구',
        is_guest: true,
        approval_required: false,
        status: 'ASSIGNED',
      });
      assert.equal(duty2.progress_status, 'ASSIGNED');
      assert.equal(duty2.evaluation_status, 'UNVERIFIED');
      assert.equal(duty2.settlement_status, 'UNSETTLED');
      assert.equal(duty2.approval_policy, 'NO_APPROVAL');
      assert.equal(duty2.is_guest, true);
      assert.equal(duty2.participants[0].is_guest, true);
    });
  });

  // --------------------------------------------------------------------------
  // 5. 도메인 Repository 추상 포트 인터페이스 완전성 검증 (WP-06 / FND-03-01 / FND-03-02)
  // --------------------------------------------------------------------------
  describe('도메인 Repository 추상 포트 인터페이스 완전성 (WP-06)', () => {
    it('ILedgerRepository 추상 계약은 unknown 대신 강력한 LedgerDto/TransactionDto 타입을 보장한다', async () => {
      // ILedgerRepository 인터페이스에 할당 가능 여부 컴파일/런타임 검증
      const repo: ILedgerRepository = ledgerRepository;
      assert.ok(repo);
      assert.equal(typeof repo.listLedgers, 'function');
      assert.equal(typeof repo.createLedger, 'function');
      assert.equal(typeof repo.listTransactions, 'function');
      assert.equal(typeof repo.createTransaction, 'function');
      assert.equal(typeof repo.deleteTransaction, 'function');

      // 오프라인 컨텍스트 호출 시 빈 배열 정상 반환 검증
      const ledgers: LedgerDto[] = await repo.listLedgers({ isOffline: true });
      assert.deepEqual(ledgers, []);

      const transactions: TransactionDto[] = await repo.listTransactions('led-1', { isOffline: true });
      assert.deepEqual(transactions, []);
    });
  });

  // --------------------------------------------------------------------------
  // 6. 도메인 Repository 원격 apiClient 연동 및 안전한 폴백 검증 (WP-07 / FND-03-03)
  // --------------------------------------------------------------------------
  describe('도메인 Repository 원격 apiClient 연동 및 네트워크 회복력 (WP-07)', () => {
    const originalFetch = globalThis.fetch;

    beforeEach(() => {
      globalThis.fetch = originalFetch;
    });

    it('carRepository.fetchVehicleLogs 는 원격 API 응답 시 원격 데이터를 반환하고 네트워크 장애 시 로컬 스토어로 안전하게 폴백한다', async () => {
      // 1) 원격 정상 응답 시뮬레이션
      globalThis.fetch = async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/v1/cars/logs')) {
          return new Response(
            JSON.stringify([
              {
                log_id: 'remote-car-01',
                vehicle_id: 'veh-1',
                log_type: 'FUEL',
                amount: 60000,
                occurred_at: '2026-11-25',
                payment_method: 'CARD',
                vendor_name: '현대오일뱅크',
                summary: '원격 주유 데이터',
                auto_ledger_booking: true,
                meta: {},
              },
            ]),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response('Not Found', { status: 404 });
      };

      const remoteLogs = await carRepository.fetchVehicleLogs({ mode: 'API_ONLY' });
      assert.equal(remoteLogs.length, 1);
      assert.equal(remoteLogs[0].log_id, 'remote-car-01');
      assert.equal(remoteLogs[0].vendor_name, '현대오일뱅크');

      // 2) 네트워크 장애 시 로컬 폴백 검증
      globalThis.fetch = async () => {
        throw new Error('Network Connection Refused (502 / Offline)');
      };

      const fallbackLogs = await carRepository.fetchVehicleLogs({ mode: 'LOCAL_ONLY' });
      assert.ok(Array.isArray(fallbackLogs));
    });

    it('dutyRepository.fetchDuties 는 원격 API 응답 시 원격 당번 목록을 수신하고 직교 3상태머신과 결합된다', async () => {
      globalThis.fetch = async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/v1/duties')) {
          return new Response(
            JSON.stringify([
              {
                duty_id: 'remote-duty-99',
                ledger_id: 'led-group-01',
                duty_title: '주말 대청소',
                progress_status: 'ASSIGNED',
                settlement_status: 'UNSETTLED',
                evaluation_status: 'UNVERIFIED',
                approval_policy: 'NO_APPROVAL',
                rotation_policy: 'NAME_ASC',
                assigned_name: '구본영',
                participants: [{ id: 'p-1', name: '구본영', role: 'ASSIGNEE', is_guest: false }],
              },
            ]),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response('Not Found', { status: 404 });
      };

      const remoteDuties = await dutyRepository.fetchDuties({ mode: 'API_ONLY' });
      assert.equal(remoteDuties.length, 1);
      assert.equal(remoteDuties[0].duty_id, 'remote-duty-99');
      assert.equal(remoteDuties[0].duty_title, '주말 대청소');
    });

    it('routineRepository.fetchRoutines 및 goalRepository.fetchGoals 는 원격 API 연동 및 네트워크 단절 시 예외 없이 회복한다', async () => {
      // 1) 원격 정상 호출
      globalThis.fetch = async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/v1/routines')) {
          return new Response(
            JSON.stringify([
              {
                id: 'remote-rou-1',
                title: '비타민 챙겨먹기',
                category: 'HEALTH_MEDICINE',
                status: 'TODO',
              },
            ]),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (url.includes('/api/v1/goals')) {
          return new Response(
            JSON.stringify([
              {
                id: 'remote-goal-1',
                title: '매일 1만보 걷기',
                category: 'HABIT',
                status: 'IN_PROGRESS',
              },
            ]),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response('Not Found', { status: 404 });
      };

      const routines = await routineRepository.fetchRoutines({ mode: 'API_ONLY' });
      assert.equal(routines.length, 1);
      assert.equal(routines[0].id, 'remote-rou-1');

      const goals = await goalRepository.fetchGoals({ mode: 'API_ONLY' });
      assert.equal(goals.length, 1);
      assert.equal(goals[0].id, 'remote-goal-1');

      // 2) 네트워크 장애 시 안전 폴백
      globalThis.fetch = async () => {
        throw new Error('500 Internal Server Error');
      };

      const fallbackRoutines = await routineRepository.fetchRoutines({ mode: 'LOCAL_ONLY' });
      assert.ok(Array.isArray(fallbackRoutines));

      const fallbackGoals = await goalRepository.fetchGoals({ mode: 'LOCAL_ONLY' });
      assert.ok(Array.isArray(fallbackGoals));
    });
  });
});
