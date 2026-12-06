import assert from 'node:assert/strict';
import test from 'node:test';
import { Pool } from 'pg';
import { buildPoolConfig, resolveDatabaseUrl } from '../../server/db/pool';
import {
  runWithRls,
  UnauthorizedError,
  type QueryExecutor,
} from '../../server/db/repository';
import { listAllowances, listLoans } from '../../server/repositories/allowanceLoanRepository';
import { listBankStatementImports } from '../../server/repositories/bankImportRepository';
import { listVehicleLogs } from '../../server/repositories/carRepository';
import { createDuty, listDuties } from '../../server/repositories/dutyRepository';
import {
  createStandaloneEventSettlement,
  listStandaloneEvents,
} from '../../server/repositories/eventRepository';
import { createGoal, listGoals } from '../../server/repositories/goalRepository';
import {
  createLedger,
  createTransaction,
  listLedgers,
  listTransactions,
} from '../../server/repositories/ledgerRepository';
import { getOcrTaskById } from '../../server/repositories/ocrRepository';
import { listRecurringRules } from '../../server/repositories/recurringRuleRepository';
import { findOrCreateSocialUser } from '../../server/repositories/userRepository';

const noopExecutor: QueryExecutor = {
  async query() {
    throw new Error('SHOULD_NOT_EXECUTE_QUERY_WHEN_UNAUTHORIZED');
  },
};

test('WP-02 Fail-Closed: runWithRls and user-scoped repositories reject missing or invalid userId with 401', async () => {
  await assert.rejects(
    () => runWithRls(noopExecutor, undefined, async () => 'ok'),
    (err: unknown) => err instanceof UnauthorizedError && err.statusCode === 401,
  );
  await assert.rejects(
    () => runWithRls(noopExecutor, 'not-a-uuid', async () => 'ok'),
    (err: unknown) => err instanceof UnauthorizedError && err.statusCode === 401,
  );

  const sampleUuid = '01950000-0000-7000-8000-000000000001';
  for (const call of [
    () => listLedgers(noopExecutor, undefined),
    () => listTransactions(noopExecutor, sampleUuid, undefined),
    () => listAllowances(noopExecutor, undefined),
    () => listLoans(noopExecutor, undefined),
    () => listDuties(noopExecutor, sampleUuid, undefined),
    () => listStandaloneEvents(noopExecutor, undefined),
    () => listGoals(noopExecutor, undefined),
    () => listRecurringRules(noopExecutor, sampleUuid, undefined),
    () => listBankStatementImports(noopExecutor, undefined),
    () => listVehicleLogs(noopExecutor, { userId: undefined }),
    () => getOcrTaskById(noopExecutor, sampleUuid, undefined),
  ]) {
    await assert.rejects(
      call,
      (err: unknown) => err instanceof UnauthorizedError && err.statusCode === 401,
    );
  }
});

