import { join } from 'node:path';
import { createDbClient } from './db-client.ts';
import { loadDbConfig, type DbEnvName } from './db-config.ts';
import { loadMigrationFiles } from './db-migrate.ts';

export interface DbValidateItem {
  name: string;
  status: 'pass' | 'warn' | 'fail' | 'info' | 'blocked';
  detail: string;
}

export interface DbValidateResult {
  status: 'valid' | 'invalid' | 'blocked';
  env: DbEnvName;
  checks: DbValidateItem[];
  markdown: string;
}

function formatValidateReport(title: string, env: DbEnvName, checks: DbValidateItem[]): string {
  const lines = [`# ${title} (${env})`, '', '| 검증 항목 | 상태 | 상세 |', '| :--- | :---: | :--- |'];
  for (const item of checks) {
    lines.push(`| ${item.name} | ${item.status} | ${item.detail} |`);
  }
  return lines.join('\n');
}

/**
 * Validate migration checksums, public/data schema tables, ddl_command_end trigger,
 * and untracked manual DDLs in db_ops.ddl_audit_logs.
 */
export async function runDbValidate(
  repoRoot: string,
  targetEnv?: string,
  options?: { migrationsDir?: string },
): Promise<DbValidateResult> {
  const loaded = loadDbConfig(repoRoot, targetEnv);
  if (loaded.status === 'blocked' || !loaded.config) {
    const env = loaded.config?.env ?? 'dev';
    const checks: DbValidateItem[] = [
      {
        name: 'config',
        status: 'blocked',
        detail: loaded.reason ?? `missing: ${loaded.missing.join(', ')}`,
      },
    ];
    return {
      status: 'blocked',
      env,
      checks,
      markdown: formatValidateReport('MoaBogo db-ops validate', env, checks),
    };
  }

  const migrationsDir = options?.migrationsDir ?? join(repoRoot, 'db', 'migrations');
  const localForwardFiles = loadMigrationFiles(migrationsDir).filter((f) => f.kind === 'V');
  const localMap = new Map(localForwardFiles.map((f) => [f.version, f]));

  const client = await createDbClient(loaded.config);
  const checks: DbValidateItem[] = [];
  let hasFailure = false;

  try {
    const migTableRes = await client.query<{ tbl: string | null }>(
      `SELECT to_regclass('db_ops.migration_history')::text AS tbl`,
    );
    if (!migTableRes.rows[0]?.tbl) {
      checks.push({
        name: 'db_ops.migration_history',
        status: 'fail',
        detail: 'Table db_ops.migration_history does not exist (run db:migrate first)',
      });
      return {
        status: 'invalid',
        env: loaded.config.env,
        checks,
        markdown: formatValidateReport('MoaBogo db-ops validate', loaded.config.env, checks),
      };
    }

    const historyRes = await client.query<{
      version: string;
      script_name: string;
      checksum_sha256: string;
      executed_at: string;
    }>(`
      SELECT version, script_name, checksum_sha256, executed_at::text
      FROM db_ops.migration_history
      WHERE success_yn = TRUE AND script_type = 'V'
      ORDER BY version ASC
    `);

    const appliedVersions = new Set<string>();
    for (const row of historyRes.rows) {
      appliedVersions.add(row.version);
      const local = localMap.get(row.version);
      if (!local) {
        hasFailure = true;
        checks.push({
          name: `migration:${row.version}`,
          status: 'fail',
          detail: `Applied script '${row.script_name}' missing from ${migrationsDir}`,
        });
      } else if (local.checksumSha256 !== row.checksum_sha256) {
        hasFailure = true;
        checks.push({
          name: `migration:${row.version}`,
          status: 'fail',
          detail: `SHA-256 mismatch for ${row.script_name} (DB=${row.checksum_sha256.slice(0, 12)}, Local=${local.checksumSha256.slice(0, 12)})`,
        });
      } else {
        checks.push({
          name: `migration:${row.version}`,
          status: 'pass',
          detail: `${row.script_name} verified (SHA-256 ${row.checksum_sha256.slice(0, 12)})`,
        });
      }
    }

    const pending = localForwardFiles.filter((f) => !appliedVersions.has(f.version));
    if (pending.length > 0) {
      checks.push({
        name: 'pending_migrations',
        status: 'warn',
        detail: `${pending.length} pending: ${pending.map((p) => p.scriptName).join(', ')}`,
      });
    } else {
      checks.push({
        name: 'pending_migrations',
        status: 'pass',
        detail: '0 pending migrations',
      });
    }

    const tableCountsRes = await client.query<{ table_schema: string; cnt: number }>(`
      SELECT table_schema, count(1)::int AS cnt
      FROM information_schema.tables
      WHERE table_schema IN ('public', 'db_ops')
        AND table_type = 'BASE TABLE'
      GROUP BY table_schema
    `);
    const counts = new Map(tableCountsRes.rows.map((r) => [r.table_schema, r.cnt]));
    const publicCount = counts.get('public') ?? 0;
    const opsCount = counts.get('db_ops') ?? 0;

    checks.push({
      name: 'public_tables',
      status: publicCount >= 59 ? 'pass' : 'fail',
      detail: `${publicCount} / 59 expected`,
    });
    if (publicCount < 59) hasFailure = true;

    checks.push({
      name: 'db_ops_tables',
      status: opsCount >= 5 ? 'pass' : 'fail',
      detail: `${opsCount} / 5 expected`,
    });
    if (opsCount < 5) hasFailure = true;

    const triggerRes = await client.query<{ evtname: string; evtenabled: string }>(`
      SELECT evtname, evtenabled::text
      FROM pg_event_trigger
      WHERE evtname = 'trg_moabogo_ddl_audit'
    `);
    const trig = triggerRes.rows[0];
    if (trig && trig.evtenabled !== 'D') {
      checks.push({
        name: 'ddl_event_trigger',
        status: 'pass',
        detail: `trg_moabogo_ddl_audit active (mode=${trig.evtenabled})`,
      });
    } else {
      hasFailure = true;
      checks.push({
        name: 'ddl_event_trigger',
        status: 'fail',
        detail: 'trg_moabogo_ddl_audit missing or disabled',
      });
    }

    const auditRes = await client.query<{ total_cnt: number; external_cnt: number }>(`
      SELECT
        count(1)::int AS total_cnt,
        count(1) FILTER (WHERE application_name IS DISTINCT FROM 'moabogo-db-ops')::int AS external_cnt
      FROM db_ops.ddl_audit_logs
    `);
    const audit = auditRes.rows[0];
    checks.push({
      name: 'ddl_audit_logs',
      status: (audit?.external_cnt ?? 0) > 0 ? 'warn' : 'pass',
      detail: `total=${audit?.total_cnt ?? 0}, non_db_ops=${audit?.external_cnt ?? 0}`,
    });

    return {
      status: hasFailure ? 'invalid' : 'valid',
      env: loaded.config.env,
      checks,
      markdown: formatValidateReport('MoaBogo db-ops validate', loaded.config.env, checks),
    };
  } finally {
    await client.end();
  }
}

