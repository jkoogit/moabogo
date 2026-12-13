import crypto from 'node:crypto';
import type { AuthProvider, User } from '../../src/contracts/index';
import {
  validatePasswordAgainstPolicy,
  type PasswordPolicyRule,
} from '../../src/shared/lib/passwordPolicy';
import {
  assertOptimisticLock,
  buildCreateAudit,
  buildUpdateAudit,
  DomainConflictError,
  RepositoryValidationError,
  runWithRls,
  setRlsUserContext,
  UnauthorizedError,
  withTransaction,
  type AuditActor,
  type QueryExecutor,
} from '../db/repository';
import { hashOpaqueToken, hashPassword, verifyPassword } from '../auth/cryptoUtils';
import type { Pool } from 'pg';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface UserDbRow {
  user_id: string;
  email_text: string | null;
  password_hash?: string | null;
  nickname_name: string;
  provider_code: string;
  provider_id: string | null;
  role_code?: string | null;
  status_code?: string | null;
  two_factor_enabled_yn?: boolean | null;
  personal_ocr_key_masked: string | null;
  created_at: Date | string;
  version: number;
}

export interface PersistedUser extends User {
  version: number;
  role_code?: string;
  two_factor_enabled?: boolean;
}

function mapUserRow(row: UserDbRow): PersistedUser {
  return {
    user_id: row.user_id,
    email: row.email_text ?? '',
    nickname: row.nickname_name,
    provider: row.provider_code as AuthProvider,
    provider_id: row.provider_id ?? '',
    personal_ocr_key: row.personal_ocr_key_masked ?? undefined,
    created_at:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    version: row.version,
    role_code: row.role_code ?? 'ROLE_MEMBER',
    two_factor_enabled: Boolean(row.two_factor_enabled_yn),
  };
}

export function maskSecretKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 8) return '****';
  return `${trimmed.slice(0, 4)}****${trimmed.slice(-4)}`;
}

export async function getUserById(
  executor: QueryExecutor,
  userId: string,
): Promise<PersistedUser | null> {
  if (!UUID_REGEX.test(userId)) {
    return null;
  }
  const res = await runWithRls(executor, userId, (exec) =>
    exec.query<UserDbRow>(
      `SELECT user_id::text, email_text, nickname_name, provider_code, provider_id,
              role_code, status_code, two_factor_enabled_yn,
              personal_ocr_key_masked, created_at, version
         FROM public.users
        WHERE user_id = $1 AND deleted_yn = FALSE`,
      [userId],
    ),
  );
  return res.rows[0] ? mapUserRow(res.rows[0]) : null;
}

export async function getLatestActiveUser(
  executor: QueryExecutor,
): Promise<PersistedUser | null> {
  const res = await executor.query<UserDbRow>(
    `SELECT user_id::text, email_text, nickname_name, provider_code, provider_id,
            personal_ocr_key_masked, created_at, version
       FROM public.users
      WHERE deleted_yn = FALSE
      ORDER BY last_login_at DESC NULLS LAST, created_at DESC
      LIMIT 1`,
  );
  return res.rows[0] ? mapUserRow(res.rows[0]) : null;
}

