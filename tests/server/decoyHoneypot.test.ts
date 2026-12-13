import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import express from 'express';
import {
  computeClientFingerprint,
  createDecoyHoneypotMiddleware,
  createDecoyQuarantineStore,
  DECOY_TRACE_COOKIE_NAME,
  resolveDecoyHoneypotEnabled,
  SCANNER_TRAP_PATHS,
  signDecoyTraceToken,
  verifyDecoyTraceToken,
} from '../../server/auth/securityMiddleware';
import { signAuthToken } from '../../server/auth/tokenService';
import {
  clearDecoyAuditLogs,
  clearIssuedHoneyTokens,
} from '../../server/decoy/decoyFixtures';
import type { Pool } from 'pg';
import {
  listActiveDecoyQuarantinesFromDb,
  listDecoyAuditLogsFromDb,
  persistDecoyAuditLog,
  releaseDecoyQuarantineInDb,
  upsertDecoyQuarantineInDb,
} from '../../server/repositories/decoyRepository';
import { registerDecoyV1Routes } from '../../server/routes/decoyV1Routes';

async function withTestServer(
  configure: (app: express.Express) => void,
  fn: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const app = express();
  app.use(express.json());
  configure(app);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = server.address() as AddressInfo;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
}

function extractTraceCookie(setCookieHeader: string | null): string | null {
  if (!setCookieHeader) return null;
  const match = new RegExp(`${DECOY_TRACE_COOKIE_NAME}=([^;]+)`).exec(setCookieHeader);
  return match ? `${DECOY_TRACE_COOKIE_NAME}=${match[1]}` : null;
}

test('7P-01 환경변수 및 HMAC 서명 추적 쿠키(mb_hv_trace) 검증', () => {
  assert.equal(resolveDecoyHoneypotEnabled({ NODE_ENV: 'production' }), false);
  assert.equal(
    resolveDecoyHoneypotEnabled({ NODE_ENV: 'production', ENABLE_DECOY_HONEYPOT: 'true' }),
    true,
  );
  assert.equal(
    resolveDecoyHoneypotEnabled({ NODE_ENV: 'development', ENABLE_DECOY_HONEYPOT: 'false' }),
    false,
  );

  const secret = 'test_decoy_cookie_secret_0123456789abcdef';
  const signed = signDecoyTraceToken('hv_trace_001', secret);
  assert.equal(verifyDecoyTraceToken(signed, secret), 'hv_trace_001');

  // 변조 및 잘못된 시크릿 거부
  assert.equal(verifyDecoyTraceToken(`${signed}00`, secret), null);
  assert.equal(verifyDecoyTraceToken('hv_trace_001.deadbeef', secret), null);
  assert.equal(verifyDecoyTraceToken(signed, 'wrong_secret'), null);
  assert.equal(verifyDecoyTraceToken(undefined, secret), null);
});