export async function runDbHistory(repoRoot: string, targetEnv?: string): Promise<{ status: 'ok' | 'blocked'; markdown: string }> {
  const loaded = loadDbConfig(repoRoot, targetEnv);
  if (loaded.status === 'blocked' || !loaded.config) {
    return {
      status: 'blocked',
      markdown: `# MoaBogo db-ops history\n\n- blocked: ${loaded.reason ?? loaded.missing.join(', ')}`,
    };
  }

  const client = await createDbClient(loaded.config);
  try {
    const migTableRes = await client.query<{ tbl: string | null }>(
      `SELECT to_regclass('db_ops.migration_history')::text AS tbl`,
    );
    if (!migTableRes.rows[0]?.tbl) {
      return {
        status: 'ok',
        markdown: `# MoaBogo db-ops history (${loaded.config.env})\n\n- \`db_ops.migration_history\` is not initialized yet.`,
      };
    }

    const migRows = await client.query<{
      id: number;
      version: string;
      script_type: string;
      script_name: string;
      checksum_sha256: string;
      executed_by: string;
      execution_ms: number;
      success_yn: boolean;
      executed_at: string;
    }>(`
      SELECT id, version, script_type, script_name, checksum_sha256, executed_by, execution_ms, success_yn, executed_at::text
      FROM db_ops.migration_history
      ORDER BY id DESC
      LIMIT 20
    `);

    const ddlRows = await client.query<{
      id: number;
      command_tag: string;
      object_type: string | null;
      object_identity: string | null;
      application_name: string | null;
      executed_by: string;
      executed_at: string;
    }>(`
      SELECT id, command_tag, object_type, object_identity, application_name, executed_by, executed_at::text
      FROM db_ops.ddl_audit_logs
      ORDER BY id DESC
      LIMIT 15
    `);

    const lines = [
      `# MoaBogo db-ops history (${loaded.config.env})`,
      '',
      '## 1. db_ops.migration_history (최근 20건)',
      '',
      '| ID | 버전 | 유형 | 스크립트 | SHA-256 | 실행자 | 소요(ms) | 성공 | 실행일시 |',
      '| :---: | :---: | :---: | :--- | :---: | :---: | :---: | :---: | :--- |',
    ];
    for (const r of migRows.rows) {
      lines.push(
        `| ${r.id} | ${r.version} | ${r.script_type} | ${r.script_name} | \`${r.checksum_sha256.slice(0, 12)}\` | ${r.executed_by} | ${r.execution_ms} | ${r.success_yn} | ${r.executed_at} |`,
      );
    }

    lines.push(
      '',
      '## 2. db_ops.ddl_audit_logs (최근 15건)',
      '',
      '| ID | 명령 태그 | 객체 유형 | 객체 식별자 | 앱 | 실행자 | 실행일시 |',
      '| :---: | :--- | :--- | :--- | :--- | :---: | :--- |',
    );
    for (const d of ddlRows.rows) {
      lines.push(
        `| ${d.id} | ${d.command_tag} | ${d.object_type ?? '-'} | ${d.object_identity ?? '-'} | ${d.application_name ?? '-'} | ${d.executed_by} | ${d.executed_at} |`,
      );
    }

    return { status: 'ok', markdown: lines.join('\n') };
  } finally {
    await client.end();
  }
}