test('WP-02 Live RLS E2E: two distinct users have 0 cross-tenant visibility across ledgers, transactions, duties, goals, and events', async (t) => {
  const dbUrl = resolveDatabaseUrl();
  if (!dbUrl) {
    t.skip('DATABASE_URL not configured');
    return;
  }

  const pool = new Pool(buildPoolConfig(dbUrl));
  let userAId: string | undefined;
  let userBId: string | undefined;
  let ledgerAId: string | undefined;
  let txAId: string | undefined;
  let dutyAId: string | undefined;
  let goalAId: string | undefined;
  let eventAId: string | undefined;

  try {
    const suffix = Date.now();
    const userA = await findOrCreateSocialUser(pool, {
      provider: 'KAKAO',
      nickname: '격리테스터A',
      email: `rls_a_${suffix}@moabogo.local`,
    });
    const userB = await findOrCreateSocialUser(pool, {
      provider: 'KAKAO',
      nickname: '격리테스터B',
      email: `rls_b_${suffix}@moabogo.local`,
    });
    userAId = userA.user_id;
    userBId = userB.user_id;

    const ledgerA = await createLedger(pool, {
      owner_id: userA.user_id,
      owner_name: userA.nickname,
      ledger_name: 'RLS 격리 검증 장부 A',
      ledger_type: 'GROUP',
    });
    ledgerAId = ledgerA.ledger_id;

    const txA = await createTransaction(pool, {
      ledger_id: ledgerA.ledger_id,
      user_id: userA.user_id,
      transaction_type: 'EXPENSE',
      amount: 15000,
      merchant_name: '격리테스트상점',
      category_name: '식비',
      transaction_date: '2026-12-06T12:00:00.000Z',
    });
    txAId = txA.transaction_id;

    const dutyA = await createDuty(
      pool,
      {
        ledger_id: ledgerA.ledger_id,
        duty_title: 'RLS 격리 당번 A',
        assigned_name: userA.nickname,
        assigned_user_id: userA.user_id,
      },
      { by: userA.user_id },
    );
    dutyAId = dutyA.duty_id;

    const goalA = await createGoal(
      pool,
      {
        userId: userA.user_id,
        title: 'RLS 격리 목표 A',
        target_value: 100,
      },
      { by: userA.user_id },
    );
    goalAId = goalA.id;

    const eventA = await createStandaloneEventSettlement(
      pool,
      {
        userId: userA.user_id,
        ledgerId: ledgerA.ledger_id,
        event_title: 'RLS 격리 정산 A',
        total_amount: 20000,
        binding_option: 'ASK_AFTER',
        participants: [{ user_id: userA.user_id, name: userA.nickname, is_guest: false }],
      },
      { by: userA.user_id },
    );
    eventAId = eventA.event_id;

    // User A sees all own resources
    assert.ok((await listLedgers(pool, userA.user_id)).some((l) => l.ledger_id === ledgerA.ledger_id));
    assert.ok((await listTransactions(pool, ledgerA.ledger_id, userA.user_id)).some((x) => x.transaction_id === txA.transaction_id));
    assert.ok((await listDuties(pool, ledgerA.ledger_id, userA.user_id)).some((d) => d.duty_id === dutyA.duty_id));
    assert.ok((await listGoals(pool, userA.user_id)).some((g) => g.id === goalA.id));
    assert.ok((await listStandaloneEvents(pool, userA.user_id)).some((e) => e.event_id === eventA.event_id));

    // User B sees 0 of User A's resources
    assert.equal((await listLedgers(pool, userB.user_id)).some((l) => l.ledger_id === ledgerA.ledger_id), false);
    assert.equal((await listTransactions(pool, ledgerA.ledger_id, userB.user_id)).length, 0);
    assert.equal((await listDuties(pool, ledgerA.ledger_id, userB.user_id)).length, 0);
    assert.equal((await listGoals(pool, userB.user_id)).some((g) => g.id === goalA.id), false);
    assert.equal((await listStandaloneEvents(pool, userB.user_id)).some((e) => e.event_id === eventA.event_id), false);
  } finally {
    if (eventAId) {
      await pool.query('DELETE FROM public.standalone_events WHERE event_id = $1', [eventAId]).catch(() => {});
    }
    if (goalAId) {
      await pool.query('DELETE FROM public.moa_goals WHERE goal_id = $1', [goalAId]).catch(() => {});
    }
    if (dutyAId) {
      await pool.query('DELETE FROM public.moa_duties WHERE duty_id = $1', [dutyAId]).catch(() => {});
    }
    if (txAId) {
      await pool.query('DELETE FROM public.transactions WHERE transaction_id = $1', [txAId]).catch(() => {});
    }
    if (ledgerAId) {
      await pool.query('DELETE FROM public.ledgers WHERE ledger_id = $1', [ledgerAId]).catch(() => {});
    }
    if (userAId) {
      await pool.query('DELETE FROM public.users WHERE user_id = $1', [userAId]).catch(() => {});
    }
    if (userBId) {
      await pool.query('DELETE FROM public.users WHERE user_id = $1', [userBId]).catch(() => {});
    }
    await pool.end();
  }
});
