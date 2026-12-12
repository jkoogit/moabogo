import crypto from 'node:crypto';
import type { Pool } from 'pg';

export type IdentityProviderCode = 'LOCAL' | 'KAKAO' | 'NAVER' | 'GOOGLE';

export interface UserIdentityDto {
  id: number;
  userId: number;
  providerCode: IdentityProviderCode;
  providerId: string;
  loginId: string | null;
  emailText: string | null;
  isPrimary: boolean;
  linkedAt: string;
}

export interface MergeRequestDto {
  id: number;
  requesterUserId: number;
  targetUserId: number;
  targetProviderCode: IdentityProviderCode;
  statusCode: 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXPIRED' | 'CANCELLED';
  failedAttempts: number;
  lockedUntil: string | null;
  expiresAt: string;
  createdAt: string;
}

function hashPin(pin: string, salt: string): string {
  return crypto.createHash('sha256').update(`${salt}:${pin}`).digest('hex');
}

export async function listUserIdentities(pool: Pool, userId: number): Promise<UserIdentityDto[]> {
  const { rows } = await pool.query(
    `SELECT id, user_id, provider_code, provider_id, login_id, email_text, is_primary, linked_at
     FROM public.user_identities
     WHERE user_id = $1
     ORDER BY is_primary DESC, linked_at ASC`,
    [userId],
  );
  return rows.map((r) => ({
    id: Number(r.id),
    userId: Number(r.user_id),
    providerCode: r.provider_code,
    providerId: r.provider_id,
    loginId: r.login_id ?? null,
    emailText: r.email_text ?? null,
    isPrimary: Boolean(r.is_primary),
    linkedAt: new Date(r.linked_at).toISOString(),
  }));
}

