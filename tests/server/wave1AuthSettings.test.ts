import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import express from 'express';
import type { Pool } from 'pg';
import {
  decryptSecret,
  encryptSecret,
  hashOpaqueToken,
  hashPassword,
  maskAccountNumberServer,
  verifyPassword,
} from '../../server/auth/cryptoUtils';
import {
  sign2faChallengeToken,
  signAuthToken,
  verify2faChallengeToken,
  verifyAuthToken,
} from '../../server/auth/tokenService';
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
  const prevTwoFactorCode = process.env.TWO_FACTOR_MASTER_CODE;
  process.env.TWO_FACTOR_MASTER_CODE = '123456';
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    if (prevTwoFactorCode === undefined) {
      delete process.env.TWO_FACTOR_MASTER_CODE;
    } else {
      process.env.TWO_FACTOR_MASTER_CODE = prevTwoFactorCode;
    }
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
}

test('cryptoUtils: scrypt 비밀번호 해시 길이(<=128), AES-256-GCM 계좌 암호화, SHA-256 토큰 해시 검증', () => {
  const pwHash = hashPassword('MySecretPass2026!');
  assert.ok(pwHash.length <= 128, `password_hash 길이 초과: ${pwHash.length}`);
  assert.equal(verifyPassword('MySecretPass2026!', pwHash), true);
  assert.equal(verifyPassword('WrongPass!', pwHash), false);

  const plainAccount = '110-123-456789';
  const enc = encryptSecret(plainAccount);
  assert.ok(enc.startsWith('v1:'));
  assert.notEqual(enc, plainAccount);
  assert.equal(decryptSecret(enc), plainAccount);
  assert.throws(() => decryptSecret(`${enc}tampered`));

  assert.equal(maskAccountNumberServer(plainAccount), '110-****-6789');
  assert.equal(hashOpaqueToken('moa_idb_sample').length, 64);
});

test('tokenService: 2FA challengeToken(moabogo-2fa)과 액세스 토큰(moabogo-web) 상호 격리', () => {
  const userId = '01950000-0000-7000-8000-000000000011';
  const accessToken = signAuthToken({ userId, role: 'USER' });
  const challengeToken = sign2faChallengeToken({ userId, role: 'USER' });

  // 2FA challengeToken 은 일반 API 액세스 토큰 검증을 통과할 수 없다
  assert.equal(verifyAuthToken(challengeToken), null);
  // 일반 액세스 토큰은 2FA 검증을 통과할 수 없다
  assert.equal(verify2faChallengeToken(accessToken), null);

  const verifiedChallenge = verify2faChallengeToken(challengeToken);
  assert.ok(verifiedChallenge);
  assert.equal(verifiedChallenge.sub, userId);
  assert.equal(verifiedChallenge.aud, 'moabogo-2fa');
});

