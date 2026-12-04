import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createDbClient, type DbClient } from './db-client.ts';
import { loadDbConfig, type DbEnvName } from './db-config.ts';

export type MigrationKind = 'V' | 'U' | 'B';

export interface MigrationFile {
  kind: MigrationKind;
  versionNumber: number;
  version: string;
  scriptName: string;
  description: string;
  filePath: string;
  sql: string;
  checksumSha256: string;
}

export interface MigrationExecutionItem {
  scriptName: string;
  version: string;
  kind: MigrationKind;
  status: 'applied' | 'skipped' | 'rolled_back' | 'blocked' | 'failed';
  checksumSha256: string;
  executionMs: number;
  detail: string;
}

export interface DbMigrateResult {
  status: 'success' | 'blocked' | 'failed';
  env: DbEnvName;
  items: MigrationExecutionItem[];
  markdown: string;
}

const MIGRATION_FILE_RE = /^(V|U|B)(\d+)__([a-zA-Z0-9_.-]+)\.sql$/;

export function normalizeSqlForChecksum(sql: string): string {
  return sql.replace(/\r\n/g, '\n');
}

export function computeSha256(sql: string): string {
  return createHash('sha256').update(normalizeSqlForChecksum(sql), 'utf8').digest('hex');
}

/**
 * Strip single-line and block SQL comments before checking for destructive statements.
 */
export function stripSqlComments(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--[^\r\n]*/g, ' ');
}

export function detectPrdUnsafeStatements(sql: string): string[] {
  const cleaned = stripSqlComments(sql);
  const patterns: Array<{ label: string; regex: RegExp }> = [
    { label: 'DROP TABLE', regex: /\bDROP\s+TABLE\b/i },
    { label: 'DROP SCHEMA', regex: /\bDROP\s+SCHEMA\b/i },
    { label: 'DROP DATABASE', regex: /\bDROP\s+DATABASE\b/i },
    { label: 'TRUNCATE', regex: /\bTRUNCATE\b/i },
  ];
  return patterns.filter((p) => p.regex.test(cleaned)).map((p) => p.label);
}

export function parseMigrationFilename(filename: string): Omit<MigrationFile, 'filePath' | 'sql' | 'checksumSha256'> | null {
  const match = MIGRATION_FILE_RE.exec(filename);
  if (!match) {
    return null;
  }
  const kind = match[1] as MigrationKind;
  const rawNum = match[2];
  const versionNumber = Number.parseInt(rawNum, 10);
  const version = rawNum.padStart(4, '0');
  const description = match[3].replace(/_/g, ' ');
  return {
    kind,
    versionNumber,
    version,
    scriptName: filename,
    description,
  };
}

export function loadMigrationFiles(migrationsDir: string): MigrationFile[] {
  if (!existsSync(migrationsDir)) {
    return [];
  }
  const entries = readdirSync(migrationsDir).sort();
  const parsed: MigrationFile[] = [];
  for (const entry of entries) {
    const meta = parseMigrationFilename(entry);
    if (!meta) {
      continue;
    }
    const filePath = join(migrationsDir, entry);
    const sql = readFileSync(filePath, 'utf8');
    parsed.push({
      ...meta,
      filePath,
      sql,
      checksumSha256: computeSha256(sql),
    });
  }
  return parsed.sort((a, b) => a.versionNumber - b.versionNumber || a.kind.localeCompare(b.kind));
}

function formatMigrateReport(title: string, env: DbEnvName, items: MigrationExecutionItem[]): string {
  const lines = [
    `# ${title} (${env})`,
    '',
    '| 스크립트 | 유형 | 상태 | 소요(ms) | SHA-256 (앞 12자) | 상세 |',
    '| :--- | :---: | :---: | :---: | :---: | :--- |',
  ];
  for (const item of items) {
    lines.push(
      `| ${item.scriptName} | ${item.kind} | ${item.status} | ${item.executionMs} | \`${item.checksumSha256.slice(0, 12)}\` | ${item.detail} |`,
    );
  }
  return lines.join('\n');
}

async function fetchAppliedMigrations(
  client: DbClient,
): Promise<Map<string, { script_name: string; checksum_sha256: string; script_type: string }>> {
  const regRes = await client.query<{ tbl: string | null }>(
    `SELECT to_regclass('db_ops.migration_history')::text AS tbl`,
  );
  if (!regRes.rows[0]?.tbl) {
    return new Map();
  }
  const rowsRes = await client.query<{
    version: string;
    script_type: string;
    script_name: string;
    checksum_sha256: string;
  }>(`
    SELECT version, script_type, script_name, checksum_sha256
    FROM db_ops.migration_history
    WHERE success_yn = TRUE
      AND script_type IN ('V', 'B')
    ORDER BY id ASC
  `);
  const map = new Map<string, { script_name: string; checksum_sha256: string; script_type: string }>();
  for (const row of rowsRes.rows) {
    map.set(row.version, row);
  }
  return map;
}

