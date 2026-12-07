import type { Express } from 'express';
import type { Pool } from 'pg';
import {
  requireAdminOrOpsRole,
  requireAuth,
  type AuthenticatedUser,
} from '../auth/authMiddleware';
import {
  defaultDecoyQuarantineStore,
  resolveDecoyHoneypotEnabled,
} from '../auth/securityMiddleware';
import { getDbPool } from '../db/pool';
import {
  createReadOnlyDecoySnapshot,
  getDecoyAuditLogs,
} from '../decoy/decoyFixtures';
import {
  listActiveDecoyQuarantinesFromDb,
  listDecoyAuditLogsFromDb,
  releaseDecoyQuarantineInDb,
} from '../repositories/decoyRepository';
import { asyncHandler } from './routeHelpers';

export interface DecoyRouteOptions {
  enabled?: boolean;
  quarantineStore?: typeof defaultDecoyQuarantineStore;
  resolveDbPool?: () => Pool | null;
}

/**
 * 7차계획(050007) 7P-01/7P-02: 디코이 스냅샷 및 보안 관제 API 라우트를 등록합니다.
 * - DB 연결 시 decoy_audit_logs / decoy_quarantines 영속 스토어와 동기화 조회·해제
 * - DB 미연결 시 인메모리 스토어로 무중단 fallback
 */
export function registerDecoyV1Routes(
  app: Express,
  options: DecoyRouteOptions = {},
): void {
  const enabled = options.enabled ?? resolveDecoyHoneypotEnabled();
  if (!enabled) return;

  const store = options.quarantineStore ?? defaultDecoyQuarantineStore;
  const resolvePool = options.resolveDbPool ?? getDbPool;

  app.get('/api/v1/decoy/snapshot', (req, res) => {
    const snapshot = createReadOnlyDecoySnapshot({
      method: req.method,
      path: req.originalUrl || req.path,
      clientIp: req.ip || req.socket.remoteAddress || 'unknown',
      userAgent: req.get('user-agent') || 'unknown',
      reason: 'HONEYPOT_READONLY_SNAPSHOT',
      quarantined: true,
    });
    res.json(snapshot);
  });

  app.get(
    '/api/v1/decoy/audit-logs',
    requireAuth,
    requireAdminOrOpsRole,
    asyncHandler(async (_req, res) => {
      const pool = resolvePool();
      const authUser = res.locals.authUser as AuthenticatedUser | undefined;
      const role = authUser?.role === 'OPS' ? 'OPS' : 'ADMIN';

      if (pool) {
        try {
          const items = await listDecoyAuditLogsFromDb(pool, role);
          res.json({ items, total: items.length, source: 'postgres' });
          return;
        } catch (err) {
          console.warn('[MoaBogo Decoy Audit DB Fallback]', (err as Error).message);
        }
      }

      const items = getDecoyAuditLogs();
      res.json({ items, total: items.length, source: 'memory' });
    }),
  );

  app.get(
    '/api/v1/decoy/quarantines',
    requireAuth,
    requireAdminOrOpsRole,
    asyncHandler(async (_req, res) => {
      const pool = resolvePool();
      const authUser = res.locals.authUser as AuthenticatedUser | undefined;
      const role = authUser?.role === 'OPS' ? 'OPS' : 'ADMIN';

      if (pool) {
        try {
          const items = await listActiveDecoyQuarantinesFromDb(pool, role);
          res.json({ items, total: items.length, source: 'postgres' });
          return;
        } catch (err) {
          console.warn('[MoaBogo Decoy Quarantine DB Fallback]', (err as Error).message);
        }
      }

      const items = store.list();
      res.json({ items, total: items.length, source: 'memory' });
    }),
  );

  app.delete(
    '/api/v1/decoy/quarantines/:id',
    requireAuth,
    requireAdminOrOpsRole,
    asyncHandler(async (req, res) => {
      const targetId = String(req.params.id || '').trim();
      if (!targetId) {
        res.status(400).json({ error: '격리 ID가 필요합니다.', code: 'BAD_REQUEST' });
        return;
      }

      const releasedMemory = store.release(targetId);
      const pool = resolvePool();
      const authUser = res.locals.authUser as AuthenticatedUser | undefined;
      const role = authUser?.role === 'OPS' ? 'OPS' : 'ADMIN';

      let releasedDb = false;
      if (pool) {
        try {
          releasedDb = await releaseDecoyQuarantineInDb(pool, targetId, role);
        } catch (err) {
          console.warn('[MoaBogo Decoy Quarantine Release Warn]', (err as Error).message);
        }
      }

      if (!releasedMemory && !releasedDb) {
        res.status(404).json({ error: '해당 격리 항목을 찾을 수 없습니다.', code: 'NOT_FOUND' });
        return;
      }

      res.json({ released: true, id: targetId });
    }),
  );
}