export async function createMergeRequest(
  pool: Pool,
  params: {
    requesterUserId: number;
    targetUserId: number;
    targetProviderCode: IdentityProviderCode;
    targetProviderId: string;
    pin: string;
  },
): Promise<{ id: number; expiresAt: string }> {
  if (!/^\d{6}$/.test(params.pin)) {
    throw new Error('INVALID_PIN_FORMAT');
  }
  if (params.requesterUserId === params.targetUserId) {
    throw new Error('SAME_USER_MERGE_NOT_ALLOWED');
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const pinHash = hashPin(params.pin, salt);

  const { rows } = await pool.query(
    `INSERT INTO public.account_merge_requests (
       requester_user_id, target_user_id, target_provider_code, target_provider_id,
       pin_hash, pin_salt, status_code, expires_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, 'PENDING', NOW() + INTERVAL '24 hours')
     RETURNING id, expires_at`,
    [
      params.requesterUserId,
      params.targetUserId,
      params.targetProviderCode,
      params.targetProviderId,
      pinHash,
      salt,
    ],
  );

  return {
    id: Number(rows[0].id),
    expiresAt: new Date(rows[0].expires_at).toISOString(),
  };
}

export async function listPendingMergeRequests(
  pool: Pool,
  userId: number,
  includeHistory = false,
): Promise<MergeRequestDto[]> {
  const statusFilter = includeHistory
    ? ''
    : `AND status_code = 'PENDING' AND expires_at > NOW()`;
  const { rows } = await pool.query(
    `SELECT id, requester_user_id, target_user_id, target_provider_code,
            status_code, failed_attempts, locked_until, expires_at, created_at
     FROM public.account_merge_requests
     WHERE (target_user_id = $1 OR requester_user_id = $1)
       ${statusFilter}
     ORDER BY created_at DESC`,
    [userId],
  );
  return rows.map((r) => ({
    id: Number(r.id),
    requesterUserId: Number(r.requester_user_id),
    targetUserId: Number(r.target_user_id),
    targetProviderCode: r.target_provider_code,
    statusCode: r.status_code,
    failedAttempts: Number(r.failed_attempts),
    lockedUntil: r.locked_until ? new Date(r.locked_until).toISOString() : null,
    expiresAt: new Date(r.expires_at).toISOString(),
    createdAt: new Date(r.created_at).toISOString(),
  }));
}

export async function approveMergeRequest(
  pool: Pool,
  params: {
    requestId: number;
    actorUserId: number;
    mainUserId: number;
    pin: string;
  },
): Promise<{ mergedSubUserId: number; mainUserId: number }> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows } = await client.query(
      `SELECT * FROM public.account_merge_requests WHERE id = $1 FOR UPDATE`,
      [params.requestId],
    );
    const reqRow = rows[0];
    if (!reqRow) {
      throw new Error('MERGE_REQUEST_NOT_FOUND');
    }
    if (Number(reqRow.target_user_id) !== params.actorUserId) {
      throw new Error('MERGE_FORBIDDEN');
    }
    if (reqRow.status_code !== 'PENDING') {
      throw new Error('MERGE_NOT_PENDING');
    }
    if (new Date(reqRow.expires_at).getTime() <= Date.now()) {
      await client.query(
        `UPDATE public.account_merge_requests SET status_code = 'EXPIRED', updated_at = NOW() WHERE id = $1`,
        [params.requestId],
      );
      await client.query('COMMIT');
      throw new Error('MERGE_EXPIRED');
    }
    if (reqRow.locked_until && new Date(reqRow.locked_until).getTime() > Date.now()) {
      throw new Error('MERGE_PIN_LOCKED');
    }

    const expectedHash = hashPin(params.pin, reqRow.pin_salt);
    if (expectedHash !== reqRow.pin_hash) {
      const nextAttempts = Number(reqRow.failed_attempts) + 1;
      const lockClause = nextAttempts >= 5 ? `, locked_until = NOW() + INTERVAL '30 minutes'` : '';
      await client.query(
        `UPDATE public.account_merge_requests
         SET failed_attempts = $2 ${lockClause}, updated_at = NOW()
         WHERE id = $1`,
        [params.requestId, nextAttempts],
      );
      await client.query('COMMIT');
      throw new Error(nextAttempts >= 5 ? 'MERGE_PIN_LOCKED' : 'INVALID_MERGE_PIN');
    }

    const requesterId = Number(reqRow.requester_user_id);
    const targetId = Number(reqRow.target_user_id);
    if (params.mainUserId !== requesterId && params.mainUserId !== targetId) {
      throw new Error('INVALID_MAIN_USER');
    }
    const subUserId = params.mainUserId === requesterId ? targetId : requesterId;

    // 8단계: 전 도메인 데이터 이관 (존재하는 테이블만 안전하게 이관)
    const ownerTransferTables: Array<{ table: string; column: string }> = [
      { table: 'ledgers', column: 'owner_user_id' },
      { table: 'ledger_members', column: 'user_id' },
      { table: 'ledger_recurring_rules', column: 'owner_user_id' },
      { table: 'bank_statement_imports', column: 'owner_user_id' },
      { table: 'atomic_expenses', column: 'owner_user_id' },
      { table: 'transactions', column: 'owner_user_id' },
      { table: 'user_accounts', column: 'owner_user_id' },
      { table: 'external_partner_accounts', column: 'owner_user_id' },
      { table: 'storage_file_objects', column: 'owner_user_id' },
      { table: 'ocr_tasks', column: 'owner_user_id' },
      { table: 'ocr_extraction_results', column: 'owner_user_id' },
      { table: 'ai_semantic_embeddings', column: 'owner_user_id' },
      { table: 'short_urls', column: 'created_by_user_id' },
    ];

    for (const item of ownerTransferTables) {
      const existsRes = await client.query<{ exists: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2
         ) AS exists`,
        [item.table, item.column],
      );
      if (existsRes.rows[0]?.exists) {
        await client.query(
          `UPDATE public.${item.table} SET ${item.column} = $1 WHERE ${item.column} = $2`,
          [params.mainUserId, subUserId],
        );
      }
    }

    // user_identities를 메인 계정으로 이전 및 서브 계정 MERGED 처리
    await client.query(
      `UPDATE public.user_identities
       SET user_id = $1, is_primary = FALSE, updated_at = NOW()
       WHERE user_id = $2`,
      [params.mainUserId, subUserId],
    );

    await client.query(
      `UPDATE public.users
       SET status_code = 'MERGED', deleted_yn = TRUE, updated_at = NOW()
       WHERE id = $1`,
      [subUserId],
    );

    await client.query(
      `UPDATE public.account_merge_requests
       SET status_code = 'APPROVED', main_user_id = $2, resolved_at = NOW(), updated_at = NOW()
       WHERE id = $1`,
      [params.requestId, params.mainUserId],
    );

    await client.query('COMMIT');
    return { mergedSubUserId: subUserId, mainUserId: params.mainUserId };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

export async function rejectMergeRequest(
  pool: Pool,
  params: { requestId: number; actorUserId: number },
): Promise<void> {
  const { rowCount } = await pool.query(
    `UPDATE public.account_merge_requests
        SET status_code = 'REJECTED', resolved_at = NOW(), updated_at = NOW()
      WHERE id = $1 AND target_user_id = $2 AND status_code = 'PENDING'`,
    [params.requestId, params.actorUserId],
  );
  if (!rowCount) {
    throw new Error('MERGE_REQUEST_NOT_FOUND');
  }
}

export async function cancelMergeRequest(
  pool: Pool,
  params: { requestId: number; actorUserId: number },
): Promise<void> {
  const { rowCount } = await pool.query(
    `UPDATE public.account_merge_requests
        SET status_code = 'CANCELLED', resolved_at = NOW(), updated_at = NOW()
      WHERE id = $1 AND requester_user_id = $2 AND status_code = 'PENDING'`,
    [params.requestId, params.actorUserId],
  );
  if (!rowCount) {
    throw new Error('MERGE_REQUEST_NOT_FOUND');
  }
}

export async function deleteMergeRequest(
  pool: Pool,
  params: { requestId: number; actorUserId: number },
): Promise<{ mode: 'REQUESTER_DELETED' | 'TARGET_REJECTED' }> {
  const { rows } = await pool.query(
    `SELECT id, requester_user_id, target_user_id, status_code
     FROM public.account_merge_requests
     WHERE id = $1 AND (requester_user_id = $2 OR target_user_id = $2)`,
    [params.requestId, params.actorUserId],
  );
  if (rows.length === 0) {
    throw new Error('MERGE_REQUEST_NOT_FOUND');
  }
  const row = rows[0];
  if (Number(row.requester_user_id) === params.actorUserId) {
    // 요청자 삭제: 요청·응답 대상자 모두에게서 제거 (이미 반영된 병합 결과에는 영향 없음)
    await pool.query(`DELETE FROM public.account_merge_requests WHERE id = $1`, [params.requestId]);
    return { mode: 'REQUESTER_DELETED' };
  }
  // 수신자 응답삭제: 대기 중이면 거절(REJECTED)로 전환하여 요청자 화면에 거절 표시 유지
  if (row.status_code === 'PENDING') {
    await pool.query(
      `UPDATE public.account_merge_requests
          SET status_code = 'REJECTED', resolved_at = NOW(), updated_at = NOW()
        WHERE id = $1`,
      [params.requestId],
    );
  }
  return { mode: 'TARGET_REJECTED' };
}
