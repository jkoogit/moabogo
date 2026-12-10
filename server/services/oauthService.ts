import crypto from 'node:crypto';

export type OAuthProviderCode = 'KAKAO' | 'NAVER' | 'GOOGLE';

export interface OAuthProviderConfig {
  provider: OAuthProviderCode;
  clientId: string;
  clientSecret: string;
  configured: boolean;
}

export interface OAuthUserProfile {
  provider: OAuthProviderCode;
  providerId: string;
  email?: string;
  nickname: string;
}

export interface OAuthExchangePayload {
  success: true;
  user: unknown;
  role: string;
  token: string;
  offlineSession?: unknown;
  message: string;
}

interface PendingOAuthState {
  provider: OAuthProviderCode;
  mode: 'LOGIN' | 'SIGNUP';
  redirectUri: string;
  expiresAtMs: number;
}

const STATE_TTL_MS = 5 * 60_000;
const EXCHANGE_TTL_MS = 60_000;
const SIGNUP_TOKEN_TTL_MS = 10 * 60_000;

const pendingStates = new Map<string, PendingOAuthState>();
const pendingExchanges = new Map<string, { payload: OAuthExchangePayload; expiresAtMs: number }>();
const pendingSignupProfiles = new Map<string, { profile: OAuthUserProfile; expiresAtMs: number }>();

