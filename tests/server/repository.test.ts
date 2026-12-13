import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import express from 'express';
import { Pool } from 'pg';
import {
  buildPoolConfig,
  checkDbHealth,
  closeDbPool,
  initDbPool,
  resolveDatabaseUrl,
} from '../../server/db/pool';
import {
  assertOptimisticLock,
  buildCreateAudit,
  buildUpdateAudit,
  isDbConnectionError,
  OptimisticLockError,
  softDeleteById,
  withTransaction,
} from '../../server/db/repository';
import {
  createLedger,
  createTransaction,
  DuplicateTransactionError,
  listLedgers,
  listTransactions,
  softDeleteTransaction,
} from '../../server/repositories/ledgerRepository';
import {
  listCodeGroups,
  listGovernanceConfigs,
} from '../../server/repositories/systemRepository';
import {
  findOrCreateSocialUser,
  updateUserOcrKey,
} from '../../server/repositories/userRepository';
import { signAuthToken } from '../../server/auth/tokenService';
import { registerCoreV1Routes } from '../../server/routes/coreV1Routes';

async function requestJson(
  server: http.Server,
  method: string,
  path: string,
  body?: unknown,
): Promise<{ status: number; data: Record<string, unknown> }> {
  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Server not listening');
  }
  const res = await fetch(`http://127.0.0.1:${addr.port}${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json()) as Record<string, unknown>;
  return { status: res.status, data };
}

test('buildPoolConfig enforces max_connections cap and search_path=public', () => {
  const cfgDefault = buildPoolConfig('postgresql://app_user:pw@127.0.0.1:5432/moabogo_dev', {});
  assert.equal(cfgDefault.max, 10);
  assert.equal(cfgDefault.options, '-c search_path=public');
  assert.equal(cfgDefault.ssl, undefined);

  const cfgCapped = buildPoolConfig(
    'postgresql://app_user:pw@127.0.0.1:5432/moabogo_prd?sslmode=require',
    { DB_POOL_MAX: '50' },
  );
  assert.equal(cfgCapped.max, 20);
  assert.deepEqual(cfgCapped.ssl, { rejectUnauthorized: false });
});

test('buildCreateAudit, buildUpdateAudit, and assertOptimisticLock enforce conventions', () => {
  const createAudit = buildCreateAudit({ sys: 'API_GW', by: 'u-123' });
  assert.deepEqual(createAudit, {
    created_sys: 'API_GW',
    created_by: 'u-123',
    updated_sys: 'API_GW',
    updated_by: 'u-123',
  });

  const updateAudit = buildUpdateAudit();
  assert.deepEqual(updateAudit, {
    updated_sys: 'WEB_APP',
    updated_by: 'SYSTEM',
  });

  assert.throws(
    () => assertOptimisticLock(0, 'transactions', 3),
    (err: unknown) => err instanceof OptimisticLockError && err.statusCode === 409,
  );
});

test('withTransaction commits on success and rolls back on error', async () => {
  const queries: string[] = [];
  let released = false;
  const fakePool = {
    async connect() {
      return {
        async query(sql: string) {
          queries.push(sql);
          return { rows: [], rowCount: 0 };
        },
        release() {
          released = true;
        },
      };
    },
  } as unknown as Pool;

  const ok = await withTransaction(fakePool, async (client) => {
    await client.query('SELECT 1');
    return 42;
  });
  assert.equal(ok, 42);
  assert.deepEqual(queries, ['BEGIN', 'SELECT 1', 'COMMIT']);
  assert.equal(released, true);

  queries.length = 0;
  released = false;
  await assert.rejects(
    () =>
      withTransaction(fakePool, async () => {
        throw new Error('boom');
      }),
    /boom/,
  );
  assert.deepEqual(queries, ['BEGIN', 'ROLLBACK']);
  assert.equal(released, true);
});

test('unconfigured DATABASE_URL blocks login and ledger APIs with 503 DB_UNAVAILABLE while health reports unconfigured', async () => {
  const pool = initDbPool({
    env: { MOABOGO_DISABLE_DOTENV: '1' },
  });
  assert.equal(pool, null);

  const health = await checkDbHealth(null);
  assert.equal(health.connected, false);
  assert.equal(health.configured, false);

  const app = express();
  app.use(express.json());
  registerCoreV1Routes(app, () => null);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const healthRes = await requestJson(server, 'GET', '/api/v1/health/db');
    assert.equal(healthRes.status, 503);
    assert.equal(healthRes.data.connected, false);

    const loginRes = await requestJson(server, 'POST', '/api/v1/auth/social-login', {
      provider: 'KAKAO',
    });
    assert.equal(loginRes.status, 503);
    assert.equal(loginRes.data.code, 'DB_UNAVAILABLE');

    const unauthLedgersRes = await requestJson(server, 'GET', '/api/v1/ledgers');
    assert.equal(unauthLedgersRes.status, 401);

    const token = signAuthToken({ userId: '01950000-0000-7000-8000-000000000001' });
    const ledgersRes = await new Promise<{ status: number; data: Record<string, unknown> }>((resolve, reject) => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port,
          path: '/api/v1/ledgers',
          method: 'GET',
          headers: { Authorization: `Bearer ${token}` },
        },
        (res) => {
          let raw = '';
          res.on('data', (c) => (raw += c));
          res.on('end', () => resolve({ status: res.statusCode ?? 0, data: JSON.parse(raw) }));
        },
      );
      req.on('error', reject);
      req.end();
    });
    assert.equal(ledgersRes.status, 503);
    assert.equal(ledgersRes.data.code, 'DB_UNAVAILABLE');

    const codesRes = await requestJson(server, 'GET', '/api/v1/system/codes');
    assert.equal(codesRes.status, 503);
    assert.equal(codesRes.data.code, 'DB_UNAVAILABLE');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('live moabogo_dev integration: system, user, ledger, transaction, and optimistic lock round-trip', async (t) => {
  const dbUrl = resolveDatabaseUrl();
  if (!dbUrl) {
    t.skip('DATABASE_URL not configured');
    return;
  }

  const pool = new Pool(buildPoolConfig(dbUrl));
  let createdUserId: string | undefined;
  let createdLedgerId: string | undefined;
  let createdTxId: string | undefined;

  try {
    const health = await checkDbHealth(pool);
    assert.equal(health.connected, true);

    // 1. System common codes & governance read
    const codeGroups = await listCodeGroups(pool);
    assert.ok(Array.isArray(codeGroups));
    const govConfigs = await listGovernanceConfigs(pool);
    assert.ok(Array.isArray(govConfigs));

    // 2. Social login user create + OCR key update + optimistic lock conflict
    const testEmail = `it_0073_${Date.now()}@moabogo.local`;
    const user = await findOrCreateSocialUser(pool, {
      provider: 'KAKAO',
      nickname: '통합테스트유저',
      email: testEmail,
    });
    createdUserId = user.user_id;
    assert.equal(user.email, testEmail);
    assert.equal(user.version, 1);

    const updatedUser = await updateUserOcrKey(pool, user.user_id, 'sk-test-12345678', user.version);
    assert.equal(updatedUser.personal_ocr_key, 'sk-t****5678');
    assert.equal(updatedUser.version, 2);

    await assert.rejects(
      () => updateUserOcrKey(pool, user.user_id, 'sk-stale', 1),
      (err: unknown) => err instanceof OptimisticLockError && err.statusCode === 409,
    );

    // 3. Ledger + Transaction + Duplicate Check + Soft Delete Optimistic Lock
    const ledger = await createLedger(pool, {
      owner_id: user.user_id,
      owner_name: user.nickname,
      ledger_name: '0073 통합테스트 가계부',
      ledger_type: 'GROUP',
    });
    createdLedgerId = ledger.ledger_id;

    const ledgers = await listLedgers(pool, user.user_id);
    assert.ok(ledgers.some((l) => l.ledger_id === ledger.ledger_id));

    const tx = await createTransaction(pool, {
      ledger_id: ledger.ledger_id,
      user_id: user.user_id,
      transaction_type: 'EXPENSE',
      amount: 12500,
      merchant_name: '모아카페',
      category_name: '식비',
      transaction_date: '2026-12-05T10:00:00.000Z',
    });
    createdTxId = tx.transaction_id;

    await assert.rejects(
      () =>
        createTransaction(pool, {
          ledger_id: ledger.ledger_id,
          user_id: user.user_id,
          amount: 12500,
          merchant_name: '모아카페',
          transaction_date: '2026-12-05T11:00:00.000Z',
        }),
      (err: unknown) => err instanceof DuplicateTransactionError && err.statusCode === 409,
    );

    await assert.rejects(
      () => softDeleteTransaction(pool, tx.transaction_id, user.user_id, 999),
      (err: unknown) => err instanceof OptimisticLockError && err.statusCode === 409,
    );

    const deleted = await softDeleteTransaction(pool, tx.transaction_id, user.user_id, tx.version);
    assert.equal(deleted, true);

    const remainingTxs = await listTransactions(pool, ledger.ledger_id, user.user_id);
    assert.equal(remainingTxs.length, 0);
  } finally {
    if (createdTxId) {
      await pool.query('DELETE FROM public.transactions WHERE transaction_id = $1', [createdTxId]).catch(() => {});
    }
    if (createdLedgerId) {
      await pool.query('DELETE FROM public.ledgers WHERE ledger_id = $1', [createdLedgerId]).catch(() => {});
    }
    if (createdUserId) {
      await pool.query('DELETE FROM public.users WHERE user_id = $1', [createdUserId]).catch(() => {});
    }
    await pool.end();
  }
});

test('WP-03 FND-18: checkDbHealth masks raw PG errors and softDeleteById rejects unsafe SQL identifiers', async () => {
  const failingPool = {
    query: async () => {
      throw new Error('password authentication failed for user "postgres" at 10.0.0.5:5432');
    },
  } as unknown as Pool;

  const health = await checkDbHealth(failingPool);
  assert.equal(health.connected, false);
  assert.equal(health.configured, true);
  assert.equal(health.message, 'PostgreSQL 연결에 실패했습니다.');
  assert.ok(!health.message.includes('postgres'));
  assert.ok(!health.message.includes('10.0.0.5'));

  const dummyExec = {
    query: async () => ({ rows: [], rowCount: 0 }),
  } as unknown as Pool;
  await assert.rejects(
    () => softDeleteById(dummyExec, 'public.users; DROP TABLE users;--', 'user_id', 'u-1'),
    /유효하지 않은 SQL 식별자/,
  );
  await assert.rejects(
    () => softDeleteById(dummyExec, 'public.users', 'user_id OR 1=1', 'u-1'),
    /유효하지 않은 SQL 식별자/,
  );
});

test('0087-02 P0: isDbConnectionError maps PG auth/catalog/pool-exhausted codes and initDbPool attaches error listener', async () => {
  for (const code of ['28P01', '28000', '3D000', '53300', '08003', '08004', 'ECONNRESET', 'EPIPE']) {
    assert.equal(isDbConnectionError({ code }), true, `expected ${code} to be treated as DB connection error`);
  }
  assert.equal(isDbConnectionError({ code: '23505' }), false);
  assert.equal(isDbConnectionError(new Error('generic')), false);

  const pool = initDbPool({
    connectionString: 'postgresql://app_user_dev:pw@127.0.0.1:59999/moabogo_dev',
  });
  assert.ok(pool);
  assert.ok(pool.listenerCount('error') >= 1);

  const origConsoleError = console.error;
  console.error = () => undefined;
  try {
    assert.doesNotThrow(() => {
      pool.emit('error', new Error('simulated idle client disconnect'));
    });
  } finally {
    console.error = origConsoleError;
    await closeDbPool();
  }
});
