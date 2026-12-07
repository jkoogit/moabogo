import type { Pool } from 'pg';
import {
  assertOptimisticLock,
  buildCreateAudit,
  buildUpdateAudit,
  RepositoryValidationError,
  runWithRls,
  withTransaction,
  type AuditActor,
  type QueryExecutor,
} from '../db/repository';
import {
  decryptSecret,
  encryptSecret,
  maskAccountNumberServer,
} from '../auth/cryptoUtils';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const ALLOWED_SERVICE_CODES = new Set([
  'CAR',
  'DAY',
  'ROUTINE',
  'OFFLINE',
  'COMMON',
]);

export const ALLOWED_THEME_MODES = new Set(['LIGHT', 'DARK', 'DAWN', 'SYSTEM']);
export const ALLOWED_QUICK_PRIORITIES = new Set([
  'TOP_ONE',
  'RECENT_USED',
  'MOST_FREQUENT',
  'CUSTOM',
]);

export interface PersistedUserSettings {
  settingId: string;
  themeModeCode: string;
  quickPriorityCode: string;
  dashboardPresetCode: string;
  dashboardLayoutJson: unknown[];
  notifyPreferencesJson: Record<string, unknown>;
  favoriteStoresJson: unknown[];
  version: number;
}

interface UserSettingsRow {
  setting_id: string;
  theme_mode_code: string;
  quick_priority_code: string;
  dashboard_preset_code: string;
  dashboard_layout_json: unknown[];
  notify_preferences_json: Record<string, unknown>;
  favorite_stores_json: unknown[];
  version: number;
}

function mapSettingsRow(row: UserSettingsRow): PersistedUserSettings {
  return {
    settingId: row.setting_id,
    themeModeCode: row.theme_mode_code,
    quickPriorityCode: row.quick_priority_code,
    dashboardPresetCode: row.dashboard_preset_code,
    dashboardLayoutJson: Array.isArray(row.dashboard_layout_json)
      ? row.dashboard_layout_json
      : [],
    notifyPreferencesJson:
      row.notify_preferences_json && typeof row.notify_preferences_json === 'object'
        ? row.notify_preferences_json
        : {},
    favoriteStoresJson: Array.isArray(row.favorite_stores_json) ? row.favorite_stores_json : [],
    version: row.version,
  };
}

export async function getUserSettings(
  executor: QueryExecutor,
  userId: string,
  actor?: AuditActor,
): Promise<PersistedUserSettings> {
  if (!UUID_REGEX.test(userId)) {
    throw new RepositoryValidationError('유효한 사용자 ID가 아닙니다.');
  }
  const res = await runWithRls(executor, userId, async (exec) => {
    const existing = await exec.query<UserSettingsRow>(
      `SELECT setting_id::text, theme_mode_code, quick_priority_code,
              dashboard_preset_code, dashboard_layout_json,
              notify_preferences_json, favorite_stores_json, version
         FROM public.user_settings
        WHERE owner_user_id = $1 AND deleted_yn = FALSE
        LIMIT 1`,
      [userId],
    );
    if (existing.rows[0]) return existing.rows[0];

    const audit = buildCreateAudit(actor ?? { by: userId });
    const created = await exec.query<UserSettingsRow>(
      `INSERT INTO public.user_settings (
         owner_user_id, created_sys, created_by, updated_sys, updated_by
       ) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (owner_user_id) DO UPDATE
          SET updated_at = CURRENT_TIMESTAMP
       RETURNING setting_id::text, theme_mode_code, quick_priority_code,
                 dashboard_preset_code, dashboard_layout_json,
                 notify_preferences_json, favorite_stores_json, version`,
      [userId, audit.created_sys, audit.created_by, audit.updated_sys, audit.updated_by],
    );
    return created.rows[0];
  });
  return mapSettingsRow(res);
}

export interface UpdateUserSettingsInput {
  themeModeCode?: string;
  quickPriorityCode?: string;
  dashboardPresetCode?: string;
  dashboardLayoutJson?: unknown[];
  notifyPreferencesJson?: Record<string, unknown>;
  favoriteStoresJson?: unknown[];
  version?: number;
}

/**
 * @concurrency OPTIMISTIC_LOCK (table: user_settings)
 */
