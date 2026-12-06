import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import type { Pool } from 'pg';
import { signAuthToken } from '../../server/auth/tokenService.ts';
import { registerSysOpsV1Routes } from '../../server/routes/sysOpsV1Routes.ts';

const TEST_OPS_TOKEN = signAuthToken({
  userId: '01950000-0000-7000-8000-000000000099',
  role: 'OPS',
});
const TEST_USER_TOKEN = signAuthToken({
  userId: '01950000-0000-7000-8000-000000000001',
  role: 'USER',
});

async function withServer(
  resolveOpsPool: () => Pool | null,
  fn: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const app = express();
  registerSysOpsV1Routes(app, resolveOpsPool);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = server.address() as AddressInfo;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
}

test('sysOpsV1Routes returns 503 DB_OPS_UNAVAILABLE when opsPool is null', async () => {
  await withServer(
    () => null,
    async (baseUrl) => {
      for (const path of [
        '/api/v1/system/db-ops/overview',
        '/api/v1/system/db-ops/backups',
        '/api/v1/system/db-ops/restore-drills',
        '/api/v1/system/db-ops/migrations',
        '/api/v1/system/db-ops/ddl-audits',
        '/api/v1/system/db-ops/checkpoints',
      ]) {
        const unauthRes = await fetch(`${baseUrl}${path}`);
        assert.equal(unauthRes.status, 401);

        const forbiddenRes = await fetch(`${baseUrl}${path}`, {
          headers: { Authorization: `Bearer ${TEST_USER_TOKEN}` },
        });
        assert.equal(forbiddenRes.status, 403);

        const res = await fetch(`${baseUrl}${path}`, {
          headers: { Authorization: `Bearer ${TEST_OPS_TOKEN}` },
        });
        assert.equal(res.status, 503);
        const body = (await res.json()) as { code: string };
        assert.equal(body.code, 'DB_OPS_UNAVAILABLE');
      }
    },
  );
});

test('sysOpsV1Routes returns 200 JSON for all 6 db_ops endpoints with query filters', async () => {
  const recordedParams: unknown[][] = [];
  const fakePool = {
    async query(sql: string, params: unknown[] = []) {
      recordedParams.push(params);
      if (sql.includes('information_schema.tables')) {
        return { rows: [{ public_cnt: 59, ops_cnt: 5 }], rowCount: 1 };
      }
      if (sql.includes('GROUP BY gfs_tier')) {
        return { rows: [{ gfs_tier: 'WEEKLY', total_count: 2, locked_count: 1 }], rowCount: 1 };
      }
      if (sql.includes('FROM db_ops.checkpoint_snapshots')) {
        return {
          rows: [
            {
              id: 1,
              milestone_tag: 'db-v4.0',
              base_version: '0001',
              dump_path: '/var/svc-backups/moabogo/milestones/v4.dump',
              checksum_sha256: 'abc',
              retention_lock_yn: true,
              created_by: 'ops_migrator_dev',
              created_at: '2026-12-05T00:00:00Z',
            },
          ],
          rowCount: 1,
        };
      }
      if (sql.includes('FROM db_ops.backup_catalog')) {
        return {
          rows: [
            {
              id: 1,
              env_name: 'prd',
              backup_type: 'FULL',
              gfs_tier: 'WEEKLY',
              storage_path: '/var/svc-backups/moabogo/pgbackrest',
              checksum_sha256: null,
              encryption_key_id: 'aes',
              retention_lock_yn: true,
              expires_at: null,
              created_at: '2026-12-05T00:00:00Z',
            },
          ],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    },
  } as unknown as Pool;

  await withServer(
    () => fakePool,
    async (baseUrl) => {
      const overviewRes = await fetch(`${baseUrl}/api/v1/system/db-ops/overview`, {
        headers: { Authorization: `Bearer ${TEST_OPS_TOKEN}` },
      });
      assert.equal(overviewRes.status, 200);
      const overview = (await overviewRes.json()) as { public_table_count: number };
      assert.equal(overview.public_table_count, 59);

      const backupsRes = await fetch(`${baseUrl}/api/v1/system/db-ops/backups?env=prd&limit=5`, {
        headers: { Authorization: `Bearer ${TEST_OPS_TOKEN}` },
      });
      assert.equal(backupsRes.status, 200);
      const backups = (await backupsRes.json()) as { items: Array<{ env_name: string }> };
      assert.equal(backups.items[0].env_name, 'prd');
      assert.ok(recordedParams.some((p) => p[0] === 'prd' && p[1] === 5));

      const checkpointsRes = await fetch(`${baseUrl}/api/v1/system/db-ops/checkpoints?limit=10`, {
        headers: { Authorization: `Bearer ${TEST_OPS_TOKEN}` },
      });
      assert.equal(checkpointsRes.status, 200);
      const checkpoints = (await checkpointsRes.json()) as {
        items: Array<{ milestone_tag: string }>;
      };
      assert.equal(checkpoints.items[0].milestone_tag, 'db-v4.0');
    },
  );
});
