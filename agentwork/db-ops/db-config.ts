import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export type DbEnvName = 'dev' | 'stg' | 'prd';
export type DbSslMode = 'disable' | 'require' | 'verify-ca' | 'verify-full';

export interface DbConfig {
  env: DbEnvName;
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  ssl: boolean;
  sslMode: DbSslMode;
  sslRootCert?: string;
}

export interface DbConfigResult {
  status: 'ready' | 'blocked';
  config?: DbConfig;
  missing: string[];
  reason?: string;
}

const ENV_URL_KEYS: Record<DbEnvName, string[]> = {
  dev: ['DB_OPS_URL_DEV', 'DATABASE_URL_DEV', 'DATABASE_URL'],
  stg: ['DB_OPS_URL_STG', 'DATABASE_URL_STG'],
  prd: ['DB_OPS_URL_PRD', 'DATABASE_URL_PRD'],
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

/**
 * 대상 환경 문자열(--env 또는 MOABOGO_DB_ENV)을 검증하고 정규화합니다.
 * 미지정 시 기본값 'dev'를 반환하며, 허용되지 않은 오타 값은 Fail-Closed 원칙으로 예외를 발생시킵니다.
 */
export function normalizeDbEnv(raw?: string): DbEnvName {
  if (raw === undefined || raw.trim() === '') {
    return 'dev';
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'dev' || normalized === 'stg' || normalized === 'prd') {
    return normalized;
  }
  throw new Error(`Unsupported db environment '${raw}' (expected dev, stg, or prd)`);
}

/**
 * Read AI Studio / container secrets from Linux /proc/<pid>/environ as a fallback
 * when secrets are not inherited into the current process.env.
 */
function readLinuxProcEnv(keys: string[]): Record<string, string> {
  if (process.platform !== 'linux' || !existsSync('/proc')) {
    return {};
  }
  const found: Record<string, string> = {};
  try {
    const pids = readdirSync('/proc').filter((name) => /^\d+$/.test(name));
    for (const pid of pids) {
      const envPath = `/proc/${pid}/environ`;
      if (!existsSync(envPath)) {
        continue;
      }
      try {
        const raw = readFileSync(envPath, 'utf8');
        for (const entry of raw.split('\0')) {
          const eqIndex = entry.indexOf('=');
          if (eqIndex <= 0) {
            continue;
          }
          const key = entry.slice(0, eqIndex);
          if (keys.includes(key) && !found[key]) {
            const val = entry.slice(eqIndex + 1).trim();
            if (val) {
              found[key] = val;
            }
          }
        }
      } catch {
        // Ignore unreadable process environ entries.
      }
    }
  } catch {
    // Ignore /proc scan failures.
  }
  return found;
}

/**
 * process.env, agentwork/.agent-env, .env 순서(높음->낮음)로 PostgreSQL 연결 설정을 로드합니다.
 * /proc/<pid>/environ 스캔은 MOABOGO_ENABLE_PROC_ENV_SCAN=true 명시 시에만 opt-in 동작합니다.
 * 오류 및 차단 메시지에는 원시 비밀번호가 절대 노출되지 않도록 보장합니다.
 */
export function loadDbConfig(
  repoRoot: string,
  targetEnv?: string,
  env: NodeJS.ProcessEnv = process.env,
): DbConfigResult {
  const dotEnv = readDotEnv(join(repoRoot, '.env'));
  const agentEnv = readDotEnv(join(repoRoot, 'agentwork', '.agent-env'));
  const procEnv =
    env === process.env && env.MOABOGO_ENABLE_PROC_ENV_SCAN === 'true'
      ? readLinuxProcEnv([
          'MOABOGO_DB_ENV',
          ...ENV_URL_KEYS.dev,
          ...ENV_URL_KEYS.stg,
          ...ENV_URL_KEYS.prd,
        ])
      : {};
  const values: Record<string, string | undefined> = {
    ...dotEnv,
    ...agentEnv,
    ...procEnv,
    ...env,
  };
  let resolvedEnv: DbEnvName;
  try {
    resolvedEnv = normalizeDbEnv(targetEnv ?? values.MOABOGO_DB_ENV);
  } catch (err) {
    return {
      status: 'blocked',
      missing: [],
      reason: err instanceof Error ? err.message : String(err),
    };
  }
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
  const rawSslMode = parsed.searchParams.get('sslmode')?.trim().toLowerCase();
  const sslMode: DbSslMode =
    rawSslMode === 'verify-full' || rawSslMode === 'verify-ca' || rawSslMode === 'require'
      ? rawSslMode
      : 'disable';
  const sslRootCert = parsed.searchParams.get('sslrootcert')?.trim() || undefined;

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
      ssl: sslMode !== 'disable',
      sslMode,
      sslRootCert,
    },
  };
}
