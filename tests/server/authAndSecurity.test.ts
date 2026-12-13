import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import express from 'express';
import type { Pool } from 'pg';
import {
  createRateLimitMiddleware,
  createSecurityHeadersAndCorsMiddleware,
} from '../../server/auth/securityMiddleware';
import {
  createAccessLoggerMiddleware,
  type AccessLogEntry,
} from '../../server/middleware/accessLogger';
import {
  resolveJwtSecret,
  resolveUserRoleFromEnv,
  signAuthToken,
  verifyAuthToken,
} from '../../server/auth/tokenService';
import { registerCoreV1Routes } from '../../server/routes/coreV1Routes';
import { registerSysOpsV1Routes } from '../../server/routes/sysOpsV1Routes';

async function withExpressApp(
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

test('JWT tokenService: HS256 서명 검증, alg:none/kid/만료/클레임 변조 차단 및 프로덕션 Fail-Closed', () => {
  const userId = '01950000-0000-7000-8000-000000000001';
  const token = signAuthToken({ userId, role: 'USER' });
  const claims = verifyAuthToken(token);
  assert.ok(claims);
  assert.equal(claims.sub, userId);
  assert.equal(claims.role, 'USER');
  assert.equal(claims.iss, 'moabogo-api');
  assert.equal(claims.aud, 'moabogo-web');

  // 1) alg: none 우회 차단
  const [, payloadB64] = token.split('.');
  const noneHeaderB64 = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  assert.equal(verifyAuthToken(`${noneHeaderB64}.${payloadB64}.`), null);

  // 2) 서명 변조 차단
  const parts = token.split('.');
  const tamperedPayload = Buffer.from(
    JSON.stringify({ ...claims, role: 'ADMIN' }),
  ).toString('base64url');
  assert.equal(verifyAuthToken(`${parts[0]}.${tamperedPayload}.${parts[2]}`), null);

  // 3) kid/jku 외부 키 참조 헤더 포함 시 서명이 맞아도 차단
  const kidHeader = Buffer.from(
    JSON.stringify({ alg: 'HS256', typ: 'JWT', kid: '../../etc/passwd' }),
  ).toString('base64url');
  const kidInput = `${kidHeader}.${payloadB64}`;
  const kidSig = crypto
    .createHmac('sha256', resolveJwtSecret())
    .update(kidInput)
    .digest('base64url');
  assert.equal(verifyAuthToken(`${kidInput}.${kidSig}`), null);

  // 4) 만료된 토큰 차단
  const expiredPayload = Buffer.from(
    JSON.stringify({ ...claims, exp: Math.floor(Date.now() / 1000) - 120 }),
  ).toString('base64url');
  const expInput = `${parts[0]}.${expiredPayload}`;
  const expSig = crypto
    .createHmac('sha256', resolveJwtSecret())
    .update(expInput)
    .digest('base64url');
  assert.equal(verifyAuthToken(`${expInput}.${expSig}`), null);

  // 5) 과대 길이 토큰 차단
  assert.equal(verifyAuthToken(`${token}${'a'.repeat(2100)}`), null);

  // 6) 프로덕션 환경에서 약한/미설정 시크릿 Fail-Closed
  const prevNodeEnv = process.env.NODE_ENV;
  const prevSecret = process.env.AUTH_JWT_SECRET;
  try {
    process.env.NODE_ENV = 'production';
    delete process.env.AUTH_JWT_SECRET;
    assert.throws(() => resolveJwtSecret(), /AUTH_JWT_SECRET/);

    process.env.AUTH_JWT_SECRET = 'short-secret';
    assert.throws(() => resolveJwtSecret(), /최소 32바이트/);
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
    if (prevSecret === undefined) delete process.env.AUTH_JWT_SECRET;
    else process.env.AUTH_JWT_SECRET = prevSecret;
  }
});

test('resolveUserRoleFromEnv: 서버 화이트리스트 기반으로만 ADMIN/OPS 역할 부여', () => {
  const prevAdmins = process.env.ADMIN_USER_EMAILS;
  const prevOps = process.env.OPS_USER_EMAILS;
  try {
    process.env.ADMIN_USER_EMAILS = 'admin@moabogo.local';
    process.env.OPS_USER_EMAILS = 'ops@moabogo.local';

    assert.equal(resolveUserRoleFromEnv('admin@moabogo.local'), 'ADMIN');
    assert.equal(resolveUserRoleFromEnv('ops@moabogo.local'), 'OPS');
    assert.equal(resolveUserRoleFromEnv('guest@moabogo.local'), 'USER');
  } finally {
    if (prevAdmins === undefined) delete process.env.ADMIN_USER_EMAILS;
    else process.env.ADMIN_USER_EMAILS = prevAdmins;
    if (prevOps === undefined) delete process.env.OPS_USER_EMAILS;
    else process.env.OPS_USER_EMAILS = prevOps;
  }
});

test('WP-01 인증·인가 통합 검증: x-user-id 사칭 차단(401), social-login JWT 발급, sysOps RBAC(401/403/200)', async () => {
  const userId = '01950000-0000-7000-8000-000000000001';
  const mockDbPool = {
    async query(sql: string) {
      if (sql.includes('FROM public.users') && sql.includes('WHERE provider_code')) {
        return {
          rows: [
            {
              user_id: userId,
              email_text: 'user@moabogo.local',
              nickname_name: '일반유저',
              provider_code: 'KAKAO',
              provider_id: null,
              personal_ocr_key_masked: null,
              created_at: new Date().toISOString(),
              version: 1,
            },
          ],
          rowCount: 1,
        };
      }
      if (sql.includes('UPDATE public.users')) {
        return {
          rows: [
            {
              user_id: userId,
              email_text: 'user@moabogo.local',
              nickname_name: '일반유저',
              provider_code: 'KAKAO',
              provider_id: null,
              personal_ocr_key_masked: null,
              created_at: new Date().toISOString(),
              version: 2,
            },
          ],
          rowCount: 1,
        };
      }
      if (sql.includes('FROM public.users') && sql.includes('WHERE user_id = $1')) {
        return {
          rows: [
            {
              user_id: userId,
              email_text: 'user@moabogo.local',
              nickname_name: '일반유저',
              provider_code: 'KAKAO',
              provider_id: null,
              personal_ocr_key_masked: null,
              created_at: new Date().toISOString(),
              version: 2,
            },
          ],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    },
  } as unknown as Pool;

  const mockOpsPool = {
    async query(sql: string) {
      if (sql.includes('information_schema.tables')) {
        return { rows: [{ public_cnt: 59, ops_cnt: 5 }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  } as unknown as Pool;

  await withExpressApp(
    (app) => {
      registerCoreV1Routes(app, () => mockDbPool);
      registerSysOpsV1Routes(app, () => mockOpsPool);
    },
    async (baseUrl) => {
      // 1) x-user-id 헤더 / query.user_id 사칭 시도 -> 401 차단
      const spoofRes = await fetch(`${baseUrl}/api/v1/user/me?user_id=${userId}`, {
        headers: { 'x-user-id': userId },
      });
      assert.equal(spoofRes.status, 401);

      // 2) social-login 시 클라이언트가 role: 'ADMIN'을 보내도 'USER' JWT만 발급
      const loginRes = await fetch(`${baseUrl}/api/v1/auth/social-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'KAKAO',
          email: 'user@moabogo.local',
          role: 'ADMIN',
        }),
      });
      assert.equal(loginRes.status, 200);
      const loginJson = (await loginRes.json()) as { token: string; role: string };
      assert.equal(loginJson.role, 'USER');
      assert.ok(verifyAuthToken(loginJson.token));

      // 3) 발급된 유효 JWT로 /api/v1/user/me 접근 성공
      const meRes = await fetch(`${baseUrl}/api/v1/user/me`, {
        headers: { Authorization: `Bearer ${loginJson.token}` },
      });
      assert.equal(meRes.status, 200);

      // 4) 일반 USER 토큰으로 /api/v1/system/db-ops/overview 접근 시 403 FORBIDDEN
      const sysOpsForbidden = await fetch(`${baseUrl}/api/v1/system/db-ops/overview`, {
        headers: { Authorization: `Bearer ${loginJson.token}` },
      });
      assert.equal(sysOpsForbidden.status, 403);

      // 5) ADMIN 토큰으로 /api/v1/system/db-ops/overview 접근 시 200 OK
      const adminToken = signAuthToken({ userId, role: 'ADMIN' });
      const sysOpsOk = await fetch(`${baseUrl}/api/v1/system/db-ops/overview`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(sysOpsOk.status, 200);
    },
  );
});

test('WP-01 보안 헤더, CORS 차단 및 Rate Limit(429) 검증', async () => {
  await withExpressApp(
    (app) => {
      app.use(createSecurityHeadersAndCorsMiddleware());
      app.use(createRateLimitMiddleware({ windowMs: 60_000, maxRequests: 2, keyPrefix: 'test' }));
      app.get('/ping', (_req, res) => res.json({ ok: true }));
    },
    async (baseUrl) => {
      // 비허용 Origin OPTIONS 프리플라이트 차단
      const corsBlocked = await fetch(`${baseUrl}/ping`, {
        method: 'OPTIONS',
        headers: { Origin: 'https://evil.example.com' },
      });
      assert.equal(corsBlocked.status, 403);

      // 보안 헤더 확인 & Rate Limit (1, 2 통과 -> 3번째 429)
      const r1 = await fetch(`${baseUrl}/ping`);
      assert.equal(r1.status, 200);
      assert.equal(r1.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(r1.headers.get('x-frame-options'), 'DENY');

      const r2 = await fetch(`${baseUrl}/ping`);
      assert.equal(r2.status, 200);

      const r3 = await fetch(`${baseUrl}/ping`);
      assert.equal(r3.status, 429);
    },
  );
});

test('6P-02 Rate Limit maxEntries LRU 퇴거 및 /api/v1/auth/* 이중 카운팅 분리 검증', async () => {
  await withExpressApp(
    (app) => {
      app.set('trust proxy', true);
      app.use(
        createRateLimitMiddleware({
          windowMs: 60_000,
          maxRequests: 1,
          keyPrefix: 'lru',
          maxEntries: 2,
        }),
      );
      app.get('/lru-ping', (_req, res) => res.json({ ok: true }));
    },
    async (baseUrl) => {
      // IP-A, IP-B 등록 (capacity=2)
      assert.equal((await fetch(`${baseUrl}/lru-ping`, { headers: { 'x-forwarded-for': '10.0.0.1' } })).status, 200);
      assert.equal((await fetch(`${baseUrl}/lru-ping`, { headers: { 'x-forwarded-for': '10.0.0.2' } })).status, 200);
      // IP-A 재호출 -> 429이지만 LRU MRU로 갱신됨 (가장 오래된 키는 IP-B)
      assert.equal((await fetch(`${baseUrl}/lru-ping`, { headers: { 'x-forwarded-for': '10.0.0.1' } })).status, 429);
      // IP-C 유입 -> capacity 초과로 IP-B가 퇴거되고 IP-A는 유지됨
      assert.equal((await fetch(`${baseUrl}/lru-ping`, { headers: { 'x-forwarded-for': '10.0.0.3' } })).status, 200);
      assert.equal((await fetch(`${baseUrl}/lru-ping`, { headers: { 'x-forwarded-for': '10.0.0.1' } })).status, 429);
      assert.equal((await fetch(`${baseUrl}/lru-ping`, { headers: { 'x-forwarded-for': '10.0.0.2' } })).status, 200);
    },
  );

  await withExpressApp(
    (app) => {
      app.use(
        '/api/v1/',
        createRateLimitMiddleware({
          windowMs: 60_000,
          maxRequests: 2,
          keyPrefix: 'api',
          skip: (req) => req.originalUrl.split('?')[0].startsWith('/api/v1/auth/'),
        }),
      );
      app.use(
        '/api/v1/auth/',
        createRateLimitMiddleware({
          windowMs: 60_000,
          maxRequests: 2,
          keyPrefix: 'auth',
        }),
      );
      app.post('/api/v1/auth/login', (_req, res) => res.json({ ok: true }));
      app.get('/api/v1/items', (_req, res) => res.json({ ok: true }));
    },
    async (baseUrl) => {
      assert.equal((await fetch(`${baseUrl}/api/v1/auth/login`, { method: 'POST' })).status, 200);
      assert.equal((await fetch(`${baseUrl}/api/v1/auth/login`, { method: 'POST' })).status, 200);
      // 3번째 auth 요청은 auth 리미터(2)에 걸려 429
      assert.equal((await fetch(`${baseUrl}/api/v1/auth/login`, { method: 'POST' })).status, 429);
      // /api/v1/auth/* 가 /api/v1/ 글로벌 버킷을 소진시키지 않았으므로 /api/v1/items 2회 정상 통과
      assert.equal((await fetch(`${baseUrl}/api/v1/items`)).status, 200);
      assert.equal((await fetch(`${baseUrl}/api/v1/items`)).status, 200);
      assert.equal((await fetch(`${baseUrl}/api/v1/items`)).status, 429);
    },
  );
});

test('6P-02 JSON 구조화 액세스 로거(X-Request-Id·민감 헤더 마스킹·SSE 구분) 검증', async () => {
  const logs: AccessLogEntry[] = [];

  await withExpressApp(
    (app) => {
      app.use(createAccessLoggerMiddleware({ sink: (entry) => logs.push(entry) }));
      app.get('/api/v1/ok', (_req, res) => res.json({ ok: true }));
      app.get('/api/v1/sse', (_req, res) => {
        res.setHeader('Content-Type', 'text/event-stream');
        res.write('data: ping\n\n');
        res.end();
      });
    },
    async (baseUrl) => {
      const res1 = await fetch(`${baseUrl}/api/v1/ok?token=secret123`, {
        headers: {
          Authorization: 'Bearer super-secret-jwt',
          Cookie: 'sid=secret-cookie',
          'X-Host-Token': 'host-secret',
          'User-Agent': 'MoaBogoTest/1.0',
        },
      });
      assert.equal(res1.status, 200);
      const reqId1 = res1.headers.get('x-request-id');
      assert.ok(reqId1 && reqId1.length >= 8);

      const res2 = await fetch(`${baseUrl}/api/v1/sse`, {
        headers: { 'X-Request-Id': 'req-custom-001' },
      });
      assert.equal(res2.status, 200);
      assert.equal(res2.headers.get('x-request-id'), 'req-custom-001');
    },
  );

  assert.equal(logs.length, 2);
  const first = logs[0];
  assert.equal(first.event, 'http_access');
  assert.equal(first.level, 'info');
  assert.equal(first.path, '/api/v1/ok'); // query string 제거 확인
  assert.equal(first.headers.authorization, '[REDACTED]');
  assert.equal(first.headers.cookie, '[REDACTED]');
  assert.equal(first.headers['x-host-token'], '[REDACTED]');
  assert.equal(first.headers['user-agent'], 'MoaBogoTest/1.0');
  assert.ok(typeof first.latencyMs === 'number' && first.latencyMs >= 0);

  const second = logs[1];
  assert.equal(second.requestId, 'req-custom-001');
  assert.equal(second.streamType, 'sse');
});
