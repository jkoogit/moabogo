import { join } from 'node:path';
import { createDbClient, type DbClient } from './db-client.ts';
import { loadDbConfig, readDotEnv, type DbConfig, type DbEnvName } from './db-config.ts';
import { computeEffectiveAppliedMigrations, loadMigrationFiles } from './db-migrate.ts';

export const EXPECTED_PUBLIC_TABLE_COUNT = 59;
export const EXPECTED_DB_OPS_TABLE_COUNT = 5;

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

export interface DbValidateOptions {
  migrationsDir?: string;
  targetSchema?: string;
  maxVersion?: string;
}

const SAFE_SCHEMA_REGEX = /^[a-z_][a-z0-9_]*$/i;

export function resolveValidateOptions(
  repoRoot: string,
  env: DbEnvName,
  options?: DbValidateOptions,
  procEnv: NodeJS.ProcessEnv = process.env,
): { targetSchema: string; maxVersion?: string } {
  const dotEnv = readDotEnv(join(repoRoot, '.env'));
  const agentEnv = readDotEnv(join(repoRoot, 'agentwork', '.agent-env'));
  const merged = { ...dotEnv, ...agentEnv, ...procEnv };
  const suffix = env.toUpperCase();

  const rawSchema =
    options?.targetSchema?.trim() ||
    merged[`DB_SCHEMA_${suffix}`]?.trim() ||
    merged.DB_SCHEMA?.trim() ||
    'public';

  if (!SAFE_SCHEMA_REGEX.test(rawSchema)) {
    throw new Error(`유효하지 않은 스키마명입니다: ${rawSchema}`);
  }

  const rawMaxVer =
    options?.maxVersion?.trim() ||
    merged[`DB_MAX_VERSION_${suffix}`]?.trim() ||
    undefined;

  const maxVersion = rawMaxVer ? rawMaxVer.replace(/^V/i, '').padStart(4, '0') : undefined;
  return { targetSchema: rawSchema, maxVersion };
}

/**
 * Validate migration checksums, target/public & db_ops schema tables, ddl_command_end trigger,
 * and untracked manual DDLs in db_ops.ddl_audit_logs.
 */