export async function updateUserSettings(
  executor: QueryExecutor,
  userId: string,
  input: UpdateUserSettingsInput,
  actor?: AuditActor,
): Promise<PersistedUserSettings> {
  if (!UUID_REGEX.test(userId)) {
    throw new RepositoryValidationError('유효한 사용자 ID가 아닙니다.');
  }
  if (input.themeModeCode !== undefined && !ALLOWED_THEME_MODES.has(input.themeModeCode)) {
    throw new RepositoryValidationError('허용되지 않은 테마 모드입니다.');
  }
  if (
    input.quickPriorityCode !== undefined &&
    !ALLOWED_QUICK_PRIORITIES.has(input.quickPriorityCode)
  ) {
    throw new RepositoryValidationError('허용되지 않은 우선순위 코드입니다.');
  }
  if (input.dashboardLayoutJson !== undefined && !Array.isArray(input.dashboardLayoutJson)) {
    throw new RepositoryValidationError('dashboardLayoutJson은 배열이어야 합니다.');
  }

  // 행이 없으면 먼저 생성 보장
  const current = await getUserSettings(executor, userId, actor);
  const expectedVersion = input.version;
  const audit = buildUpdateAudit(actor ?? { by: userId });

  const params: unknown[] = [
    input.themeModeCode ?? current.themeModeCode,
    input.quickPriorityCode ?? current.quickPriorityCode,
    input.dashboardPresetCode ?? current.dashboardPresetCode,
    JSON.stringify(input.dashboardLayoutJson ?? current.dashboardLayoutJson),
    JSON.stringify(input.notifyPreferencesJson ?? current.notifyPreferencesJson),
    JSON.stringify(input.favoriteStoresJson ?? current.favoriteStoresJson),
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
    exec.query<UserSettingsRow>(
      `UPDATE public.user_settings
          SET theme_mode_code = $1,
              quick_priority_code = $2,
              dashboard_preset_code = $3,
              dashboard_layout_json = $4::jsonb,
              notify_preferences_json = $5::jsonb,
              favorite_stores_json = $6::jsonb,
              updated_sys = $7,
              updated_by = $8,
              version = version + 1
        WHERE owner_user_id = $9 AND deleted_yn = FALSE${versionClause}
      RETURNING setting_id::text, theme_mode_code, quick_priority_code,
                dashboard_preset_code, dashboard_layout_json,
                notify_preferences_json, favorite_stores_json, version`,
      params,
    ),
  );
  assertOptimisticLock(res.rowCount, 'user_settings', expectedVersion);
  return mapSettingsRow(res.rows[0]);
}

export interface PersistedServicePreference {
  preferenceId: string;
  serviceCode: string;
  preferenceJson: Record<string, unknown>;
  version: number;
}

interface ServicePrefRow {
  preference_id: string;
  service_code: string;
  preference_json: Record<string, unknown>;
  version: number;
}

export async function listUserServicePreferences(
  executor: QueryExecutor,
  userId: string,
  serviceCode?: string,
): Promise<PersistedServicePreference[]> {
  if (!UUID_REGEX.test(userId)) {
    throw new RepositoryValidationError('유효한 사용자 ID가 아닙니다.');
  }
  const normalizedCode = serviceCode?.trim().toUpperCase();
  if (normalizedCode && !ALLOWED_SERVICE_CODES.has(normalizedCode)) {
    throw new RepositoryValidationError('허용되지 않은 서비스 코드입니다.');
  }

  const res = await runWithRls(executor, userId, (exec) =>
    exec.query<ServicePrefRow>(
      normalizedCode
        ? `SELECT preference_id::text, service_code, preference_json, version
             FROM public.user_service_preferences
            WHERE owner_user_id = $1 AND service_code = $2 AND deleted_yn = FALSE`
        : `SELECT preference_id::text, service_code, preference_json, version
             FROM public.user_service_preferences
            WHERE owner_user_id = $1 AND deleted_yn = FALSE
            ORDER BY service_code ASC`,
      normalizedCode ? [userId, normalizedCode] : [userId],
    ),
  );
  return res.rows.map((r) => ({
    preferenceId: r.preference_id,
    serviceCode: r.service_code,
    preferenceJson: r.preference_json ?? {},
    version: r.version,
  }));
}

/**
 * @concurrency OPTIMISTIC_LOCK (table: user_service_preferences)
 */
