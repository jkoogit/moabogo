import type { Express, NextFunction, Request, Response } from 'express';
import type { Pool } from 'pg';
import { checkDbHealth, DatabaseUnavailableError, getDbPool } from '../db/pool';
import { isDbConnectionError, OptimisticLockError } from '../db/repository';
import {
  createLedger,
  createTransaction,
  DuplicateTransactionError,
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
  getLatestActiveUser,
  getUserById,
  updateUserOcrKey,
} from '../repositories/userRepository';

function handleRouteError(res: Response, err: unknown): void {
  if (isDbConnectionError(err)) {
    res.status(503).json({
      error:
        err instanceof DatabaseUnavailableError
          ? err.message
          : '데이터베이스에 연결되어 있지 않습니다. 잠시 후 다시 시도해주세요.',
      code: 'DB_UNAVAILABLE',
    });
    return;
  }
  if (err instanceof OptimisticLockError) {
    res.status(409).json({
      error: err.message,
      code: err.code,
    });
    return;
  }
  if (err instanceof DuplicateTransactionError) {
    res.status(409).json({
      warning: err.code,
      message: err.message,
      duplicate_id: err.duplicateId,
    });
    return;
  }
  console.error('[MoaBogo API Error]', err);
  res.status(500).json({
    error: '서버 내부 처리 중 오류가 발생했습니다.',
    code: 'INTERNAL_SERVER_ERROR',
  });
}

function resolveRequestUserId(req: Request): string | undefined {
  const headerId = req.header('x-user-id')?.trim();
  if (headerId) return headerId;
  const queryId = typeof req.query.user_id === 'string' ? req.query.user_id.trim() : '';
  return queryId || undefined;
}

/**
 * Register Stage-1 PostgreSQL-backed REST API routes (System, Auth/User, Ledger/Transaction).
 * When DB is unconfigured/unreachable, these routes return 503 DB_UNAVAILABLE while
 * the main SPA shell and guest game routes (/api/v1/games/*) remain available.
 */
export function registerCoreV1Routes(
  app: Express,
  resolvePool: () => Pool | null = getDbPool,
): void {
  const requireDb = (req: Request, res: Response, next: NextFunction) => {
    const pool = resolvePool();
    if (!pool) {
      res.status(503).json({
        error: '데이터베이스에 연결되어 있지 않습니다. 서비스 관리자에게 문의하세요.',
        code: 'DB_UNAVAILABLE',
      });
      return;
    }
    res.locals.dbPool = pool;
    next();
  };

  app.get('/api/v1/health/db', async (_req, res) => {
    const health = await checkDbHealth(resolvePool());
    res.status(health.connected ? 200 : 503).json(health);
  });

  // System Common Codes & Governance
  app.get('/api/v1/system/codes', requireDb, async (req, res) => {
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
  });

  app.get('/api/v1/system/governance', requireDb, async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const categoryCode =
        typeof req.query.category_code === 'string' ? req.query.category_code : undefined;
      const items = await listGovernanceConfigs(pool, categoryCode);
      res.json({ items });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // 1. Auth & User
  app.post('/api/v1/auth/social-login', requireDb, async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const { provider = 'KAKAO', nickname, email, provider_id } = req.body ?? {};
      const user = await findOrCreateSocialUser(pool, {
        provider,
        nickname,
        email,
        providerId: provider_id,
      });
      res.json({
        success: true,
        user,
        token: `jwt-pg-${user.user_id}`,
        message: '로그인 성공',
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.get('/api/v1/user/me', requireDb, async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const userId = resolveRequestUserId(req);
      const user = userId
        ? await getUserById(pool, userId)
        : await getLatestActiveUser(pool);
      if (!user) {
        res.status(401).json({ error: '로그인이 필요합니다.', code: 'UNAUTHORIZED' });
        return;
      }
      res.json(user);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/v1/user/ocr-key', requireDb, async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const { personal_ocr_key = '', version } = req.body ?? {};
      const userId = resolveRequestUserId(req);
      const targetUser = userId
        ? await getUserById(pool, userId)
        : await getLatestActiveUser(pool);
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
  });

  // 2. Ledgers
  app.get('/api/v1/ledgers', requireDb, async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const ownerId = resolveRequestUserId(req);
      const ledgers = await listLedgers(pool, ownerId);
      res.json(ledgers);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/v1/ledgers', requireDb, async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const { ledger_name, ledger_type = 'GROUP', is_instance = false } = req.body ?? {};
      if (!ledger_name || !String(ledger_name).trim()) {
        res.status(400).json({ error: '가계부 이름을 입력해주세요.' });
        return;
      }
      const reqUserId = resolveRequestUserId(req);
      const owner = reqUserId
        ? await getUserById(pool, reqUserId)
        : await getLatestActiveUser(pool);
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
  });

  // 3. Transactions
  app.get('/api/v1/ledgers/:ledgerId/transactions', requireDb, async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const txs = await listTransactions(pool, String(req.params.ledgerId));
      res.json(txs);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/v1/ledgers/:ledgerId/transactions', requireDb, async (req, res) => {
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
        user_id: resolveRequestUserId(req),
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
  });

  app.delete('/api/v1/transactions/:id', requireDb, async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const rawVersion = req.query.version ?? req.body?.version;
      const expectedVersion =
        rawVersion !== undefined && rawVersion !== '' ? Number(rawVersion) : undefined;
      const deleted = await softDeleteTransaction(
        pool,
        String(req.params.id),
        resolveRequestUserId(req),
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
  });
}
