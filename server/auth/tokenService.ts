import crypto from 'node:crypto';

export type AuthRole = 'USER' | 'OPS' | 'ADMIN';

export interface AuthTokenClaims {
  sub: string;
  role: AuthRole;
  iss: string;
  aud: string;
  iat: number;
  exp: number;
  jti: string;
}

export interface SignAuthTokenOptions {
  userId: string;
  role?: AuthRole;
  ttlSeconds?: number;
}

const JWT_ISSUER = 'moabogo-api';
const JWT_AUDIENCE = 'moabogo-web';
const TWO_FA_AUDIENCE = 'moabogo-2fa';
const DEFAULT_TTL_SECONDS = 12 * 60 * 60; // 12시간
const MAX_TTL_SECONDS = 12 * 60 * 60;
const MIN_SECRET_BYTES = 32;
const MAX_TOKEN_LENGTH = 2048;
const CLOCK_SKEW_SECONDS = 30;
const JWT_FORMAT_REGEX = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_ROLES = new Set<AuthRole>(['USER', 'OPS', 'ADMIN']);

// 비프로덕션 환경에서 AUTH_JWT_SECRET 미설정 시 프로세스 메모리 내 CSPRNG 키만 사용 (하드코딩 폴백 금지)
let ephemeralDevSecret: Buffer | null = null;

/**
 * JWT 서명·검증용 HMAC-SHA256 시크릿을 반환합니다.
 * 프로덕션 환경에서는 32바이트 이상의 AUTH_JWT_SECRET 설정을 강제하며 미충족 시 즉시 실패합니다.
 */
export function resolveJwtSecret(): Buffer {
  const configured = process.env.AUTH_JWT_SECRET?.trim() ?? '';
  if (configured) {
    const buf = Buffer.from(configured, 'utf8');
    if (buf.length < MIN_SECRET_BYTES) {
      throw new Error(
        `AUTH_JWT_SECRET는 최소 ${MIN_SECRET_BYTES}바이트 이상이어야 합니다. (현재 ${buf.length}바이트)`,
      );
    }
    return buf;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      '프로덕션 환경에서는 AUTH_JWT_SECRET 환경변수가 32바이트 이상으로 필수 설정되어야 합니다.',
    );
  }

  if (!ephemeralDevSecret) {
    ephemeralDevSecret = crypto.randomBytes(MIN_SECRET_BYTES);
  }
  return ephemeralDevSecret;
}

/**
 * 서버 측 환경변수 화이트리스트를 기준으로 사용자 역할을 결정합니다.
 * 클라이언트가 요청 본문에 전달한 role 값은 신뢰하지 않습니다.
 */
export function resolveUserRoleFromEnv(
  email?: string | null,
  userId?: string | null,
): AuthRole {
  const normalizedEmail = email?.trim().toLowerCase() ?? '';
  const normalizedId = userId?.trim().toLowerCase() ?? '';

  const parseAllowList = (raw?: string): Set<string> =>
    new Set(
      (raw ?? '')
        .split(',')
        .map((v) => v.trim().toLowerCase())
        .filter(Boolean),
    );

  const adminEmails = parseAllowList(process.env.ADMIN_USER_EMAILS);
  const adminIds = parseAllowList(process.env.ADMIN_USER_IDS);
  if (
    (normalizedEmail && adminEmails.has(normalizedEmail)) ||
    (normalizedId && adminIds.has(normalizedId))
  ) {
    return 'ADMIN';
  }

  const opsEmails = parseAllowList(process.env.OPS_USER_EMAILS);
  const opsIds = parseAllowList(process.env.OPS_USER_IDS);
  if (
    (normalizedEmail && opsEmails.has(normalizedEmail)) ||
    (normalizedId && opsIds.has(normalizedId))
  ) {
    return 'OPS';
  }

  return 'USER';
}

function toBase64Url(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64url');
}

