import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  buildPiiMaskStatements,
  computeGfsExpiresAt,
  GFS_RETENTION_DAYS,
  runBackupRecord,
  runGfsPrune,
  runPiiMask,
  runRestoreDrill,
} from '../../agentwork/db-ops/db-backup.ts';
import type { DbClient } from '../../agentwork/db-ops/db-client.ts';
import {
  closeOpsDbPool,
  getOpsDbPool,
  initOpsDbPool,
  resolveOpsDatabaseUrl,
} from '../../server/db/pool.ts';
import {
  getDbOpsOverview,
  listBackupCatalog,
  listDdlAuditLogs,
  listMigrationHistory,
  listRestoreDrills,
} from '../../server/repositories/dbOpsRepository.ts';
import type { QueryExecutor } from '../../server/db/repository.ts';

test('GFS retention expiration computes exact day offsets per tier', () => {
  const base = new Date('2026-12-05T00:00:00.000Z');
  for (const [tier, days] of Object.entries(GFS_RETENTION_DAYS)) {
    const expires = computeGfsExpiresAt(tier as keyof typeof GFS_RETENTION_DAYS, base);
    const diffDays = Math.round((expires.getTime() - base.getTime()) / (24 * 60 * 60 * 1000));
    assert.equal(diffDays, days);
  }
});

test('buildPiiMaskStatements produces idempotent MASKED_ updates for _enc columns', () => {
  const stmts = buildPiiMaskStatements([
    { table_name: 'users', column_name: 'two_factor_secret_enc' },
    { table_name: 'vehicles', column_name: 'plate_no_enc' },
  ]);
  assert.equal(stmts.length, 2);
  assert.match(stmts[0], /UPDATE public\."users" SET "two_factor_secret_enc" = 'MASKED_'/);
  assert.match(stmts[0], /NOT LIKE 'MASKED_%'/);
  assert.match(stmts[1], /UPDATE public\."vehicles" SET "plate_no_enc" = 'MASKED_'/);
});

test('runPiiMask blocks prd environment unconditionally', async () => {
  const result = await runPiiMask(process.cwd(), 'prd', { apply: true });
  assert.equal(result.status, 'blocked');
  assert.match(result.markdown, /strictly forbidden on `prd`/);
});