export async function findOrCreateSocialUser(
  executor: QueryExecutor,
  input: {
    provider?: string;
    nickname?: string;
    email?: string;
    providerId?: string;
  },
  actor?: AuditActor,
): Promise<PersistedUser> {
  const runInAuthFlow = async (exec: QueryExecutor): Promise<PersistedUser> => {
    await exec.query(`SELECT set_config('app.auth_flow', 'social_login', true)`);
    const provider = (input.provider || 'KAKAO').toUpperCase();
    const email = input.email?.trim() || null;
    const providerIdInput = input.providerId?.trim() || null;

    let existing = providerIdInput
      ? await exec.query<UserDbRow>(
          `SELECT u.user_id::text, u.email_text, u.nickname_name, u.provider_code, u.provider_id,
                  u.role_code, u.status_code, u.two_factor_enabled_yn,
                  u.personal_ocr_key_masked, u.created_at, u.version
             FROM public.user_identities ui
             JOIN public.users u ON u.user_id::text = ui.user_id::text
            WHERE ui.provider_code = $1 AND ui.provider_id = $2 AND u.deleted_yn = FALSE
            LIMIT 1`,
          [provider, providerIdInput],
        )
      : { rows: [] as UserDbRow[] };

    if (!existing.rows[0] && providerIdInput) {
      existing = await exec.query<UserDbRow>(
        `SELECT user_id::text, email_text, nickname_name, provider_code, provider_id,
                role_code, status_code, two_factor_enabled_yn,
                personal_ocr_key_masked, created_at, version
           FROM public.users
          WHERE provider_code = $1 AND provider_id = $2 AND deleted_yn = FALSE
          LIMIT 1`,
        [provider, providerIdInput],
      );
    }

    if (!existing.rows[0]) {
      existing = await exec.query<UserDbRow>(
        email
          ? `SELECT user_id::text, email_text, nickname_name, provider_code, provider_id,
                    role_code, status_code, two_factor_enabled_yn,
                    personal_ocr_key_masked, created_at, version
               FROM public.users
              WHERE provider_code = $1 AND email_text = $2 AND deleted_yn = FALSE
              LIMIT 1`
          : `SELECT user_id::text, email_text, nickname_name, provider_code, provider_id,
                    role_code, status_code, two_factor_enabled_yn,
                    personal_ocr_key_masked, created_at, version
               FROM public.users
              WHERE provider_code = $1 AND deleted_yn = FALSE
              ORDER BY created_at DESC
              LIMIT 1`,
        email ? [provider, email] : [provider],
      );
    }

    if (existing.rows[0]) {
      const audit = buildUpdateAudit(actor ?? { by: existing.rows[0].user_id });
      const updated = await exec.query<UserDbRow>(
        `UPDATE public.users
            SET last_login_at = CURRENT_TIMESTAMP,
                updated_sys = $1,
                updated_by = $2,
                version = version + 1
          WHERE user_id = $3 AND deleted_yn = FALSE
        RETURNING user_id::text, email_text, nickname_name, provider_code, provider_id,
                  personal_ocr_key_masked, created_at, version`,
        [audit.updated_sys, audit.updated_by, existing.rows[0].user_id],
      );
      return mapUserRow(updated.rows[0]);
    }

    const audit = buildCreateAudit(actor ?? { by: 'AUTH_SOCIAL' });
    const nickname = input.nickname?.trim() || `${provider} 사용자`;
    const providerId = input.providerId?.trim() || `${provider.toLowerCase()}_${Date.now()}`;
    const fallbackEmail = email ?? `${provider.toLowerCase()}_${Date.now()}@moabogo.local`;

    const inserted = await exec.query<UserDbRow>(
      `INSERT INTO public.users (
         email_text, nickname_name, provider_code, provider_id,
         last_login_at, created_sys, created_by, updated_sys, updated_by
       ) VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP, $5, $6, $7, $8)
       RETURNING user_id::text, email_text, nickname_name, provider_code, provider_id,
                 personal_ocr_key_masked, created_at, version`,
      [
        fallbackEmail,
        nickname,
        provider,
        providerId,
        audit.created_sys,
        audit.created_by,
        audit.updated_sys,
        audit.updated_by,
      ],
    );

    await exec.query(
      `INSERT INTO public.user_identities (
         user_id, provider_code, provider_id, email_text, is_primary
       ) VALUES ($1, $2, $3, $4, TRUE)
       ON CONFLICT (provider_code, provider_id) DO NOTHING`,
      [inserted.rows[0].user_id, provider, providerId, fallbackEmail],
    );

    return mapUserRow(inserted.rows[0]);
  };

  if (
    'connect' in executor &&
    typeof (executor as Pool).connect === 'function' &&
    !('release' in executor)
  ) {
    return withTransaction(executor as Pool, (client) => runInAuthFlow(client));
  }
  return runInAuthFlow(executor);
}

/**
 * [소셜 로그인 전용] 시스템에 등록된 소셜 사용자만 조회·검증한다. 미등록 시 null 반환.
 */
export async function findRegisteredSocialUser(
  pool: Pool,
  input: {
    provider: string;
    providerId?: string;
    email?: string;
  },
  actor?: AuditActor,
): Promise<PersistedUser | null> {
  return withTransaction(pool, async (client) => {
    await client.query(`SELECT set_config('app.auth_flow', 'social_login', true)`);
    const provider = (input.provider || 'KAKAO').toUpperCase();
    const providerIdInput = input.providerId?.trim() || null;
    const email = input.email?.trim().toLowerCase() || null;

    let existing = providerIdInput
      ? await client.query<UserDbRow>(
          `SELECT user_id::text, email_text, nickname_name, provider_code, provider_id,
                  role_code, status_code, two_factor_enabled_yn,
                  personal_ocr_key_masked, created_at, version
             FROM public.users
            WHERE provider_code = $1 AND provider_id = $2 AND deleted_yn = FALSE
            LIMIT 1`,
          [provider, providerIdInput],
        )
      : { rows: [] as UserDbRow[] };

    if (!existing.rows[0] && email) {
      existing = await client.query<UserDbRow>(
        `SELECT user_id::text, email_text, nickname_name, provider_code, provider_id,
                role_code, status_code, two_factor_enabled_yn,
                personal_ocr_key_masked, created_at, version
           FROM public.users
          WHERE provider_code = $1 AND lower(email_text) = $2 AND deleted_yn = FALSE
          LIMIT 1`,
        [provider, email],
      );
    }

    const row = existing.rows[0];
    if (!row) return null;
    if (row.status_code && row.status_code !== 'ACTIVE') {
      throw new UnauthorizedError('비활성화된 계정입니다. 관리자에게 문의해주세요.');
    }

    const audit = buildUpdateAudit(actor ?? { by: row.user_id });
    const updated = await client.query<UserDbRow>(
      `UPDATE public.users
          SET last_login_at = CURRENT_TIMESTAMP,
              updated_sys = $1,
              updated_by = $2,
              version = version + 1
        WHERE user_id = $3 AND deleted_yn = FALSE
      RETURNING user_id::text, email_text, nickname_name, provider_code, provider_id,
                role_code, status_code, two_factor_enabled_yn,
                personal_ocr_key_masked, created_at, version`,
      [audit.updated_sys, audit.updated_by, row.user_id],
    );
    return mapUserRow(updated.rows[0]);
  });
}

