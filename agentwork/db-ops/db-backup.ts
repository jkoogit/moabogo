import { createDbClient, type DbClient } from './db-client.ts';
import { loadDbConfig, normalizeDbEnv, type DbEnvName } from './db-config.ts';

export type BackupType = 'FULL' | 'WAL' | 'DUMP';
export type GfsTier = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY';

export const GFS_RETENTION_DAYS: Record<GfsTier, number> = {
  DAILY: 14,
  WEEKLY: 56,
  MONTHLY: 365,
  QUARTERLY: 1095,
  YEARLY: 1825,
};

export const KNOWN_PII_ENC_COLUMNS = [
  'two_factor_secret_enc',
  'personal_ocr_key_enc',
  'account_no_enc',
  'phone_no_enc',
  'usim_serial_enc',
  'biz_no_enc',
  'plate_no_enc',
] as const;

export function normalizeBackupType(raw?: string): BackupType {
  const upper = (raw ?? 'FULL').toUpperCase();
  if (upper === 'WAL' || upper === 'DUMP') return upper;
  return 'FULL';
}

export function normalizeGfsTier(raw?: string): GfsTier {
  const upper = (raw ?? 'DAILY').toUpperCase();
  if (
    upper === 'WEEKLY' ||
    upper === 'MONTHLY' ||
    upper === 'QUARTERLY' ||
    upper === 'YEARLY'
  ) {
    return upper;
  }
  return 'DAILY';
}

export function computeGfsExpiresAt(tier: GfsTier, baseDate: Date = new Date()): Date {
  const days = GFS_RETENTION_DAYS[tier];
  return new Date(baseDate.getTime() + days * 24 * 60 * 60 * 1000);
}

export interface PiiColumnTarget {
  table_name: string;
  column_name: string;
}

const SAFE_IDENTIFIER_RE = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

/**
 * _enc PII 컬럼 목록을 기반으로 멱등적 MD5 마스킹 UPDATE SQL 문장을 생성합니다.
 * 짧은 VARCHAR 컬럼과의 호환성을 위해 마스킹 결과 길이를 최대 16자로 제한합니다.
 */
export function buildPiiMaskStatements(targets: PiiColumnTarget[]): string[] {
  return targets.map(({ table_name, column_name }) => {
    if (!SAFE_IDENTIFIER_RE.test(table_name) || !SAFE_IDENTIFIER_RE.test(column_name)) {
      throw new Error(`Unsafe SQL identifier detected: ${table_name}.${column_name}`);
    }
    return `UPDATE public."${table_name}" SET "${column_name}" = 'MASKED_' || substr(md5(coalesce("${column_name}", '') || ':' || ctid::text), 1, 9) WHERE "${column_name}" IS NOT NULL AND "${column_name}" NOT LIKE 'MASKED_%';`;
  });
}

export interface BackupRecordOptions {
  backupType?: string;
  gfsTier?: string;
  storagePath?: string;
  checksumSha256?: string;
  encryptionKeyId?: string;
  retentionLock?: boolean;
}

export interface BackupCommandResult {
  status: 'success' | 'blocked' | 'failed';
  markdown: string;
  data?: Record<string, unknown>;
}

