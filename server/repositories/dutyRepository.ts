import type { Pool } from 'pg';
import type { MoaDuty } from '../../src/contracts/index';
import { createCompatibleMoaDuty } from '../../src/shared/lib/dutyCalculations';
import {
  buildCreateAudit,
  buildUpdateAudit,
  DomainConflictError,
  isUuid,
  lockForUpdate,
  runWithRls,
  UnauthorizedError,
  withTransaction,
  type AuditActor,
  type QueryExecutor,
} from '../db/repository';
import { resolveUserAndGroupLedger } from './contextResolver';

export interface PersistedMoaDuty extends MoaDuty {
  version: number;
}

interface DutyDbRow {
  duty_id: string;
  ledger_id: string;
  category_code: string;
  duty_title: string;
  approval_policy_code: string;
  completed_count: number;
  current_user_id: string | null;
  current_guest_id: string | null;
  current_assignee_name: string;
  progress_status_code: string;
  evaluation_status_code: string;
  cycle_config_json: Record<string, unknown>;
  created_at: Date | string;
  version: number;
}

function mapDutyRow(row: DutyDbRow): PersistedMoaDuty {
  const cfg = row.cycle_config_json || {};
  const proofImageUrl =
    typeof cfg.proof_image_url === 'string' ? cfg.proof_image_url : undefined;
  const submittedAt =
    typeof cfg.submitted_at === 'string' ? cfg.submitted_at : undefined;
  const approvedAt =
    typeof cfg.approved_at === 'string' ? cfg.approved_at : undefined;
  const approvedBy =
    typeof cfg.approved_by === 'string' ? cfg.approved_by : undefined;

  const base = createCompatibleMoaDuty({
    duty_id: row.duty_id,
    ledger_id: row.ledger_id,
    duty_title: row.duty_title,
    assigned_user_id: row.current_user_id ?? undefined,
    assigned_name: row.current_assignee_name,
    is_guest: Boolean(row.current_guest_id),
    approval_required: row.approval_policy_code !== 'AUTO',
    status: row.progress_status_code as MoaDuty['status'],
    progress_status:
      row.progress_status_code === 'ENDED'
        ? 'SUBMITTED'
        : (row.progress_status_code as MoaDuty['progress_status']),
    evaluation_status: row.evaluation_status_code as MoaDuty['evaluation_status'],
    proof_image_url: proofImageUrl,
    submitted_at: submittedAt,
    approved_at: approvedAt,
    approved_by: approvedBy,
    created_at:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  });

  return {
    ...base,
    completed_count: Number(row.completed_count ?? 0),
    version: row.version,
  };
}

async function resolveDefaultDutyContext(
  executor: QueryExecutor,
  ledgerId?: string,
  assignedUserId?: string,
): Promise<{ ledgerId: string; userId: string }> {
  return resolveUserAndGroupLedger(executor, {
    userId: assignedUserId,
    ledgerId,
  });
}

/**
 * @concurrency IDEMPOTENT_APPEND (read-only)
 * 모아당번 과업 목록을 조회합니다.
 */
export async function listDuties(
  executor: QueryExecutor,
  ledgerId?: string,
  userId?: string,
): Promise<PersistedMoaDuty[]> {
  const params: unknown[] = [];
  let ledgerClause = '';
  if (isUuid(ledgerId)) {
    params.push(ledgerId.trim());
    ledgerClause = ' AND ledger_id = $1';
  }
  const res = await runWithRls(executor, userId, (exec) =>
    exec.query<DutyDbRow>(
      `SELECT duty_id::text, ledger_id::text, category_code, duty_title,
              approval_policy_code, completed_count,
              current_user_id::text, current_guest_id, current_assignee_name,
              progress_status_code, evaluation_status_code, cycle_config_json,
              created_at, version
         FROM public.moa_duties
        WHERE deleted_yn = FALSE${ledgerClause}
        ORDER BY created_at DESC`,
      params,
    ),
  );
  return res.rows.map(mapDutyRow);
}

/**
 * @concurrency IDEMPOTENT_APPEND
 * 새 모아당번 과업을 생성합니다.
 */