function safeParseJsonObject(rawB64Url: string): Record<string, unknown> | null {
  try {
    const decoded = Buffer.from(rawB64Url, 'base64url').toString('utf8');
    if (decoded.includes('__proto__') || decoded.includes('"constructor"') || decoded.includes('"prototype"')) {
      return null;
    }
    const parsed: unknown = JSON.parse(decoded);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * HS256 알고리즘으로 서명된 JWT 액세스 토큰을 발급합니다.
 */
export function signAuthToken(options: SignAuthTokenOptions): string {
  const userId = options.userId?.trim();
  if (!userId || !UUID_REGEX.test(userId)) {
    throw new Error('유효한 UUID 형식의 userId가 필요합니다.');
  }

  const role: AuthRole = options.role && VALID_ROLES.has(options.role) ? options.role : 'USER';
  const rawTtl = options.ttlSeconds ?? DEFAULT_TTL_SECONDS;
  const ttlSeconds = Math.max(60, Math.min(MAX_TTL_SECONDS, Math.floor(rawTtl)));
  const nowSec = Math.floor(Date.now() / 1000);

  const header = { alg: 'HS256', typ: 'JWT' };
  const payload: AuthTokenClaims = {
    sub: userId,
    role,
    iss: JWT_ISSUER,
    aud: JWT_AUDIENCE,
    iat: nowSec,
    exp: nowSec + ttlSeconds,
    jti: crypto.randomUUID(),
  };

  const headerB64 = toBase64Url(JSON.stringify(header));
  const payloadB64 = toBase64Url(JSON.stringify(payload));
  const signingInput = `${headerB64}.${payloadB64}`;
  const signature = crypto
    .createHmac('sha256', resolveJwtSecret())
    .update(signingInput)
    .digest();

  return `${signingInput}.${toBase64Url(signature)}`;
}

/**
 * JWT 서명, 알고리즘 화이트리스트(HS256 고정), 표준 클레임(iss/aud/exp/iat/sub)을 검증합니다.
 * 검증 실패 시 null을 반환합니다.
 */
export function verifyAuthToken(token: string): AuthTokenClaims | null {
  return verifyTokenWithAudience(token, JWT_AUDIENCE);
}

/**
 * 2FA 2단계 검증 전용 단기 challengeToken(aud: moabogo-2fa, 기본 300초)을 발급합니다.
 */
export function sign2faChallengeToken(options: SignAuthTokenOptions): string {
  const userId = options.userId?.trim();
  if (!userId || !UUID_REGEX.test(userId)) {
    throw new Error('유효한 UUID 형식의 userId가 필요합니다.');
  }
  const role: AuthRole = options.role && VALID_ROLES.has(options.role) ? options.role : 'USER';
  const ttlSeconds = Math.max(60, Math.min(600, Math.floor(options.ttlSeconds ?? 300)));
  const nowSec = Math.floor(Date.now() / 1000);
  const header = { alg: 'HS256', typ: 'JWT' };
  const payload: AuthTokenClaims = {
    sub: userId,
    role,
    iss: JWT_ISSUER,
    aud: TWO_FA_AUDIENCE,
    iat: nowSec,
    exp: nowSec + ttlSeconds,
    jti: crypto.randomUUID(),
  };
  const headerB64 = toBase64Url(JSON.stringify(header));
  const payloadB64 = toBase64Url(JSON.stringify(payload));
  const signingInput = `${headerB64}.${payloadB64}`;
  const signature = crypto
    .createHmac('sha256', resolveJwtSecret())
    .update(signingInput)
    .digest();
  return `${signingInput}.${toBase64Url(signature)}`;
}

/**
 * 2FA challengeToken 을 검증합니다. 일반 액세스 토큰(moabogo-web)은 거부합니다.
 */
export function verify2faChallengeToken(token: string): AuthTokenClaims | null {
  return verifyTokenWithAudience(token, TWO_FA_AUDIENCE);
}

function verifyTokenWithAudience(token: string, expectedAudience: string): AuthTokenClaims | null {
  if (typeof token !== 'string') return null;
  const trimmed = token.trim();
  if (!trimmed || trimmed.length > MAX_TOKEN_LENGTH || !JWT_FORMAT_REGEX.test(trimmed)) {
    return null;
  }

  const [headerB64, payloadB64, signatureB64] = trimmed.split('.');
  const signingInput = `${headerB64}.${payloadB64}`;

  // 1. 서명 먼저 검증 (상수 시간 비교)
  let expectedSig: Buffer;
  let actualSig: Buffer;
  try {
    expectedSig = crypto
      .createHmac('sha256', resolveJwtSecret())
      .update(signingInput)
      .digest();
    actualSig = Buffer.from(signatureB64, 'base64url');
  } catch {
    return null;
  }

  if (expectedSig.length !== actualSig.length || !crypto.timingSafeEqual(expectedSig, actualSig)) {
    return null;
  }

  // 2. 헤더 엄격 검증 (alg: HS256 고정, 외부 키 참조 헤더 차단)
  const header = safeParseJsonObject(headerB64);
  if (!header) return null;
  if (header.alg !== 'HS256' || header.typ !== 'JWT') {
    return null;
  }
  if ('kid' in header || 'jku' in header || 'x5u' in header || 'jwk' in header) {
    return null;
  }

  // 3. 페이로드 및 표준 클레임 검증
  const payload = safeParseJsonObject(payloadB64);
  if (!payload) return null;

  const { sub, role, iss, aud, iat, exp, jti } = payload;
  if (iss !== JWT_ISSUER || aud !== expectedAudience) {
    return null;
  }
  if (typeof sub !== 'string' || !UUID_REGEX.test(sub)) {
    return null;
  }
  if (typeof role !== 'string' || !VALID_ROLES.has(role as AuthRole)) {
    return null;
  }
  if (typeof iat !== 'number' || typeof exp !== 'number' || !Number.isFinite(iat) || !Number.isFinite(exp)) {
    return null;
  }
  if (typeof jti !== 'string' || !jti) {
    return null;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (nowSec > exp + CLOCK_SKEW_SECONDS) {
    return null;
  }
  if (iat > nowSec + CLOCK_SKEW_SECONDS) {
    return null;
  }

  return {
    sub,
    role: role as AuthRole,
    iss,
    aud,
    iat,
    exp,
    jti,
  };
}