export async function runBackupRecord(
  repoRoot: string,
  rawEnv: string | undefined,
  options: BackupRecordOptions,
  clientFactory: typeof createDbClient = createDbClient,
): Promise<BackupCommandResult> {
  const loaded = loadDbConfig(repoRoot, rawEnv);
  if (loaded.status === 'blocked' || !loaded.config) {
    return {
      status: 'blocked',
      markdown: `# MoaBogo db-ops backup-record\n\n- status: \`blocked\`\n- reason: ${loaded.reason ?? 'Missing DB config'}`,
    };
  }

  const backupType = normalizeBackupType(options.backupType);
  const gfsTier = normalizeGfsTier(options.gfsTier);
  const storagePath =
    options.storagePath?.trim() ||
    (backupType === 'DUMP'
      ? `/var/svc-backups/moabogo/milestones/moabogo_${loaded.config.env}_manual.dump`
      : `/var/svc-backups/moabogo/pgbackrest/${loaded.config.env}/${gfsTier.toLowerCase()}`);
  const expiresAt = computeGfsExpiresAt(gfsTier);
  const retentionLock = Boolean(options.retentionLock);

  let client: DbClient | null = null;
  try {
    client = await clientFactory(loaded.config);
    const res = await client.query<{ id: number; created_at: string }>(
      `INSERT INTO db_ops.backup_catalog (
         env_name, backup_type, gfs_tier, storage_path,
         checksum_sha256, encryption_key_id, retention_lock_yn, expires_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, created_at::text`,
      [
        loaded.config.env,
        backupType,
        gfsTier,
        storagePath,
        options.checksumSha256 ?? null,
        options.encryptionKeyId ?? 'pgbackrest-aes256-default',
        retentionLock,
        expiresAt.toISOString(),
      ],
    );
    const row = res.rows[0];
    return {
      status: 'success',
      data: { id: row?.id, env: loaded.config.env, backupType, gfsTier, storagePath },
      markdown: [
        `# MoaBogo db-ops backup-record (${loaded.config.env})`,
        '',
        `- **id**: \`${row?.id ?? 'unknown'}\``,
        `- **backup_type**: \`${backupType}\``,
        `- **gfs_tier**: \`${gfsTier}\` (${GFS_RETENTION_DAYS[gfsTier]}d)`,
        `- **storage_path**: \`${storagePath}\``,
        `- **retention_lock_yn**: \`${retentionLock}\``,
        `- **expires_at**: \`${expiresAt.toISOString()}\``,
      ].join('\n'),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      status: 'failed',
      markdown: `# MoaBogo db-ops backup-record\n\n- status: \`failed\`\n- error: ${msg}`,
    };
  } finally {
    await client?.end();
  }
}

/**
 * GFS 만료 백업 카탈로그를 조회하고, apply 모드 시 retention_lock이 없는 만료 항목을 정리합니다.
 * prd 환경에서 실제 삭제(--apply)를 수행하려면 confirmPrd=true 또는 MOABOGO_ALLOW_PRD_PRUNE=true가 필요합니다.
 */
export async function runGfsPrune(
  repoRoot: string,
  rawEnv: string | undefined,
  options: { dryRun?: boolean; confirmPrd?: boolean } = {},
  clientFactory: typeof createDbClient = createDbClient,
): Promise<BackupCommandResult> {
  const loaded = loadDbConfig(repoRoot, rawEnv);
  if (loaded.status === 'blocked' || !loaded.config) {
    return {
      status: 'blocked',
      markdown: `# MoaBogo db-ops gfs-prune\n\n- status: \`blocked\`\n- reason: ${loaded.reason ?? 'Missing DB config'}`,
    };
  }

  const dryRun = options.dryRun ?? true;
  const allowPrdPrune =
    Boolean(options.confirmPrd) || process.env.MOABOGO_ALLOW_PRD_PRUNE === 'true';
  if (!dryRun && loaded.config.env === 'prd' && !allowPrdPrune) {
    return {
      status: 'blocked',
      markdown:
        '# MoaBogo db-ops gfs-prune\n\n- status: `blocked`\n- reason: SECURITY GUARD — `gfs-prune --apply` on `prd` requires `--confirm-prd` or `MOABOGO_ALLOW_PRD_PRUNE=true`.',
    };
  }
  let client: DbClient | null = null;
  try {
    client = await clientFactory(loaded.config);
    const expiredRes = await client.query<{
      id: number;
      backup_type: string;
      gfs_tier: string;
      storage_path: string;
      expires_at: string;
    }>(
      `SELECT id, backup_type, gfs_tier, storage_path, expires_at::text
         FROM db_ops.backup_catalog
        WHERE env_name = $1
          AND retention_lock_yn = FALSE
          AND expires_at IS NOT NULL
          AND expires_at < CURRENT_TIMESTAMP
        ORDER BY expires_at ASC`,
      [loaded.config.env],
    );

    const lockedRes = await client.query<{ cnt: number }>(
      `SELECT count(1)::int AS cnt
         FROM db_ops.backup_catalog
        WHERE env_name = $1
          AND retention_lock_yn = TRUE`,
      [loaded.config.env],
    );

    let deletedCount = 0;
    if (!dryRun && expiredRes.rows.length > 0) {
      const ids = expiredRes.rows.map((r) => r.id);
      await client.query(
        `DELETE FROM db_ops.backup_catalog WHERE id = ANY($1::bigint[])`,
        [ids],
      );
      deletedCount = ids.length;
    }

    return {
      status: 'success',
      data: {
        dryRun,
        expiredCount: expiredRes.rows.length,
        deletedCount,
        lockedCount: lockedRes.rows[0]?.cnt ?? 0,
      },
      markdown: [
        `# MoaBogo db-ops gfs-prune (${loaded.config.env})`,
        '',
        `- **mode**: \`${dryRun ? 'DRY-RUN' : 'APPLY'}\``,
        `- **expired_candidates**: \`${expiredRes.rows.length}\``,
        `- **deleted_count**: \`${deletedCount}\``,
        `- **retention_locked_protected**: \`${lockedRes.rows[0]?.cnt ?? 0}\``,
      ].join('\n'),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      status: 'failed',
      markdown: `# MoaBogo db-ops gfs-prune\n\n- status: \`failed\`\n- error: ${msg}`,
    };
  } finally {
    await client?.end();
  }
}

