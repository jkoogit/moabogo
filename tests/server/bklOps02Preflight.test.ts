import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import express from 'express';
import {
  assertProductionEnvPreflight,
  resolveTrustProxySetting,
  validateProductionEnvPreflight,
} from '../../server/config/envPreflight';
import { createAllowedHostsMiddleware } from '../../server/auth/securityMiddleware';
import { registerCoreV1Routes } from '../../server/routes/coreV1Routes';

const VALID_32B_JWT = 'a'.repeat(32);
const VALID_32B_HMAC = 'b'.repeat(32);

test('resolveTrustProxySetting: 환경별 기본값 및 명시적 설정 파싱 검증', () => {
  assert.equal(resolveTrustProxySetting({ NODE_ENV: 'production' }), 1);
  assert.equal(resolveTrustProxySetting({ NODE_ENV: 'development' }), false);
  assert.equal(resolveTrustProxySetting({ NODE_ENV: 'production', TRUST_PROXY: 'false' }), false);
  assert.equal(resolveTrustProxySetting({ NODE_ENV: 'production', TRUST_PROXY: '0' }), false);
  assert.equal(resolveTrustProxySetting({ NODE_ENV: 'development', TRUST_PROXY: '1' }), 1);
  assert.equal(resolveTrustProxySetting({ NODE_ENV: 'production', TRUST_PROXY: '2' }), 2);
  assert.equal(resolveTrustProxySetting({ NODE_ENV: 'production', TRUST_PROXY: 'true' }), true);
  assert.equal(
    resolveTrustProxySetting({ NODE_ENV: 'production', TRUST_PROXY: 'loopback,uniquelocal' }),
    'loopback,uniquelocal',
  );
  assert.throws(
    () => resolveTrustProxySetting({ NODE_ENV: 'production', TRUST_PROXY: '-1' }),
    /0 이상/,
  );
});