export async function runDbMigrate(
  repoRoot: string,
  targetEnv?: string,
  options?: { migrationsDir?: string; dryRun?: boolean },
): Promise<DbMigrateResult> {
  const loaded = loadDbConfig(repoRoot, targetEnv);
  if (loaded.status === 'blocked' || !loaded.config) {
    const env = loaded.config?.env ?? 'dev';
    const items: MigrationExecutionItem[] = [
      {
        scriptName: '-',
        version: '-',
        kind: 'V',
        status: 'blocked',
        checksumSha256: '-',
        executionMs: 0,
        detail: loaded.reason ?? `missing: ${loaded.missing.join(', ')}`,
      },
    ];
    return { status: 'blocked', env, items, markdown: formatMigrateReport('MoaBogo db-ops migrate', env, items) };
  }

  const migrationsDir = options?.migrationsDir ?? join(repoRoot, 'db', 'migrations');
  const allFiles = loadMigrationFiles(migrationsDir);
  const forwardFiles = allFiles.filter((f) => f.kind === 'V');

  if (forwardFiles.length === 0) {
    const items: MigrationExecutionItem[] = [
      {
        scriptName: '-',
        version: '-',
        kind: 'V',
        status: 'blocked',
        checksumSha256: '-',
        executionMs: 0,
        detail: `No V*.sql migration files found in ${migrationsDir}`,
      },
    ];
    return {
      status: 'blocked',
      env: loaded.config.env,
      items,
      markdown: formatMigrateReport('MoaBogo db-ops migrate', loaded.config.env, items),
    };
  }

  const client = await createDbClient(loaded.config);
  const items: MigrationExecutionItem[] = [];

  try {
    const applied = await fetchAppliedMigrations(client);

    for (const file of forwardFiles) {
      const existing = applied.get(file.version);
      if (existing) {
        if (existing.checksum_sha256 !== file.checksumSha256) {
          items.push({
            scriptName: file.scriptName,
            version: file.version,
            kind: file.kind,
            status: 'failed',
            checksumSha256: file.checksumSha256,
            executionMs: 0,
            detail: `Checksum mismatch (DB: ${existing.checksum_sha256.slice(0, 12)}, File: ${file.checksumSha256.slice(0, 12)})`,
          });
          return {
            status: 'failed',
            env: loaded.config.env,
            items,
            markdown: formatMigrateReport('MoaBogo db-ops migrate', loaded.config.env, items),
          };
        }
        items.push({
          scriptName: file.scriptName,
          version: file.version,
          kind: file.kind,
          status: 'skipped',
          checksumSha256: file.checksumSha256,
          executionMs: 0,
          detail: 'Already applied (SHA-256 verified)',
        });
        continue;
      }

      if (loaded.config.env === 'prd') {
        const unsafe = detectPrdUnsafeStatements(file.sql);
        if (unsafe.length > 0) {
          items.push({
            scriptName: file.scriptName,
            version: file.version,
            kind: file.kind,
            status: 'blocked',
            checksumSha256: file.checksumSha256,
            executionMs: 0,
            detail: `Blocked in prd environment: destructive SQL detected (${unsafe.join(', ')})`,
          });
          return {
            status: 'blocked',
            env: loaded.config.env,
            items,
            markdown: formatMigrateReport('MoaBogo db-ops migrate', loaded.config.env, items),
          };
        }
      }

      if (options?.dryRun) {
        items.push({
          scriptName: file.scriptName,
          version: file.version,
          kind: file.kind,
          status: 'skipped',
          checksumSha256: file.checksumSha256,
          executionMs: 0,
          detail: 'Dry-run: pending execution',
        });
        continue;
      }

      const startedAt = Date.now();
      try {
        await client.query('BEGIN');
        await client.query(file.sql);
        const executionMs = Date.now() - startedAt;
        await client.query(
          `INSERT INTO db_ops.migration_history (
             version, script_type, script_name, description,
             checksum_sha256, sql_content, executed_by, execution_ms, success_yn
           ) VALUES ($1, $2, $3, $4, $5, $6, CURRENT_USER, $7, TRUE)`,
          [
            file.version,
            file.kind,
            file.scriptName,
            file.description,
            file.checksumSha256,
            normalizeSqlForChecksum(file.sql),
            executionMs,
          ],
        );
        await client.query('COMMIT');
        items.push({
          scriptName: file.scriptName,
          version: file.version,
          kind: file.kind,
          status: 'applied',
          checksumSha256: file.checksumSha256,
          executionMs,
          detail: 'Applied and recorded in db_ops.migration_history',
        });
      } catch (err: unknown) {
        await client.query('ROLLBACK').catch(() => undefined);
        const executionMs = Date.now() - startedAt;
        const message = err instanceof Error ? err.message : String(err);
        items.push({
          scriptName: file.scriptName,
          version: file.version,
          kind: file.kind,
          status: 'failed',
          checksumSha256: file.checksumSha256,
          executionMs,
          detail: message,
        });
        return {
          status: 'failed',
          env: loaded.config.env,
          items,
          markdown: formatMigrateReport('MoaBogo db-ops migrate', loaded.config.env, items),
        };
      }
    }

    return {
      status: 'success',
      env: loaded.config.env,
      items,
      markdown: formatMigrateReport('MoaBogo db-ops migrate', loaded.config.env, items),
    };
  } finally {
    await client.end();
  }
}

