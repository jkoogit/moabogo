import type { Express } from 'express';
import type { Pool } from 'pg';
import { requireAuth } from '../auth/authMiddleware';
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
} from '../repositories/systemRepository';
import {
  findOrCreateSocialUser,
  getUserById,
  issueOfflineSessionRecord,
  listOfflineSessions,
  loginEmailUser,
  revokeOfflineSessionRecord,
  signupEmailUser,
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

  // 1. Auth & User
  app.post('/api/v1/auth/signup', requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const {
        email = '',
        password = '',
        nickname = '',
        agreements = [],
        keep_offline_session = true,
        device_hash,
      } = req.body ?? {};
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
}
