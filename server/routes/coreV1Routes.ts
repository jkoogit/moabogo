import type { Express } from 'express';
import type { Pool } from 'pg';
import { requireAuth } from '../auth/authMiddleware';
import { resolveUserRoleFromEnv, signAuthToken } from '../auth/tokenService';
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
  updateUserOcrKey,
} from '../repositories/userRepository';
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
  app.post('/api/v1/auth/social-login', requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const { provider = 'KAKAO', nickname, email, provider_id } = req.body ?? {};
      const user = await findOrCreateSocialUser(pool, {
        provider,
        nickname,
        email,
        providerId: provider_id,
      });
      const role = resolveUserRoleFromEnv(user.email, user.user_id);
      const token = signAuthToken({ userId: user.user_id, role });
      res.json({
        success: true,
        user,
        role,
        token,
        message: '로그인 성공',
      });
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