test('Wave 1 API: 회원가입 검증(400/409), 2FA 로그인, 설정 낙관적 락(409), 계좌 마스킹/지연조회 통합 검증', async () => {
  const userId = '01950000-0000-7000-8000-000000000022';
  const accountId = '01950000-0000-7000-8000-000000000033';
  const settingId = '01950000-0000-7000-8000-000000000044';
  const storedPwHash = hashPassword('Password123!');
  const encAccount = encryptSecret('110-987-654321');
  let settingsVersion = 1;

  const mockClient = {
    async query(sql: string, params: unknown[] = []) {
      if (sql.includes('BEGIN') || sql.includes('COMMIT') || sql.includes('ROLLBACK') || sql.includes('set_config')) {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('FROM public.users') && sql.includes('lower(email_text)')) {
        const email = String(params[0] ?? '');
        if (email === 'dup@moabogo.app') {
          return {
            rows: [
              {
                user_id: userId,
                email_text: 'dup@moabogo.app',
                password_hash: storedPwHash,
                nickname_name: '중복유저',
                provider_code: 'EMAIL',
                provider_id: null,
                role_code: 'ROLE_MEMBER',
                status_code: 'ACTIVE',
                two_factor_enabled_yn: true,
                personal_ocr_key_masked: null,
                created_at: new Date().toISOString(),
                version: 1,
              },
            ],
            rowCount: 1,
          };
        }
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('FROM public.users') && sql.includes('WHERE user_id = $1')) {
        return {
          rows: [
            {
              user_id: userId,
              email_text: 'dup@moabogo.app',
              nickname_name: '테스트유저',
              provider_code: 'EMAIL',
              provider_id: null,
              role_code: 'ROLE_MEMBER',
              status_code: 'ACTIVE',
              two_factor_enabled_yn: true,
              personal_ocr_key_masked: null,
              created_at: new Date().toISOString(),
              version: 1,
            },
          ],
          rowCount: 1,
        };
      }
      if (sql.includes('INSERT INTO public.offline_auth_sessions')) {
        return {
          rows: [
            {
              session_id: '01950000-0000-7000-8000-000000000055',
              owner_user_id: userId,
              provider_code: 'EMAIL',
              token_hash: 'a'.repeat(64),
              token_masked: 'moa_idb_test****1234',
              issued_at: new Date().toISOString(),
              expires_at: new Date(Date.now() + 86400_000).toISOString(),
              revoked_at: null,
              active_yn: true,
            },
          ],
          rowCount: 1,
        };
      }
      if (sql.includes('FROM public.user_settings')) {
        return {
          rows: [
            {
              setting_id: settingId,
              theme_mode_code: 'SYSTEM',
              quick_priority_code: 'TOP_ONE',
              dashboard_preset_code: 'DEFAULT',
              dashboard_layout_json: [],
              notify_preferences_json: {},
              favorite_stores_json: [],
              version: settingsVersion,
            },
          ],
          rowCount: 1,
        };
      }
      if (sql.includes('UPDATE public.user_settings')) {
        const expectedVer = params[9] as number | undefined;
        if (expectedVer !== undefined && expectedVer !== settingsVersion) {
          return { rows: [], rowCount: 0 };
        }
        settingsVersion += 1;
        return {
          rows: [
            {
              setting_id: settingId,
              theme_mode_code: params[0],
              quick_priority_code: params[1],
              dashboard_preset_code: params[2],
              dashboard_layout_json: JSON.parse(String(params[3])),
              notify_preferences_json: JSON.parse(String(params[4])),
              favorite_stores_json: JSON.parse(String(params[5])),
              version: settingsVersion,
            },
          ],
          rowCount: 1,
        };
      }
      if (sql.includes('FROM public.user_accounts') && sql.includes('account_no_enc')) {
        return {
          rows: [{ account_id: accountId, account_no_enc: encAccount }],
          rowCount: 1,
        };
      }
      if (sql.includes('FROM public.user_accounts')) {
        return {
          rows: [
            {
              account_id: accountId,
              bank_code: '088',
              bank_name: '신한은행',
              account_no_masked: '110-****-4321',
              account_holder_name: '홍길동',
              alias_name: '월급통장',
              is_default_yn: true,
              assigned_purposes_json: [],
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
    // 1. 필수 약관 미동의 시 400
    const badSignup = await fetch(`${baseUrl}/api/v1/auth/signup`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'new@moabogo.app',
        password: 'Password123!',
        nickname: '신규',
        agreements: [{ termTypeCode: 'SERVICE', termVersionCode: 'v1.0', agreed: true }],
      }),
    });
    assert.equal(badSignup.status, 400);

    // 2. 중복 이메일 409 (apiClient snake_case 직렬화 규약 호환성 동시 검증)
    const dupSignup = await fetch(`${baseUrl}/api/v1/auth/signup`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'dup@moabogo.app',
        password: 'Password123!',
        nickname: '중복',
        agreements: [
          { term_type_code: 'SERVICE', term_version_code: 'v1.0', agreed: true },
          { term_type_code: 'PRIVACY', term_version_code: 'v1.0', agreed: true },
        ],
      }),
    });
    assert.equal(dupSignup.status, 409);

    // 3. 잘못된 비밀번호 401
    const badLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'dup@moabogo.app', password: 'WrongPassword!' }),
    });
    assert.equal(badLogin.status, 401);

    // 4. 2FA 활성 계정 1차 로그인 -> challenge_token 반환
    const login2fa = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'dup@moabogo.app', password: 'Password123!' }),
    });
    assert.equal(login2fa.status, 200);
    const loginBody = (await login2fa.json()) as {
      requires_2fa: boolean;
      challenge_token: string;
    };
    assert.equal(loginBody.requires_2fa, true);
    assert.ok(loginBody.challenge_token);

    // 5. 2FA 검증 통과 -> JWT 발급
    const verifyRes = await fetch(`${baseUrl}/api/v1/auth/verify-2fa`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ challenge_token: loginBody.challenge_token, code: '123456' }),
    });
    assert.equal(verifyRes.status, 200);
    const verifyBody = (await verifyRes.json()) as { token: string };
    assert.ok(verifyBody.token);

    // 6. 설정 낙관적 락(409) 검증
    const conflictSettings = await fetch(`${baseUrl}/api/v1/user/settings`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${verifyBody.token}`,
      },
      body: JSON.stringify({ dashboard_preset_code: 'FINANCE_FIRST', version: 999 }),
    });
    assert.equal(conflictSettings.status, 409);

    // 7. 계좌 목록 마스킹 & 지연 조회(reveal) 원문 복호화 검증
    const listAccRes = await fetch(`${baseUrl}/api/v1/user/accounts`, {
      headers: { authorization: `Bearer ${verifyBody.token}` },
    });
    assert.equal(listAccRes.status, 200);
    const listAccBody = (await listAccRes.json()) as {
      items: Array<{ accountNoMasked: string }>;
    };
    assert.equal(listAccBody.items[0].accountNoMasked, '110-****-4321');

    const revealRes = await fetch(`${baseUrl}/api/v1/user/accounts/${accountId}/reveal`, {
      method: 'POST',
      headers: { authorization: `Bearer ${verifyBody.token}` },
    });
    assert.equal(revealRes.status, 200);
    const revealBody = (await revealRes.json()) as { accountNo: string };
    assert.equal(revealBody.accountNo, '110-987-654321');
  });
});
