import { createDbClient } from './db-client.ts';
import { loadDbConfig, type DbEnvName } from './db-config.ts';

export interface DbCheckItem {
  name: string;
  status: 'pass' | 'info' | 'blocked';
  detail: string;
}

export interface DbCheckResult {
  status: 'connected' | 'blocked';
  env: DbEnvName;
  checks: DbCheckItem[];
  markdown: string;
}

function formatReport(title: string, checks: DbCheckItem[]): string {
  const lines = [`# ${title}`, '', '| 항목 | 상태 | 상세 |', '| :--- | :---: | :--- |'];
  for (const item of checks) {
    lines.push(`| ${item.name} | ${item.status} | ${item.detail} |`);
  }
  return lines.join('\n');
}

/**
 * Verify PostgreSQL connectivity, server version, schemas, and migration table status.
 */
export async function runDbCheck(repoRoot: string, targetEnv?: string): Promise<DbCheckResult> {
  const loaded = loadDbConfig(repoRoot, targetEnv);
  if (loaded.status === 'blocked' || !loaded.config) {
    const checks: DbCheckItem[] = [
      {
        name: 'config',
        status: 'blocked',
        detail: loaded.reason ?? `missing: ${loaded.missing.join(', ')}`,
      },
    ];
    return {
      status: 'blocked',
      env: loaded.config?.env ?? 'dev',
      checks,
      markdown: formatReport('MoaBogo db-ops check', checks),
    };
  }

  const client = await createDbClient(loaded.config);
  try {
    const infoRes = await client.query<{
      db: string;
      user_name: string;
      server_addr: string | null;
      server_port: number | null;
      version: string;
    }>(`
      SELECT
        current_database() AS db,
        current_user AS user_name,
        inet_server_addr()::text AS server_addr,
        inet_server_port() AS server_port,
        version() AS version
    `);
    const info = infoRes.rows[0];

    const schemaRes = await client.query<{ schema_name: string }>(`
      SELECT schema_name
      FROM information_schema.schemata
      WHERE schema_name IN ('public', 'db_ops', 'data', 'aiagent')
      ORDER BY schema_name
    `);
    const schemas = schemaRes.rows.map((r) => r.schema_name);

    const migRes = await client.query<{ mig_table: string | null }>(`
      SELECT to_regclass('db_ops.migration_history')::text AS mig_table
    `);
    const hasMigrationTable = Boolean(migRes.rows[0]?.mig_table);

    const pubTablesRes = await client.query<{ table_count: number }>(`
      SELECT count(1)::int AS table_count
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_type = 'BASE TABLE'
    `);
    const publicTableCount = pubTablesRes.rows[0]?.table_count ?? 0;

    const checks: DbCheckItem[] = [
      { name: 'environment', status: 'info', detail: loaded.config.env },
      {
        name: 'connection',
        status: 'pass',
        detail: `${loaded.config.host}:${loaded.config.port}/${loaded.config.database}`,
      },
      { name: 'database', status: 'pass', detail: info.db },
      { name: 'user', status: 'pass', detail: info.user_name },
      { name: 'version', status: 'info', detail: info.version.split(' on ')[0] },
      { name: 'schemas', status: 'info', detail: schemas.join(', ') || 'none' },
      { name: 'public_tables', status: 'info', detail: String(publicTableCount) },
      {
        name: 'db_ops.migration_history',
        status: hasMigrationTable ? 'pass' : 'info',
        detail: hasMigrationTable ? 'initialized' : 'not initialized (pending 5P-02 V0001)',
      },
    ];

    return {
      status: 'connected',
      env: loaded.config.env,
      checks,
      markdown: formatReport('MoaBogo db-ops check', checks),
    };
  } finally {
    await client.end();
  }
}