export async function runDbRollback(
  repoRoot: string,
  targetVersion: string,
  targetEnv?: string,
  options?: { migrationsDir?: string },
): Promise<DbMigrateResult> {
  const loaded = loadDbConfig(repoRoot, targetEnv);
  if (loaded.status === 'blocked' || !loaded.config) {
    const env = loaded.config?.env ?? 'dev';
    const items: MigrationExecutionItem[] = [
      {
        scriptName: '-',
        version: targetVersion,
        kind: 'U',
        status: 'blocked',
        checksumSha256: '-',
        executionMs: 0,
        detail: loaded.reason ?? `missing: ${loaded.missing.join(', ')}`,
      },
    ];
    return { status: 'blocked', env, items, markdown: formatMigrateReport('MoaBogo db-ops rollback', env, items) };
  }

  if (loaded.config.env !== 'dev') {
    const items: MigrationExecutionItem[] = [
      {
        scriptName: '-',
        version: targetVersion,
        kind: 'U',
        status: 'blocked',
        checksumSha256: '-',
        executionMs: 0,
        detail: `Undo (U) rollback is strictly forbidden in '${loaded.config.env}' environment (allowed in dev only)`,
      },
    ];
    return {
      status: 'blocked',
      env: loaded.config.env,
      items,
      markdown: formatMigrateReport('MoaBogo db-ops rollback', loaded.config.env, items),
    };
  }

  const normalizedVer = targetVersion.replace(/^[VUBvub]/, '').padStart(4, '0');
  const migrationsDir = options?.migrationsDir ?? join(repoRoot, 'db', 'migrations');
  const undoFile = loadMigrationFiles(migrationsDir).find(
    (f) => f.kind === 'U' && f.version === normalizedVer,
  );

  if (!undoFile) {
    const items: MigrationExecutionItem[] = [
      {
        scriptName: `U${normalizedVer}__*.sql`,
        version: normalizedVer,
        kind: 'U',
        status: 'failed',
        checksumSha256: '-',
        executionMs: 0,
        detail: `Undo script for version ${normalizedVer} not found in ${migrationsDir}`,
      },
    ];
    return {
      status: 'failed',
      env: loaded.config.env,
      items,
      markdown: formatMigrateReport('MoaBogo db-ops rollback', loaded.config.env, items),
    };
  }

  const client = await createDbClient(loaded.config);
  const startedAt = Date.now();
  try {
    await client.query('BEGIN');
    await client.query(undoFile.sql);
    const executionMs = Date.now() - startedAt;

    const regRes = await client.query<{ tbl: string | null }>(
      `SELECT to_regclass('db_ops.migration_history')::text AS tbl`,
    );
    if (regRes.rows[0]?.tbl) {
      await client.query(
        `INSERT INTO db_ops.migration_history (
           version, script_type, script_name, description,
           checksum_sha256, sql_content, executed_by, execution_ms, success_yn
         ) VALUES ($1, 'U', $2, $3, $4, $5, CURRENT_USER, $6, TRUE)`,
        [
          undoFile.version,
          undoFile.scriptName,
          undoFile.description,
          undoFile.checksumSha256,
          normalizeSqlForChecksum(undoFile.sql),
          executionMs,
        ],
      );
    }
    await client.query('COMMIT');
    const items: MigrationExecutionItem[] = [
      {
        scriptName: undoFile.scriptName,
        version: undoFile.version,
        kind: 'U',
        status: 'rolled_back',
        checksumSha256: undoFile.checksumSha256,
        executionMs,
        detail: 'Undo script executed in dev environment',
      },
    ];
    return {
      status: 'success',
      env: loaded.config.env,
      items,
      markdown: formatMigrateReport('MoaBogo db-ops rollback', loaded.config.env, items),
    };
  } catch (err: unknown) {
    await client.query('ROLLBACK').catch(() => undefined);
    const executionMs = Date.now() - startedAt;
    const message = err instanceof Error ? err.message : String(err);
    const items: MigrationExecutionItem[] = [
      {
        scriptName: undoFile.scriptName,
        version: undoFile.version,
        kind: 'U',
        status: 'failed',
        checksumSha256: undoFile.checksumSha256,
        executionMs,
        detail: message,
      },
    ];
    return {
      status: 'failed',
      env: loaded.config.env,
      items,
      markdown: formatMigrateReport('MoaBogo db-ops rollback', loaded.config.env, items),
    };
  } finally {
    await client.end();
  }
}