export async function upsertUserServicePreference(
  executor: QueryExecutor,
  userId: string,
  serviceCode: string,
  preferenceJson: Record<string, unknown>,
  expectedVersion?: number,
  actor?: AuditActor,
): Promise<PersistedServicePreference> {
  const code = serviceCode.trim().toUpperCase();
  if (!ALLOWED_SERVICE_CODES.has(code)) {
    throw new RepositoryValidationError(`허용되지 않은 serviceCode입니다: ${code}`);
  }
  if (!preferenceJson || typeof preferenceJson !== 'object' || Array.isArray(preferenceJson)) {
    throw new RepositoryValidationError('preferenceJson은 JSON 객체여야 합니다.');
  }
  const audit = buildCreateAudit(actor ?? { by: userId });

  const res = await runWithRls(executor, userId, async (exec) => {
    if (expectedVersion !== undefined) {
      const updated = await exec.query<ServicePrefRow>(
        `UPDATE public.user_service_preferences
            SET preference_json = $1::jsonb,
                updated_sys = $2,
                updated_by = $3,
                version = version + 1
          WHERE owner_user_id = $4 AND service_code = $5 AND deleted_yn = FALSE AND version = $6
         RETURNING preference_id::text, service_code, preference_json, version`,
        [JSON.stringify(preferenceJson), audit.updated_sys, audit.updated_by, userId, code, expectedVersion],
      );
      assertOptimisticLock(updated.rowCount, 'user_service_preferences', expectedVersion);
      return updated.rows[0];
    }

    const upserted = await exec.query<ServicePrefRow>(
      `INSERT INTO public.user_service_preferences (
         owner_user_id, service_code, preference_json,
         created_sys, created_by, updated_sys, updated_by
       ) VALUES ($1, $2, $3::jsonb, $4, $5, $6, $7)
       ON CONFLICT (owner_user_id, service_code) DO UPDATE
          SET preference_json = EXCLUDED.preference_json,
              deleted_yn = FALSE,
              deleted_at = NULL,
              updated_sys = EXCLUDED.updated_sys,
              updated_by = EXCLUDED.updated_by,
              version = public.user_service_preferences.version + 1
       RETURNING preference_id::text, service_code, preference_json, version`,
      [
        userId,
        code,
        JSON.stringify(preferenceJson),
        audit.created_sys,
        audit.created_by,
        audit.updated_sys,
        audit.updated_by,
      ],
    );
    return upserted.rows[0];
  });

  return {
    preferenceId: res.preference_id,
    serviceCode: res.service_code,
    preferenceJson: res.preference_json ?? {},
    version: res.version,
  };
}

export interface PersistedUserAccount {
  accountId: string;
  bankCode: string;
  bankName: string;
  accountNoMasked: string;
  accountHolderName: string;
  aliasName?: string;
  isDefault: boolean;
  assignedPurposes: string[];
  version: number;
}

interface UserAccountRow {
  account_id: string;
  bank_code: string;
  bank_name: string;
  account_no_enc?: string;
  account_no_masked: string;
  account_holder_name: string;
  alias_name: string | null;
  is_default_yn: boolean;
  assigned_purposes_json: unknown[];
  version: number;
}

function mapAccountRow(row: UserAccountRow): PersistedUserAccount {
  return {
    accountId: row.account_id,
    bankCode: row.bank_code,
    bankName: row.bank_name,
    accountNoMasked: row.account_no_masked,
    accountHolderName: row.account_holder_name,
    aliasName: row.alias_name ?? undefined,
    isDefault: row.is_default_yn,
    assignedPurposes: Array.isArray(row.assigned_purposes_json)
      ? row.assigned_purposes_json.map(String)
      : [],
    version: row.version,
  };
}

export async function listUserAccounts(
  executor: QueryExecutor,
  userId: string,
): Promise<PersistedUserAccount[]> {
  if (!UUID_REGEX.test(userId)) {
    throw new RepositoryValidationError('유효한 사용자 ID가 아닙니다.');
  }
  const res = await runWithRls(executor, userId, (exec) =>
    exec.query<UserAccountRow>(
      `SELECT account_id::text, bank_code, bank_name, account_no_masked,
              account_holder_name, alias_name, is_default_yn,
              assigned_purposes_json, version
         FROM public.user_accounts
        WHERE owner_user_id = $1 AND deleted_yn = FALSE
        ORDER BY is_default_yn DESC, created_at ASC`,
      [userId],
    ),
  );
  return res.rows.map(mapAccountRow);
}

