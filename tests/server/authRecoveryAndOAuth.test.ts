import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import express from 'express';
import type { Pool } from 'pg';
import {
  __resetEmailVerificationStoreForTests,
  consumeEmailVerificationToken,
  EmailVerificationError,
  sendEmailVerificationCode,
  verifyEmailVerificationCode,
} from '../../server/services/emailVerificationService';
import {
  __resetOAuthStoreForTests,
  buildOAuthAuthorizeUrl,
  consumeOAuthExchangeCode,
  consumeOAuthSignupToken,
  getOAuthProvidersStatus,
  issueOAuthExchangeCode,
  issueOAuthSignupToken,
  OAuthServiceError,
  peekOAuthSignupProfile,
} from '../../server/services/oauthService';
import { registerCoreV1Routes } from '../../server/routes/coreV1Routes';

async function withCoreApp(
  pool: Pool,
  fn: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const app = express();
  app.use(express.json());
  registerCoreV1Routes(app, () => pool);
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

test('이메일 인증: verificationToken 발급 후 1회성 소비 및 재사용/이메일 불일치 차단', async () => {
  __resetEmailVerificationStoreForTests();

  let capturedCode = '';
  const origInfo = console.info;
  console.info = (...args: unknown[]) => {
    const line = args.map(String).join(' ');
    const match = line.match(/code=(\d{6})/);
    if (match) capturedCode = match[1];
  };
  try {
    const sendRes = await sendEmailVerificationCode('verify_test@moabogo.local');
    assert.equal(sendRes.success, true);
    assert.equal(sendRes.deliveryMode, 'DEV_CONSOLE');
    assert.match(capturedCode, /^\d{6}$/);

    const verifyRes = verifyEmailVerificationCode('verify_test@moabogo.local', capturedCode);
    assert.equal(verifyRes.verified, true);
    assert.ok(verifyRes.verificationToken);

    assert.throws(
      () => consumeEmailVerificationToken('other@moabogo.local', verifyRes.verificationToken),
      (err: unknown) => err instanceof EmailVerificationError && err.statusCode === 401,
    );

    consumeEmailVerificationToken('verify_test@moabogo.local', verifyRes.verificationToken);

    assert.throws(
      () => consumeEmailVerificationToken('verify_test@moabogo.local', verifyRes.verificationToken),
      (err: unknown) => err instanceof EmailVerificationError && err.statusCode === 401,
    );
  } finally {
    console.info = origInfo;
    __resetEmailVerificationStoreForTests();
  }
});

test('OAuth 서비스: 공급자 키 상태 조회, 인가 URL 생성 및 단기 교환코드 1회성 검증', () => {
  __resetOAuthStoreForTests();
  const prevKakao = process.env.KAKAO_CLIENT_ID;
  const prevNaver = process.env.NAVER_CLIENT_ID;
  const prevGoogle = process.env.GOOGLE_CLIENT_ID;

  try {
    delete process.env.KAKAO_CLIENT_ID;
    delete process.env.NAVER_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_ID;

    const unconfigured = getOAuthProvidersStatus();
    assert.deepEqual(
      unconfigured.map((p) => p.provider),
      ['KAKAO', 'NAVER', 'GOOGLE'],
    );
    assert.equal(unconfigured.every((p) => p.configured === false), true);

    assert.throws(
      () => buildOAuthAuthorizeUrl('KAKAO', 'http://localhost:3000', 'LOGIN'),
      (err: unknown) => err instanceof OAuthServiceError && err.statusCode === 503,
    );

    process.env.KAKAO_CLIENT_ID = 'test-kakao-rest-key';
    const authorizeUrl = buildOAuthAuthorizeUrl('KAKAO', 'http://localhost:3000', 'SIGNUP');
    assert.ok(authorizeUrl.startsWith('https://kauth.kakao.com/oauth/authorize?'));
    assert.ok(authorizeUrl.includes('client_id=test-kakao-rest-key'));
    assert.ok(authorizeUrl.includes('lang=ko'));
    assert.ok(authorizeUrl.includes('prompt=login'));

    const signupToken = issueOAuthSignupToken({
      provider: 'KAKAO',
      providerId: 'kakao-12345',
      email: 'kakao@moabogo.local',
      nickname: '카카오회원',
    });
    const peeked = peekOAuthSignupProfile(signupToken);
    assert.equal(peeked.providerId, 'kakao-12345');
    const consumedSignup = consumeOAuthSignupToken(signupToken);
    assert.equal(consumedSignup.nickname, '카카오회원');
    assert.throws(
      () => consumeOAuthSignupToken(signupToken),
      (err: unknown) => err instanceof OAuthServiceError && err.statusCode === 401,
    );

    const code = issueOAuthExchangeCode({
      success: true,
      user: { userId: 'u-1', email: 'kakao@moabogo.local', nickname: '카카오회원' },
      role: 'ROLE_MEMBER',
      token: 'jwt-token',
      message: '소셜 로그인 성공',
    });
    const consumed = consumeOAuthExchangeCode(code);
    assert.equal(consumed.token, 'jwt-token');

    assert.throws(
      () => consumeOAuthExchangeCode(code),
      (err: unknown) => err instanceof OAuthServiceError && err.statusCode === 401,
    );
  } finally {
    if (prevKakao === undefined) delete process.env.KAKAO_CLIENT_ID;
    else process.env.KAKAO_CLIENT_ID = prevKakao;
    if (prevNaver === undefined) delete process.env.NAVER_CLIENT_ID;
    else process.env.NAVER_CLIENT_ID = prevNaver;
    if (prevGoogle === undefined) delete process.env.GOOGLE_CLIENT_ID;
    else process.env.GOOGLE_CLIENT_ID = prevGoogle;
    __resetOAuthStoreForTests();
  }
});

test('Core API: /api/v1/auth/oauth/providers, /oauth/exchange, /find-id 통합 검증', async () => {
  __resetOAuthStoreForTests();

  const mockClient = {
    async query(sql: string) {
      if (sql.includes('FROM public.users') && sql.includes('lower(email_text)')) {
        return {
          rows: [
            {
              user_id: '11111111-1111-4111-8111-111111111111',
              email_text: 'jkoogit@moabogo.local',
              nickname_name: '구본영',
              provider_code: 'EMAIL',
              provider_id: 'moabogo_admin',
              created_at: new Date(),
              version: 1,
            },
          ],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    },
    release() {},
  };

  const mockPool = {
    async connect() {
      return mockClient;
    },
    query: mockClient.query,
  } as unknown as Pool;

  await withCoreApp(mockPool, async (baseUrl) => {
    const provRes = await fetch(`${baseUrl}/api/v1/auth/oauth/providers`);
    assert.equal(provRes.status, 200);
    const provBody = (await provRes.json()) as { providers: Array<{ provider: string }> };
    assert.equal(provBody.providers.length, 3);

    const findRes = await fetch(`${baseUrl}/api/v1/auth/find-id`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'jkoogit@moabogo.local' }),
    });
    assert.equal(findRes.status, 200);
    const findBody = (await findRes.json()) as {
      found: boolean;
      provider: string;
      maskedLoginId: string;
      maskedEmail: string;
    };
    assert.equal(findBody.found, true);
    assert.equal(findBody.provider, 'EMAIL');
    assert.ok(findBody.maskedLoginId.startsWith('mo'));
    assert.ok(findBody.maskedEmail.includes('@moabogo.local'));

    const code = issueOAuthExchangeCode({
      success: true,
      user: { userId: 'u-2' },
      role: 'ROLE_MEMBER',
      token: 'jwt-2',
      message: 'ok',
    });
    const exRes = await fetch(`${baseUrl}/api/v1/auth/oauth/exchange`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    assert.equal(exRes.status, 200);
    const exBody = (await exRes.json()) as { token: string };
    assert.equal(exBody.token, 'jwt-2');
  });
});