export async function createDuty(
  executor: QueryExecutor,
  input: {
    ledger_id?: string;
    duty_title: string;
    assigned_name: string;
    assigned_user_id?: string;
    is_guest?: boolean;
    approval_required?: boolean;
    category_code?: string;
  },
  actor?: AuditActor,
): Promise<PersistedMoaDuty> {
  const rlsUserId = isUuid(actor?.by) ? actor!.by : input.assigned_user_id;
  return runWithRls(executor, rlsUserId, async (exec) => {
    const ctx = await resolveDefaultDutyContext(
      exec,
      input.ledger_id,
      input.is_guest ? undefined : input.assigned_user_id,
    );
    const audit = buildCreateAudit(actor ?? { by: ctx.userId });
    const isGuest = Boolean(input.is_guest);
    const approvalPolicy = input.approval_required ? 'PEER_1_APPROVAL' : 'AUTO';

    const res = await exec.query<DutyDbRow>(
    `INSERT INTO public.moa_duties (
       ledger_id, category_code, duty_title, approval_policy_code,
       current_user_id, current_guest_id, current_assignee_name,
       progress_status_code, evaluation_status_code,
       created_sys, created_by, updated_sys, updated_by
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'ASSIGNED', 'UNVERIFIED', $8, $9, $10, $11)
     RETURNING duty_id::text, ledger_id::text, category_code, duty_title,
               approval_policy_code, completed_count,
               current_user_id::text, current_guest_id, current_assignee_name,
               progress_status_code, evaluation_status_code, cycle_config_json,
               created_at, version`,
    [
      ctx.ledgerId,
      input.category_code?.trim() || 'HOUSEWORK',
      input.duty_title.trim(),
      approvalPolicy,
      isGuest ? null : ctx.userId,
      isGuest ? `guest-${Date.now()}` : null,
      input.assigned_name.trim(),
      audit.created_sys,
      audit.created_by,
      audit.updated_sys,
      audit.updated_by,
    ],
  );
  return mapDutyRow(res.rows[0]);
  });
}

/**
 * @concurrency PESSIMISTIC_FOR_UPDATE (parent: moa_duties)
 * 당번 수행 증빙을 제출하고, 자동승인 정책이면 즉시 완료 처리 및 moa_duty_logs를 기록합니다.
 */