/**
 * [소셜 회원가입 전용] OAuth 인증 완료 후 폼/약관과 함께 신규 사용자를 시스템에 등록한다.
 */
export async function registerSocialUser(
  pool: Pool,
  input: {
    provider: string;
    providerId: string;
    email?: string;
    nickname: string;
    agreements: TermAgreementInput[];
  },
  actor?: AuditActor,
): Promise<PersistedUser> {
  const provider = (input.provider || 'KAKAO').toUpperCase();
  const providerId = input.providerId.trim();
  const nickname = input.nickname.trim();
  const email = input.email?.trim().toLowerCase() || `${provider.toLowerCase()}_${providerId}@moabogo.local`;

  if (!nickname) {
    throw new RepositoryValidationError('사용자 닉네임을 입력해주세요.');
  }
  const hasService = input.agreements.some((a) => a.termTypeCode === 'SERVICE' && a.agreed);
  const hasPrivacy = input.agreements.some((a) => a.termTypeCode === 'PRIVACY' && a.agreed);
  if (!hasService || !hasPrivacy) {
    throw new RepositoryValidationError('필수 이용약관(SERVICE, PRIVACY)에 동의해야 합니다.');
  }

  return withTransaction(pool, async (client) => {
    await client.query(`SELECT set_config('app.auth_flow', 'social_login', true)`);

    const dupProvider = await client.query<{ user_id: string }>(
      `SELECT user_id::text FROM public.users WHERE provider_code = $1 AND provider_id = $2 AND deleted_yn = FALSE LIMIT 1`,
      [provider, providerId],
    );
    if (dupProvider.rows[0]) {
      throw new DomainConflictError('users', `이미 가입된 ${provider} 계정입니다. 로그인 화면에서 로그인해주세요.`);
    }

    const dupEmail = await client.query<{ user_id: string; provider_code: string }>(
      `SELECT user_id::text, provider_code FROM public.users WHERE lower(email_text) = $1 AND deleted_yn = FALSE LIMIT 1`,
      [email],
    );
    if (dupEmail.rows[0]) {
      const existingProvider = dupEmail.rows[0].provider_code || '기존';
      throw new DomainConflictError(
        'users',
        `이미 ${existingProvider} 방식으로 가입된 이메일 주소(${email})입니다. 기존 계정으로 로그인해주세요.`,
      );
    }

    const audit = buildCreateAudit(actor ?? { by: `AUTH_SOCIAL_${provider}` });
    const inserted = await client.query<UserDbRow>(
      `INSERT INTO public.users (
         email_text, nickname_name, provider_code, provider_id,
         email_verified_yn, last_login_at,
         created_sys, created_by, updated_sys, updated_by
       ) VALUES ($1, $2, $3, $4, TRUE, CURRENT_TIMESTAMP, $5, $6, $7, $8)
       RETURNING user_id::text, email_text, nickname_name, provider_code, provider_id,
                 role_code, status_code, two_factor_enabled_yn,
                 personal_ocr_key_masked, created_at, version`,
      [
        email,
        nickname,
        provider,
        providerId,
        audit.created_sys,
        audit.created_by,
        audit.updated_sys,
        audit.updated_by,
      ],
    );
    const createdUser = mapUserRow(inserted.rows[0]);

    await setRlsUserContext(client, createdUser.user_id);

    for (const ag of input.agreements) {
      await client.query(
        `INSERT INTO public.user_term_agreements (
           owner_user_id, term_type_code, term_version_code, agreed_yn,
           agreed_at, revoked_at,
           created_sys, created_by, updated_sys, updated_by
         ) VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP, $5, $6, $7, $8, $9)`,
        [
          createdUser.user_id,
          ag.termTypeCode,
          ag.termVersionCode || 'v1.0',
          ag.agreed,
          ag.agreed ? null : new Date(),
          audit.created_sys,
          createdUser.user_id,
          audit.updated_sys,
          createdUser.user_id,
        ],
      );
    }

    await client.query(
      `INSERT INTO public.user_settings (
         owner_user_id, created_sys, created_by, updated_sys, updated_by
       ) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (owner_user_id) DO NOTHING`,
      [createdUser.user_id, audit.created_sys, createdUser.user_id, audit.updated_sys, createdUser.user_id],
    );

    return createdUser;
  });
}