export async function createUserAccount(
  pool: Pool,
  userId: string,
  input: {
    bankCode: string;
    bankName: string;
    accountNo: string;
    accountHolderName: string;
    aliasName?: string;
    isDefault?: boolean;
    assignedPurposes?: string[];
  },
  actor?: AuditActor,
): Promise<PersistedUserAccount> {
  if (!input.bankCode?.trim() || !input.bankName?.trim() || !input.accountNo?.trim() || !input.accountHolderName?.trim()) {
    throw new RepositoryValidationError('은행명, 계좌번호, 예금주는 필수 항목입니다.');
  }
  const cleanAccountNo = input.accountNo.trim();
  const enc = encryptSecret(cleanAccountNo);
  const masked = maskAccountNumberServer(cleanAccountNo);
  const audit = buildCreateAudit(actor ?? { by: userId });

  return withTransaction(pool, async (client) => {
    const existingCount = await runWithRls(client, userId, (exec) =>
      exec.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM public.user_accounts WHERE owner_user_id = $1 AND deleted_yn = FALSE`,
        [userId],
      ),
    );
    const shouldBeDefault = Boolean(input.isDefault) || Number(existingCount.rows[0]?.cnt ?? '0') === 0;

    if (shouldBeDefault) {
      await runWithRls(client, userId, (exec) =>
        exec.query(
          `UPDATE public.user_accounts
              SET is_default_yn = FALSE, updated_sys = $1, updated_by = $2, version = version + 1
            WHERE owner_user_id = $3 AND is_default_yn = TRUE AND deleted_yn = FALSE`,
          [audit.updated_sys, audit.updated_by, userId],
        ),
      );
    }

    const inserted = await runWithRls(client, userId, (exec) =>
      exec.query<UserAccountRow>(
        `INSERT INTO public.user_accounts (
           owner_user_id, bank_code, bank_name, account_no_enc, account_no_masked,
           account_holder_name, alias_name, is_default_yn, assigned_purposes_json,
           created_sys, created_by, updated_sys, updated_by
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, $13)
         RETURNING account_id::text, bank_code, bank_name, account_no_masked,
                   account_holder_name, alias_name, is_default_yn,
                   assigned_purposes_json, version`,
        [
          userId,
          input.bankCode.trim(),
          input.bankName.trim(),
          enc,
          masked,
          input.accountHolderName.trim(),
          input.aliasName?.trim() || null,
          shouldBeDefault,
          JSON.stringify(input.assignedPurposes ?? []),
          audit.created_sys,
          audit.created_by,
          audit.updated_sys,
          audit.updated_by,
        ],
      ),
    );
    return mapAccountRow(inserted.rows[0]);
  });
}

export async function setDefaultUserAccount(
  pool: Pool,
  userId: string,
  accountId: string,
  actor?: AuditActor,
): Promise<boolean> {
  if (!UUID_REGEX.test(userId) || !UUID_REGEX.test(accountId)) {
    throw new RepositoryValidationError('유효한 계좌 ID가 아닙니다.');
  }
  const audit = buildUpdateAudit(actor ?? { by: userId });
  return withTransaction(pool, async (client) => {
    await runWithRls(client, userId, (exec) =>
      exec.query(
        `UPDATE public.user_accounts
            SET is_default_yn = FALSE, updated_sys = $1, updated_by = $2, version = version + 1
          WHERE owner_user_id = $3 AND is_default_yn = TRUE AND deleted_yn = FALSE`,
        [audit.updated_sys, audit.updated_by, userId],
      ),
    );
    const updated = await runWithRls(client, userId, (exec) =>
      exec.query(
        `UPDATE public.user_accounts
            SET is_default_yn = TRUE, updated_sys = $1, updated_by = $2, version = version + 1
          WHERE account_id = $3 AND owner_user_id = $4 AND deleted_yn = FALSE`,
        [audit.updated_sys, audit.updated_by, accountId, userId],
      ),
    );
    return (updated.rowCount ?? 0) > 0;
  });
}

export async function revealUserAccountNumber(
  executor: QueryExecutor,
  userId: string,
  accountId: string,
): Promise<{ accountId: string; accountNo: string; expiresInSec: number } | null> {
  if (!UUID_REGEX.test(userId) || !UUID_REGEX.test(accountId)) {
    return null;
  }
  const res = await runWithRls(executor, userId, (exec) =>
    exec.query<{ account_id: string; account_no_enc: string }>(
      `SELECT account_id::text, account_no_enc
         FROM public.user_accounts
        WHERE account_id = $1 AND owner_user_id = $2 AND deleted_yn = FALSE
        LIMIT 1`,
      [accountId, userId],
    ),
  );
  const row = res.rows[0];
  if (!row) return null;
  return {
    accountId: row.account_id,
    accountNo: decryptSecret(row.account_no_enc),
    expiresInSec: 30,
  };
}

export async function deleteUserAccount(
  executor: QueryExecutor,
  userId: string,
  accountId: string,
  actor?: AuditActor,
): Promise<boolean> {
  if (!UUID_REGEX.test(userId) || !UUID_REGEX.test(accountId)) {
    return false;
  }
  const audit = buildUpdateAudit(actor ?? { by: userId });
  const res = await runWithRls(executor, userId, (exec) =>
    exec.query(
      `UPDATE public.user_accounts
          SET deleted_yn = TRUE, deleted_at = CURRENT_TIMESTAMP,
              is_default_yn = FALSE, updated_sys = $1, updated_by = $2, version = version + 1
        WHERE account_id = $3 AND owner_user_id = $4 AND deleted_yn = FALSE`,
      [audit.updated_sys, audit.updated_by, accountId, userId],
    ),
  );
  return (res.rowCount ?? 0) > 0;
}