export async function submitDutyProof(
  pool: Pool,
  dutyId: string,
  input: { proof_image_url?: string; memo?: string },
  actor?: AuditActor,
  userId?: string,
): Promise<PersistedMoaDuty | null> {
  if (!isUuid(dutyId)) {
    return null;
  }
  const rlsUserId = userId ?? actor?.by;
  if (!isUuid(rlsUserId)) {
    throw new UnauthorizedError('당번 증빙 제출을 위해 유효한 인증 사용자 ID(UUID)가 필요합니다.');
  }

  return withTransaction(pool, async (client) => {
    const locked = await lockForUpdate<DutyDbRow>(
      client,
      'public.moa_duties',
      'duty_id',
      dutyId,
      'duty_id::text, ledger_id::text, category_code, duty_title, approval_policy_code, completed_count, current_user_id::text, current_guest_id, current_assignee_name, progress_status_code, evaluation_status_code, cycle_config_json, created_at, version',
    );
    if (!locked) {
      return null;
    }
    if (locked.progress_status_code === 'COMPLETED') {
      throw new DomainConflictError(
        'DUTY_ALREADY_COMPLETED',
        '이미 완료 처리된 당번 과업입니다.',
      );
    }

    const nowIso = new Date().toISOString();
    const proofUrl =
      input.proof_image_url?.trim() ||
      'https://images.unsplash.com/photo-1584820927498-cfe5211fd8bf?w=600&auto=format&fit=crop&q=60';
    const isAutoApprove = locked.approval_policy_code === 'AUTO';
    const nextProgress = isAutoApprove ? 'COMPLETED' : 'ENDED';
    const nextEval = isAutoApprove ? 'AUTO_APPROVED' : 'UNVERIFIED';
    const nextCompletedCount = isAutoApprove
      ? Number(locked.completed_count ?? 0) + 1
      : Number(locked.completed_count ?? 0);

    const nextConfig = {
      ...(locked.cycle_config_json || {}),
      proof_image_url: proofUrl,
      submitted_at: nowIso,
      ...(isAutoApprove ? { approved_at: nowIso } : {}),
    };

    const audit = buildUpdateAudit(actor);
    const createAudit = buildCreateAudit(actor);

    await client.query(
      `INSERT INTO public.moa_duty_logs (
         duty_id, executed_user_id, executed_by_name, memo_text,
         submitted_at, evaluation_status_code, approvals_count, approvals_required_count,
         created_sys, created_by, updated_sys, updated_by
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        dutyId,
        locked.current_user_id,
        locked.current_assignee_name,
        input.memo ?? null,
        nowIso,
        nextEval,
        isAutoApprove ? 1 : 0,
        isAutoApprove ? 1 : 1,
        createAudit.created_sys,
        createAudit.created_by,
        createAudit.updated_sys,
        createAudit.updated_by,
      ],
    );

    const updated = await client.query<DutyDbRow>(
      `UPDATE public.moa_duties
          SET progress_status_code = $1,
              evaluation_status_code = $2,
              completed_count = $3,
              cycle_config_json = $4::jsonb,
              updated_sys = $5,
              updated_by = $6,
              version = version + 1
        WHERE duty_id = $7 AND deleted_yn = FALSE
      RETURNING duty_id::text, ledger_id::text, category_code, duty_title,
                approval_policy_code, completed_count,
                current_user_id::text, current_guest_id, current_assignee_name,
                progress_status_code, evaluation_status_code, cycle_config_json,
                created_at, version`,
      [
        nextProgress,
        nextEval,
        nextCompletedCount,
        JSON.stringify(nextConfig),
        audit.updated_sys,
        audit.updated_by,
        dutyId,
      ],
    );

    return mapDutyRow(updated.rows[0]);
  }, rlsUserId.trim());
}

/**
 * @concurrency PESSIMISTIC_FOR_UPDATE (parent: moa_duties)
 * 제출된 당번 증빙을 수동 승인(ENDED -> COMPLETED)합니다.
 */
export async function approveDuty(
  pool: Pool,
  dutyId: string,
  approverUserId?: string,
  actor?: AuditActor,
): Promise<PersistedMoaDuty | null> {
  if (!isUuid(dutyId)) {
    return null;
  }
  const rlsUserId = approverUserId ?? actor?.by;
  if (!isUuid(rlsUserId)) {
    throw new UnauthorizedError('당번 승인을 위해 유효한 인증 사용자 ID(UUID)가 필요합니다.');
  }

  return withTransaction(pool, async (client) => {
    const locked = await lockForUpdate<DutyDbRow>(
      client,
      'public.moa_duties',
      'duty_id',
      dutyId,
      'duty_id::text, ledger_id::text, category_code, duty_title, approval_policy_code, completed_count, current_user_id::text, current_guest_id, current_assignee_name, progress_status_code, evaluation_status_code, cycle_config_json, created_at, version',
    );
    if (!locked) {
      return null;
    }
    if (locked.progress_status_code === 'COMPLETED') {
      throw new DomainConflictError(
        'DUTY_ALREADY_APPROVED',
        '이미 승인 완료된 당번 과업입니다.',
      );
    }

    const resolvedApprover = isUuid(approverUserId) ? approverUserId.trim() : undefined;

    const nowIso = new Date().toISOString();
    const nextConfig = {
      ...(locked.cycle_config_json || {}),
      approved_at: nowIso,
      approved_by: resolvedApprover ?? 'SYSTEM',
    };
    const audit = buildUpdateAudit(actor ?? { by: resolvedApprover ?? 'SYSTEM' });

    const updated = await client.query<DutyDbRow>(
      `UPDATE public.moa_duties
          SET progress_status_code = 'COMPLETED',
              evaluation_status_code = 'MANUAL_CONFIRMED',
              completed_count = completed_count + 1,
              cycle_config_json = $1::jsonb,
              updated_sys = $2,
              updated_by = $3,
              version = version + 1
        WHERE duty_id = $4 AND deleted_yn = FALSE
      RETURNING duty_id::text, ledger_id::text, category_code, duty_title,
                approval_policy_code, completed_count,
                current_user_id::text, current_guest_id, current_assignee_name,
                progress_status_code, evaluation_status_code, cycle_config_json,
                created_at, version`,
      [JSON.stringify(nextConfig), audit.updated_sys, audit.updated_by, dutyId],
    );

    return mapDutyRow(updated.rows[0]);
  }, rlsUserId.trim());
}