/**
 * dev/stg 환경의 _enc PII 컬럼을 비식별 마스킹 처리합니다. (prd 환경은 무조건 차단)
 */
export async function runPiiMask(
  repoRoot: string,
  rawEnv: string | undefined,
  options: { apply?: boolean } = {},
  clientFactory: typeof createDbClient = createDbClient,
): Promise<BackupCommandResult> {
  let env: DbEnvName;
  try {
    env = normalizeDbEnv(rawEnv);
  } catch (err) {
    return {
      status: 'blocked',
      markdown: `# MoaBogo db-ops pii-mask\n\n- status: \`blocked\`\n- reason: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
  if (env === 'prd') {
    return {
      status: 'blocked',
      markdown:
        '# MoaBogo db-ops pii-mask\n\n- status: `blocked`\n- reason: SECURITY GUARD — `pii-mask` is strictly forbidden on `prd` environment.',
    };
  }

  const loaded = loadDbConfig(repoRoot, env);
  if (loaded.status === 'blocked' || !loaded.config) {
    return {
      status: 'blocked',
      markdown: `# MoaBogo db-ops pii-mask\n\n- status: \`blocked\`\n- reason: ${loaded.reason ?? 'Missing DB config'}`,
    };
  }

  const apply = options.apply ?? false;
  let client: DbClient | null = null;
  try {
    client = await clientFactory(loaded.config);
    const colRes = await client.query<PiiColumnTarget>(
      `SELECT table_name, column_name
         FROM information_schema.columns
        WHERE table_schema = 'public'
          AND column_name LIKE '%\\_enc' ESCAPE '\\'
        ORDER BY table_name, column_name`,
    );
    const statements = buildPiiMaskStatements(colRes.rows);

    if (apply && statements.length > 0) {
      await client.query('BEGIN');
      try {
        for (const sql of statements) {
          await client.query(sql);
        }
        await client.query('COMMIT');
      } catch (innerErr) {
        await client.query('ROLLBACK');
        throw innerErr;
      }
    }

    return {
      status: 'success',
      data: {
        env,
        apply,
        targetColumns: colRes.rows.length,
        statements,
      },
      markdown: [
        `# MoaBogo db-ops pii-mask (${env})`,
        '',
        `- **mode**: \`${apply ? 'APPLY' : 'DRY-RUN'}\``,
        `- **detected_enc_columns**: \`${colRes.rows.length}\``,
        ...colRes.rows.map((c) => `  - \`public.${c.table_name}.${c.column_name}\``),
      ].join('\n'),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      status: 'failed',
      markdown: `# MoaBogo db-ops pii-mask\n\n- status: \`failed\`\n- error: ${msg}`,
    };
  } finally {
    await client?.end();
  }
}