test('7P-01 트랩 라우트 Sinkhole 유인 격리, 정상 API 차단, /health 예외 및 관제 API 해제 통합 검증', async () => {
  clearDecoyAuditLogs();
  const store = createDecoyQuarantineStore();
  let realLedgerHitCount = 0;

  await withTestServer(
    (app) => {
      app.use(
        createDecoyHoneypotMiddleware(
          {
            enabled: true,
            ttlMs: 60_000,
            rateLimitMax: 30,
            cookieSecret: 'integration_secret_0123456789abcdef',
          },
          store,
        ),
      );
      registerDecoyV1Routes(app, { enabled: true, quarantineStore: store });

      app.get('/api/v1/health', (_req, res) => {
        res.json({ ok: true });
      });
      app.get('/api/v1/ledgers', (_req, res) => {
        realLedgerHitCount += 1;
        res.json({ items: ['real-ledger'] });
      });
      app.post('/api/v1/auth/login', (_req, res) => {
        realLedgerHitCount += 1;
        res.json({ ok: true });
      });
      app.get('/honeyview', (_req, res) => {
        res.status(200).send('<html>honeyview-spa-shell</html>');
      });
    },
    async (baseUrl) => {
      // 1) 격리 전 정상 API 호출 성공
      const beforeRes = await fetch(`${baseUrl}/api/v1/ledgers`);
      assert.equal(beforeRes.status, 200);
      assert.equal(realLedgerHitCount, 1);

      // 2) 스캐너 트랩 13종 중 /.env, /WP-ADMIN/ 호출 -> 200 가명 응답 + mb_hv_trace 발급
      assert.ok(SCANNER_TRAP_PATHS.size >= 12);
      const trapRes = await fetch(`${baseUrl}/.env`);
      assert.equal(trapRes.status, 200);
      const trapText = await trapRes.text();
      assert.match(trapText, /sandbox-decoy/);
      const traceCookie = extractTraceCookie(trapRes.headers.get('set-cookie'));
      assert.ok(traceCookie);

      const wpRes = await fetch(`${baseUrl}/WP-ADMIN/`, {
        headers: { cookie: traceCookie },
      });
      assert.equal(wpRes.status, 200);
      const wpJson = (await wpRes.json()) as { sandbox: boolean; read_only: boolean };
      assert.equal(wpJson.sandbox, true);
      assert.equal(wpJson.read_only, true);

      // 3) 격리 상태에서 정상 서비스 API(/api/v1/ledgers, /api/v1/auth/login) 접근 시 403 차단 (실 핸들러 미도달)
      const blockedLedger = await fetch(`${baseUrl}/api/v1/ledgers`, {
        headers: { cookie: traceCookie },
      });
      assert.equal(blockedLedger.status, 403);
      const blockedBody = (await blockedLedger.json()) as { code: string };
      assert.equal(blockedBody.code, 'SECURITY_QUARANTINED');

      const blockedAuth = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { cookie: traceCookie },
      });
      assert.equal(blockedAuth.status, 403);
      assert.equal(realLedgerHitCount, 1);

      // 4) /api/v1/health는 격리 상태에서도 항상 200 허용
      const healthRes = await fetch(`${baseUrl}/api/v1/health`, {
        headers: { cookie: traceCookie },
      });
      assert.equal(healthRes.status, 200);

      // 5) /honeyview 요청은 SPA 서빙(next)으로 정상 위임
      const hvRes = await fetch(`${baseUrl}/honeyview`, {
        headers: { cookie: traceCookie },
      });
      assert.equal(hvRes.status, 200);
      assert.match(await hvRes.text(), /honeyview-spa-shell/);

      // 6) 관제 API 권한 검증 (미인증 401, USER 403, ADMIN 200)
      const unauthAudit = await fetch(`${baseUrl}/api/v1/decoy/audit-logs`);
      assert.equal(unauthAudit.status, 401);

      const userToken = signAuthToken({
        userId: '01950000-0000-7000-8000-000000000001',
        role: 'USER',
      });
      const userAudit = await fetch(`${baseUrl}/api/v1/decoy/audit-logs`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      assert.equal(userAudit.status, 403);

      const adminToken = signAuthToken({
        userId: '01950000-0000-7000-8000-000000000002',
        role: 'ADMIN',
      });
      const adminAudit = await fetch(`${baseUrl}/api/v1/decoy/audit-logs`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(adminAudit.status, 200);
      const auditPayload = (await adminAudit.json()) as { items: unknown[]; total: number };
      assert.ok(auditPayload.total >= 4);

      const qRes = await fetch(`${baseUrl}/api/v1/decoy/quarantines`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(qRes.status, 200);
      const qPayload = (await qRes.json()) as { items: Array<{ id: string }>; total: number };
      assert.equal(qPayload.total, 1);

      // 7) 운영자 수동 격리 해제 후 정상 API 복구 확인
      const targetId = qPayload.items[0].id;
      const delRes = await fetch(`${baseUrl}/api/v1/decoy/quarantines/${targetId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(delRes.status, 200);

      const afterRelease = await fetch(`${baseUrl}/api/v1/ledgers`);
      assert.equal(afterRelease.status, 200);
      assert.equal(realLedgerHitCount, 2);
    },
  );
});

test('7P-01 AI 크롤러 시그니처 즉시 차단 및 격리 TTL 만료·Rate Limit 검증', async () => {
  clearDecoyAuditLogs();
  const store = createDecoyQuarantineStore();

  await withTestServer(
    (app) => {
      app.use(
        createDecoyHoneypotMiddleware(
          {
            enabled: true,
            ttlMs: 80,
            rateLimitMax: 2,
            cookieSecret: 'bot_test_secret_0123456789abcdef',
          },
          store,
        ),
      );
      app.get('/api/v1/ledgers', (_req, res) => {
        res.json({ ok: true });
      });
    },
    async (baseUrl) => {
      // 1) GPTBot 시그니처로 /api/v1/ledgers 접근 시 즉시 403 차단
      const botRes = await fetch(`${baseUrl}/api/v1/ledgers`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; GPTBot/1.0)' },
      });
      assert.equal(botRes.status, 403);

      // 2) 일반 UA로 바꿔도 동일 IP 격리 유지 + rateLimitMax(2) 초과 시 429 반환
      const r1 = await fetch(`${baseUrl}/api/v1/ledgers`);
      assert.equal(r1.status, 403);
      const r2 = await fetch(`${baseUrl}/api/v1/ledgers`);
      assert.equal(r2.status, 403);
      const r3 = await fetch(`${baseUrl}/api/v1/ledgers`);
      assert.equal(r3.status, 429);

      // 3) TTL(80ms) 만료 후 정상 요청 복구
      await new Promise((resolve) => setTimeout(resolve, 110));
      const recovered = await fetch(`${baseUrl}/api/v1/ledgers`, {
        headers: { 'User-Agent': 'Mozilla/5.0 NormalBrowser' },
      });
      assert.equal(recovered.status, 200);
    },
  );
});

test('7P-02 decoyRepository: SECURITY DEFINER 영속화, RLS ADMIN 컨텍스트 조회 및 수동 해제 검증', async () => {
  const queries: Array<{ sql: string; params?: unknown[] }> = [];
  const mockPool = {
    query: async (sql: string, params?: unknown[]) => {
      queries.push({ sql, params });
      return { rows: [], rowCount: 1 };
    },
    connect: async () => ({
      query: async (sql: string, params?: unknown[]) => {
        queries.push({ sql, params });
        if (sql.includes('FROM public.decoy_audit_logs')) {
          return {
            rows: [
              {
                audit_id: 'decoy_audit_db_1',
                requested_at: new Date('2026-12-08T01:00:00Z'),
                method: 'GET',
                path: '/.env',
                client_ip: '203.0.113.9',
                user_agent: 'sqlmap/1.7',
                reason: 'TRAP_ROUTE_HIT',
                fingerprint: 'fp-1234',
                trace_id: 'hv_trace_db_1',
                quarantined: true,
              },
            ],
            rowCount: 1,
          };
        }
        if (sql.includes('FROM public.decoy_quarantines')) {
          return {
            rows: [
              {
                id: 'hv_trace_db_1',
                client_ip: '203.0.113.9',
                fingerprint: 'fp-1234',
                trace_id: 'hv_trace_db_1',
                reason: 'TRAP_ROUTE_HIT',
                quarantined_at: new Date('2026-12-08T01:00:00Z'),
                expires_at: new Date('2026-12-08T02:00:00Z'),
                hit_count: 3,
              },
            ],
            rowCount: 1,
          };
        }
        return { rows: [], rowCount: 1 };
      },
      release: () => {},
    }),
  } as unknown as Pool;

  await persistDecoyAuditLog(mockPool, {
    audit_id: 'decoy_audit_db_1',
    requested_at: '2026-12-08T01:00:00.000Z',
    method: 'GET',
    path: '/.env',
    client_ip: '203.0.113.9',
    user_agent: 'sqlmap/1.7',
    reason: 'TRAP_ROUTE_HIT',
    fingerprint: 'fp-1234',
    trace_id: 'hv_trace_db_1',
    quarantined: true,
  });
  await upsertDecoyQuarantineInDb(mockPool, {
    id: 'hv_trace_db_1',
    clientIp: '203.0.113.9',
    fingerprint: 'fp-1234',
    traceId: 'hv_trace_db_1',
    reason: 'TRAP_ROUTE_HIT',
    quarantinedAt: '2026-12-08T01:00:00.000Z',
    expiresAt: Date.now() + 60_000,
    hitCount: 1,
  });

  const logs = await listDecoyAuditLogsFromDb(mockPool, 'ADMIN', 50);
  assert.equal(logs.length, 1);
  assert.equal(logs[0].audit_id, 'decoy_audit_db_1');

  const active = await listActiveDecoyQuarantinesFromDb(mockPool, 'OPS');
  assert.equal(active.length, 1);
  assert.equal(active[0].hitCount, 3);

  const released = await releaseDecoyQuarantineInDb(mockPool, 'hv_trace_db_1', 'ADMIN');
  assert.equal(released, true);

  assert.ok(queries.some((q) => q.sql.includes('fn_record_decoy_audit_log')));
  assert.ok(queries.some((q) => q.sql.includes('fn_upsert_decoy_quarantine')));
  assert.ok(queries.some((q) => q.sql.includes(`set_config('app.current_user_role'`)));
});

test('7P-03 Honey-Token 재사용 적발, Shadow Routing, JA3/JA4 핑거프린트 및 순차 탐색 탐지 검증', async () => {
  clearDecoyAuditLogs();
  clearIssuedHoneyTokens();
  const store = createDecoyQuarantineStore();
  let realApiHitCount = 0;

  // 1) JA3/JA4 헤더가 핑거프린트에 반영되는지 검증
  const fpA = computeClientFingerprint({
    header: (name: string) => {
      const map: Record<string, string> = {
        'user-agent': 'Mozilla/5.0',
        'x-ja3-fingerprint': 'ja3_hash_alpha',
      };
      return map[name.toLowerCase()];
    },
  } as unknown as express.Request);
  const fpB = computeClientFingerprint({
    header: (name: string) => {
      const map: Record<string, string> = {
        'user-agent': 'Mozilla/5.0',
        'x-ja3-fingerprint': 'ja3_hash_beta',
      };
      return map[name.toLowerCase()];
    },
  } as unknown as express.Request);
  assert.notEqual(fpA, fpB);

  await withTestServer(
    (app) => {
      app.use(
        createDecoyHoneypotMiddleware(
          {
            enabled: true,
            ttlMs: 60_000,
            rateLimitMax: 50,
            cookieSecret: 'p03_test_secret_0123456789abcdef',
            shadowReadRouting: true,
            tarpitMs: 25,
            probeThreshold: 4,
          },
          store,
        ),
      );
      app.get('/api/v1/ledgers', (_req, res) => {
        realApiHitCount += 1;
        res.json({ real: true });
      });
      app.post('/api/v1/ledgers', (_req, res) => {
        realApiHitCount += 1;
        res.json({ real: true });
      });
      app.get('/api/v1/probe/*', (_req, res) => {
        res.status(404).json({ error: 'not found' });
      });
    },
    async (baseUrl) => {
      // 2) 트랩 응답에서 워터마크 Honey-Token 추출
      const trapRes = await fetch(`${baseUrl}/.env`);
      assert.equal(trapRes.status, 200);
      const envBody = await trapRes.text();
      const tokenMatch = /SANDBOX_API_KEY=(mb_ht_[a-f0-9]+)/.exec(envBody);
      assert.ok(tokenMatch);
      const honeyToken = tokenMatch[1];

      // 3) 격리된 유입이 Shadow Routing 활성 상태에서 GET /api/v1/ledgers 호출 시 실 핸들러 미도달 + 가명 응답 반환
      const startedAt = Date.now();
      const shadowRes = await fetch(`${baseUrl}/api/v1/ledgers`);
      const elapsedMs = Date.now() - startedAt;
      assert.equal(shadowRes.status, 200);
      assert.ok(elapsedMs >= 15);
      const shadowJson = (await shadowRes.json()) as { sandbox: boolean; items: unknown[] };
      assert.equal(shadowJson.sandbox, true);
      assert.ok(shadowJson.items.length > 0);
      assert.equal(realApiHitCount, 0);

      // 4) 격리된 유입의 POST /api/v1/ledgers는 Shadow Routing에서도 403 차단
      const postBlocked = await fetch(`${baseUrl}/api/v1/ledgers`, { method: 'POST' });
      assert.equal(postBlocked.status, 403);
      assert.equal(realApiHitCount, 0);

      // 5) 격리 해제 후에도 유출된 Honey-Token 재사용 시 즉시 403 적발
      store.clear();
      const reuseRes = await fetch(`${baseUrl}/api/v1/ledgers`, {
        headers: { Authorization: `Bearer ${honeyToken}` },
      });
      assert.equal(reuseRes.status, 403);
      assert.equal(realApiHitCount, 0);

      // 6) 격리 해제 후 미인증 순차 탐색(probeThreshold=4) 적발 검증
      store.clear();
      for (let i = 1; i <= 3; i += 1) {
        const r = await fetch(`${baseUrl}/api/v1/probe/item-${i}`);
        assert.equal(r.status, 404);
      }
      const probeBlocked = await fetch(`${baseUrl}/api/v1/probe/item-4`);
      assert.equal(probeBlocked.status, 403);
    },
  );
});

test('7P-04 침투·트랩 13종 전수 매트릭스, 위변조 쿠키 방어 및 정상 대시보드 오탐 방지 E2E 검증', async () => {
  clearDecoyAuditLogs();
  clearIssuedHoneyTokens();
  const store = createDecoyQuarantineStore();

  await withTestServer(
    (app) => {
      app.use(
        createDecoyHoneypotMiddleware(
          {
            enabled: true,
            ttlMs: 60_000,
            rateLimitMax: 100,
            cookieSecret: 'p04_e2e_secret_0123456789abcdef',
            probeThreshold: 12,
          },
          store,
        ),
      );
      app.get('/api/v1/user/me', (_req, res) => res.json({ ok: 'me' }));
      app.get('/api/v1/user/settings', (_req, res) => res.json({ ok: 'settings' }));
      app.get('/api/v1/ledgers', (_req, res) => res.json({ ok: 'ledgers' }));
      app.get('/api/v1/goals', (_req, res) => res.json({ ok: 'goals' }));
      app.get('/api/v1/duties', (_req, res) => res.json({ ok: 'duties' }));
    },
    async (baseUrl) => {
      // 1) 정상 대시보드 초기 로딩(서로 다른 GET API 5건 연속 호출) 오탐 없이 모두 200 통과
      const normalPaths = [
        '/api/v1/user/me',
        '/api/v1/user/settings',
        '/api/v1/ledgers',
        '/api/v1/goals',
        '/api/v1/duties',
      ];
      for (const p of normalPaths) {
        const res = await fetch(`${baseUrl}${p}`, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0' },
        });
        assert.equal(res.status, 200);
      }
      assert.equal(store.list().length, 0);

      // 2) 위변조된 mb_hv_trace 쿠키가 정상 요청에 혼입되어도 신뢰 토큰으로 수락되지 않음
      const forgedRes = await fetch(`${baseUrl}/api/v1/ledgers`, {
        headers: {
          cookie: `${DECOY_TRACE_COOKIE_NAME}=forged_id.deadbeefcafebabe`,
          'User-Agent': 'Mozilla/5.0 NormalBrowser',
        },
      });
      assert.equal(forgedRes.status, 200);
      assert.equal(store.list().length, 0);

      // 3) 스캐너 트랩 13종 전수 독립 Sinkhole 검증 (매 경로마다 store 초기화)
      for (const trapPath of SCANNER_TRAP_PATHS) {
        store.clear();
        const res = await fetch(`${baseUrl}${trapPath}`, {
          headers: { 'User-Agent': 'Mozilla/5.0 ScannerTest' },
        });
        assert.equal(res.status, 200, `트랩 경로 ${trapPath} 는 200 가명 응답이어야 함`);
        assert.ok(extractTraceCookie(res.headers.get('set-cookie')), `${trapPath} 쿠키 발급 누락`);
        assert.equal(store.list().length, 1, `${trapPath} 호출 후 독립 격리 1건 생성 필요`);
      }
    },
  );
});
