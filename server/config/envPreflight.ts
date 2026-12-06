export type TrustProxySetting = boolean | number | string;

export interface EnvPreflightResult {
  ok: boolean;
  nodeEnv: string;
  isProduction: boolean;
  trustProxy: TrustProxySetting;
  errors: string[];
  warnings: string[];
}

const MIN_SECRET_BYTES = 32;
const POSTGRES_URL_REGEX = /^postgres(?:ql)?:\/\//i;

/**
 * TRUST_PROXY 환경변수를 Express `app.set('trust proxy', ...)` 값으로 파싱합니다.
 * - 미설정 시: production은 `1`(단일 리버스 프록시 홉 신뢰, X-Forwarded-For 스푸핑 방어), 비프로덕션은 `false`.
 * - 명시 설정 시: `'true'`/`'false'`, 비음수 정수(`0`, `1`, `2`...), 또는 Express 서브넷 문자열(`loopback`, `uniquelocal` 등) 지원.
 */
export function resolveTrustProxySetting(
  env: NodeJS.ProcessEnv = process.env,
): TrustProxySetting {
  const raw = env.TRUST_PROXY?.trim();
  const isProduction = env.NODE_ENV === 'production';

  if (!raw) {
    return isProduction ? 1 : false;
  }

  const lower = raw.toLowerCase();
  if (lower === 'true') return true;
  if (lower === 'false') return false;

  if (/^-?\d+$/.test(raw)) {
    const hops = Number.parseInt(raw, 10);
    if (hops < 0) {
      throw new Error(`TRUST_PROXY 홉 수는 0 이상이어야 합니다. (입력값: ${raw})`);
    }
    if (hops === 0) return false;
    return hops;
  }

  return raw;
}

/**
 * 서버 기동 전 환경변수(Pre-flight) 정합성 및 운영 보안 필수 조건을 검증합니다.
 */
export function validateProductionEnvPreflight(
  env: NodeJS.ProcessEnv = process.env,
): EnvPreflightResult {
  const nodeEnv = env.NODE_ENV?.trim() || 'development';
  const isProduction = nodeEnv === 'production';
  const errors: string[] = [];
  const warnings: string[] = [];

  let trustProxy: TrustProxySetting = isProduction ? 1 : false;
  try {
    trustProxy = resolveTrustProxySetting(env);
    if (isProduction && trustProxy === true) {
      warnings.push(
        'TRUST_PROXY=true는 모든 X-Forwarded-For 홉을 신뢰하므로 스푸핑 위험이 있습니다. 단일 프록시 환경에서는 TRUST_PROXY=1 또는 TRUST_PROXY=loopback,uniquelocal 사용을 권장합니다.',
      );
    }
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err));
  }

  const jwtSecret = env.AUTH_JWT_SECRET?.trim() ?? '';
  if (jwtSecret) {
    const jwtBytes = Buffer.byteLength(jwtSecret, 'utf8');
    if (jwtBytes < MIN_SECRET_BYTES) {
      errors.push(
        `AUTH_JWT_SECRET는 최소 ${MIN_SECRET_BYTES}바이트 이상이어야 합니다. (현재 ${jwtBytes}바이트)`,
      );
    }
  } else if (isProduction) {
    errors.push(
      `프로덕션 환경에서는 AUTH_JWT_SECRET 환경변수가 ${MIN_SECRET_BYTES}바이트 이상으로 필수 설정되어야 합니다.`,
    );
  }

  const gameHmacSecret = env.GAME_HMAC_SECRET?.trim() ?? '';
  if (gameHmacSecret) {
    const hmacBytes = Buffer.byteLength(gameHmacSecret, 'utf8');
    if (hmacBytes < MIN_SECRET_BYTES) {
      errors.push(
        `GAME_HMAC_SECRET는 최소 ${MIN_SECRET_BYTES}바이트 이상이어야 합니다. (현재 ${hmacBytes}바이트)`,
      );
    }
  } else if (isProduction) {
    if (jwtSecret) {
      warnings.push(
        'GAME_HMAC_SECRET가 미설정되어 AUTH_JWT_SECRET로 폴백됩니다. 키 분리를 위해 별도의 32바이트 이상 GAME_HMAC_SECRET 설정을 권장합니다.',
      );
    } else {
      errors.push(
        `프로덕션 환경에서는 GAME_HMAC_SECRET(또는 폴백용 AUTH_JWT_SECRET)이 ${MIN_SECRET_BYTES}바이트 이상으로 설정되어야 합니다.`,
      );
    }
  }

  const corsOrigins = env.CORS_ALLOWED_ORIGINS?.trim() ?? '';
  if (isProduction) {
    if (!corsOrigins) {
      errors.push(
        '프로덕션 환경에서는 CORS_ALLOWED_ORIGINS 환경변수가 필수입니다. (예: https://moabogo.com,https://www.moabogo.com)',
      );
    } else if (corsOrigins === '*') {
      errors.push(
        '프로덕션 환경에서는 CORS_ALLOWED_ORIGINS에 와일드카드(*)를 사용할 수 없습니다.',
      );
    }
  } else if (corsOrigins === '*') {
    warnings.push(
      'CORS_ALLOWED_ORIGINS=* 가 설정되어 있습니다. 운영 환경에서는 명시적 도메인 목록으로 제한하세요.',
    );
  }

  const dbUrl = env.DATABASE_URL?.trim() ?? '';
  if (dbUrl) {
    if (!POSTGRES_URL_REGEX.test(dbUrl)) {
      errors.push('DATABASE_URL은 postgres:// 또는 postgresql:// 형식이어야 합니다.');
    }
  } else if (isProduction) {
    warnings.push(
      'DATABASE_URL이 미설정되었습니다. 게스트 게임만 허용되며 로그인·데이터 API는 503으로 차단됩니다.',
    );
  }

  const hasAdminAllowList =
    Boolean(env.ADMIN_USER_EMAILS?.trim()) || Boolean(env.ADMIN_USER_IDS?.trim());
  if (isProduction && !hasAdminAllowList) {
    warnings.push(
      'ADMIN_USER_EMAILS 및 ADMIN_USER_IDS가 모두 비어 있습니다. /system 관리자 백오피스 접근이 차단됩니다.',
    );
  }

  return {
    ok: errors.length === 0,
    nodeEnv,
    isProduction,
    trustProxy,
    errors,
    warnings,
  };
}

/**
 * 기동 전 Pre-flight 검증을 수행하고, 오류가 있으면 즉시 예외를 발생시킵니다.
 */
export function assertProductionEnvPreflight(
  env: NodeJS.ProcessEnv = process.env,
): EnvPreflightResult {
  const result = validateProductionEnvPreflight(env);
  for (const warning of result.warnings) {
    console.warn(`[MoaBogo Env Preflight Warning] ${warning}`);
  }
  if (!result.ok) {
    throw new Error(
      `[MoaBogo Env Preflight Failed]\n- ${result.errors.join('\n- ')}`,
    );
  }
  return result;
}
