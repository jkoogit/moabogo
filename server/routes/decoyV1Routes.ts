import type { Express } from 'express';
import { requireAdminOrOpsRole, requireAuth } from '../auth/authMiddleware';
import {
  defaultDecoyQuarantineStore,
  resolveDecoyHoneypotEnabled,
} from '../auth/securityMiddleware';
import {
  createReadOnlyDecoySnapshot,
  getDecoyAuditLogs,
} from '../decoy/decoyFixtures';

export interface DecoyRouteOptions {
  enabled?: boolean;
  quarantineStore?: typeof defaultDecoyQuarantineStore;
}

/**
 * 7차계획(050007) 7P-01: 디코이 스냅샷 및 보안 관제 API 라우트를 등록합니다.
 * - ENABLE_DECOY_HONEYPOT(또는 비프로덕션 기본값) 활성 시 활성화
 * - 감사 로그·격리 현황 조회 및 수동 해제는 requireAuth + requireAdminOrOpsRole 보호
 */
export function registerDecoyV1Routes(
  app: Express,
  options: DecoyRouteOptions = {},
): void {
  const enabled = options.enabled ?? resolveDecoyHoneypotEnabled();
  if (!enabled) return;

  const store = options.quarantineStore ?? defaultDecoyQuarantineStore;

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

  app.get('/api/v1/decoy/audit-logs', requireAuth, requireAdminOrOpsRole, (_req, res) => {
    const items = getDecoyAuditLogs();
    res.json({ items, total: items.length });
  });

  app.get('/api/v1/decoy/quarantines', requireAuth, requireAdminOrOpsRole, (_req, res) => {
    const items = store.list();
    res.json({ items, total: items.length });
  });

  app.delete('/api/v1/decoy/quarantines/:id', requireAuth, requireAdminOrOpsRole, (req, res) => {
    const targetId = String(req.params.id || '').trim();
    if (!targetId) {
      res.status(400).json({ error: '격리 ID가 필요합니다.', code: 'BAD_REQUEST' });
      return;
    }
    const released = store.release(targetId);
    if (!released) {
      res.status(404).json({ error: '해당 격리 항목을 찾을 수 없습니다.', code: 'NOT_FOUND' });
      return;
    }
    res.json({ released: true, id: targetId });
  });
}