test('runBackupRecord, runGfsPrune, and runRestoreDrill record and verify db_ops rows', async () => {
  const tmpDir = mkdtempSync(join(tmpdir(), 'moabogo-dbops-'));
  writeFileSync(
    join(tmpDir, '.env'),
    'DB_OPS_URL_DEV=postgresql://ops_migrator_dev:secret@localhost:35432/moabogo_dev\n',
  );

  const queries: string[] = [];
  const fakeClient: DbClient = {
    async query<Row = Record<string, unknown>>(sql: string) {
      queries.push(sql);
      if (sql.includes('INSERT INTO db_ops.backup_catalog')) {
        return { rows: [{ id: 101, created_at: '2026-12-05T08:00:00Z' } as unknown as Row] };
      }
      if (sql.includes('FROM db_ops.backup_catalog') && sql.includes('retention_lock_yn = FALSE')) {
        return {
          rows: [
            {
              id: 55,
              backup_type: 'FULL',
              gfs_tier: 'DAILY',
              storage_path: '/var/svc-backups/moabogo/pgbackrest/dev/daily',
              expires_at: '2026-11-01T00:00:00Z',
            } as unknown as Row,
          ],
        };
      }
      if (sql.includes('retention_lock_yn = TRUE')) {
        return { rows: [{ cnt: 2 } as unknown as Row] };
      }
      if (sql.includes('information_schema.tables')) {
        return { rows: [{ public_cnt: 59, ops_cnt: 5 } as unknown as Row] };
      }
      if (sql.includes('FROM db_ops.migration_history')) {
        return { rows: [{ failed_cnt: 0 } as unknown as Row] };
      }
      if (sql.includes('ORDER BY id DESC LIMIT 1')) {
        return { rows: [{ id: 101 } as unknown as Row] };
      }
      if (sql.includes('INSERT INTO db_ops.restore_drill_logs')) {
        return { rows: [{ id: 7, executed_at: '2026-12-05T08:05:00Z' } as unknown as Row] };
      }
      return { rows: [] };
    },
    async end() {},
  };

  try {
    const rec = await runBackupRecord(
      tmpDir,
      'dev',
      { backupType: 'FULL', gfsTier: 'WEEKLY' },
      async () => fakeClient,
    );
    assert.equal(rec.status, 'success');
    assert.equal(rec.data?.id, 101);

    const pruneDry = await runGfsPrune(tmpDir, 'dev', { dryRun: true }, async () => fakeClient);
    assert.equal(pruneDry.status, 'success');
    assert.equal(pruneDry.data?.expiredCount, 1);
    assert.equal(pruneDry.data?.deletedCount, 0);

    const pruneApply = await runGfsPrune(tmpDir, 'dev', { dryRun: false }, async () => fakeClient);
    assert.equal(pruneApply.status, 'success');
    assert.equal(pruneApply.data?.deletedCount, 1);

    const drill = await runRestoreDrill(tmpDir, 'dev', {}, async () => fakeClient);
    assert.equal(drill.status, 'success');
    assert.equal(drill.data?.resultStatus, 'PASS');
    assert.equal(drill.data?.verifiedTableCnt, 59);
    assert.ok(queries.some((q) => q.includes('INSERT INTO db_ops.restore_drill_logs')));
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('opsDbPool isolates DB_OPS_URL without touching app_user pool', async () => {
  assert.equal(
    resolveOpsDatabaseUrl({ MOABOGO_DISABLE_DOTENV: '1' } as unknown as NodeJS.ProcessEnv),
    undefined,
  );
  const pool = initOpsDbPool({
    connectionString: 'postgresql://ops_migrator_dev:pass@127.0.0.1:35432/moabogo_dev',
    env: { MOABOGO_DISABLE_DOTENV: '1' } as unknown as NodeJS.ProcessEnv,
  });
  assert.ok(pool);
  assert.equal(getOpsDbPool(), pool);
  await closeOpsDbPool();
  assert.equal(getOpsDbPool(), null);
});

test('dbOpsRepository queries backup_catalog, restore_drill_logs, migration_history, ddl_audit_logs, and overview', async () => {
  const executor: QueryExecutor = {
    async query<Row = Record<string, unknown>>(sql: string) {
      if (sql.includes('information_schema.tables')) {
        return { rows: [{ public_cnt: 59, ops_cnt: 5 } as unknown as Row], rowCount: 1 };
      }
      if (sql.includes('GROUP BY gfs_tier')) {
        return {
          rows: [{ gfs_tier: 'DAILY', total_count: 3, locked_count: 1 } as unknown as Row],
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
              gfs_tier: 'DAILY',
              storage_path: '/var/svc-backups/moabogo/pgbackrest',
              checksum_sha256: null,
              encryption_key_id: 'pgbackrest-aes256-default',
              retention_lock_yn: false,
              expires_at: null,
              created_at: '2026-12-05T08:00:00Z',
            } as unknown as Row,
          ],
          rowCount: 1,
        };
      }
      if (sql.includes('FROM db_ops.restore_drill_logs')) {
        return {
          rows: [
            {
              id: 1,
              backup_id: 1,
              target_env: 'prd',
              verified_table_cnt: 59,
              checksum_match_yn: true,
              recovery_ms: 420,
              result_status: 'PASS',
              detail_note: 'ok',
              executed_by: 'ops_migrator_prd',
              executed_at: '2026-12-05T08:05:00Z',
            } as unknown as Row,
          ],
          rowCount: 1,
        };
      }
      if (sql.includes('FROM db_ops.migration_history')) {
        return {
          rows: [
            {
              id: 1,
              version: '0001',
              script_type: 'V',
              script_name: 'V0001__baseline_public_data_rbac.sql',
              description: 'baseline',
              checksum_sha256: 'abc',
              executed_by: 'ops_migrator_dev',
              execution_ms: 565,
              success_yn: true,
              executed_at: '2026-12-05T00:00:00Z',
            } as unknown as Row,
          ],
          rowCount: 1,
        };
      }
      if (sql.includes('FROM db_ops.ddl_audit_logs')) {
        return {
          rows: [
            {
              id: 1,
              event_type: 'ddl_command_end',
              command_tag: 'CREATE TABLE',
              object_type: 'table',
              schema_name: 'public',
              object_identity: 'public.users',
              application_name: 'moabogo-db-ops',
              executed_by: 'ops_migrator_dev',
              executed_at: '2026-12-05T00:00:00Z',
            } as unknown as Row,
          ],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    },
  };

  const backups = await listBackupCatalog(executor, { envName: 'prd', limit: 10 });
  assert.equal(backups.length, 1);
  const drills = await listRestoreDrills(executor, { targetEnv: 'prd', limit: 10 });
  assert.equal(drills[0].result_status, 'PASS');
  const migrations = await listMigrationHistory(executor, 10);
  assert.equal(migrations[0].version, '0001');
  const audits = await listDdlAuditLogs(executor, 10);
  assert.equal(audits[0].command_tag, 'CREATE TABLE');

  const overview = await getDbOpsOverview(executor);
  assert.equal(overview.public_table_count, 59);
  assert.equal(overview.db_ops_table_count, 5);
  assert.equal(overview.gfs_summary[0].gfs_tier, 'DAILY');
});