export class OAuthServiceError extends Error {
  statusCode: number;
  code: string;
  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function normalizeOAuthProvider(raw: string): OAuthProviderCode {
  const upper = raw.trim().toUpperCase();
  if (upper === 'KAKAO' || upper === 'NAVER' || upper === 'GOOGLE') {
    return upper;
  }
  throw new OAuthServiceError(400, 'UNSUPPORTED_OAUTH_PROVIDER', '지원하지 않는 소셜 인증 공급자입니다.');
}

export function getOAuthProviderConfig(provider: OAuthProviderCode): OAuthProviderConfig {
  if (provider === 'KAKAO') {
    const clientId = process.env.KAKAO_CLIENT_ID?.trim() || '';
    const clientSecret = process.env.KAKAO_CLIENT_SECRET?.trim() || '';
    return { provider, clientId, clientSecret, configured: Boolean(clientId) };
  }
  if (provider === 'NAVER') {
    const clientId = process.env.NAVER_CLIENT_ID?.trim() || '';
    const clientSecret = process.env.NAVER_CLIENT_SECRET?.trim() || '';
    return {
      provider,
      clientId,
      clientSecret,
      configured: Boolean(clientId && clientSecret),
    };
  }
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || '';
  return {
    provider,
    clientId,
    clientSecret,
    configured: Boolean(clientId && clientSecret),
  };
}

export function getOAuthProvidersStatus(): Array<{ provider: OAuthProviderCode; configured: boolean }> {
  const order: OAuthProviderCode[] = ['KAKAO', 'NAVER', 'GOOGLE'];
  return order.map((p) => ({
    provider: p,
    configured: getOAuthProviderConfig(p).configured,
  }));
}

export function resolveOAuthBaseUrl(reqOrigin?: string): string {
  const configured = process.env.OAUTH_CALLBACK_BASE_URL?.trim().replace(/\/+$/, '');
  if (configured) return configured;
  if (reqOrigin) return reqOrigin.replace(/\/+$/, '');
  return 'http://localhost:3000';
}

export function buildOAuthAuthorizeUrl(
  provider: OAuthProviderCode,
  reqOrigin: string,
  mode: 'LOGIN' | 'SIGNUP' = 'LOGIN',
): string {
  const cfg = getOAuthProviderConfig(provider);
  if (!cfg.configured) {
    throw new OAuthServiceError(
      503,
      'OAUTH_NOT_CONFIGURED',
      `${provider} 소셜 인증 클라이언트 키가 설정되지 않았습니다.`,
    );
  }

  const baseUrl = resolveOAuthBaseUrl(reqOrigin);
  const redirectUri = `${baseUrl}/api/v1/auth/oauth/${provider.toLowerCase()}/callback`;
  const state = crypto.randomBytes(24).toString('hex');
  pendingStates.set(state, {
    provider,
    mode,
    redirectUri,
    expiresAtMs: Date.now() + STATE_TTL_MS,
  });

  if (provider === 'KAKAO') {
    const url = new URL('https://kauth.kakao.com/oauth/authorize');
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('client_id', cfg.clientId);
    url.searchParams.set('redirect_uri', redirectUri);
    url.searchParams.set('state', state);
    url.searchParams.set('lang', 'ko');
    url.searchParams.set('prompt', 'login');
    return url.toString();
  }

  if (provider === 'NAVER') {
    const url = new URL('https://nid.naver.com/oauth2.0/authorize');
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('client_id', cfg.clientId);
    url.searchParams.set('redirect_uri', redirectUri);
    url.searchParams.set('state', state);
    url.searchParams.set('locale', 'ko_KR');
    url.searchParams.set('auth_type', 'reauthenticate');
    return url.toString();
  }

  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', cfg.clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('scope', 'openid email profile');
  url.searchParams.set('state', state);
  url.searchParams.set('access_type', 'offline');
  url.searchParams.set('prompt', 'login');
  url.searchParams.set('hl', 'ko');
  return url.toString();
}

export async function exchangeOAuthCodeForProfile(
  provider: OAuthProviderCode,
  code: string,
  state: string,
): Promise<{ profile: OAuthUserProfile; mode: 'LOGIN' | 'SIGNUP' }> {
  const saved = pendingStates.get(state);
  if (!saved || saved.provider !== provider) {
    throw new OAuthServiceError(401, 'INVALID_OAUTH_STATE', '소셜 인증 상태(state)가 유효하지 않습니다.');
  }
  pendingStates.delete(state);
  if (Date.now() > saved.expiresAtMs) {
    throw new OAuthServiceError(401, 'EXPIRED_OAUTH_STATE', '소셜 인증 요청이 만료되었습니다. 다시 시도해주세요.');
  }

  const cfg = getOAuthProviderConfig(provider);
  if (!cfg.configured) {
    throw new OAuthServiceError(503, 'OAUTH_NOT_CONFIGURED', `${provider} OAuth 설정이 누락되었습니다.`);
  }

  if (provider === 'KAKAO') {
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: cfg.clientId,
      redirect_uri: saved.redirectUri,
      code,
    });
    if (cfg.clientSecret) body.set('client_secret', cfg.clientSecret);
    const tokenRes = await fetch('https://kauth.kakao.com/oauth/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded;charset=utf-8' },
      body,
    });
    if (!tokenRes.ok) {
      throw new OAuthServiceError(401, 'OAUTH_TOKEN_FAILED', '카카오 인증 토큰 교환에 실패했습니다.');
    }
    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    const profileRes = await fetch('https://kapi.kakao.com/v2/user/me', {
      headers: { authorization: `Bearer ${tokenJson.access_token || ''}` },
    });
    if (!profileRes.ok) {
      throw new OAuthServiceError(401, 'OAUTH_PROFILE_FAILED', '카카오 사용자 정보 조회에 실패했습니다.');
    }
    const data = (await profileRes.json()) as {
      id?: number | string;
      kakao_account?: { email?: string; profile?: { nickname?: string } };
    };
    return {
      mode: saved.mode,
      profile: {
        provider: 'KAKAO',
        providerId: String(data.id ?? ''),
        email: data.kakao_account?.email,
        nickname: data.kakao_account?.profile?.nickname || '카카오 회원',
      },
    };
  }

  if (provider === 'NAVER') {
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      code,
      state,
    });
    const tokenRes = await fetch('https://nid.naver.com/oauth2.0/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded;charset=utf-8' },
      body,
    });
    if (!tokenRes.ok) {
      throw new OAuthServiceError(401, 'OAUTH_TOKEN_FAILED', '네이버 인증 토큰 교환에 실패했습니다.');
    }
    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    const profileRes = await fetch('https://openapi.naver.com/v1/nid/me', {
      headers: { authorization: `Bearer ${tokenJson.access_token || ''}` },
    });
    if (!profileRes.ok) {
      throw new OAuthServiceError(401, 'OAUTH_PROFILE_FAILED', '네이버 사용자 정보 조회에 실패했습니다.');
    }
    const data = (await profileRes.json()) as {
      response?: { id?: string; email?: string; nickname?: string; name?: string };
    };
    return {
      mode: saved.mode,
      profile: {
        provider: 'NAVER',
        providerId: String(data.response?.id ?? ''),
        email: data.response?.email,
        nickname: data.response?.nickname || data.response?.name || '네이버 회원',
      },
    };
  }

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    redirect_uri: saved.redirectUri,
    code,
  });
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded;charset=utf-8' },
    body,
  });
  if (!tokenRes.ok) {
    throw new OAuthServiceError(401, 'OAUTH_TOKEN_FAILED', '구글 인증 토큰 교환에 실패했습니다.');
  }
  const tokenJson = (await tokenRes.json()) as { access_token?: string };
  const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { authorization: `Bearer ${tokenJson.access_token || ''}` },
  });
  if (!profileRes.ok) {
    throw new OAuthServiceError(401, 'OAUTH_PROFILE_FAILED', '구글 사용자 정보 조회에 실패했습니다.');
  }
  const data = (await profileRes.json()) as {
    sub?: string;
    email?: string;
    name?: string;
  };
  return {
    mode: saved.mode,
    profile: {
      provider: 'GOOGLE',
      providerId: String(data.sub ?? ''),
      email: data.email,
      nickname: data.name || 'Google 회원',
    },
  };
}

