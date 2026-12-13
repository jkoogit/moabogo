import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import express from 'express';
import type { Pool, PoolClient, QueryResult } from 'pg';
import {
  createVehicle,
  createVehicleLog,
  maskPlateNo,
} from '../../server/repositories/carRepository';
import {
  createStandaloneEventSettlement,
  linkEventToLedger,
  toggleParticipantSettlement,
} from '../../server/repositories/eventRepository';
import { logGoalExecution } from '../../server/repositories/goalRepository';
import {
  completeOcrTask,
  createOrGetOcrTask,
} from '../../server/repositories/ocrRepository';
import { logRoutineExecution } from '../../server/repositories/routineRepository';
import { signAuthToken } from '../../server/auth/tokenService';
import {
  createLoan,
  requestAllowance,
} from '../../server/repositories/allowanceLoanRepository';
import { processBankStatementBatch } from '../../server/repositories/bankImportRepository';
import { registerStage2V1Routes } from '../../server/routes/stage2V1Routes';
import { registerStage3V1Routes } from '../../server/routes/stage3V1Routes';

const TEST_AUTH_TOKEN = signAuthToken({ userId: '01950000-0000-7000-8000-000000000001' });

function createMockPool(
  handler: (
    sql: string,
    params?: readonly unknown[],
  ) => { rows: unknown[]; rowCount?: number },
): { pool: Pool; queries: Array<{ sql: string; params?: readonly unknown[] }> } {
  const queries: Array<{ sql: string; params?: readonly unknown[] }> = [];
  const client = {
    async query(sql: string, params?: readonly unknown[]) {
      queries.push({ sql, params });
      if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') {
        return { rows: [], rowCount: 0 } as unknown as QueryResult;
      }
      const res = handler(sql, params);
      return {
        rows: res.rows,
        rowCount: res.rowCount ?? res.rows.length,
      } as unknown as QueryResult;
    },
    release() {
      // no-op
    },
  } as unknown as PoolClient;

  const pool = {
    async connect() {
      return client;
    },
    async query(sql: string, params?: readonly unknown[]) {
      return client.query(sql, params);
    },
  } as unknown as Pool;

  return { pool, queries };
}