/**
 * @concurrency OPTIMISTIC_LOCK (table: users)
 */
export async function updateUserOcrKey(
  executor: QueryExecutor,
  userId: string,
  personalOcrKey: string,
  expectedVersion?: number,
  actor?: AuditActor,
): Promise<PersistedUser> {
  if (!UUID_REGEX.test(userId)) {
    throw new Error('유효한 사용자 ID가 아닙니다.');
  }
  const audit = buildUpdateAudit(actor ?? { by: userId });
  const masked = maskSecretKey(personalOcrKey);
  const encValue = personalOcrKey.trim() || null;

  const params: unknown[] = [encValue, masked || null, audit.updated_sys, audit.updated_by, userId];
  let versionClause = '';
  if (expectedVersion !== undefined) {
    params.push(expectedVersion);
    versionClause = ` AND version = $${params.length}`;
  }

  const res = await runWithRls(executor, userId, (exec) =>
    exec.query<UserDbRow>(
      `UPDATE public.users
          SET personal_ocr_key_enc = $1,
              personal_ocr_key_masked = $2,
              updated_sys = $3,
              updated_by = $4,
              version = version + 1
        WHERE user_id = $5 AND deleted_yn = FALSE${versionClause}
      RETURNING user_id::text, email_text, nickname_name, provider_code, provider_id,
                personal_ocr_key_masked, created_at, version`,
      params,
    ),
  );

  assertOptimisticLock(res.rowCount, 'users', expectedVersion);
  return mapUserRow(res.rows[0]);
}

export interface TermAgreementInput {
  termTypeCode: 'SERVICE' | 'PRIVACY' | 'MARKETING';
  termVersionCode: string;
  agreed: boolean;
}

export async function signupEmailUser(
  pool: Pool,
  input: {
    email: string;
    password: string;
    nickname: string;
    loginId?: string;
    passwordPolicy?: PasswordPolicyRule;
    agreements: TermAgreementInput[];
  },
  actor?: AuditActor,
): Promise<PersistedUser> {
  const email = input.email.trim().toLowerCase();
  const nickname = input.nickname.trim();
  const loginId = input.loginId?.trim() || '';
  if (!email || !email.includes('@')) {
    throw new RepositoryValidationError('유효한 이메일 주소를 입력해주세요.');
  }
  if (loginId && !/^[a-zA-Z0-9_-]{4,30}$/.test(loginId)) {
    throw new RepositoryValidationError('사용자 ID는 4~30자의 영문, 숫자, _, - 만 사용할 수 있습니다.');
  }
  const pwCheck = validatePasswordAgainstPolicy(
    input.password || '',
    input.passwordPolicy ?? { minLength: 8 },
  );
  if (!pwCheck.valid) {
    throw new RepositoryValidationError(pwCheck.message || '비밀번호 규칙을 확인해주세요.');
  }
  if (!nickname) {
    throw new RepositoryValidationError('사용자 닉네임을 입력해주세요.');
  }
  const hasService = input.agreements.some((a) => a.termTypeCode === 'SERVICE' && a.agreed);
  const hasPrivacy = input.agreements.some((a) => a.termTypeCode === 'PRIVACY' && a.agreed);
  if (!hasService || !hasPrivacy) {
    throw new RepositoryValidationError('필수 이용약관(SERVICE, PRIVACY)에 동의해야 합니다.');
  }

  return withTransaction(pool, async (client) => {
    await client.query(`SELECT set_config('app.auth_flow', 'social_login', true)`);
    const existing = await client.query<{ user_id: string }>(
      `SELECT user_id::text FROM public.users WHERE lower(email_text) = $1 AND deleted_yn = FALSE LIMIT 1`,
      [email],
    );
    if (existing.rows[0]) {
      throw new DomainConflictError('users', '이미 가입된 이메일 주소입니다.');
    }
    if (loginId) {
      const existingLoginId = await client.query<{ user_id: string }>(
        `SELECT user_id::text FROM public.users WHERE provider_code = 'EMAIL' AND lower(provider_id) = lower($1) AND deleted_yn = FALSE LIMIT 1`,
        [loginId],
      );
      if (existingLoginId.rows[0]) {
        throw new DomainConflictError('users', '이미 사용 중인 사용자 ID입니다.');
      }
    }

    const audit = buildCreateAudit(actor ?? { by: 'AUTH_EMAIL_SIGNUP' });
    const pwHash = hashPassword(input.password);
    const inserted = await client.query<UserDbRow>(
      `INSERT INTO public.users (
         email_text, password_hash, nickname_name, provider_code, provider_id,
         email_verified_yn, last_login_at,
         created_sys, created_by, updated_sys, updated_by
       ) VALUES ($1, $2, $3, 'EMAIL', $4, TRUE, CURRENT_TIMESTAMP, $5, $6, $7, $8)
       RETURNING user_id::text, email_text, nickname_name, provider_code, provider_id,
                 role_code, status_code, two_factor_enabled_yn,
                 personal_ocr_key_masked, created_at, version`,
      [
        email,
        pwHash,
        nickname,
        loginId || null,
        audit.created_sys,
        audit.created_by,
        audit.updated_sys,
        audit.updated_by,
      ],
    );
    const createdUser = mapUserRow(inserted.rows[0]);

    // user_id 확정 즉시 RLS 컨텍스트로 전환해 약관 동의 및 초기 설정 생성
    await setRlsUserContext(client, createdUser.user_id);

    for (const ag of input.agreements) {
      await client.query(
        `INSERT INTO public.user_term_agreements (
           owner_user_id, term_type_code, term_version_code, agreed_yn,
           agreed_at, revoked_at,
           created_sys, created_by, updated_sys, updated_by
         ) VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP, $5, $6, $7, $8, $9)`,
        [
          createdUser.user_id,
          ag.termTypeCode,
          ag.termVersionCode || 'v1.0',
          ag.agreed,
          ag.agreed ? null : new Date(),
          audit.created_sys,
          createdUser.user_id,
          audit.updated_sys,
          createdUser.user_id,
        ],
      );
    }

    await client.query(
      `INSERT INTO public.user_settings (
         owner_user_id, created_sys, created_by, updated_sys, updated_by
       ) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (owner_user_id) DO NOTHING`,
      [createdUser.user_id, audit.created_sys, createdUser.user_id, audit.updated_sys, createdUser.user_id],
    );

    return createdUser;
  });
}

