import type { Express } from 'express';
import type { Pool } from 'pg';
import { requireAuth } from '../auth/authMiddleware';
import { webPushWorker, type WebPushSubscriptionData } from '../services/webPushWorker';
import {
  approveMergeRequest,
  cancelMergeRequest,
  createMergeRequest,
  deleteMergeRequest,
  listPendingMergeRequests,
  listUserIdentities,
  rejectMergeRequest,
  type IdentityProviderCode,
} from '../services/accountMergeService';
import {
  resolveUserRoleFromEnv,
  sign2faChallengeToken,
  signAuthToken,
  verify2faChallengeToken,
} from '../auth/tokenService';
import { checkDbHealth, getDbPool } from '../db/pool';
import {
  createLedger,
  createTransaction,
  listLedgers,
  listTransactions,
  softDeleteTransaction,
} from '../repositories/ledgerRepository';
import {
  listCodeDetails,
  listCodeGroups,
  listGovernanceConfigs,
  upsertGovernanceConfig,
} from '../repositories/systemRepository';
import { DEFAULT_AUTH_SECURITY_CONFIG } from '../../src/shared/lib/governanceDefaults';
import type { PasswordPolicyRule } from '../../src/shared/lib/passwordPolicy';
import {
  consumeEmailVerificationToken,
  EmailVerificationError,
  sendEmailVerificationCode,
  verifyEmailVerificationCode,
} from '../services/emailVerificationService';
import {
  buildOAuthAuthorizeUrl,
  consumeOAuthExchangeCode,
  consumeOAuthSignupToken,
  exchangeOAuthCodeForProfile,
  getOAuthProvidersStatus,
  issueOAuthExchangeCode,
  issueOAuthSignupToken,
  normalizeOAuthProvider,
  peekOAuthSignupProfile,
  resolveOAuthBaseUrl,
} from '../services/oauthService';
import {
  assertEmailAccountExists,
  findAccountSummaryByEmail,
  findOrCreateSocialUser,
  findRegisteredSocialUser,
  getUserById,
  issueOfflineSessionRecord,
  listOfflineSessions,
  loginEmailUser,
  registerSocialUser,
  resetEmailUserPassword,
  revokeOfflineSessionRecord,
  signupEmailUser,
  softDeleteUserAccount,
  updateUserOcrKey,
  updateUserProfile,
  verifyOfflineSessionToken,
} from '../repositories/userRepository';
import {
  createUserAccount,
  deleteUserAccount,
  getUserSettings,
  listUserAccounts,
  listUserServicePreferences,
  revealUserAccountNumber,
  setDefaultUserAccount,
  updateUserSettings,
  upsertUserServicePreference,
} from '../repositories/userSettingsRepository';
import {
  createRequireDbMiddleware,
  asyncHandler, handleRouteError,
  resolveRequestUserId,
} from './routeHelpers';

/**
 * Register Stage-1 PostgreSQL-backed REST API routes (System, Auth/User, Ledger/Transaction).
 * When DB is unconfigured/unreachable, these routes return 503 DB_UNAVAILABLE while
 * the main SPA shell and guest game routes (/api/v1/games/*) remain available.
 */
