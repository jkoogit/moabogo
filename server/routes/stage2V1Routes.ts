import type { Express } from 'express';
import type { Pool } from 'pg';
import { requireAuth } from '../auth/authMiddleware';
import { getDbPool } from '../db/pool';
import {
  createLoan,
  listAllowances,
  listLoans,
  payAllowance,
  repayLoan,
  requestAllowance,
} from '../repositories/allowanceLoanRepository';
import {
  approveDuty,
  createDuty,
  listDuties,
  submitDutyProof,
} from '../repositories/dutyRepository';
import {
  listSyncQueue,
  processSyncBatch,
  resolveSyncConflict,
} from '../repositories/syncRepository';
import {
  createRequireDbMiddleware,
  asyncHandler, handleRouteError,
  parsePositiveAmount,
  resolveRequestUserId,
} from './routeHelpers';

/**
 * Register Stage-2 PostgreSQL-backed REST API routes:
 * - Offline Sync (/api/v1/sync/*)
 * - MoaDuty (/api/v1/duties/*)
 * - MoaAllowance (/api/v1/allowance/*)
 * - MoaLoan (/api/v1/loans/*)
 */
export function registerStage2V1Routes(
  app: Express,
  resolvePool: () => Pool | null = getDbPool,
): void {
  const requireDb = createRequireDbMiddleware(resolvePool);

  // -------------------------------------------------------------
  // 1. Offline-First Sync Queue
  // -------------------------------------------------------------
  app.get('/api/v1/sync/queue', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const items = await listSyncQueue(pool, resolveRequestUserId(req, res));
      res.json({
        processed_count: items.length,
        items,
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/sync/batch', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    const { conflict_policy = 'MANUAL_CONFIRM', items } = req.body ?? {};
    if (!Array.isArray(items)) {
      res.status(400).json({ error: '동기화 항목 배열(items)이 필요합니다.' });
      return;
    }
    try {
      const userId = resolveRequestUserId(req, res);
      const result = await processSyncBatch(
        pool,
        { conflict_policy, items, userId },
        userId ? { by: userId } : undefined,
      );
      res.json(result);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/sync/resolve', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    const { id, idempotency_key, entity_id, action, summary_title } = req.body ?? {};
    if (!id || (action !== 'OVERWRITE' && action !== 'DISCARD')) {
      res
        .status(400)
        .json({ error: '유효한 충돌 해결 대상과 action(OVERWRITE|DISCARD)이 필요합니다.' });
      return;
    }
    try {
      const userId = resolveRequestUserId(req, res);
      const result = await resolveSyncConflict(
        pool,
        { id, idempotency_key, entity_id, action, summary_title },
        userId,
        userId ? { by: userId } : undefined,
      );
      res.json(result);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  // -------------------------------------------------------------
  // 2. MoaDuty (모아당번)
  // -------------------------------------------------------------
  app.get('/api/v1/duties', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const userId = resolveRequestUserId(req, res);
      const ledgerId =
        typeof req.query.ledger_id === 'string' ? req.query.ledger_id : undefined;
      const items = await listDuties(pool, ledgerId, userId);
      res.json(items);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/duties', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    const {
      ledger_id,
      duty_title,
      assigned_name,
      assigned_user_id,
      is_guest = false,
      approval_required = false,
      category_code,
    } = req.body ?? {};
    if (!duty_title || !assigned_name) {
      res.status(400).json({ error: '당번 과업명과 담당자를 입력해주세요.' });
      return;
    }
    try {
      const userId = resolveRequestUserId(req, res);
      const created = await createDuty(
        pool,
        {
          ledger_id,
          duty_title,
          assigned_name,
          assigned_user_id: assigned_user_id ?? userId,
          is_guest,
          approval_required,
          category_code,
        },
        userId ? { by: userId } : undefined,
      );
      res.status(201).json(created);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/duties/:id/proof', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    const id = String(req.params.id ?? '');
    const { proof_image_url, memo } = req.body ?? {};
    try {
      const userId = resolveRequestUserId(req, res);
      const duty = await submitDutyProof(
        pool,
        id,
        { proof_image_url, memo },
        userId ? { by: userId } : undefined,
      );
      if (!duty) {
        res.status(404).json({ error: '당번 과업을 찾을 수 없습니다.' });
        return;
      }
      res.json({ success: true, duty });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/duties/:id/approve', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    const id = String(req.params.id ?? '');
    try {
      const userId = resolveRequestUserId(req, res);
      const duty = await approveDuty(pool, id, userId, userId ? { by: userId } : undefined);
      if (!duty) {
        res.status(404).json({ error: '당번 과업을 찾을 수 없습니다.' });
        return;
      }
      res.json({ success: true, duty });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  // -------------------------------------------------------------
  // 3. MoaAllowance (모아용돈)
  // -------------------------------------------------------------
  app.get('/api/v1/allowance', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const userId = resolveRequestUserId(req, res);
      const items = await listAllowances(pool, userId);
      res.json(items);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/allowance/request', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    const { amount, reason, requester_name, requester_user_id } = req.body ?? {};
    const parsedAmount = parsePositiveAmount(amount);
    if (parsedAmount === null || !reason || !String(reason).trim()) {
      res.status(400).json({ error: '0보다 큰 유효한 요청 금액과 사유를 입력해주세요.', code: 'INVALID_AMOUNT' });
      return;
    }
    try {
      const userId = resolveRequestUserId(req, res);
      const created = await requestAllowance(
        pool,
        {
          amount: parsedAmount,
          reason,
          requester_name,
          requester_user_id: requester_user_id ?? userId,
          approver_user_id: userId,
        },
        userId ? { by: userId } : undefined,
      );
      res.status(201).json(created);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/allowance/:id/pay', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    const id = String(req.params.id ?? '');
    const { payment_method = 'TOSS' } = req.body ?? {};
    try {
      const userId = resolveRequestUserId(req, res);
      const allowance = await payAllowance(
        pool,
        id,
        { payment_method, approver_user_id: userId },
        userId ? { sys: `PAY:${payment_method}`, by: userId } : undefined,
      );
      if (!allowance) {
        res.status(404).json({ error: '용돈 요청을 찾을 수 없습니다.' });
        return;
      }
      res.json({ success: true, allowance });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  // -------------------------------------------------------------
  // 4. MoaLoan (모아빌림)
  // -------------------------------------------------------------
  app.get('/api/v1/loans', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const userId = resolveRequestUserId(req, res);
      const items = await listLoans(pool, userId);
      res.json(items);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/loans', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    const { borrower_name, amount, due_date, note, ledger_id } = req.body ?? {};
    const parsedAmount = parsePositiveAmount(amount);
    if (!borrower_name || parsedAmount === null || !due_date) {
      res.status(400).json({ error: '차용인, 0보다 큰 유효한 금액 및 변제 예정일을 입력해주세요.', code: 'INVALID_AMOUNT' });
      return;
    }
    try {
      const userId = resolveRequestUserId(req, res);
      const created = await createLoan(
        pool,
        {
          borrower_name,
          amount: parsedAmount,
          due_date,
          note,
          lender_user_id: userId,
          ledger_id,
        },
        userId ? { by: userId } : undefined,
      );
      res.status(201).json(created);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/loans/:id/repay', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    const id = String(req.params.id ?? '');
    const { amount, note = '상환금 입금' } = req.body ?? {};
    const parsedAmount = parsePositiveAmount(amount);
    if (parsedAmount === null) {
      res.status(400).json({ error: '0보다 큰 유효한 상환 금액을 입력해주세요.', code: 'INVALID_AMOUNT' });
      return;
    }
    try {
      const userId = resolveRequestUserId(req, res);
      const loan = await repayLoan(
        pool,
        id,
        { amount: parsedAmount, note },
        userId ? { by: userId } : undefined,
      );
      if (!loan) {
        res.status(404).json({ error: '대여 내역을 찾을 수 없습니다.' });
        return;
      }
      res.json({ success: true, loan });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));
}
