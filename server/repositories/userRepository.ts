import type { AuthProvider, User } from '../../src/contracts/index';
import {
  assertOptimisticLock,
  buildCreateAudit,
  buildUpdateAudit,
  runWithRls,
  withTransaction,
  type AuditActor,
  type QueryExecutor,
} from '../db/repository';
import type { Pool } from 'pg';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface UserDbRow {
  user_id: string;
  email_text: string | null;
  nickname_name: string;
  provider_code: string;
  provider_id: string | null;
  personal_ocr_key_masked: string | null;
  created_at: Date | string;
  version: number;
}

export interface PersistedUser extends User {
  version: number;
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

    const existing = await exec.query<UserDbRow>(
      email
        ? `SELECT user_id::text, email_text, nickname_name, provider_code, provider_id,
                  personal_ocr_key_masked, created_at, version
             FROM public.users
            WHERE provider_code = $1 AND email_text = $2 AND deleted_yn = FALSE
            LIMIT 1`
        : `SELECT user_id::text, email_text, nickname_name, provider_code, provider_id,
                  personal_ocr_key_masked, created_at, version
             FROM public.users
            WHERE provider_code = $1 AND deleted_yn = FALSE
            ORDER BY created_at DESC
            LIMIT 1`,
      email ? [provider, email] : [provider],
    );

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