export async function loginEmailUser(
  pool: Pool,
  input: { email: string; password: string },
  actor?: AuditActor,
): Promise<{ user: PersistedUser; requires2fa: boolean }> {
  const identifier = input.email.trim().toLowerCase();
  if (!identifier || !input.password) {
    throw new RepositoryValidationError('아이디(이메일)와 비밀번호를 모두 입력해주세요.');
  }

  return withTransaction(pool, async (client) => {
    await client.query(`SELECT set_config('app.auth_flow', 'social_login', true)`);
    const found = await client.query<UserDbRow>(
      `SELECT user_id::text, email_text, password_hash, nickname_name, provider_code, provider_id,
              role_code, status_code, two_factor_enabled_yn,
              personal_ocr_key_masked, created_at, version
         FROM public.users
        WHERE deleted_yn = FALSE
          AND (lower(email_text) = $1 OR (provider_code = 'EMAIL' AND lower(provider_id) = $1))
        LIMIT 1`,
      [identifier],
    );
    const row = found.rows[0];
    if (!row || !verifyPassword(input.password, row.password_hash)) {
      throw new UnauthorizedError('아이디(이메일) 또는 비밀번호가 올바르지 않습니다.');
    }
    if (row.status_code && row.status_code !== 'ACTIVE') {
      throw new UnauthorizedError('비활성화된 계정입니다. 관리자에게 문의해주세요.');
    }

    const requires2fa = Boolean(row.two_factor_enabled_yn);
    if (!requires2fa) {
      const audit = buildUpdateAudit(actor ?? { by: row.user_id });
      const updated = await client.query<UserDbRow>(
        `UPDATE public.users
            SET last_login_at = CURRENT_TIMESTAMP,
                updated_sys = $1,
                updated_by = $2,
                version = version + 1
          WHERE user_id = $3 AND deleted_yn = FALSE
        RETURNING user_id::text, email_text, nickname_name, provider_code, provider_id,
                  role_code, status_code, two_factor_enabled_yn,
                  personal_ocr_key_masked, created_at, version`,
        [audit.updated_sys, audit.updated_by, row.user_id],
      );
      return { user: mapUserRow(updated.rows[0]), requires2fa: false };
    }

    return { user: mapUserRow(row), requires2fa: true };
  });
}

function maskIdentifier(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 3) return `${trimmed[0] || ''}**`;
  return `${trimmed.slice(0, 2)}${'*'.repeat(Math.min(6, trimmed.length - 3))}${trimmed.slice(-1)}`;
}

