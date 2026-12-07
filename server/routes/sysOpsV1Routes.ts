import type { Express, NextFunction, Request, Response } from 'express';
import type { Pool } from 'pg';
import { requireAdminOrOpsRole, requireAuth } from '../auth/authMiddleware';
import { getOpsDbPool } from '../db/pool';
import {
  getDbOpsOverview,
  listBackupCatalog,
  listCheckpointSnapshots,
  listDdlAuditLogs,
  listMigrationHistory,
  listRestoreDrills,
} from '../repositories/dbOpsRepository';
import { asyncHandler, handleRouteError } from './routeHelpers';

function createRequireOpsDbMiddleware(resolveOpsPool: () => Pool | null) {
  return (_req: Request, res: Response, next: NextFunction) => {
    const pool = resolveOpsPool();
    if (!pool) {
      res.status(503).json({
        error: 'DB_OPS_URL이 설정되지 않아 db_ops 운영 관제 조회가 비활성화되어 있습니다.',
        code: 'DB_OPS_UNAVAILABLE',
      });
      return;
    }
    res.locals.opsDbPool = pool;
    next();
  };
}

function parseLimit(raw: unknown): number | undefined {
  if (typeof raw !== 'string') return undefined;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

/**
 * Register SCR-SYS-01 db_ops.* monitoring read-only API routes.
 * Uses isolated opsPool (ops_migrator) so app_user remains blocked from db_ops schema.
 */
export function registerSysOpsV1Routes(
  app: Express,
  resolveOpsPool: () => Pool | null = getOpsDbPool,
): void {
  const requireOpsDb = createRequireOpsDbMiddleware(resolveOpsPool);

  app.get('/api/v1/system/db-ops/overview', requireAuth, requireAdminOrOpsRole, requireOpsDb, asyncHandler(async (_req, res) => {
    const pool = res.locals.opsDbPool as Pool;
    try {
      const overview = await getDbOpsOverview(pool);
      res.json(overview);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.get('/api/v1/system/db-ops/backups', requireAuth, requireAdminOrOpsRole, requireOpsDb, asyncHandler(async (req, res) => {
    const pool = res.locals.opsDbPool as Pool;
    try {
      const envName = typeof req.query.env === 'string' ? req.query.env : undefined;
      const items = await listBackupCatalog(pool, {
        envName,
        limit: parseLimit(req.query.limit),
      });
      res.json({ items });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.get('/api/v1/system/db-ops/restore-drills', requireAuth, requireAdminOrOpsRole, requireOpsDb, asyncHandler(async (req, res) => {
    const pool = res.locals.opsDbPool as Pool;
    try {
      const targetEnv = typeof req.query.env === 'string' ? req.query.env : undefined;
      const items = await listRestoreDrills(pool, {
        targetEnv,
        limit: parseLimit(req.query.limit),
      });
      res.json({ items });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.get('/api/v1/system/db-ops/migrations', requireAuth, requireAdminOrOpsRole, requireOpsDb, asyncHandler(async (req, res) => {
    const pool = res.locals.opsDbPool as Pool;
    try {
      const items = await listMigrationHistory(pool, parseLimit(req.query.limit));
      res.json({ items });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.get('/api/v1/system/db-ops/ddl-audits', requireAuth, requireAdminOrOpsRole, requireOpsDb, asyncHandler(async (req, res) => {
    const pool = res.locals.opsDbPool as Pool;
    try {
      const items = await listDdlAuditLogs(pool, parseLimit(req.query.limit));
      res.json({ items });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.get('/api/v1/system/db-ops/checkpoints', requireAuth, requireAdminOrOpsRole, requireOpsDb, asyncHandler(async (req, res) => {
    const pool = res.locals.opsDbPool as Pool;
    try {
      const items = await listCheckpointSnapshots(pool, parseLimit(req.query.limit));
      res.json({ items });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));
}