async function requestJson(
  server: http.Server,
  method: string,
  path: string,
  body?: unknown,
): Promise<{ status: number; json: any }> {
  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Server address unavailable');
  }
  const url = `http://127.0.0.1:${addr.port}${path}`;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${TEST_AUTH_TOKEN}`,
  };
  if (body) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  return { status: res.status, json };
}

test('stage3V1Routes returns 503 DB_UNAVAILABLE when pool is null', async () => {
  const app = express();
  app.use(express.json());
  registerStage3V1Routes(app, () => null, { autoCompleteOcr: false });

  const server = app.listen(0);
  try {
    const checks = [
      ['POST', '/api/v1/ocr/upload', { image_base64: 'abc' }],
      ['GET', '/api/v1/ocr/tasks/00000000-0000-0000-0000-000000000001'],
      ['GET', '/api/v1/events'],
      ['POST', '/api/v1/events/settle', { event_title: '점심', total_amount: 10000, participants: [{ name: '홍길동' }] }],
      ['GET', '/api/v1/cars/logs'],
      ['POST', '/api/v1/cars/logs', { log_type: 'FUEL', amount: 50000, summary: '주유' }],
      ['GET', '/api/v1/routines'],
      ['POST', '/api/v1/routines', { category: 'HEALTH_MEDICINE', title: '비타민' }],
      ['GET', '/api/v1/goals'],
      ['POST', '/api/v1/goals', { title: '만보걷기', target_value: 30 }],
    ] as const;

    for (const [method, path, body] of checks) {
      const { status, json } = await requestJson(server, method, path, body);
      assert.equal(status, 503, `${method} ${path} should return 503`);
      assert.equal(json.code, 'DB_UNAVAILABLE');
    }
  } finally {
    server.close();
  }
});

test('OCR repository deduplicates image_hash and completes task atomically', async () => {
  const userId = '11111111-1111-1111-1111-111111111111';
  const taskId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  let stored = false;

  const { pool, queries } = createMockPool((sql) => {
    if (sql.includes('FROM public.users')) {
      return { rows: [{ user_id: userId, nickname_name: '테스터', provider_code: 'KAKAO', created_at: new Date(), version: 1 }] };
    }
    if (sql.includes('FROM public.ledgers')) {
      return { rows: [{ ledger_id: '22222222-2222-2222-2222-222222222222', owner_user_id: userId, ledger_name: '가족', ledger_type_code: 'GROUP', sub_type_code: 'MAIN', created_at: new Date(), version: 1 }] };
    }
    if (sql.includes('FROM public.ocr_tasks t') && sql.includes('source_image_hash')) {
      if (!stored) return { rows: [] };
      return {
        rows: [{
          task_id: taskId,
          owner_user_id: userId,
          source_image_hash: 'hash-1',
          engine_type_code: 'EASY_OCR_LOCAL',
          status_code: 'PROCESSING',
          retry_count: 0,
          created_at: new Date(),
          updated_at: new Date(),
          user_mapped_json: null,
        }],
      };
    }
    if (sql.includes('INSERT INTO public.ocr_tasks')) {
      stored = true;
      return {
        rows: [{
          task_id: taskId,
          owner_user_id: userId,
          source_image_hash: 'hash-1',
          engine_type_code: 'EASY_OCR_LOCAL',
          status_code: 'PROCESSING',
          retry_count: 0,
          created_at: new Date(),
          updated_at: new Date(),
          user_mapped_json: null,
        }],
      };
    }
    if (sql.includes('FOR UPDATE')) {
      return { rows: [{ task_id: taskId, owner_user_id: userId, status_code: 'PROCESSING' }] };
    }
    if (sql.includes('UPDATE public.ocr_tasks')) {
      return {
        rows: [{
          task_id: taskId,
          owner_user_id: userId,
          source_image_hash: 'hash-1',
          engine_type_code: 'EASY_OCR_LOCAL',
          status_code: 'COMPLETED',
          retry_count: 0,
          created_at: new Date(),
          updated_at: new Date(),
          user_mapped_json: null,
        }],
      };
    }
    return { rows: [] };
  });

  const first = await createOrGetOcrTask(pool, {
    imageHash: 'hash-1',
    engineType: 'EASY_OCR_LOCAL',
    userId,
  });
  assert.equal(first.deduplicated, false);
  assert.equal(first.task.status, 'PROCESSING');

  const second = await createOrGetOcrTask(pool, {
    imageHash: 'hash-1',
    engineType: 'EASY_OCR_LOCAL',
    userId,
  });
  assert.equal(second.deduplicated, true);
  assert.equal(second.task.task_id, taskId);

  const completed = await completeOcrTask(pool, {
    taskId,
    result: {
      merchant_name: 'GS25',
      amount: 18500,
      transaction_date: '2026-10-05T12:30:00Z',
      is_validated: true,
      flagged_fields: [],
      engine_used: 'EASY_OCR_LOCAL',
    },
  });
  assert.equal(completed?.status, 'COMPLETED');
  assert.equal(completed?.ocr_result?.merchant_name, 'GS25');
  assert.ok(queries.some((q) => q.sql.includes('INSERT INTO public.ocr_extraction_results')));
});

test('Event repository creates AUTO_LINK transaction and locks on settle/link', async () => {
  const userId = '11111111-1111-1111-1111-111111111111';
  const ledgerId = '22222222-2222-2222-2222-222222222222';
  const eventId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  const participantId = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

  const { pool, queries } = createMockPool((sql) => {
    if (sql.includes('FROM public.users')) {
      return { rows: [{ user_id: userId, nickname_name: '테스터', provider_code: 'KAKAO', created_at: new Date(), version: 1 }] };
    }
    if (sql.includes('FROM public.ledgers')) {
      return { rows: [{ ledger_id: ledgerId, owner_user_id: userId, ledger_name: '가족', ledger_type_code: 'GROUP', sub_type_code: 'MAIN', created_at: new Date(), version: 1 }] };
    }
    if (sql.includes('INSERT INTO public.standalone_events')) {
      return {
        rows: [{
          event_id: eventId,
          owner_user_id: userId,
          event_type_code: 'SETTLEMENT_1_N',
          event_title: '팀 회식',
          total_amount: '40000',
          binding_option_code: 'AUTO_LINK',
          created_at: new Date(),
        }],
      };
    }
    if (sql.includes('INSERT INTO public.event_participants')) {
      return {
        rows: [{
          participant_id: participantId,
          event_id: eventId,
          user_id: userId,
          guest_id: null,
          guest_name: '홍길동',
          due_amount: '40000',
          settled_yn: true,
          mapped_yn: true,
        }],
      };
    }
    if (sql.includes('FOR UPDATE')) {
      return {
        rows: [{
          event_id: eventId,
          owner_user_id: userId,
          event_title: '팀 회식',
          total_amount: '40000',
        }],
      };
    }
    if (sql.includes('UPDATE public.event_participants') && sql.includes('NOT settled_yn')) {
      return {
        rows: [{
          participant_id: participantId,
          event_id: eventId,
          user_id: userId,
          guest_id: null,
          guest_name: '홍길동',
          due_amount: '40000',
          settled_yn: false,
          mapped_yn: true,
        }],
      };
    }
    if (sql.includes('FROM public.event_participants')) {
      return {
        rows: [{
          participant_id: participantId,
          event_id: eventId,
          user_id: userId,
          guest_id: null,
          guest_name: '홍길동',
          due_amount: '40000',
          settled_yn: true,
          mapped_yn: true,
        }],
      };
    }
    if (sql.includes('INSERT INTO public.transactions') && sql.includes('RETURNING')) {
      return {
        rows: [{
          transaction_id: 'dddddddd-dddd-dddd-dddd-dddddddddddd',
          ledger_id: ledgerId,
          user_id: userId,
          transaction_type_code: 'EXPENSE',
          amount: '40000',
          merchant_name: '팀 회식',
          category_name: '모임/정산',
          occurred_at: new Date(),
          is_asset_transfer_yn: false,
          created_at: new Date(),
          note_text: '[수동 연동] 정식 회원 1명 분할',
        }],
      };
    }
    return { rows: [] };
  });

  const evt = await createStandaloneEventSettlement(pool, {
    userId,
    event_title: '팀 회식',
    total_amount: 40000,
    binding_option: 'AUTO_LINK',
    participants: [{ user_id: userId, name: '홍길동', is_guest: false }],
  });
  assert.equal(evt.event_id, eventId);
  assert.equal(evt.has_guests, false);
  assert.ok(queries.some((q) => q.sql.includes('INSERT INTO public.transactions')));

  const toggled = await toggleParticipantSettlement(pool, eventId, participantId, { by: userId }, userId);
  assert.equal(toggled?.is_settled, false);

  const linked = await linkEventToLedger(pool, { eventId, ledgerId, userId }, { by: userId });
  assert.equal(linked?.linked_count, 1);
  assert.equal(linked?.transaction.amount, 40000);
});

test('Car repository masks plate number, deduplicates idempotency_hash, and updates odometer', async () => {
  assert.equal(maskPlateNo('12가3456'), '12가****');
  assert.equal(maskPlateNo('1234'), '****');

  const userId = '11111111-1111-1111-1111-111111111111';
  const vehicleId = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';
  const logId = 'ffffffff-ffff-ffff-ffff-ffffffffffff';
  let logSaved = false;

  const { pool, queries } = createMockPool((sql) => {
    if (sql.includes('FROM public.users')) {
      return { rows: [{ user_id: userId, nickname_name: '차주', provider_code: 'KAKAO', created_at: new Date(), version: 1 }] };
    }
    if (sql.includes('FROM public.ledgers')) {
      return { rows: [{ ledger_id: '22222222-2222-2222-2222-222222222222', owner_user_id: userId, ledger_name: '가족', ledger_type_code: 'GROUP', sub_type_code: 'MAIN', created_at: new Date(), version: 1 }] };
    }
    if (sql.includes('INSERT INTO public.vehicles')) {
      return {
        rows: [{
          vehicle_id: vehicleId,
          owner_user_id: userId,
          nickname_name: '패밀리카',
          plate_no_masked: '12가****',
          manufacturer_name: '현대',
          model_name: '아이오닉5',
          model_year_count: 2025,
          fuel_type_code: 'EV',
          current_odometer_km_count: 12000,
          primary_yn: true,
          created_at: new Date(),
        }],
      };
    }
    if (sql.includes('FROM public.vehicle_logs') && sql.includes('idempotency_hash')) {
      if (!logSaved) return { rows: [] };
      return {
        rows: [{
          vehicle_log_id: logId,
          vehicle_id: vehicleId,
          owner_user_id: userId,
          log_type_code: 'FUEL',
          occurred_at: new Date(),
          odometer_km_count: 12500,
          txn_amount: '55000',
          payment_method_code: 'CREDIT_CARD',
          vendor_name: 'SK주유소',
          summary_title: '가득 주유',
          detail_memo_text: null,
          meta_json: {},
          linked_expense_id: null,
          sync_to_day_yn: false,
          linked_day_schedule_id: null,
          duplicate_suspected_yn: false,
          linked_primary_log_id: null,
          created_at: new Date(),
        }],
      };
    }
    if (sql.includes('FROM public.vehicles')) {
      return { rows: [{ vehicle_id: vehicleId }] };
    }
    if (sql.includes('FOR UPDATE')) {
      return { rows: [{ vehicle_id: vehicleId, current_odometer_km_count: 12000 }] };
    }
    if (sql.includes('INSERT INTO public.vehicle_logs')) {
      logSaved = true;
      return {
        rows: [{
          vehicle_log_id: logId,
          vehicle_id: vehicleId,
          owner_user_id: userId,
          log_type_code: 'FUEL',
          occurred_at: new Date(),
          odometer_km_count: 12500,
          txn_amount: '55000',
          payment_method_code: 'CREDIT_CARD',
          vendor_name: 'SK주유소',
          summary_title: '가득 주유',
          detail_memo_text: null,
          meta_json: {},
          linked_expense_id: null,
          sync_to_day_yn: false,
          linked_day_schedule_id: null,
          duplicate_suspected_yn: false,
          linked_primary_log_id: null,
          created_at: new Date(),
        }],
      };
    }
    return { rows: [] };
  });

  const vehicle = await createVehicle(pool, {
    userId,
    nickname: '패밀리카',
    plate_no: '12가3456',
    model_name: '아이오닉5',
  });
  assert.equal(vehicle.plate_no_masked, '12가****');

  const firstLog = await createVehicleLog(pool, {
    vehicle_id: vehicleId,
    userId,
    log_type: 'FUEL',
    odometer_km: 12500,
    amount: 55000,
    summary: '가득 주유',
    idempotency_hash: 'car-idem-1',
  });
  assert.equal(firstLog.deduplicated, false);
  assert.ok(queries.some((q) => q.sql.includes('UPDATE public.vehicles')));

  const dupLog = await createVehicleLog(pool, {
    vehicle_id: vehicleId,
    userId,
    log_type: 'FUEL',
    amount: 55000,
    summary: '가득 주유',
    idempotency_hash: 'car-idem-1',
  });
  assert.equal(dupLog.deduplicated, true);
});

test('Routine & Goal repositories lock rows, handle idempotency, and compute achievement rate', async () => {
  const routineId = '11111111-aaaa-1111-1111-111111111111';
  const goalId = '22222222-bbbb-2222-2222-222222222222';
  const memberId = '33333333-cccc-3333-3333-333333333333';

  const { pool, queries } = createMockPool((sql) => {
    if (sql.includes('FROM public.routines') && sql.includes('FOR UPDATE')) {
      return { rows: [{ routine_id: routineId, owner_user_id: '11111111-1111-1111-1111-111111111111', streak_days_count: 3 }] };
    }
    if (sql.includes('FROM public.routine_logs') && sql.includes('idempotency_hash')) {
      return { rows: [] };
    }
    if (sql.includes('INSERT INTO public.routine_logs')) {
      return {
        rows: [{
          routine_log_id: '44444444-dddd-4444-4444-444444444444',
          routine_id: routineId,
          owner_user_id: '11111111-1111-1111-1111-111111111111',
          log_date: '2026-12-05',
          slot_label_code: '아침',
          status_code: 'COMPLETED',
          executed_at: new Date(),
        }],
      };
    }
    if (sql.includes('FROM public.moa_goals') && sql.includes('FOR UPDATE')) {
      return { rows: [{ goal_id: goalId, owner_user_id: '11111111-1111-1111-1111-111111111111', target_value_qty: '10' }] };
    }
    if (sql.includes('FROM public.moa_goal_members') && sql.includes('FOR UPDATE')) {
      return { rows: [{ goal_member_id: memberId, current_value_qty: '5' }] };
    }
    if (sql.includes('INSERT INTO public.moa_goal_logs')) {
      return {
        rows: [{
          goal_log_id: '55555555-eeee-5555-5555-555555555555',
          goal_id: goalId,
          goal_member_id: memberId,
          executed_date: '2026-12-05',
          recorded_value_qty: '5',
          memo_text: '완주!',
        }],
      };
    }
    return { rows: [] };
  });

  const routineUserId = '11111111-1111-1111-1111-111111111111';
  const routineLog = await logRoutineExecution(pool, {
    routineId,
    userId: routineUserId,
    slot_label: '아침',
    idempotency_hash: 'rou-1',
  });
  assert.equal(routineLog?.deduplicated, false);
  assert.ok(queries.some((q) => q.sql.includes('UPDATE public.routines')));

  const goalLog = await logGoalExecution(pool, {
    goalId,
    goalMemberId: memberId,
    recordedValue: 5,
    memo: '완주!',
    userId: routineUserId,
  });
  assert.equal(goalLog?.achievement_rate, 100);
  assert.ok(queries.some((q) => q.sql.includes('UPDATE public.moa_goal_members')));
});

test('WP-03 FND-16: advisory lock idempotency, negative/NaN input guard, and OCR upload binary validation', async () => {
  const userId = '01950000-0000-7000-8000-000000000001';
  const ledgerId = '01950000-0000-7000-8000-000000000002';

  // 1. Repository 멱등 처리 시 pg_advisory_xact_lock 호출 검증
  const { pool: mockPool, queries } = createMockPool((sql) => {
    if (sql.includes('SELECT pg_advisory_xact_lock')) {
      return { rows: [{ pg_advisory_xact_lock: '' }] };
    }
    if (sql.includes('FROM public.ocr_tasks') && sql.includes('source_image_hash')) {
      return {
        rows: [{
          task_id: '01950000-0000-7000-8000-000000000099',
          owner_user_id: userId,
          source_image_hash: 'hash-1',
          engine_type_code: 'EASY_OCR_LOCAL',
          status_code: 'COMPLETED',
          retry_count: 0,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }],
      };
    }
    if (sql.includes('FROM public.users') || sql.includes('FROM public.ledgers')) {
      return {
        rows: [{
          user_id: userId,
          nickname_name: '테스터',
          ledger_id: ledgerId,
        }],
      };
    }
    if (sql.includes('FROM public.bank_statement_imports')) {
      return {
        rows: [{
          import_id: '01950000-0000-7000-8000-000000000088',
          imported_count: 1,
          duplicate_skipped_count: 0,
        }],
      };
    }
    return { rows: [] };
  });

  const ocrRes = await createOrGetOcrTask(mockPool, {
    imageHash: 'hash-1',
    engineType: 'EASY_OCR_LOCAL',
    userId,
  });
  assert.equal(ocrRes.deduplicated, true);
  assert.ok(queries.some((q) => q.sql.includes('pg_advisory_xact_lock') && String(q.params?.[0]).startsWith('ocr:')));

  const bankRes = await processBankStatementBatch(mockPool, {
    userId,
    files: [{
      bankCode: 'SHINHAN',
      accountNoMasked: '110-***-789',
      items: [{ transactionDate: '2026-12-01', merchantName: '스타벅스', amount: 4500 }],
    }],
  });
  assert.equal(bankRes.files[0]?.deduplicatedFile, true);
  assert.ok(queries.some((q) => q.sql.includes('pg_advisory_xact_lock') && String(q.params?.[0]).startsWith('bank_import:')));

  // 2. Repository 음수/0/NaN 금액 차단 검증
  await assert.rejects(
    () => requestAllowance(mockPool, { amount: -5000, reason: '간식', approver_user_id: userId }),
    /0보다 큰 유한한/,
  );
  await assert.rejects(
    () => createLoan(mockPool, { borrower_name: '김철수', amount: 0, due_date: '2026-12-31', lender_user_id: userId }),
    /0보다 큰 유한한/,
  );
  await assert.rejects(
    () => createStandaloneEventSettlement(mockPool, {
      userId,
      event_title: '회식',
      total_amount: Number.NaN,
      participants: [{ name: '홍길동' }],
    }),
    /0보다 큰 유한한/,
  );

  // 3. 라우트 레벨 음수/NaN 및 OCR 업로드 매직바이트 차단 검증
  const app = express();
  app.use(express.json());
  registerStage2V1Routes(app, () => mockPool);
  registerStage3V1Routes(app, () => mockPool, { autoCompleteOcr: false });

  const server = app.listen(0);
  try {
    const badAllowance = await requestJson(server, 'POST', '/api/v1/allowance/request', {
      amount: -1000,
      reason: '테스트',
    });
    assert.equal(badAllowance.status, 400);
    assert.equal(badAllowance.json.code, 'INVALID_AMOUNT');

    const badLoan = await requestJson(server, 'POST', '/api/v1/loans', {
      borrower_name: '홍길동',
      amount: 'NaN',
      due_date: '2026-12-31',
    });
    assert.equal(badLoan.status, 400);
    assert.equal(badLoan.json.code, 'INVALID_AMOUNT');

    const badRepay = await requestJson(server, 'POST', '/api/v1/loans/01950000-0000-7000-8000-000000000010/repay', {
      amount: 0,
    });
    assert.equal(badRepay.status, 400);
    assert.equal(badRepay.json.code, 'INVALID_AMOUNT');

    const badEvent = await requestJson(server, 'POST', '/api/v1/events/settle', {
      event_title: '저녁',
      total_amount: -500,
      participants: [{ name: '홍길동' }],
    });
    assert.equal(badEvent.status, 400);
    assert.equal(badEvent.json.code, 'INVALID_AMOUNT');

    const fakeExeBase64 = Buffer.from('MZ\x90\x00dummy', 'ascii').toString('base64');
    const badOcrUpload = await requestJson(server, 'POST', '/api/v1/ocr/upload', {
      image_base64: fakeExeBase64,
      claimed_mime: 'image/png',
    });
    assert.equal(badOcrUpload.status, 400);
    assert.equal(badOcrUpload.json.code, 'INVALID_UPLOAD_BINARY');
  } finally {
    server.close();
  }
});