export async function runDbValidate(
  repoRoot: string,
  targetEnv?: string,
  options?: DbValidateOptions,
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

  const { targetSchema, maxVersion } = resolveValidateOptions(
    repoRoot,
    loaded.config.env,
    options,
  );
  const migrationsDir = options?.migrationsDir ?? join(repoRoot, 'db', 'migrations');
  const allForwardFiles = loadMigrationFiles(migrationsDir).filter((f) => f.kind === 'V');
  const localForwardFiles = maxVersion
    ? allForwardFiles.filter((f) => f.version <= maxVersion)
    : allForwardFiles;
  const localMap = new Map(localForwardFiles.map((f) => [f.version, f]));

  const client = await createDbClient(loaded.config);
  const checks: DbValidateItem[] = [];
  let hasFailure = false;

  if (maxVersion) {
    checks.push({
      name: 'version_cap',
      status: 'info',
      detail: `Validating up to V${maxVersion} (${localForwardFiles.length}/${allForwardFiles.length} local scripts)`,
    });
  }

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
      script_type: string;
      script_name: string;
      checksum_sha256: string;
      executed_at: string;
    }>(`
      SELECT version, script_type, script_name, checksum_sha256, executed_at::text
      FROM db_ops.migration_history
      WHERE success_yn = TRUE AND script_type IN ('V', 'B', 'U')
      ORDER BY id ASC
    `);

    const effectiveApplied = computeEffectiveAppliedMigrations(historyRes.rows);
    const appliedVersions = new Set<string>();
    for (const row of effectiveApplied.values()) {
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

    const tableCountsRes = await client.query<{ table_schema: string; cnt: number }>(
      `SELECT table_schema, count(1)::int AS cnt
         FROM information_schema.tables
        WHERE table_schema IN ($1, 'db_ops')
          AND table_type = 'BASE TABLE'
        GROUP BY table_schema`,
      [targetSchema],
    );
    const counts = new Map(tableCountsRes.rows.map((r) => [r.table_schema, r.cnt]));
    const targetTableCount = counts.get(targetSchema) ?? 0;
    const opsCount = counts.get('db_ops') ?? 0;

    checks.push({
      name: `${targetSchema}_tables`,
      status: targetTableCount >= EXPECTED_PUBLIC_TABLE_COUNT ? 'pass' : 'fail',
      detail: `${targetTableCount} / ${EXPECTED_PUBLIC_TABLE_COUNT} expected`,
    });
    if (targetTableCount < EXPECTED_PUBLIC_TABLE_COUNT) hasFailure = true;

    checks.push({
      name: 'db_ops_tables',
      status: opsCount >= EXPECTED_DB_OPS_TABLE_COUNT ? 'pass' : 'fail',
      detail: `${opsCount} / ${EXPECTED_DB_OPS_TABLE_COUNT} expected`,
    });
    if (opsCount < EXPECTED_DB_OPS_TABLE_COUNT) hasFailure = true;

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

async function runAppRoleChecks(
  client: DbClient,
  appRole: string,
  checks: DbValidateItem[],
): Promise<boolean> {
  let hasFailure = false;
  await client.query('BEGIN');
  try {
    await client.query('SAVEPOINT sp_app_select_public');
    try {
      const res = await client.query<{ cnt: number }>('SELECT count(1)::int AS cnt FROM public.sys_code_groups');
      checks.push({
        name: `${appRole}:public_select`,
        status: 'pass',
        detail: `allowed (sys_code_groups=${res.rows[0]?.cnt ?? 0})`,
      });
    } catch (err: unknown) {
      await client.query('ROLLBACK TO SAVEPOINT sp_app_select_public');
      hasFailure = true;
      checks.push({
        name: `${appRole}:public_select`,
        status: 'fail',
        detail: err instanceof Error ? err.message : String(err),
      });
    }

    await client.query('SAVEPOINT sp_app_select_ops');
    try {
      await client.query('SELECT count(1) FROM db_ops.migration_history');
      hasFailure = true;
      checks.push({
        name: `${appRole}:db_ops_blocked`,
        status: 'fail',
        detail: 'SECURITY BREACH: app_user was able to read db_ops.migration_history',
      });
    } catch (err: unknown) {
      await client.query('ROLLBACK TO SAVEPOINT sp_app_select_ops');
      checks.push({
        name: `${appRole}:db_ops_blocked`,
        status: 'pass',
        detail: `blocked as expected (${err instanceof Error ? err.message : String(err)})`,
      });
    }

    await client.query('SAVEPOINT sp_app_ddl_public');
    try {
      await client.query('CREATE TABLE public._rbac_probe_tmp (id int)');
      hasFailure = true;
      checks.push({
        name: `${appRole}:public_ddl_blocked`,
        status: 'fail',
        detail: 'SECURITY BREACH: app_user was able to CREATE TABLE in public',
      });
    } catch (err: unknown) {
      await client.query('ROLLBACK TO SAVEPOINT sp_app_ddl_public');
      checks.push({
        name: `${appRole}:public_ddl_blocked`,
        status: 'pass',
        detail: `blocked as expected (${err instanceof Error ? err.message : String(err)})`,
      });
    }
  } finally {
    await client.query('ROLLBACK').catch(() => undefined);
  }
  return hasFailure;
}

function tryLoadDirectAppConfig(repoRoot: string, env: DbEnvName): DbConfig | null {
  if (env !== 'dev') return null;
  const fileEnv = readDotEnv(join(repoRoot, '.env'));
  const rawUrl = process.env.DATABASE_URL ?? fileEnv.DATABASE_URL;
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    const user = decodeURIComponent(parsed.username || '');
    if (user !== `app_user_${env}`) return null;
    return {
      env,
      host: parsed.hostname,
      port: parsed.port ? Number(parsed.port) : 5432,
      database: decodeURIComponent(parsed.pathname.replace(/^\//, '')),
      user,
      password: decodeURIComponent(parsed.password || ''),
      ssl: parsed.searchParams.get('sslmode') === 'require' || parsed.searchParams.get('sslmode') === 'verify-full',
    };
  } catch {
    return null;
  }
}

export async function runDbVerifyRbac(repoRoot: string, targetEnv?: string): Promise<DbValidateResult> {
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
      markdown: formatValidateReport('MoaBogo db-ops verify-rbac', env, checks),
    };
  }

  const env = loaded.config.env;
  const opsRole = `ops_migrator_${env}`;
  const appRole = `app_user_${env}`;
  const client = await createDbClient(loaded.config);
  const checks: DbValidateItem[] = [];
  let hasFailure = false;

  try {
    const rolesRes = await client.query<{ rolname: string }>(
      `SELECT rolname FROM pg_roles WHERE rolname = ANY($1) ORDER BY rolname`,
      [[opsRole, appRole]],
    );
    const foundRoles = new Set(rolesRes.rows.map((r) => r.rolname));
    checks.push({
      name: `role:${opsRole}`,
      status: foundRoles.has(opsRole) ? 'pass' : 'fail',
      detail: foundRoles.has(opsRole) ? 'exists' : 'missing (run db/scripts/261205_01_bootstrap_roles.sql)',
    });
    checks.push({
      name: `role:${appRole}`,
      status: foundRoles.has(appRole) ? 'pass' : 'fail',
      detail: foundRoles.has(appRole) ? 'exists' : 'missing (run db/scripts/261205_01_bootstrap_roles.sql)',
    });

    if (!foundRoles.has(opsRole) || !foundRoles.has(appRole)) {
      return {
        status: 'invalid',
        env,
        checks,
        markdown: formatValidateReport('MoaBogo db-ops verify-rbac', env, checks),
      };
    }

    let canSetAppRole = true;
    await client.query('BEGIN');
    try {
      await client.query(`SET LOCAL ROLE ${appRole}`);
    } catch {
      canSetAppRole = false;
      await client.query('ROLLBACK').catch(() => undefined);
    }

    if (canSetAppRole) {
      await client.query('ROLLBACK').catch(() => undefined);
      await client.query('BEGIN');
      try {
        await client.query(`SET LOCAL ROLE ${appRole}`);
        if (await runAppRoleChecks(client, appRole, checks)) {
          hasFailure = true;
        }
      } finally {
        await client.query('ROLLBACK').catch(() => undefined);
      }
    } else {
      const directAppCfg = tryLoadDirectAppConfig(repoRoot, env);
      if (directAppCfg) {
        const appClient = await createDbClient(directAppCfg);
        try {
          if (await runAppRoleChecks(appClient, appRole, checks)) {
            hasFailure = true;
          }
        } finally {
          await appClient.end();
        }
      } else {
        checks.push({
          name: `${appRole}:boundaries`,
          status: 'info',
          detail: `Skipped SET ROLE (non-superuser ${loaded.config.user}); configure DATABASE_URL with ${appRole} for direct verification`,
        });
      }
    }

    try {
      const res = await client.query<{ cnt: number }>('SELECT count(1)::int AS cnt FROM db_ops.migration_history');
      checks.push({
        name: `${opsRole}:db_ops_read`,
        status: 'pass',
        detail: `allowed (migration_history=${res.rows[0]?.cnt ?? 0})`,
      });
    } catch (err: unknown) {
      hasFailure = true;
      checks.push({
        name: `${opsRole}:db_ops_read`,
        status: 'fail',
        detail: err instanceof Error ? err.message : String(err),
      });
    }

    return {
      status: hasFailure ? 'invalid' : 'valid',
      env,
      checks,
      markdown: formatValidateReport('MoaBogo db-ops verify-rbac', env, checks),
    };
  } finally {
    await client.end();
  }
}