export function registerCoreV1Routes(
  app: Express,
  resolvePool: () => Pool | null = getDbPool,
): void {
  const requireDb = createRequireDbMiddleware(resolvePool);

  app.get('/api/v1/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      env: process.env.SYS_ENV || process.env.NODE_ENV || 'development',
      uptimeSec: Math.floor(process.uptime()),
    });
  });

  app.get('/api/v1/health/db', asyncHandler(async (_req, res) => {
    const health = await checkDbHealth(resolvePool());
    res.status(health.connected ? 200 : 503).json(health);
  }));

  // System Common Codes & Governance
  app.get('/api/v1/system/codes', requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const groupCode =
        typeof req.query.group_code === 'string' ? req.query.group_code.trim() : '';
      if (groupCode) {
        const details = await listCodeDetails(pool, groupCode);
        res.json({ group_code: groupCode, items: details });
        return;
      }
      const domainScope =
        typeof req.query.domain_scope === 'string' ? req.query.domain_scope : undefined;
      const groups = await listCodeGroups(pool, domainScope);
      res.json({ items: groups });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.get('/api/v1/system/governance', requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const categoryCode =
        typeof req.query.category_code === 'string' ? req.query.category_code : undefined;
      const items = await listGovernanceConfigs(pool, categoryCode);
      res.json({ items });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  /**
   * [비로그인 공용 시스템 카탈로그 조회]
   * - system_governance_configs에 등록된 사다리/룰렛 프리셋, 매장 풀, 약관 목록 반환
   * - 미등록 항목은 빈 배열([])을 반환하여 UI에서 프리셋 영역을 숨기거나 폴백 판단에 사용
   */
  app.get('/api/v1/system/public-catalog', requireDb, asyncHandler(async (_req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const configs = await listGovernanceConfigs(pool);
      const findPayloadItems = (keys: string[]): unknown[] => {
        const matched = configs.find((c) => keys.includes(c.config_key_code));
        if (!matched || !matched.config_payload_json) return [];
        const payload = matched.config_payload_json as Record<string, unknown>;
        if (Array.isArray(payload.items)) return payload.items;
        return [];
      };

      const rawTerms = findPayloadItems(['AUTH_TERMS', 'SYSTEM_TERMS', 'TERMS']) as Array<Record<string, unknown>>;
      const terms = [...rawTerms].sort((a, b) => {
        const pa = Number(a.priority ?? a.sortOrder ?? 999);
        const pb = Number(b.priority ?? b.sortOrder ?? 999);
        return pa - pb;
      });

      const rawBanners = findPayloadItems(['SERVICE_BANNER_MENUS', 'BANNER_MENUS']) as Array<Record<string, unknown>>;
      const serviceBanners = [...rawBanners]
        .filter((b) => b.isEnabled !== false && b.isBannerVisible !== false)
        .sort((a, b) => Number(a.order ?? a.priority ?? 999) - Number(b.order ?? b.priority ?? 999));

      const pwConfigRow = configs.find((c) => c.config_key_code === 'AUTH_PASSWORD_POLICY');
      const passwordPolicy =
        pwConfigRow && pwConfigRow.config_payload_json
          ? pwConfigRow.config_payload_json
          : DEFAULT_AUTH_SECURITY_CONFIG.passwordPolicy;

      res.json({
        ladder_presets: findPayloadItems(['GAME_LADDER_PRESETS', 'LADDER_PRESETS']),
        roulette_presets: findPayloadItems(['GAME_ROULETTE_PRESETS', 'ROULETTE_PRESETS']),
        stores: findPayloadItems(['GAME_STORE_POOL', 'SYSTEM_STORES']),
        terms,
        service_banners: serviceBanners,
        password_policy: passwordPolicy,
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.put('/api/v1/system/governance/:keyCode', requireDb, requireAuth, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const keyCode = String(req.params.keyCode || '').trim();
      const categoryCode = String(req.body?.category_code || 'SECURITY').trim();
      const payload = (req.body?.payload && typeof req.body.payload === 'object' ? req.body.payload : {}) as Record<string, unknown>;
      const description = typeof req.body?.description === 'string' ? req.body.description : undefined;
      if (!keyCode) {
        res.status(400).json({ error: 'config keyCode is required' });
        return;
      }
      const saved = await upsertGovernanceConfig(pool, {
        keyCode,
        categoryCode,
        payload,
        description,
        actorId: res.locals.authUser?.userId,
      });
      res.json({ item: saved });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  // 1. Auth & User
  app.post('/api/v1/auth/email-verification/send', asyncHandler(async (req, res) => {
    try {
      const email = String(req.body?.email ?? '').trim();
      const result = await sendEmailVerificationCode(email);
      res.json(result);
    } catch (err) {
      if (err instanceof EmailVerificationError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/auth/email-verification/verify', asyncHandler(async (req, res) => {
    try {
      const email = String(req.body?.email ?? '').trim();
      const code = String(req.body?.code ?? '').trim();
      const result = verifyEmailVerificationCode(email, code);
      res.json(result);
    } catch (err) {
      if (err instanceof EmailVerificationError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/auth/signup', requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const {
        email = '',
        password = '',
        nickname = '',
        login_id = '',
        email_verification_token = '',
        agreements = [],
        keep_offline_session = true,
        device_hash,
      } = req.body ?? {};
      const tokenStr = String(email_verification_token || '').trim();
      if (tokenStr || process.env.NODE_ENV === 'production') {
        consumeEmailVerificationToken(String(email), tokenStr);
      }
      const configs = await listGovernanceConfigs(pool, 'SECURITY');
      const pwRow = configs.find((c) => c.config_key_code === 'AUTH_PASSWORD_POLICY');
      const passwordPolicy = (pwRow?.config_payload_json ??
        DEFAULT_AUTH_SECURITY_CONFIG.passwordPolicy) as PasswordPolicyRule;

      const normalizedAgreements = Array.isArray(agreements)
        ? agreements.map((a: Record<string, unknown>) => ({
            termTypeCode: String(a?.termTypeCode ?? a?.term_type_code ?? '') as 'SERVICE' | 'PRIVACY' | 'MARKETING',
            termVersionCode: String(a?.termVersionCode ?? a?.term_version_code ?? 'v1.0'),
            agreed: Boolean(a?.agreed),
          }))
        : [];
      const user = await signupEmailUser(pool, {
        email: String(email),
        password: String(password),
        nickname: String(nickname),
        loginId: String(login_id || ''),
        passwordPolicy,
        agreements: normalizedAgreements,
      });
      const role = resolveUserRoleFromEnv(user.email, user.user_id);
      const token = signAuthToken({ userId: user.user_id, role });
      const offlineSession = keep_offline_session
        ? await issueOfflineSessionRecord(pool, user.user_id, 'EMAIL', device_hash)
        : undefined;
      res.status(201).json({
        success: true,
        user,
        role,
        token,
        ...(offlineSession ? { offline_session: offlineSession } : {}),
        message: '회원가입이 완료되었습니다.',
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/auth/find-id', requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const email = String(req.body?.email ?? '').trim();
      const summary = await findAccountSummaryByEmail(pool, email);
      res.json(summary);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/auth/password-reset/request', requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const email = String(req.body?.email ?? '').trim();
      await assertEmailAccountExists(pool, email);
      const sendRes = await sendEmailVerificationCode(email, 'PASSWORD_RESET');
      res.json(sendRes);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/auth/password-reset/confirm', requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const email = String(req.body?.email ?? '').trim();
      const code = String(req.body?.code ?? '').trim();
      const newPassword = String(req.body?.new_password ?? req.body?.newPassword ?? '');
      verifyEmailVerificationCode(email, code);
      const configs = await listGovernanceConfigs(pool, 'SECURITY');
      const pwRow = configs.find((c) => c.config_key_code === 'AUTH_PASSWORD_POLICY');
      const passwordPolicy = (pwRow?.config_payload_json ??
        DEFAULT_AUTH_SECURITY_CONFIG.passwordPolicy) as PasswordPolicyRule;
      await resetEmailUserPassword(pool, { email, newPassword, passwordPolicy });
      res.json({ success: true, message: '비밀번호가 성공적으로 재설정되었습니다.' });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/auth/login', requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const {
        email = '',
        password = '',
        keep_offline_session = true,
        device_hash,
      } = req.body ?? {};
      const { user, requires2fa } = await loginEmailUser(pool, {
        email: String(email),
        password: String(password),
      });
      const role = resolveUserRoleFromEnv(user.email, user.user_id);
      if (requires2fa) {
        const challengeToken = sign2faChallengeToken({ userId: user.user_id, role });
        res.json({
          success: true,
          requires_2fa: true,
          challenge_token: challengeToken,
          message: '2단계 인증(2FA) 코드를 입력해주세요.',
        });
        return;
      }
      const token = signAuthToken({ userId: user.user_id, role });
      const offlineSession = keep_offline_session
        ? await issueOfflineSessionRecord(pool, user.user_id, 'EMAIL', device_hash)
        : undefined;
      res.json({
        success: true,
        requires_2fa: false,
        user,
        role,
        token,
        ...(offlineSession ? { offline_session: offlineSession } : {}),
        message: '로그인 성공',
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/auth/verify-2fa', requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const {
        challenge_token = '',
        code = '',
        keep_offline_session = true,
        device_hash,
      } = req.body ?? {};
      const claims = verify2faChallengeToken(String(challenge_token));
      if (!claims) {
        res.status(401).json({ error: '2FA 인증 세션이 만료되었거나 유효하지 않습니다.', code: 'UNAUTHORIZED' });
        return;
      }
      const trimmedCode = String(code).trim();
      if (!/^\d{6}$/.test(trimmedCode)) {
        res.status(401).json({ error: '유효한 6자리 OTP 코드를 입력해주세요.', code: 'INVALID_2FA_CODE' });
        return;
      }
      const expectedOtp = (claims as { otp?: string }).otp ?? process.env.TWO_FACTOR_MASTER_CODE;
      if (!expectedOtp || trimmedCode !== expectedOtp) {
        res.status(401).json({ error: '2FA 인증 코드가 일치하지 않습니다.', code: 'INVALID_2FA_CODE' });
        return;
      }
      const user = await getUserById(pool, claims.sub);
      if (!user) {
        res.status(401).json({ error: '사용자를 찾을 수 없습니다.', code: 'UNAUTHORIZED' });
        return;
      }
      const role = resolveUserRoleFromEnv(user.email, user.user_id);
      const token = signAuthToken({ userId: user.user_id, role });
      const offlineSession = keep_offline_session
        ? await issueOfflineSessionRecord(pool, user.user_id, user.provider || 'EMAIL', device_hash)
        : undefined;
      res.json({
        success: true,
        user,
        role,
        token,
        ...(offlineSession ? { offline_session: offlineSession } : {}),
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.get('/api/v1/auth/oauth/providers', (_req, res) => {
    res.json({
      providers: getOAuthProvidersStatus(),
      nodeEnv: process.env.NODE_ENV || 'development',
    });
  });

  app.get('/api/v1/auth/oauth/:provider/authorize', (req, res) => {
    try {
      const provider = normalizeOAuthProvider(String(req.params.provider || ''));
      const mode = String(req.query.mode || 'LOGIN').toUpperCase() === 'SIGNUP' ? 'SIGNUP' : 'LOGIN';
      const reqOrigin = `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
      const authorizeUrl = buildOAuthAuthorizeUrl(provider, reqOrigin, mode);
      res.redirect(302, authorizeUrl);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.get('/api/v1/auth/oauth/:provider/callback', requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    const reqOrigin = `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
    const baseUrl = resolveOAuthBaseUrl(reqOrigin);
    try {
      const provider = normalizeOAuthProvider(String(req.params.provider || ''));
      const code = String(req.query.code || '');
      const state = String(req.query.state || '');
      if (!code || !state) {
        res.redirect(302, `${baseUrl}/?oauth_error=${encodeURIComponent('소셜 인증 코드가 누락되었습니다.')}`);
        return;
      }
      const { profile, mode } = await exchangeOAuthCodeForProfile(provider, code, state);
      if (mode === 'SIGNUP') {
        const alreadyUser = await findRegisteredSocialUser(pool, {
          provider: profile.provider,
          providerId: profile.providerId,
          email: profile.email,
        });
        if (alreadyUser) {
          res.redirect(
            302,
            `${baseUrl}/?oauth_error=${encodeURIComponent(`이미 가입된 ${provider} 계정입니다. 로그인 화면에서 로그인해주세요.`)}`,
          );
          return;
        }
        const signupToken = issueOAuthSignupToken(profile);
        res.redirect(302, `${baseUrl}/?oauth_signup=${encodeURIComponent(signupToken)}`);
        return;
      }

      const user = await findRegisteredSocialUser(pool, {
        provider: profile.provider,
        providerId: profile.providerId,
        email: profile.email,
      });
      if (!user) {
        res.redirect(
          302,
          `${baseUrl}/?oauth_error=${encodeURIComponent(`등록되지 않은 ${provider} 계정입니다. 먼저 회원가입을 진행해주세요.`)}`,
        );
        return;
      }
      const role = resolveUserRoleFromEnv(user.email, user.user_id);
      const token = signAuthToken({ userId: user.user_id, role });
      const offlineSession = await issueOfflineSessionRecord(pool, user.user_id, user.provider || provider);
      const exchangeCode = issueOAuthExchangeCode({
        success: true,
        user,
        role,
        token,
        offlineSession,
        message: '소셜 로그인 성공',
      });
      res.redirect(302, `${baseUrl}/?oauth_code=${encodeURIComponent(exchangeCode)}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '소셜 인증 처리 중 오류가 발생했습니다.';
      res.redirect(302, `${baseUrl}/?oauth_error=${encodeURIComponent(msg)}`);
    }
  }));

  app.get('/api/v1/auth/oauth/signup-profile', (req, res) => {
    try {
      const token = String(req.query.token || '');
      const profile = peekOAuthSignupProfile(token);
      res.json({ success: true, profile });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/v1/auth/social-signup', requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const {
        oauth_signup_token = '',
        nickname = '',
        email = '',
        agreements = [],
        keep_offline_session = true,
        device_hash,
      } = req.body ?? {};
      const profile = consumeOAuthSignupToken(String(oauth_signup_token));
      const normalizedAgreements = Array.isArray(agreements)
        ? agreements.map((a: Record<string, unknown>) => ({
            termTypeCode: String(a?.termTypeCode ?? a?.term_type_code ?? '') as 'SERVICE' | 'PRIVACY' | 'MARKETING',
            termVersionCode: String(a?.termVersionCode ?? a?.term_version_code ?? 'v1.0'),
            agreed: Boolean(a?.agreed),
          }))
        : [];
      const user = await registerSocialUser(pool, {
        provider: profile.provider,
        providerId: profile.providerId,
        email: String(email || profile.email || ''),
        nickname: String(nickname || profile.nickname || ''),
        agreements: normalizedAgreements,
      });
      const role = resolveUserRoleFromEnv(user.email, user.user_id);
      const token = signAuthToken({ userId: user.user_id, role });
      const offlineSession = keep_offline_session
        ? await issueOfflineSessionRecord(pool, user.user_id, user.provider || profile.provider, device_hash)
        : undefined;
      res.status(201).json({
        success: true,
        user,
        role,
        token,
        ...(offlineSession ? { offline_session: offlineSession } : {}),
        message: '소셜 회원가입이 완료되었습니다.',
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/auth/oauth/exchange', (req, res) => {
    try {
      const code = String(req.body?.code || '');
      const payload = consumeOAuthExchangeCode(code);
      res.json(payload);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/v1/auth/social-login', requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const {
        provider = 'KAKAO',
        nickname,
        email,
        provider_id,
        keep_offline_session = false,
        device_hash,
      } = req.body ?? {};
      const user = await findOrCreateSocialUser(pool, {
        provider,
        nickname,
        email,
        providerId: provider_id,
      });
      const role = resolveUserRoleFromEnv(user.email, user.user_id);
      const token = signAuthToken({ userId: user.user_id, role });
      const offlineSession = keep_offline_session
        ? await issueOfflineSessionRecord(pool, user.user_id, user.provider || provider, device_hash)
        : undefined;
      res.json({
        success: true,
        user,
        role,
        token,
        ...(offlineSession ? { offline_session: offlineSession } : {}),
        message: '로그인 성공',
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.get('/api/v1/auth/offline-sessions', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const userId = resolveRequestUserId(req, res);
      if (!userId) {
        res.status(401).json({ error: '로그인이 필요합니다.', code: 'UNAUTHORIZED' });
        return;
      }
      const items = await listOfflineSessions(pool, userId);
      res.json({ items });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/auth/offline-sessions/verify', requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const { user_id = '', session_id = '', token = '' } = req.body ?? {};
      const authedUserId = resolveRequestUserId(req, res) || String(user_id);
      const result = await verifyOfflineSessionToken(
        pool,
        authedUserId,
        String(session_id),
        String(token),
      );
      if (!result.valid) {
        res.status(401).json({ valid: false, reason: result.reason ?? 'UNAUTHORIZED' });
        return;
      }
      res.json({ valid: true, session: result.session });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.delete('/api/v1/auth/offline-sessions/:sessionId', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const userId = resolveRequestUserId(req, res);
      if (!userId) {
        res.status(401).json({ error: '로그인이 필요합니다.', code: 'UNAUTHORIZED' });
        return;
      }
      const revoked = await revokeOfflineSessionRecord(pool, userId, String(req.params.sessionId));
      if (!revoked) {
        res.status(404).json({ error: '오프라인 세션을 찾을 수 없습니다.', code: 'NOT_FOUND' });
        return;
      }
      res.json({ revoked: true, session_id: String(req.params.sessionId) });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.get('/api/v1/user/me', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const userId = resolveRequestUserId(req, res);
      const user = userId ? await getUserById(pool, userId) : null;
      if (!user) {
        res.status(401).json({ error: '로그인이 필요합니다.', code: 'UNAUTHORIZED' });
        return;
      }
      res.json(user);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.patch('/api/v1/user/me', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const userId = resolveRequestUserId(req, res);
      if (!userId) {
        res.status(401).json({ error: '로그인이 필요합니다.', code: 'UNAUTHORIZED' });
        return;
      }
      const { nickname = '', avatar_url, version } = req.body ?? {};
      const updated = await updateUserProfile(
        pool,
        userId,
        { nickname: String(nickname), avatarUrl: avatar_url },
        typeof version === 'number' ? version : undefined,
      );
      res.json(updated);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.delete('/api/v1/user/me', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const userId = resolveRequestUserId(req, res);
      if (!userId) {
        res.status(401).json({ error: '로그인이 필요합니다.', code: 'UNAUTHORIZED' });
        return;
      }
      // TODO(개인정보 파기 고도화): 추후 탈퇴 시 개인정보(PII) 익명화·파기 및 연관 데이터 정리 프로세스 보완 필요 (현재는 테스트 목적 심플 삭제)
      const deleted = await softDeleteUserAccount(pool, userId);
      if (!deleted) {
        res.status(404).json({ error: '탈퇴 처리할 활성 사용자 계정을 찾을 수 없습니다.', code: 'USER_NOT_FOUND' });
        return;
      }
      res.json({ success: true, message: '회원 탈퇴(사용자 삭제) 처리가 완료되었습니다.' });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.get('/api/v1/user/settings', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const userId = resolveRequestUserId(req, res);
      if (!userId) {
        res.status(401).json({ error: '로그인이 필요합니다.', code: 'UNAUTHORIZED' });
        return;
      }
      const settings = await getUserSettings(pool, userId);
      res.json(settings);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.put('/api/v1/user/settings', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const userId = resolveRequestUserId(req, res);
      if (!userId) {
        res.status(401).json({ error: '로그인이 필요합니다.', code: 'UNAUTHORIZED' });
        return;
      }
      const body = req.body ?? {};
      const updated = await updateUserSettings(pool, userId, {
        themeModeCode: body.theme_mode_code,
        quickPriorityCode: body.quick_priority_code,
        dashboardPresetCode: body.dashboard_preset_code,
        dashboardLayoutJson: body.dashboard_layout_json,
        notifyPreferencesJson: body.notify_preferences_json,
        favoriteStoresJson: body.favorite_stores_json,
        version: typeof body.version === 'number' ? body.version : undefined,
      });
      res.json(updated);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.get('/api/v1/user/service-preferences', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const userId = resolveRequestUserId(req, res);
      if (!userId) {
        res.status(401).json({ error: '로그인이 필요합니다.', code: 'UNAUTHORIZED' });
        return;
      }
      const serviceCode = typeof req.query.service_code === 'string' ? req.query.service_code : undefined;
      const items = await listUserServicePreferences(pool, userId, serviceCode);
      res.json({ items });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.get('/api/v1/push/vapid-public-key', (_req, res) => {
    res.json(webPushWorker.getVapidConfig());
  });

  app.post('/api/v1/push/subscribe', requireAuth, asyncHandler(async (req, res) => {
    const userId = resolveRequestUserId(req, res);
    if (!userId) {
      res.status(401).json({ error: '로그인이 필요합니다.', code: 'UNAUTHORIZED' });
      return;
    }
    const subscription = req.body?.subscription as WebPushSubscriptionData | undefined;
    const endpoint = subscription?.endpoint;
    if (!endpoint || !subscription) {
      res.status(400).json({ error: '유효한 푸시 구독 정보가 필요합니다.', code: 'INVALID_SUBSCRIPTION' });
      return;
    }
    webPushWorker.saveSubscription(userId, subscription);
    res.json({ ok: true, subscribed: true });
  }));

  app.post('/api/v1/push/unsubscribe', requireAuth, asyncHandler(async (req, res) => {
    const userId = resolveRequestUserId(req, res);
    if (!userId) {
      res.status(401).json({ error: '로그인이 필요합니다.', code: 'UNAUTHORIZED' });
      return;
    }
    const endpoint = String(req.body?.endpoint ?? '');
    if (endpoint) {
      webPushWorker.removeSubscription(userId, endpoint);
    }
    res.json({ ok: true, subscribed: false });
  }));

  app.get('/api/v1/push/status', requireAuth, asyncHandler(async (req, res) => {
    const userId = resolveRequestUserId(req, res);
    if (!userId) {
      res.status(401).json({ error: '로그인이 필요합니다.', code: 'UNAUTHORIZED' });
      return;
    }
    res.json({
      ...webPushWorker.getStatus(),
      userSubscriptions: webPushWorker.getUserSubscriptions(userId).length,
    });
  }));

  app.post('/api/v1/push/test', requireAuth, asyncHandler(async (req, res) => {
    const userId = resolveRequestUserId(req, res);
    if (!userId) {
      res.status(401).json({ error: '로그인이 필요합니다.', code: 'UNAUTHORIZED' });
      return;
    }
    const title = String(req.body?.title ?? '모아보고 테스트 알림');
    const body = String(req.body?.body ?? 'WebPush 푸시 발송 워커가 정상 동작 중입니다.');
    webPushWorker.enqueue(userId, { title, body, url: '/' });
    const result = await webPushWorker.flushQueue();
    res.json({ ok: true, result });
  }));

  app.put('/api/v1/user/service-preferences/:serviceCode', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const userId = resolveRequestUserId(req, res);
      if (!userId) {
        res.status(401).json({ error: '로그인이 필요합니다.', code: 'UNAUTHORIZED' });
        return;
      }
      const body = req.body ?? {};
      const saved = await upsertUserServicePreference(
        pool,
        userId,
        String(req.params.serviceCode),
        body.preference_json ?? {},
        typeof body.version === 'number' ? body.version : undefined,
      );
      res.json(saved);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.get('/api/v1/user/accounts', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const userId = resolveRequestUserId(req, res);
      if (!userId) {
        res.status(401).json({ error: '로그인이 필요합니다.', code: 'UNAUTHORIZED' });
        return;
      }
      const items = await listUserAccounts(pool, userId);
      res.json({ items });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/user/accounts', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const userId = resolveRequestUserId(req, res);
      if (!userId) {
        res.status(401).json({ error: '로그인이 필요합니다.', code: 'UNAUTHORIZED' });
        return;
      }
      const body = req.body ?? {};
      const created = await createUserAccount(pool, userId, {
        bankCode: String(body.bank_code ?? ''),
        bankName: String(body.bank_name ?? ''),
        accountNo: String(body.account_no ?? ''),
        accountHolderName: String(body.account_holder_name ?? ''),
        aliasName: body.alias_name ? String(body.alias_name) : undefined,
        isDefault: Boolean(body.is_default),
        assignedPurposes: Array.isArray(body.assigned_purposes) ? body.assigned_purposes : [],
      });
      res.status(201).json(created);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.patch('/api/v1/user/accounts/:accountId/default', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const userId = resolveRequestUserId(req, res);
      if (!userId) {
        res.status(401).json({ error: '로그인이 필요합니다.', code: 'UNAUTHORIZED' });
        return;
      }
      const ok = await setDefaultUserAccount(pool, userId, String(req.params.accountId));
      if (!ok) {
        res.status(404).json({ error: '계좌를 찾을 수 없습니다.', code: 'NOT_FOUND' });
        return;
      }
      res.json({ account_id: String(req.params.accountId), is_default: true });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/user/accounts/:accountId/reveal', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const userId = resolveRequestUserId(req, res);
      if (!userId) {
        res.status(401).json({ error: '로그인이 필요합니다.', code: 'UNAUTHORIZED' });
        return;
      }
      const revealed = await revealUserAccountNumber(pool, userId, String(req.params.accountId));
      if (!revealed) {
        res.status(404).json({ error: '계좌를 찾을 수 없습니다.', code: 'NOT_FOUND' });
        return;
      }
      res.json(revealed);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.delete('/api/v1/user/accounts/:accountId', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const userId = resolveRequestUserId(req, res);
      if (!userId) {
        res.status(401).json({ error: '로그인이 필요합니다.', code: 'UNAUTHORIZED' });
        return;
      }
      const deleted = await deleteUserAccount(pool, userId, String(req.params.accountId));
      if (!deleted) {
        res.status(404).json({ error: '계좌를 찾을 수 없습니다.', code: 'NOT_FOUND' });
        return;
      }
      res.json({ deleted: true, account_id: String(req.params.accountId) });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/user/ocr-key', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const { personal_ocr_key = '', version } = req.body ?? {};
      const userId = resolveRequestUserId(req, res);
      const targetUser = userId ? await getUserById(pool, userId) : null;
      if (!targetUser) {
        res.status(401).json({ error: '로그인이 필요합니다.', code: 'UNAUTHORIZED' });
        return;
      }
      const updated = await updateUserOcrKey(
        pool,
        targetUser.user_id,
        String(personal_ocr_key),
        typeof version === 'number' ? version : undefined,
      );
      res.json({
        success: true,
        personal_ocr_key: updated.personal_ocr_key ?? '',
        version: updated.version,
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  // 2. Ledgers
  app.get('/api/v1/ledgers', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const ownerId = resolveRequestUserId(req, res);
      const ledgers = await listLedgers(pool, ownerId);
      res.json(ledgers);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/ledgers', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const { ledger_name, ledger_type = 'GROUP', is_instance = false } = req.body ?? {};
      if (!ledger_name || !String(ledger_name).trim()) {
        res.status(400).json({ error: '가계부 이름을 입력해주세요.' });
        return;
      }
      const reqUserId = resolveRequestUserId(req, res);
      const owner = reqUserId ? await getUserById(pool, reqUserId) : null;
      if (!owner) {
        res.status(401).json({ error: '가계부를 생성하려면 먼저 로그인해주세요.', code: 'UNAUTHORIZED' });
        return;
      }
      const created = await createLedger(pool, {
        owner_id: owner.user_id,
        owner_name: owner.nickname,
        ledger_name: String(ledger_name),
        ledger_type,
        is_instance: Boolean(is_instance),
      });
      res.status(201).json(created);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  // 3. Transactions
  app.get('/api/v1/ledgers/:ledgerId/transactions', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const userId = resolveRequestUserId(req, res);
      const txs = await listTransactions(pool, String(req.params.ledgerId), userId);
      res.json(txs);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/ledgers/:ledgerId/transactions', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const { ledgerId } = req.params;
      const {
        transaction_type = 'EXPENSE',
        amount,
        merchant_name,
        category_name = '기타',
        transaction_date,
        is_asset_transfer = false,
        note = '',
        force = false,
      } = req.body ?? {};

      if (!amount || !merchant_name) {
        res.status(400).json({ error: '금액과 가맹점명을 정확히 입력해주세요.' });
        return;
      }

      const created = await createTransaction(pool, {
        ledger_id: String(ledgerId),
        user_id: resolveRequestUserId(req, res),
        transaction_type,
        amount: Number(amount),
        merchant_name: String(merchant_name),
        category_name: String(category_name),
        transaction_date,
        is_asset_transfer: Boolean(is_asset_transfer),
        note: String(note),
        force: Boolean(force),
      });
      res.status(201).json(created);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.delete('/api/v1/transactions/:id', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const rawVersion = req.query.version ?? req.body?.version;
      const expectedVersion =
        rawVersion !== undefined && rawVersion !== '' ? Number(rawVersion) : undefined;
      const deleted = await softDeleteTransaction(
        pool,
        String(req.params.id),
        resolveRequestUserId(req, res),
        Number.isInteger(expectedVersion) ? expectedVersion : undefined,
      );
      if (!deleted) {
        res.status(404).json({ error: '내역을 찾을 수 없습니다.' });
        return;
      }
      res.json({ success: true, deleted_id: req.params.id });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  // ============================================================================
  // ARCH-09: 인증채널(user_identities) 조회 및 계정 병합 요청/승인/거부/취소
  // ============================================================================
  app.get('/api/v1/auth/identities', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const userId = Number(resolveRequestUserId(req, res));
      const items = await listUserIdentities(pool, userId);
      res.json({ items });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.get('/api/v1/auth/merge-requests', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const userId = Number(resolveRequestUserId(req, res));
      const includeHistory = req.query.includeHistory === 'true';
      const items = await listPendingMergeRequests(pool, userId, includeHistory);
      res.json({ items });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/auth/merge-requests', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const requesterUserId = Number(resolveRequestUserId(req, res));
      const { targetUserId, targetProviderCode, targetProviderId, pin } = req.body as {
        targetUserId: number;
        targetProviderCode: IdentityProviderCode;
        targetProviderId: string;
        pin: string;
      };
      const result = await createMergeRequest(pool, {
        requesterUserId,
        targetUserId: Number(targetUserId),
        targetProviderCode,
        targetProviderId: String(targetProviderId ?? ''),
        pin: String(pin ?? ''),
      });
      res.status(201).json(result);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/auth/merge-requests/:id/approve', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const actorUserId = Number(resolveRequestUserId(req, res));
      const requestId = Number(req.params.id);
      const { mainUserId, pin } = req.body as { mainUserId: number; pin: string };
      const result = await approveMergeRequest(pool, {
        requestId,
        actorUserId,
        mainUserId: Number(mainUserId),
        pin: String(pin ?? ''),
      });
      res.json({ success: true, ...result });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/auth/merge-requests/:id/reject', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const actorUserId = Number(resolveRequestUserId(req, res));
      await rejectMergeRequest(pool, { requestId: Number(req.params.id), actorUserId });
      res.json({ success: true });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/auth/merge-requests/:id/cancel', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const actorUserId = Number(resolveRequestUserId(req, res));
      await cancelMergeRequest(pool, { requestId: Number(req.params.id), actorUserId });
      res.json({ success: true });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.delete('/api/v1/auth/merge-requests/:id', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const actorUserId = Number(resolveRequestUserId(req, res));
      const result = await deleteMergeRequest(pool, { requestId: Number(req.params.id), actorUserId });
      res.json({ success: true, ...result });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));
}