export function issueOAuthExchangeCode(payload: OAuthExchangePayload): string {
  const code = crypto.randomBytes(24).toString('hex');
  pendingExchanges.set(code, {
    payload,
    expiresAtMs: Date.now() + EXCHANGE_TTL_MS,
  });
  return code;
}

export function consumeOAuthExchangeCode(rawCode: string): OAuthExchangePayload {
  const code = rawCode.trim();
  const entry = pendingExchanges.get(code);
  if (!entry) {
    throw new OAuthServiceError(401, 'INVALID_OAUTH_EXCHANGE', '유효하지 않거나 만료된 소셜 인증 교환 코드입니다.');
  }
  pendingExchanges.delete(code);
  if (Date.now() > entry.expiresAtMs) {
    throw new OAuthServiceError(401, 'EXPIRED_OAUTH_EXCHANGE', '소셜 인증 교환 시간이 만료되었습니다.');
  }
  return entry.payload;
}

export function issueOAuthSignupToken(profile: OAuthUserProfile): string {
  const token = crypto.randomBytes(24).toString('hex');
  pendingSignupProfiles.set(token, {
    profile,
    expiresAtMs: Date.now() + SIGNUP_TOKEN_TTL_MS,
  });
  return token;
}

export function peekOAuthSignupProfile(rawToken: string): OAuthUserProfile {
  const token = rawToken.trim();
  const entry = pendingSignupProfiles.get(token);
  if (!entry) {
    throw new OAuthServiceError(401, 'INVALID_OAUTH_SIGNUP', '소셜 회원가입 인증 정보가 유효하지 않거나 만료되었습니다.');
  }
  if (Date.now() > entry.expiresAtMs) {
    pendingSignupProfiles.delete(token);
    throw new OAuthServiceError(401, 'EXPIRED_OAUTH_SIGNUP', '소셜 회원가입 인증 시간이 만료되었습니다. 다시 인증해주세요.');
  }
  return entry.profile;
}

export function consumeOAuthSignupToken(rawToken: string): OAuthUserProfile {
  const profile = peekOAuthSignupProfile(rawToken);
  pendingSignupProfiles.delete(rawToken.trim());
  return profile;
}

export function __resetOAuthStoreForTests(): void {
  pendingStates.clear();
  pendingExchanges.clear();
  pendingSignupProfiles.clear();
}
