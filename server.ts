import express from 'express';
import fs from 'fs';
import path from 'path';
import {
  createReadOnlyDecoySnapshot,
  getDecoyAuditLogs,
} from './server/decoy/decoyFixtures';
import { requireAdminOrOpsRole, requireAuth } from './server/auth/authMiddleware';
import {
  createAllowedHostsMiddleware,
  createRateLimitMiddleware,
  createSecurityHeadersAndCorsMiddleware,
} from './server/auth/securityMiddleware';
import { createAccessLoggerMiddleware } from './server/middleware/accessLogger';
import { closeDbPool, closeOpsDbPool, getDbPool, initDbPool, initOpsDbPool } from './server/db/pool';
import { handleRouteError } from './server/routes/routeHelpers';
import { registerCoreV1Routes } from './server/routes/coreV1Routes';
import { registerGameRoomV1Routes } from './server/routes/gameRoomV1Routes';
import { registerP05V1Routes } from './server/routes/p05V1Routes';
import { registerStage2V1Routes } from './server/routes/stage2V1Routes';
import { registerStage3V1Routes } from './server/routes/stage3V1Routes';
import { registerSysOpsV1Routes } from './server/routes/sysOpsV1Routes';
import { runRecurringIncomeSchedule } from './server/repositories/recurringRuleRepository';
import { assertProductionEnvPreflight } from './server/config/envPreflight';

async function startServer() {
  const preflight = assertProductionEnvPreflight();
  const dbPool = initDbPool();
  initOpsDbPool();
  if (!dbPool) {
    console.warn(
      '[MoaBogo] DATABASE_URL 미설정: 메인화면 및 게스트 게임만 이용 가능하며 로그인·데이터 서비스는 503 차단됩니다.',
    );
  }

  const app = express();
  app.set('trust proxy', preflight.trustProxy);
  const PORT = Number(process.env.PORT) || 3000;

  const jsonDefaultParser = express.json({ limit: '2mb' });
  const jsonOcrParser = express.json({ limit: '15mb' });
  app.use((req, res, next) => {
    if (req.path.startsWith('/api/v1/ocr/')) {
      jsonOcrParser(req, res, next);
      return;
    }
    jsonDefaultParser(req, res, next);
  });

  // 호스트 허용 검증, 구조화 액세스 로거, 보안 헤더, CORS 및 API Rate Limit 미들웨어
  app.use(createAllowedHostsMiddleware());
  app.use(createAccessLoggerMiddleware());
  app.use(createSecurityHeadersAndCorsMiddleware());
  app.use(
    '/api/v1/',
    createRateLimitMiddleware({
      windowMs: 60_000,
      maxRequests: 180,
      keyPrefix: 'api',
      maxEntries: 10_000,
      skip: (req) => {
        const cleanPath = req.originalUrl.split('?')[0].toLowerCase();
        return cleanPath === '/api/v1/auth' || cleanPath.startsWith('/api/v1/auth/');
      },
    }),
  );
  app.use(
    '/api/v1/auth/',
    createRateLimitMiddleware({
      windowMs: 60_000,
      maxRequests: 30,
      keyPrefix: 'auth',
      maxEntries: 5_000,
    }),
  );

  // -------------------------------------------------------------
  // REST API Endpoints (Stage-1, Stage-2, Stage-3 PostgreSQL Persisted Routes)
  // -------------------------------------------------------------
  registerCoreV1Routes(app);
  registerStage2V1Routes(app);
  registerStage3V1Routes(app);
  registerSysOpsV1Routes(app);

  // BKL-FIX-04: 고정수입 자동 스케줄러 (1시간 주기 멱등 실행, .unref()로 종료 블로킹 방지)
  if (dbPool && process.env.DISABLE_RECURRING_CRON !== 'true') {
    const cronTimer = setInterval(() => {
      const activePool = getDbPool();
      if (!activePool) return;
      void runRecurringIncomeSchedule(activePool).catch((err) => {
        console.error('[MoaBogo Recurring Cron Error]', err);
      });
    }, 60 * 60 * 1000);
    cronTimer.unref?.();
  }

  // -------------------------------------------------------------
  // 9. 통합 게임방 라우트 (게스트 실시간 SSE + BKL-LAD-03 보안 영속 방)
  // -------------------------------------------------------------
  const gameRoomHandles = registerGameRoomV1Routes(app);
  registerP05V1Routes(app);

  // 10. Read-Only Isolated AI Honeypot / Decoy Sandbox Routes (프로덕션 비활성화)
  if (process.env.NODE_ENV !== 'production') {
    app.get('/api/v1/decoy/snapshot', (req, res) => {
      const snapshot = createReadOnlyDecoySnapshot({
        method: req.method,
        path: req.originalUrl,
        clientIp: req.ip || 'unknown',
        userAgent: req.get('user-agent') || 'unknown',
        reason: 'HONEYPOT_READONLY_SNAPSHOT',
      });
      res.json(snapshot);
    });

    app.get('/api/v1/decoy/audit-logs', requireAuth, requireAdminOrOpsRole, (_req, res) => {
      res.json(getDecoyAuditLogs());
    });
  }

  // -------------------------------------------------------------
  // Dev & Static Serving Setup
  // -------------------------------------------------------------
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      cacheDir: '/tmp/.vite', // 🔑 [핵심] EACCES 권한 에러 영구 해결
      server: {
        middlewareMode: true,
        allowedHosts: true, // 🔑 [핵심] AI Studio Cloud Run 및 임의 도메인 호스트 허용
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    // 🚀 [404 해결] index.html을 Vite로 변환하여 서빙하는 라우트 핸들러
    app.use('*', async (req, res, next) => {
      const url = req.originalUrl;
      try {
        const indexPath = path.resolve('index.html');
        if (fs.existsSync(indexPath)) {
          let template = fs.readFileSync(indexPath, 'utf-8');
          template = await vite.transformIndexHtml(url, template);
          return res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
        }
        next();
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });

  } else {
    const distPath = path.resolve('dist');
    const indexHtmlPath = path.join(distPath, 'index.html');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        return res.status(404).json({
          error: '요청한 API 경로를 찾을 수 없습니다.',
          code: 'API_NOT_FOUND',
        });
      }
      if (!fs.existsSync(indexHtmlPath)) {
        return res.status(503).json({
          error: '프론트엔드 빌드 산출물(dist/index.html)이 없습니다. npm run build를 먼저 실행하세요.',
          code: 'DIST_NOT_READY',
        });
      }
      return res.sendFile(indexHtmlPath);
    });
  }

  // 전역 Express 에러 핸들러 (미처리 동기/비동기 예외 JSON 응답 보장)
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (res.headersSent) return;
    handleRouteError(res, err);
  });

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[MoaBogo] Server is running on http://0.0.0.0:${PORT}`);
  });

  let shuttingDown = false;
  const shutdown = (signal: NodeJS.Signals) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[MoaBogo] ${signal} received. Starting graceful shutdown...`);

    gameRoomHandles.closeAllStreams();
    gameRoomHandles.stopCleanupTimer();

    const forceTimer = setTimeout(() => {
      console.error('[MoaBogo] Graceful shutdown timed out. Forcing exit.');
      process.exit(1);
    }, 10_000);
    forceTimer.unref?.();

    httpServer.close(async () => {
      try {
        await Promise.allSettled([closeDbPool(), closeOpsDbPool()]);
      } finally {
        clearTimeout(forceTimer);
        process.exit(0);
      }
    });
  };

  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('[MoaBogo] Fatal startup error:', err);
  process.exit(1);
});