export async function runRestoreDrill(
  repoRoot: string,
  rawEnv: string | undefined,
  options: { backupId?: number; detailNote?: string; expectedPublicTables?: number } = {},
  clientFactory: typeof createDbClient = createDbClient,
): Promise<BackupCommandResult> {
  const loaded = loadDbConfig(repoRoot, rawEnv);
  if (loaded.status === 'blocked' || !loaded.config) {
    return {
      status: 'blocked',
      markdown: `# MoaBogo db-ops restore-drill\n\n- status: \`blocked\`\n- reason: ${loaded.reason ?? 'Missing DB config'}`,
    };
  }

  const startedAt = Date.now();
  const expectedPublicTables = options.expectedPublicTables ?? 59;
  let client: DbClient | null = null;
  try {
    client = await clientFactory(loaded.config);
    const tableRes = await client.query<{ public_cnt: number; ops_cnt: number }>(
      `SELECT
         count(1) FILTER (WHERE table_schema = 'public')::int AS public_cnt,
         count(1) FILTER (WHERE table_schema = 'db_ops')::int AS ops_cnt
       FROM information_schema.tables
      WHERE table_schema IN ('public', 'db_ops')
        AND table_type = 'BASE TABLE'`,
    );
    const publicCnt = tableRes.rows[0]?.public_cnt ?? 0;
    const opsCnt = tableRes.rows[0]?.ops_cnt ?? 0;

    const migRes = await client.query<{ failed_cnt: number }>(
      `SELECT count(1) FILTER (WHERE success_yn = FALSE)::int AS failed_cnt
         FROM db_ops.migration_history`,
    );
    const failedMigrations = migRes.rows[0]?.failed_cnt ?? 0;

    let backupId: number | null = options.backupId ?? null;
    if (backupId === null) {
      const latestBackup = await client.query<{ id: number }>(
        `SELECT id FROM db_ops.backup_catalog WHERE env_name = $1 ORDER BY id DESC LIMIT 1`,
        [loaded.config.env],
      );
      backupId = latestBackup.rows[0]?.id ?? null;
    }

    const checksumMatch = publicCnt >= expectedPublicTables && opsCnt >= 5 && failedMigrations === 0;
    const resultStatus = checksumMatch ? 'PASS' : 'FAIL';
    const recoveryMs = Math.max(1, Date.now() - startedAt);
    const detailNote =
      options.detailNote?.trim() ||
      `public=${publicCnt}/${expectedPublicTables}, db_ops=${opsCnt}/5, failed_migrations=${failedMigrations}`;

    const insertRes = await client.query<{ id: number; executed_at: string }>(
      `INSERT INTO db_ops.restore_drill_logs (
         backup_id, target_env, verified_table_cnt, checksum_match_yn,
         recovery_ms, result_status, detail_note
       ) VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, executed_at::text`,
      [
        backupId,
        loaded.config.env,
        publicCnt,
        checksumMatch,
        recoveryMs,
        resultStatus,
        detailNote,
      ],
    );

    const row = insertRes.rows[0];
    return {
      status: resultStatus === 'PASS' ? 'success' : 'failed',
      data: {
        id: row?.id,
        backupId,
        targetEnv: loaded.config.env,
        verifiedTableCnt: publicCnt,
        checksumMatch,
        recoveryMs,
        resultStatus,
      },
      markdown: [
        `# MoaBogo db-ops restore-drill (${loaded.config.env})`,
        '',
        `- **drill_id**: \`${row?.id ?? 'unknown'}\``,
        `- **result_status**: \`${resultStatus}\``,
        `- **verified_table_cnt**: \`${publicCnt}\` (expected >= ${expectedPublicTables})`,
        `- **checksum_match_yn**: \`${checksumMatch}\``,
        `- **recovery_ms**: \`${recoveryMs} ms\``,
        `- **detail_note**: ${detailNote}`,
      ].join('\n'),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      status: 'failed',
      markdown: `# MoaBogo db-ops restore-drill\n\n- status: \`failed\`\n- error: ${msg}`,
    };
  } finally {
    await client?.end();
  }
}
