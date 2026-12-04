import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export type DbEnvName = 'dev' | 'stg' | 'prd';

export interface DbConfig {
  env: DbEnvName;
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  ssl: boolean;
}

export interface DbConfigResult {
  status: 'ready' | 'blocked';
  config?: DbConfig;
  missing: string[];
  reason?: string;
}

const ENV_URL_KEYS: Record<DbEnvName, string[]> = {
  dev: ['DATABASE_URL_DEV', 'DATABASE_URL'],
  stg: ['DATABASE_URL_STG'],
  prd: ['DATABASE_URL_PRD'],
};

/**
 * Parse a .env file into a key-value map without mutating process.env.
 */
export function readDotEnv(filePath: string): Record<string, string> {
  if (!existsSync(filePath)) {
    return {};
  }
  const values: Record<string, string> = {};
  for (const rawLine of readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }
    const key = line.slice(0, eqIndex).trim();
    const rawValue = line.slice(eqIndex + 1).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      continue;
    }
    values[key] = unquoteEnvValue(rawValue);
  }
  return values;
}

function unquoteEnvValue(value: string): string {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }
  return value;
}

export function normalizeDbEnv(raw?: string): DbEnvName {
  if (raw === 'stg' || raw === 'prd') {
    return raw;
  }
  return 'dev';
}

/**
 * Load PostgreSQL connection settings from .env and process.env.
 * Never returns raw passwords in error or blocked messages.
 */
export function loadDbConfig(
  repoRoot: string,
  targetEnv?: string,
  env: NodeJS.ProcessEnv = process.env,
): DbConfigResult {
  const fileEnv = readDotEnv(join(repoRoot, '.env'));
  const values: Record<string, string | undefined> = { ...fileEnv, ...env };
  const resolvedEnv = normalizeDbEnv(targetEnv ?? values.MOABOGO_DB_ENV);
  const candidateKeys = ENV_URL_KEYS[resolvedEnv];

  let rawUrl: string | undefined;
  for (const key of candidateKeys) {
    if (values[key] && values[key]!.trim()) {
      rawUrl = values[key]!.trim();
      break;
    }
  }

  if (!rawUrl) {
    return {
      status: 'blocked',
      missing: candidateKeys,
      reason: `Missing connection URL for environment '${resolvedEnv}'`,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return {
      status: 'blocked',
      missing: [],
      reason: `Invalid URL format for '${candidateKeys[0]}' (special characters in password must be URL-encoded)`,
    };
  }

  if (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') {
    return {
      status: 'blocked',
      missing: [],
      reason: `Unsupported protocol '${parsed.protocol}' (expected postgresql: or postgres:)`,
    };
  }

  const host = parsed.hostname;
  const port = parsed.port ? Number(parsed.port) : 5432;
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  const user = decodeURIComponent(parsed.username || '');
  const password = decodeURIComponent(parsed.password || '');
  const sslMode = parsed.searchParams.get('sslmode');

  const missing: string[] = [];
  if (!host) missing.push('host');
  if (!Number.isInteger(port) || port <= 0 || port > 65535) missing.push('port');
  if (!database) missing.push('database');
  if (!user) missing.push('user');
  if (!password) missing.push('password');

  if (missing.length > 0) {
    return {
      status: 'blocked',
      missing,
      reason: `Incomplete connection URL fields: ${missing.join(', ')}`,
    };
  }

  return {
    status: 'ready',
    missing: [],
    config: {
      env: resolvedEnv,
      host,
      port,
      database,
      user,
      password,
      ssl: sslMode === 'require' || sslMode === 'verify-full',
    },
  };
}