test('Express trust proxy: 1홉 설정 시 X-Forwarded-For 스푸핑을 방어하고 실제 클라이언트 IP를 식별한다', async () => {
  const app = express();
  app.set('trust proxy', resolveTrustProxySetting({ NODE_ENV: 'production' }));
  app.get('/ip', (req, res) => {
    res.json({ ip: req.ip });
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = server.address() as AddressInfo;

  try {
    // 클라이언트가 왼쪽에 위조 IP(198.51.100.99)를 넣더라도, 1홉 신뢰 시 프록시가 추가한 우측 IP(203.0.113.45)만 채택
    const res = await fetch(`http://127.0.0.1:${port}/ip`, {
      headers: { 'x-forwarded-for': '198.51.100.99, 203.0.113.45' },
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { ip: string };
    assert.equal(body.ip, '203.0.113.45');
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
});

test('Express trust proxy: 비프로덕션 기본값(false)에서는 X-Forwarded-For 헤더를 무시한다', async () => {
  const app = express();
  app.set('trust proxy', resolveTrustProxySetting({ NODE_ENV: 'development' }));
  app.get('/ip', (req, res) => {
    res.json({ ip: req.ip });
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = server.address() as AddressInfo;

  try {
    const res = await fetch(`http://127.0.0.1:${port}/ip`, {
      headers: { 'x-forwarded-for': '203.0.113.45' },
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { ip: string };
    assert.notEqual(body.ip, '203.0.113.45');
    assert.ok(body.ip.includes('127.0.0.1'));
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
});

test('validateProductionEnvPreflight: 프로덕션 필수 변수 누락·짧은 시크릿·와일드카드 CORS를 Fail-Fast 차단한다', () => {
  const missingAll = validateProductionEnvPreflight({ NODE_ENV: 'production' });
  assert.equal(missingAll.ok, false);
  assert.ok(missingAll.errors.some((e) => e.includes('AUTH_JWT_SECRET')));
  assert.ok(missingAll.errors.some((e) => e.includes('GAME_HMAC_SECRET')));
  assert.ok(missingAll.errors.some((e) => e.includes('CORS_ALLOWED_ORIGINS')));
  assert.ok(missingAll.errors.some((e) => e.includes('ADMIN_USER_IDS')));

  const wildcardAndShort = validateProductionEnvPreflight({
    NODE_ENV: 'production',
    AUTH_JWT_SECRET: 'too-short',
    GAME_HMAC_SECRET: 'also-short',
    CORS_ALLOWED_ORIGINS: '*',
    DATABASE_URL: 'mysql://invalid',
  });
  assert.equal(wildcardAndShort.ok, false);
  assert.equal(wildcardAndShort.errors.length, 5);

  assert.throws(
    () => assertProductionEnvPreflight({ NODE_ENV: 'production' }),
    /MoaBogo Env Preflight Failed/,
  );
});

test('validateProductionEnvPreflight: 프로덕션 정상 설정 통과 및 선택 경고 분리 검증', () => {
  const validStrict = validateProductionEnvPreflight({
    NODE_ENV: 'production',
    TRUST_PROXY: '1',
    AUTH_JWT_SECRET: VALID_32B_JWT,
    GAME_HMAC_SECRET: VALID_32B_HMAC,
    CORS_ALLOWED_ORIGINS: 'https://moabogo.com,https://www.moabogo.com',
    ADMIN_USER_IDS: '00000000-0000-0000-0000-000000000001',
    DATABASE_URL: 'postgres://moabogo_app:secret@postgres:5432/moabogo_prd',
  });
  assert.equal(validStrict.ok, true);
  assert.equal(validStrict.errors.length, 0);
  assert.equal(validStrict.warnings.length, 0);
  assert.equal(validStrict.trustProxy, 1);

  // GAME_HMAC_SECRET 미설정(폴백) + TRUST_PROXY=true -> 통과하되 경고 발행
  const fallbackWithWarnings = validateProductionEnvPreflight({
    NODE_ENV: 'production',
    TRUST_PROXY: 'true',
    AUTH_JWT_SECRET: VALID_32B_JWT,
    CORS_ALLOWED_ORIGINS: 'https://moabogo.com',
    ADMIN_USER_IDS: '00000000-0000-0000-0000-000000000001',
    DATABASE_URL: 'postgresql://moabogo_app:secret@postgres:5432/moabogo_prd',
  });
  assert.equal(fallbackWithWarnings.ok, true);
  assert.equal(fallbackWithWarnings.warnings.length, 2);

  // 비프로덕션(development)에서는 미설정 상태에서도 안전 통과
  const devResult = validateProductionEnvPreflight({ NODE_ENV: 'development' });
  assert.equal(devResult.ok, true);
  assert.equal(devResult.trustProxy, false);
});

test('createAllowedHostsMiddleware & /api/v1/health: 허용 호스트 검증 및 루프백 헬스체크 통과', async () => {
  const app = express();
  app.use(createAllowedHostsMiddleware({ ALLOWED_HOSTS: 'dev.moabogo.com' }));
  registerCoreV1Routes(app, () => null);
  app.get('/ping', (_req, res) => res.json({ ok: true }));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = server.address() as AddressInfo;

  const requestWithHost = (path: string, host?: string): Promise<{ status: number; body: Record<string, unknown> }> =>
    new Promise((resolve, reject) => {
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port,
          path,
          method: 'GET',
          headers: host ? { host } : undefined,
        },
        (res) => {
          let raw = '';
          res.setEncoding('utf8');
          res.on('data', (chunk) => {
            raw += chunk;
          });
          res.on('end', () => {
            resolve({
              status: res.statusCode ?? 0,
              body: JSON.parse(raw) as Record<string, unknown>,
            });
          });
        },
      );
      req.on('error', reject);
      req.end();
    });

  try {
    // 1. 허용된 도메인은 /ping 통과
    const allowedRes = await requestWithHost('/ping', 'dev.moabogo.com');
    assert.equal(allowedRes.status, 200);

    // 2. 비인가 호스트는 /ping 403 HOST_FORBIDDEN 차단
    const blockedRes = await requestWithHost('/ping', 'evil.example.com');
    assert.equal(blockedRes.status, 403);
    assert.equal(blockedRes.body.code, 'HOST_FORBIDDEN');

    // 3. /api/v1/health는 루프백(127.0.0.1)에서 DB 미연결 상태여도 200 OK 반환
    const healthRes = await fetch(`http://127.0.0.1:${port}/api/v1/health`);
    assert.equal(healthRes.status, 200);
    const healthBody = (await healthRes.json()) as { status: string };
    assert.equal(healthBody.status, 'ok');
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
});