export async function findAccountSummaryByEmail(
  pool: Pool,
  rawEmail: string,
): Promise<{ found: boolean; provider?: string; maskedLoginId?: string; maskedEmail?: string }> {
  const email = rawEmail.trim().toLowerCase();
  if (!email || !email.includes('@')) {
    throw new RepositoryValidationError('유효한 이메일 주소를 입력해주세요.');
  }
  return withTransaction(pool, async (client) => {
    await client.query(`SELECT set_config('app.auth_flow', 'social_login', true)`);
    const res = await client.query<UserDbRow>(
      `SELECT user_id::text, email_text, nickname_name, provider_code, provider_id, created_at, version
         FROM public.users
        WHERE lower(email_text) = $1 AND deleted_yn = FALSE
        LIMIT 1`,
      [email],
    );
    const row = res.rows[0];
    if (!row) {
      return { found: false };
    }
    const [localPart, domainPart] = (row.email_text || '').split('@');
    const maskedEmail = domainPart ? `${maskIdentifier(localPart)}@${domainPart}` : undefined;
    return {
      found: true,
      provider: row.provider_code,
      maskedLoginId: row.provider_id ? maskIdentifier(row.provider_id) : undefined,
      maskedEmail,
    };
  });
}

export async function assertEmailAccountExists(pool: Pool, rawEmail: string): Promise<void> {
  const email = rawEmail.trim().toLowerCase();
  if (!email || !email.includes('@')) {
    throw new RepositoryValidationError('유효한 이메일 주소를 입력해주세요.');
  }
  await withTransaction(pool, async (client) => {
    await client.query(`SELECT set_config('app.auth_flow', 'social_login', true)`);
    const res = await client.query<{ user_id: string; provider_code: string }>(
      `SELECT user_id::text, provider_code
         FROM public.users
        WHERE lower(email_text) = $1 AND deleted_yn = FALSE
        LIMIT 1`,
      [email],
    );
    const row = res.rows[0];
    if (!row) {
      throw new RepositoryValidationError('해당 이메일로 가입된 계정을 찾을 수 없습니다.');
    }
    if (row.provider_code !== 'EMAIL') {
      throw new RepositoryValidationError(`${row.provider_code} 소셜 가입 계정입니다. 소셜 간편 로그인을 이용해주세요.`);
    }
  });
}

export async function resetEmailUserPassword(
  pool: Pool,
  input: { email: string; newPassword: string; passwordPolicy?: PasswordPolicyRule },
  actor?: AuditActor,
): Promise<void> {
  const email = input.email.trim().toLowerCase();
  const pwCheck = validatePasswordAgainstPolicy(
    input.newPassword || '',
    input.passwordPolicy ?? { minLength: 8 },
  );
  if (!pwCheck.valid) {
    throw new RepositoryValidationError(pwCheck.message || '비밀번호 규칙을 확인해주세요.');
  }
  await withTransaction(pool, async (client) => {
    await client.query(`SELECT set_config('app.auth_flow', 'social_login', true)`);
    const found = await client.query<{ user_id: string; provider_code: string }>(
      `SELECT user_id::text, provider_code
         FROM public.users
        WHERE lower(email_text) = $1 AND deleted_yn = FALSE
        LIMIT 1`,
      [email],
    );
    const row = found.rows[0];
    if (!row || row.provider_code !== 'EMAIL') {
      throw new RepositoryValidationError('비밀번호를 재설정할 수 있는 이메일 계정이 아닙니다.');
    }
    const audit = buildUpdateAudit(actor ?? { by: row.user_id });
    const pwHash = hashPassword(input.newPassword);
    await client.query(
      `UPDATE public.users
          SET password_hash = $1,
              updated_sys = $2,
              updated_by = $3,
              version = version + 1
        WHERE user_id = $4 AND deleted_yn = FALSE`,
      [pwHash, audit.updated_sys, audit.updated_by, row.user_id],
    );
  });
}

/**
 * @concurrency OPTIMISTIC_LOCK (table: users)
 */
export async function updateUserProfile(
  executor: QueryExecutor,
  userId: string,
  input: { nickname: string; avatarUrl?: string | null },
  expectedVersion?: number,
  actor?: AuditActor,
): Promise<PersistedUser> {
  if (!UUID_REGEX.test(userId)) {
    throw new RepositoryValidationError('유효한 사용자 ID가 아닙니다.');
  }
  const nickname = input.nickname.trim();
  if (!nickname || nickname.length > 120) {
    throw new RepositoryValidationError('닉네임은 1~120자 이내로 입력해주세요.');
  }
  const audit = buildUpdateAudit(actor ?? { by: userId });
  const params: unknown[] = [
    nickname,
    input.avatarUrl ?? null,
    audit.updated_sys,
    audit.updated_by,
    userId,
  ];
  let versionClause = '';
  if (expectedVersion !== undefined) {
    params.push(expectedVersion);
    versionClause = ` AND version = $${params.length}`;
  }

  const res = await runWithRls(executor, userId, (exec) =>
    exec.query<UserDbRow>(
      `UPDATE public.users
          SET nickname_name = $1,
              avatar_url = COALESCE($2, avatar_url),
              updated_sys = $3,
              updated_by = $4,
              version = version + 1
        WHERE user_id = $5 AND deleted_yn = FALSE${versionClause}
      RETURNING user_id::text, email_text, nickname_name, provider_code, provider_id,
                role_code, status_code, two_factor_enabled_yn,
                personal_ocr_key_masked, created_at, version`,
      params,
    ),
  );
  assertOptimisticLock(res.rowCount, 'users', expectedVersion);
  return mapUserRow(res.rows[0]);
}

