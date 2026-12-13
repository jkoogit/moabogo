import type { QueryExecutor } from '../db/repository';

export interface BackupCatalogRow {
  id: number;
  env_name: 'dev' | 'stg' | 'prd';
  backup_type: 'FULL' | 'WAL' | 'DUMP';
  gfs_tier: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY';
  storage_path: string;
  checksum_sha256: string | null;
  encryption_key_id: string | null;
  retention_lock_yn: boolean;
  expires_at: string | null;
  created_at: string;
}

export interface RestoreDrillLogRow {
  id: number;
  backup_id: number | null;
  target_env: 'dev' | 'stg' | 'prd';
  verified_table_cnt: number;
  checksum_match_yn: boolean;
  recovery_ms: number;
  result_status: 'PASS' | 'FAIL';
  detail_note: string | null;
  executed_by: string;
  executed_at: string;
}

export interface MigrationHistoryRow {
  id: number;
  version: string;
  script_type: 'V' | 'U' | 'B';
  script_name: string;
  description: string;
  checksum_sha256: string;
  executed_by: string;
  execution_ms: number;
  success_yn: boolean;
  executed_at: string;
}

export interface DdlAuditLogRow {
  id: number;
  event_type: string;
  command_tag: string;
  object_type: string | null;
  schema_name: string | null;
  object_identity: string | null;
  application_name: string | null;
  executed_by: string;
  executed_at: string;
}

export interface CheckpointSnapshotRow {
  id: number;
  milestone_tag: string;
  base_version: string;
  dump_path: string;
  checksum_sha256: string | null;
  retention_lock_yn: boolean;
  created_by: string;
  created_at: string;
}

export interface GfsTierSummaryRow {
  gfs_tier: string;
  total_count: number;
  locked_count: number;
}

export interface DbOpsOverview {
  public_table_count: number;
  db_ops_table_count: number;
  gfs_summary: GfsTierSummaryRow[];
  recent_backups: BackupCatalogRow[];
  recent_drills: RestoreDrillLogRow[];
  recent_migrations: MigrationHistoryRow[];
  recent_ddl_audits: DdlAuditLogRow[];
}

function clampLimit(raw?: number, fallback = 20): number {
  if (!Number.isInteger(raw) || !raw || raw <= 0) return fallback;
  return Math.min(raw, 100);
}

export async function listBackupCatalog(
  executor: QueryExecutor,
  options: { envName?: string; limit?: number } = {},
): Promise<BackupCatalogRow[]> {
  const limit = clampLimit(options.limit, 20);
  const params: unknown[] = [];
  let whereSql = '';
  if (options.envName && ['dev', 'stg', 'prd'].includes(options.envName)) {
    params.push(options.envName);
    whereSql = `WHERE env_name = $1`;
  }
  params.push(limit);
  const res = await executor.query<BackupCatalogRow>(
    `SELECT id::int, env_name, backup_type, gfs_tier, storage_path,
            checksum_sha256, encryption_key_id, retention_lock_yn,
            expires_at::text, created_at::text
       FROM db_ops.backup_catalog
       ${whereSql}
      ORDER BY id DESC
      LIMIT $${params.length}`,
    params,
  );
  return res.rows;
}

export async function listRestoreDrills(
  executor: QueryExecutor,
  options: { targetEnv?: string; limit?: number } = {},
): Promise<RestoreDrillLogRow[]> {
  const limit = clampLimit(options.limit, 20);
  const params: unknown[] = [];
  let whereSql = '';
  if (options.targetEnv && ['dev', 'stg', 'prd'].includes(options.targetEnv)) {
    params.push(options.targetEnv);
    whereSql = `WHERE target_env = $1`;
  }
  params.push(limit);
  const res = await executor.query<RestoreDrillLogRow>(
    `SELECT id::int, backup_id::int, target_env, verified_table_cnt,
            checksum_match_yn, recovery_ms, result_status, detail_note,
            executed_by, executed_at::text
       FROM db_ops.restore_drill_logs
       ${whereSql}
      ORDER BY id DESC
      LIMIT $${params.length}`,
    params,
  );
  return res.rows;
}

export async function listMigrationHistory(
  executor: QueryExecutor,
  limit?: number,
): Promise<MigrationHistoryRow[]> {
  const res = await executor.query<MigrationHistoryRow>(
    `SELECT id::int, version, script_type, script_name, description,
            checksum_sha256, executed_by, execution_ms, success_yn, executed_at::text
       FROM db_ops.migration_history
      ORDER BY id DESC
      LIMIT $1`,
    [clampLimit(limit, 20)],
  );
  return res.rows;
}

export async function listDdlAuditLogs(
  executor: QueryExecutor,
  limit?: number,
): Promise<DdlAuditLogRow[]> {
  const res = await executor.query<DdlAuditLogRow>(
    `SELECT id::int, event_type, command_tag, object_type, schema_name,
            object_identity, application_name, executed_by, executed_at::text
       FROM db_ops.ddl_audit_logs
      ORDER BY id DESC
      LIMIT $1`,
    [clampLimit(limit, 20)],
  );
  return res.rows;
}

export async function listCheckpointSnapshots(
  executor: QueryExecutor,
  limit?: number,
): Promise<CheckpointSnapshotRow[]> {
  const res = await executor.query<CheckpointSnapshotRow>(
    `SELECT id::int, milestone_tag, base_version, dump_path, checksum_sha256,
            retention_lock_yn, created_by, created_at::text
       FROM db_ops.checkpoint_snapshots
      ORDER BY id DESC
      LIMIT $1`,
    [clampLimit(limit, 20)],
  );
  return res.rows;
}

export async function getDbOpsOverview(executor: QueryExecutor): Promise<DbOpsOverview> {
  const [tableCountRes, gfsRes, recentBackups, recentDrills, recentMigrations, recentDdlAudits] =
    await Promise.all([
      executor.query<{ public_cnt: number; ops_cnt: number }>(
        `SELECT
           count(1) FILTER (WHERE table_schema = 'public')::int AS public_cnt,
           count(1) FILTER (WHERE table_schema = 'db_ops')::int AS ops_cnt
         FROM information_schema.tables
        WHERE table_schema IN ('public', 'db_ops')
          AND table_type = 'BASE TABLE'`,
      ),
      executor.query<GfsTierSummaryRow>(
        `SELECT gfs_tier,
                count(1)::int AS total_count,
                count(1) FILTER (WHERE retention_lock_yn = TRUE)::int AS locked_count
           FROM db_ops.backup_catalog
          GROUP BY gfs_tier
          ORDER BY gfs_tier ASC`,
      ),
      listBackupCatalog(executor, { limit: 10 }),
      listRestoreDrills(executor, { limit: 10 }),
      listMigrationHistory(executor, 10),
      listDdlAuditLogs(executor, 10),
    ]);

  return {
    public_table_count: tableCountRes.rows[0]?.public_cnt ?? 0,
    db_ops_table_count: tableCountRes.rows[0]?.ops_cnt ?? 0,
    gfs_summary: gfsRes.rows,
    recent_backups: recentBackups,
    recent_drills: recentDrills,
    recent_migrations: recentMigrations,
    recent_ddl_audits: recentDdlAudits,
  };
}
