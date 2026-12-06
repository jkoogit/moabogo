import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import express from 'express';
import type { Pool, PoolClient, QueryResult } from 'pg';
import {
  DomainConflictError,
  lockForUpdate,
} from '../../server/db/repository';
import {
  payAllowance,
  repayLoan,
} from '../../server/repositories/allowanceLoanRepository';
import {
  approveDuty,
  submitDutyProof,
} from '../../server/repositories/dutyRepository';
import {
  processSyncBatch,
  resolveSyncConflict,
} from '../../server/repositories/syncRepository';
import { signAuthToken } from '../../server/auth/tokenService';
import { registerStage2V1Routes } from '../../server/routes/stage2V1Routes';

function createMockPool(
  handler: (sql: string, params?: readonly unknown[]) => { rows: unknown[]; rowCount?: number },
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

test('lockForUpdate issues SELECT ... FOR UPDATE and validates SQL identifiers', async () => {
  const { pool, queries } = createMockPool(() => ({
    rows: [{ duty_id: '00000000-0000-0000-0000-000000000001' }],
  }));
  const client = await pool.connect();
  const row = await lockForUpdate(
    client,
    'public.moa_duties',
    'duty_id',
    '00000000-0000-0000-0000-000000000001',
    'duty_id::text',
  );
  assert.equal(row?.duty_id, '00000000-0000-0000-0000-000000000001');
  assert.ok(queries.some((q) => q.sql.includes('FOR UPDATE')));

  await assert.rejects(
    () => lockForUpdate(client, 'public.moa_duties; DROP TABLE users', 'duty_id', '1'),
    /유효하지 않은 SQL 식별자/,
  );
});

test('processSyncBatch handles idempotent replay and conflict resolution', async () => {
  const userId = '11111111-1111-1111-1111-111111111111';
  const ledgerId = '22222222-2222-2222-2222-222222222222';
  const { pool, queries } = createMockPool((sql, params) => {
    if (sql.includes('FROM public.users')) {
      return { rows: [{ user_id: userId, nickname_name: '테스터', provider_code: 'KAKAO', created_at: new Date(), version: 1 }] };
    }
    if (sql.includes('FROM public.ledgers')) {
      return { rows: [{ ledger_id: ledgerId, owner_user_id: userId, ledger_name: '가족', ledger_type_code: 'GROUP', sub_type_code: 'MAIN', created_at: new Date(), version: 1 }] };
    }
    if (sql.includes('FROM public.offline_sync_queue') && sql.includes('idempotency_hash = $1')) {
      const key = params?.[0];
      if (key === 'dup-key') {
        return {
          rows: [{
            queue_id: '33333333-3333-3333-3333-333333333333',
            owner_user_id: userId,
            idempotency_hash: 'dup-key',
            entity_type_code: 'LEDGER_EXPENSE',
            entity_id: null,
            operation_type_code: 'CREATE',
            summary_title: '중복건',
            payload_json: {},
            client_version_count: 1,
            sync_status_code: 'SYNCED',
            conflict_resolution_code: null,
            synced_at: new Date(),
            updated_at: new Date(),
            version: 2,
          }],
        };
      }
      return { rows: [] };
    }
    if (sql.includes('INSERT INTO public.transactions')) {
      return {
        rows: [{
          transaction_id: '44444444-4444-4444-4444-444444444444',
          ledger_id: ledgerId,
          owner_user_id: userId,
          txn_type_code: 'EXPENSE',
          txn_amount: 4500,
          merchant_name: '편의점',
          category_code: '식비',
          txn_occurred_at: new Date(),
          asset_transfer_yn: false,
          note_text: '',
          created_at: new Date(),
          version: 1,
        }],
      };
    }
    return { rows: [] };
  });

  const res = await processSyncBatch(pool, {
    userId,
    items: [
      { id: 'q-1', idempotency_key: 'dup-key' },
      { id: 'q-2', idempotency_key: 'new-key', type: 'LEDGER_EXPENSE', title: '편의점', amount: 4500 },
    ],
  });

  assert.equal(res.synced_count, 2);
  assert.equal(res.results[0].idempotent_replay, true);
  assert.equal(res.results[1].idempotent_replay, false);
  assert.ok(queries.some((q) => q.sql.includes('INSERT INTO public.transactions')));

  const resolved = await resolveSyncConflict(
    pool,
    {
      id: 'q-1',
      idempotency_key: 'dup-key',
      action: 'OVERWRITE',
    },
    userId,
  );
  assert.equal(resolved.status, 'SYNCED');
  assert.equal(resolved.server_version, 3);
});

test('submitDutyProof auto-completes AUTO policy and approveDuty guards duplicate completion', async () => {
  const dutyId = '55555555-5555-5555-5555-555555555555';
  const ledgerId = '22222222-2222-2222-2222-222222222222';
  let currentStatus = 'ASSIGNED';

  const { pool } = createMockPool((sql) => {
    if (sql.includes('FROM public.moa_duties') && sql.includes('FOR UPDATE')) {
      return {
        rows: [{
          duty_id: dutyId,
          ledger_id: ledgerId,
          category_code: 'HOUSEWORK',
          duty_title: '설거지',
          approval_policy_code: 'AUTO',
          completed_count: 1,
          current_user_id: null,
          current_guest_id: null,
          current_assignee_name: '테스터',
          progress_status_code: currentStatus,
          evaluation_status_code: 'UNVERIFIED',
          cycle_config_json: {},
          created_at: new Date(),
          version: 1,
        }],
      };
    }
    if (sql.includes('UPDATE public.moa_duties')) {
      currentStatus = 'COMPLETED';
      return {
        rows: [{
          duty_id: dutyId,
          ledger_id: ledgerId,
          category_code: 'HOUSEWORK',
          duty_title: '설거지',
          approval_policy_code: 'AUTO',
          completed_count: 2,
          current_user_id: null,
          current_guest_id: null,
          current_assignee_name: '테스터',
          progress_status_code: 'COMPLETED',
          evaluation_status_code: 'AUTO_APPROVED',
          cycle_config_json: {},
          created_at: new Date(),
          version: 2,
        }],
      };
    }
    return { rows: [] };
  });

  const testUserId = '11111111-1111-1111-1111-111111111111';
  const duty = await submitDutyProof(pool, dutyId, {}, { by: testUserId }, testUserId);
  assert.equal(duty?.status, 'COMPLETED');
  assert.equal(duty?.completed_count, 2);

  await assert.rejects(
    () => approveDuty(pool, dutyId, testUserId, { by: testUserId }),
    (err: unknown) => err instanceof DomainConflictError && err.statusCode === 409,
  );
});

test('payAllowance blocks double payout and repayLoan caps & blocks fully paid loans', async () => {
  const userId = '11111111-1111-1111-1111-111111111111';
  const ledgerId = '22222222-2222-2222-2222-222222222222';
  const allowanceId = '66666666-6666-6666-6666-666666666666';
  const loanId = '77777777-7777-7777-7777-777777777777';

  let alwStatus = 'PAID';
  let loanStatus = 'PARTIAL_PAID';
  let remaining = 30000;

  const { pool } = createMockPool((sql) => {
    if (sql.includes('FROM public.moa_allowances') && sql.includes('FOR UPDATE')) {
      return {
        rows: [{
          allowance_id: allowanceId,
          requester_user_id: userId,
          approver_user_id: userId,
          payout_ledger_id: ledgerId,
          request_amount: 10000,
          reason_text: '준비물',
          status_code: alwStatus,
        }],
      };
    }
    if (sql.includes('FROM public.moa_loans') && sql.includes('FOR UPDATE')) {
      return {
        rows: [{
          loan_id: loanId,
          lender_user_id: userId,
          borrower_user_id: userId,
          linked_ledger_id: ledgerId,
          principal_amount: 50000,
          remaining_amount: remaining,
          due_date: '2026-12-31',
          status_code: loanStatus,
          repay_history_json: [],
        }],
      };
    }
    if (sql.includes('FROM public.users')) {
      return { rows: [{ user_id: userId, nickname_name: '테스터', provider_code: 'KAKAO', created_at: new Date(), version: 1 }] };
    }
    if (sql.includes('FROM public.ledgers')) {
      return { rows: [{ ledger_id: ledgerId, owner_user_id: userId, ledger_name: '가족', ledger_type_code: 'GROUP', sub_type_code: 'MAIN', created_at: new Date(), version: 1 }] };
    }
    if (sql.includes('INSERT INTO public.transactions')) {
      return {
        rows: [{
          transaction_id: '88888888-8888-8888-8888-888888888888',
          ledger_id: ledgerId,
          owner_user_id: userId,
          txn_type_code: 'TRANSFER',
          txn_amount: 30000,
          merchant_name: '상환',
          category_code: '자산 회수',
          txn_occurred_at: new Date(),
          asset_transfer_yn: true,
          note_text: '',
          created_at: new Date(),
          version: 1,
        }],
      };
    }
    if (sql.includes('UPDATE public.moa_loans')) {
      remaining = 0;
      loanStatus = 'FULLY_PAID';
      return {
        rows: [{
          loan_id: loanId,
          lender_user_id: userId,
          lender_name: '테스터',
          borrower_user_id: userId,
          borrower_name: '차용인',
          linked_ledger_id: ledgerId,
          principal_amount: 50000,
          remaining_amount: 0,
          due_date: '2026-12-31',
          status_code: 'FULLY_PAID',
          repay_history_json: [{ date: '2026-12-05', amount: 30000, note: '완납' }],
          created_at: new Date(),
          version: 2,
        }],
      };
    }
    return { rows: [] };
  });

  await assert.rejects(
    () => payAllowance(pool, allowanceId, { approver_user_id: userId }, { by: userId }),
    (err: unknown) => err instanceof DomainConflictError && err.code === 'ALLOWANCE_ALREADY_PAID',
  );

  const repaid = await repayLoan(pool, loanId, { amount: 50000, note: '완납' }, { by: userId }, userId);
  assert.equal(repaid?.remaining_amount, 0);
  assert.equal(repaid?.status, 'FULLY_PAID');

  await assert.rejects(
    () => repayLoan(pool, loanId, { amount: 1000 }, { by: userId }, userId),
    (err: unknown) => err instanceof DomainConflictError && err.code === 'LOAN_ALREADY_FULLY_PAID',
  );
});

test('Stage-2 routes return 503 DB_UNAVAILABLE when database pool is unavailable', async () => {
  const app = express();
  app.use(express.json());
  registerStage2V1Routes(app, () => null);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));

  const token = signAuthToken({ userId: '01950000-0000-7000-8000-000000000001' });
  try {
    const addr = server.address();
    assert.ok(addr && typeof addr !== 'string');
    for (const path of ['/api/v1/sync/queue', '/api/v1/duties', '/api/v1/allowance', '/api/v1/loans']) {
      const res = await fetch(`http://127.0.0.1:${addr.port}${path}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as { code: string };
      assert.equal(res.status, 503);
      assert.equal(data.code, 'DB_UNAVAILABLE');
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
