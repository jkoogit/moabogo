import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pool, type PoolConfig } from 'pg';

export interface DbHealthStatus {
  connected: boolean;
  configured: boolean;
  message: string;
  latencyMs?: number;
}

/**
 * Error thrown when a DB-backed service route is invoked while PostgreSQL
 * is unconfigured or unreachable. Guest games and main shell remain available.
 */
export class DatabaseUnavailableError extends Error {
  readonly code = 'DB_UNAVAILABLE';
  readonly statusCode = 503;

  constructor(
    message = '데이터베이스에 연결되어 있지 않습니다. 관리자에게 문의하거나 잠시 후 다시 시도해주세요.',
  ) {
    super(message);
    this.name = 'DatabaseUnavailableError';
  }
}

let activePool: Pool | null = null;
let configuredFlag = false;
let activeOpsPool: Pool | null = null;
let opsConfiguredFlag = false;

function readDotEnvValue(repoRoot: string, key: string): string | undefined {
  const envPath = join(repoRoot, '.env');
  if (!existsSync(envPath)) {
    return undefined;
  }
  try {
    for (const rawLine of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx <= 0) continue;
      const k = line.slice(0, eqIdx).trim();
      if (k !== key) continue;
      let val = line.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      return val || undefined;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function resolveDatabaseUrl(
  env: NodeJS.ProcessEnv = process.env,
  repoRoot: string = process.cwd(),
): string | undefined {
  const direct = env.DATABASE_URL?.trim();
  if (direct) {
    return direct;
  }
  if (env.MOABOGO_DISABLE_DOTENV === '1') {
    return undefined;
  }
  return readDotEnvValue(repoRoot, 'DATABASE_URL');
}

export function buildPoolConfig(connectionString: string, env: NodeJS.ProcessEnv = process.env): PoolConfig {
  const parsed = new URL(connectionString);
  const sslMode = parsed.searchParams.get('sslmode');
  const requestedMax = Number(env.DB_POOL_MAX);
  // Enforce PostgreSQL max_connections=30 policy (cap default app pool at <= 20)
  const max =
    Number.isInteger(requestedMax) && requestedMax > 0
      ? Math.min(requestedMax, 20)
      : 10;

  return {
    connectionString,
    max,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    options: '-c search_path=public',
    ssl:
      sslMode === 'require' || sslMode === 'verify-full'
        ? { rejectUnauthorized: false }
        : undefined,
  };
}

function attachPoolErrorListener(pool: Pool, label: string): void {
  pool.on('error', (err) => {
    console.error(`[${label}] Unexpected idle client error:`, err);
  });
}

/**
 * Initialize the singleton app_user pg Pool.
 * Returns null without throwing when DATABASE_URL is absent so the main shell
 * and guest games can still start.
 */
export function initDbPool(options?: {
  connectionString?: string | null;
  env?: NodeJS.ProcessEnv;
  repoRoot?: string;
}): Pool | null {
  const env = options?.env ?? process.env;
  const url =
    options?.connectionString !== undefined
      ? options.connectionString?.trim() || undefined
      : resolveDatabaseUrl(env, options?.repoRoot);

  if (!url) {
    activePool = null;
    configuredFlag = false;
    return null;
  }

  activePool = new Pool(buildPoolConfig(url, env));
  attachPoolErrorListener(activePool, 'MoaBogo DB Pool');
  configuredFlag = true;
  return activePool;
}

export function isDbConfigured(): boolean {
  return configuredFlag && activePool !== null;
}

export function getDbPool(): Pool | null {
  return activePool;
}

export function requireDbPool(): Pool {
  if (!activePool) {
    throw new DatabaseUnavailableError();
  }
  return activePool;
}

export async function checkDbHealth(pool: Pool | null = activePool): Promise<DbHealthStatus> {
  if (!pool) {
    return {
      connected: false,
      configured: false,
      message: 'DATABASE_URL이 설정되지 않아 DB 기능이 제한됩니다. (게스트 게임은 이용 가능)',
    };
  }
  const started = Date.now();
  try {
    await pool.query('SELECT 1');
    return {
      connected: true,
      configured: true,
      message: 'PostgreSQL 연결 정상',
      latencyMs: Date.now() - started,
    };
  } catch {
    return {
      connected: false,
      configured: true,
      message: 'PostgreSQL 연결에 실패했습니다.',
    };
  }
}

export async function closeDbPool(): Promise<void> {
  if (activePool) {
    const poolToClose = activePool;
    activePool = null;
    configuredFlag = false;
    await poolToClose.end();
  }
}

export function resolveOpsDatabaseUrl(
  env: NodeJS.ProcessEnv = process.env,
  repoRoot: string = process.cwd(),
): string | undefined {
  const keys = ['DB_OPS_URL', 'DB_OPS_URL_DEV', 'DATABASE_URL_DEV'];
  for (const key of keys) {
    const direct = env[key]?.trim();
    if (direct) return direct;
  }
  if (env.MOABOGO_DISABLE_DOTENV === '1') {
    return undefined;
  }
  for (const key of keys) {
    const fromEnv = readDotEnvValue(repoRoot, key);
    if (fromEnv) return fromEnv;
  }
  return undefined;
}

/**
 * Initialize a small isolated Pool for ops_migrator / db_ops.* read-only monitoring
 * in SCR-SYS-01 without relaxing app_user's db_ops RBAC isolation.
 */
export function initOpsDbPool(options?: {
  connectionString?: string | null;
  env?: NodeJS.ProcessEnv;
  repoRoot?: string;
}): Pool | null {
  const env = options?.env ?? process.env;
  const url =
    options?.connectionString !== undefined
      ? options.connectionString?.trim() || undefined
      : resolveOpsDatabaseUrl(env, options?.repoRoot);

  if (!url) {
    activeOpsPool = null;
    opsConfiguredFlag = false;
    return null;
  }

  const baseConfig = buildPoolConfig(url, env);
  activeOpsPool = new Pool({
    ...baseConfig,
    max: Math.min(baseConfig.max ?? 3, 3),
    options: '-c search_path=db_ops,public',
  });
  attachPoolErrorListener(activeOpsPool, 'MoaBogo Ops DB Pool');
  opsConfiguredFlag = true;
  return activeOpsPool;
}

export function isOpsDbConfigured(): boolean {
  return opsConfiguredFlag && activeOpsPool !== null;
}

export function getOpsDbPool(): Pool | null {
  return activeOpsPool;
}

export async function closeOpsDbPool(): Promise<void> {
  if (activeOpsPool) {
    const poolToClose = activeOpsPool;
    activeOpsPool = null;
    opsConfiguredFlag = false;
    await poolToClose.end();
  }
}