export interface PersistedOfflineSession {
  sessionId: string;
  userId: string;
  provider: AuthProvider;
  maskedToken: string;
  issuedAt: string;
  expiresAt: string;
  isActive: boolean;
  rawToken?: string;
}

interface OfflineSessionRow {
  session_id: string;
  owner_user_id: string;
  provider_code: string;
  token_hash: string;
  token_masked: string;
  issued_at: Date | string;
  expires_at: Date | string;
  revoked_at: Date | string | null;
  active_yn: boolean;
}

function mapOfflineSessionRow(row: OfflineSessionRow, rawToken?: string): PersistedOfflineSession {
  return {
    sessionId: row.session_id,
    userId: row.owner_user_id,
    provider: row.provider_code as AuthProvider,
    maskedToken: row.token_masked,
    issuedAt: row.issued_at instanceof Date ? row.issued_at.toISOString() : String(row.issued_at),
    expiresAt: row.expires_at instanceof Date ? row.expires_at.toISOString() : String(row.expires_at),
    isActive: row.active_yn && !row.revoked_at,
    ...(rawToken ? { rawToken } : {}),
  };
}

export async function issueOfflineSessionRecord(
  executor: QueryExecutor,
  userId: string,
  provider: string,
  deviceHash?: string | null,
  actor?: AuditActor,
): Promise<PersistedOfflineSession> {
  const rawToken = `moa_idb_${crypto.randomBytes(24).toString('hex')}`;
  const tokenHash = hashOpaqueToken(rawToken);
  const maskedToken = `${rawToken.slice(0, 12)}****${rawToken.slice(-4)}`;
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const audit = buildCreateAudit(actor ?? { by: userId });

  const res = await runWithRls(executor, userId, (exec) =>
    exec.query<OfflineSessionRow>(
      `INSERT INTO public.offline_auth_sessions (
         owner_user_id, provider_code, token_hash, token_masked, device_hash,
         expires_at, active_yn, created_sys, created_by, updated_sys, updated_by
       ) VALUES ($1, $2, $3, $4, $5, $6, TRUE, $7, $8, $9, $10)
       RETURNING session_id::text, owner_user_id::text, provider_code, token_hash,
                 token_masked, issued_at, expires_at, revoked_at, active_yn`,
      [
        userId,
        provider.toUpperCase(),
        tokenHash,
        maskedToken,
        deviceHash ?? null,
        expiresAt,
        audit.created_sys,
        audit.created_by,
        audit.updated_sys,
        audit.updated_by,
      ],
    ),
  );
  return mapOfflineSessionRow(res.rows[0], rawToken);
}

export async function listOfflineSessions(
  executor: QueryExecutor,
  userId: string,
): Promise<PersistedOfflineSession[]> {
  const res = await runWithRls(executor, userId, (exec) =>
    exec.query<OfflineSessionRow>(
      `SELECT session_id::text, owner_user_id::text, provider_code, token_hash,
              token_masked, issued_at, expires_at, revoked_at, active_yn
         FROM public.offline_auth_sessions
        WHERE owner_user_id = $1 AND deleted_yn = FALSE
        ORDER BY issued_at DESC
        LIMIT 20`,
      [userId],
    ),
  );
  return res.rows.map((r) => mapOfflineSessionRow(r));
}

export async function verifyOfflineSessionToken(
  executor: QueryExecutor,
  userId: string,
  sessionId: string,
  rawToken: string,
): Promise<{ valid: boolean; reason?: string; session?: PersistedOfflineSession }> {
  if (!UUID_REGEX.test(userId) || !UUID_REGEX.test(sessionId) || !rawToken.trim()) {
    return { valid: false, reason: 'INVALID_PARAMS' };
  }
  const tokenHash = hashOpaqueToken(rawToken.trim());
  const res = await runWithRls(executor, userId, (exec) =>
    exec.query<OfflineSessionRow>(
      `SELECT session_id::text, owner_user_id::text, provider_code, token_hash,
              token_masked, issued_at, expires_at, revoked_at, active_yn
         FROM public.offline_auth_sessions
        WHERE session_id = $1 AND owner_user_id = $2 AND deleted_yn = FALSE
        LIMIT 1`,
      [sessionId, userId],
    ),
  );
  const row = res.rows[0];
  if (!row) return { valid: false, reason: 'NOT_FOUND' };
  if (!row.active_yn || row.revoked_at) return { valid: false, reason: 'REVOKED' };
  if (new Date(row.expires_at).getTime() <= Date.now()) return { valid: false, reason: 'EXPIRED' };

  const expected = Buffer.from(row.token_hash, 'utf8');
  const actual = Buffer.from(tokenHash, 'utf8');
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    return { valid: false, reason: 'TOKEN_MISMATCH' };
  }
  return { valid: true, session: mapOfflineSessionRow(row) };
}

export async function revokeOfflineSessionRecord(
  executor: QueryExecutor,
  userId: string,
  sessionId: string,
  actor?: AuditActor,
): Promise<boolean> {
  if (!UUID_REGEX.test(userId) || !UUID_REGEX.test(sessionId)) {
    return false;
  }
  const audit = buildUpdateAudit(actor ?? { by: userId });
  const res = await runWithRls(executor, userId, (exec) =>
    exec.query(
      `UPDATE public.offline_auth_sessions
          SET active_yn = FALSE,
              revoked_at = CURRENT_TIMESTAMP,
              updated_sys = $1,
              updated_by = $2,
              version = version + 1
        WHERE session_id = $3 AND owner_user_id = $4 AND deleted_yn = FALSE`,
      [audit.updated_sys, audit.updated_by, sessionId, userId],
    ),
  );
  return (res.rowCount ?? 0) > 0;
}

/**
 * [회원 탈퇴(사용자 삭제) - 개인정보(PII) 파기·익명화 및 Soft-Delete]
 * - 탈퇴 시 가계부 멤버십/정산 이력의 참조 무결성은 유지하되, 화면에는 '탈퇴한 회원'으로 익명 표시됩니다.
 * - email_text, login_id, password_hash, provider_code/provider_id를 파기·익명화하여 동일 이메일/소셜 계정으로 재가입이 가능하도록 보장합니다.
 * - 오프라인 세션, 등록 계좌(user_accounts), 미사용 이메일 인증 토큰을 함께 정리합니다.
 */
export async function softDeleteUserAccount(
  pool: Pool,
  userId: string,
  actor?: AuditActor,
): Promise<boolean> {
  if (!UUID_REGEX.test(userId)) {
    throw new RepositoryValidationError('유효한 사용자 ID가 아닙니다.');
  }
  const audit = buildUpdateAudit(actor ?? { by: userId });
  return withTransaction(pool, async (client) => {
    await setRlsUserContext(client, userId);

    // 1. 탈퇴 전 기존 이메일 조회 (이메일 인증 토큰 정리용)
    const userRowRes = await client.query<{ email_text: string | null }>(
      `SELECT email_text FROM public.users WHERE user_id = $1 AND deleted_yn = FALSE`,
      [userId],
    );
    if (userRowRes.rowCount === 0) {
      return false;
    }
    const prevEmail = userRowRes.rows[0]?.email_text?.trim().toLowerCase() ?? null;

    // 2. 오프라인 세션 폐기
    await client.query(
      `UPDATE public.offline_auth_sessions
          SET active_yn = FALSE,
              revoked_at = CURRENT_TIMESTAMP,
              updated_sys = $1,
              updated_by = $2,
              version = version + 1
        WHERE owner_user_id = $3 AND deleted_yn = FALSE AND active_yn = TRUE`,
      [audit.updated_sys, audit.updated_by, userId],
    );

    // 3. 등록 계좌(PII) 논리 삭제
    await client.query(
      `UPDATE public.user_accounts
          SET deleted_yn = TRUE,
              deleted_at = CURRENT_TIMESTAMP,
              is_default_yn = FALSE,
              updated_sys = $1,
              updated_by = $2,
              version = version + 1
        WHERE owner_user_id = $3 AND deleted_yn = FALSE`,
      [audit.updated_sys, audit.updated_by, userId],
    );

    // 4. 사용자 본체 PII 파기·익명화 및 Soft-Delete
    const anonymizedEmail = `withdrawn_${userId.slice(0, 8)}@withdrawn.local`;
    const res = await client.query(
      `UPDATE public.users
          SET deleted_yn = TRUE,
              status_code = 'WITHDRAWN',
              email_text = $1,
              nickname_name = '탈퇴한 회원',
              password_hash = NULL,
              provider_code = 'LOCAL',
              provider_id = NULL,
              updated_sys = $2,
              updated_by = $3,
              version = version + 1
        WHERE user_id = $4 AND deleted_yn = FALSE`,
      [anonymizedEmail, audit.updated_sys, audit.updated_by, userId],
    );
    return (res.rowCount ?? 0) > 0;
  });
}
