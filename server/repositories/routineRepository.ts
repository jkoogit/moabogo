import type { Pool } from 'pg';
import type {
  BaseRoutineItem,
  RoutineCategory,
} from '../../src/contracts/index';
import {
  buildCreateAudit,
  buildUpdateAudit,
  isUuid,
  lockForUpdate,
  runWithRls,
  setRlsUserContext,
  UnauthorizedError,
  withTransaction,
  type AuditActor,
  type QueryExecutor,
} from '../db/repository';
import { resolveUserAndGroupLedger } from './contextResolver';

interface RoutineDbRow {
  routine_id: string;
  owner_user_id: string;
  category_code: string;
  routine_title: string;
  subtitle_text: string | null;
  cycle_type_code: string;
  streak_days_count: number;
  active_yn: boolean;
  updated_at: Date | string;
}

interface RoutineLogDbRow {
  routine_log_id: string;
  routine_id: string;
  owner_user_id: string;
  log_date: Date | string;
  slot_label_code: string | null;
  status_code: string;
  executed_at: Date | string;
}

export interface PersistedRoutine extends BaseRoutineItem {
  owner_user_id: string;
  cycle_type: string;
}

export interface PersistedRoutineLog {
  routine_log_id: string;
  routine_id: string;
  owner_user_id: string;
  log_date: string;
  slot_label?: string;
  status: string;
  executed_at: string;
}

function toIsoString(val: Date | string): string {
  return val instanceof Date ? val.toISOString() : String(val);
}

function mapRoutineRow(row: RoutineDbRow): PersistedRoutine {
  return {
    id: row.routine_id,
    owner_user_id: row.owner_user_id,
    category: row.category_code as RoutineCategory,
    title: row.routine_title,
    subtitle: row.subtitle_text ?? '',
    cycle_type: row.cycle_type_code,
    isActive: Boolean(row.active_yn),
    streakDays: Number(row.streak_days_count ?? 0),
    updatedAt: toIsoString(row.updated_at),
  };
}

function mapRoutineLogRow(row: RoutineLogDbRow): PersistedRoutineLog {
  const dateStr =
    row.log_date instanceof Date
      ? row.log_date.toISOString().slice(0, 10)
      : String(row.log_date).slice(0, 10);
  return {
    routine_log_id: row.routine_log_id,
    routine_id: row.routine_id,
    owner_user_id: row.owner_user_id,
    log_date: dateStr,
    slot_label: row.slot_label_code ?? undefined,
    status: row.status_code,
    executed_at: toIsoString(row.executed_at),
  };
}

/**
 * @concurrency IDEMPOTENT_APPEND (read-only)
 * 모아루틴 목록을 조회합니다.
 */
export async function listRoutines(
  executor: QueryExecutor,
  ownerUserId?: string,
): Promise<PersistedRoutine[]> {
  const params: unknown[] = [];
  let ownerClause = '';
  if (isUuid(ownerUserId)) {
    params.push(ownerUserId.trim());
    ownerClause = 'AND owner_user_id = $1::uuid';
  }

  const res = await runWithRls(executor, ownerUserId, (exec) =>
    exec.query<RoutineDbRow>(
      `SELECT routine_id::text, owner_user_id::text, category_code,
              routine_title, subtitle_text, cycle_type_code,
              streak_days_count, active_yn, updated_at
       FROM public.routines
       WHERE deleted_yn = FALSE
         ${ownerClause}
       ORDER BY created_at DESC`,
      params,
    ),
  );

  return res.rows.map(mapRoutineRow);
}

/**
 * @concurrency IDEMPOTENT_APPEND
 * 모아루틴을 신규 등록합니다.
 */
export async function createRoutine(
  pool: Pool,
  input: {
    userId?: string;
    category: RoutineCategory;
    title: string;
    subtitle?: string;
    cycle_type?: string;
    cycle_config?: Record<string, unknown>;
    plugin_meta?: Record<string, unknown>;
  },
  actor?: AuditActor,
): Promise<PersistedRoutine> {
  const rlsUserId = input.userId ?? actor?.by;
  if (!isUuid(rlsUserId)) {
    throw new UnauthorizedError('루틴 생성을 위해 유효한 인증 사용자 ID(UUID)가 필요합니다.');
  }
  return withTransaction(pool, async (client) => {
    await setRlsUserContext(client, rlsUserId.trim());
    const ctx = await resolveUserAndGroupLedger(client, {
      userId: rlsUserId.trim(),
      actor,
    });
    const audit = buildCreateAudit(actor ?? { by: ctx.userId });

    const res = await client.query<RoutineDbRow>(
      `INSERT INTO public.routines (
         owner_user_id, category_code, routine_title, subtitle_text,
         cycle_type_code, cycle_config_json, plugin_meta_json,
         created_sys, created_by, updated_sys, updated_by
       ) VALUES ($1::uuid, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9, $10, $11)
       RETURNING routine_id::text, owner_user_id::text, category_code,
                 routine_title, subtitle_text, cycle_type_code,
                 streak_days_count, active_yn, updated_at`,
      [
        ctx.userId,
        input.category,
        input.title,
        input.subtitle ?? '',
        input.cycle_type ?? 'DAILY_MULTIPLE',
        JSON.stringify(input.cycle_config ?? {}),
        JSON.stringify(input.plugin_meta ?? {}),
        audit.created_sys,
        audit.created_by,
        audit.updated_sys,
        audit.updated_by,
      ],
    );

    return mapRoutineRow(res.rows[0]);
  });
}

/**
 * @concurrency PESSIMISTIC_FOR_UPDATE
 * 루틴 행을 잠근 뒤 멱등키 중복 여부를 확인하고 실천 로그 기록 및 연속 일수를 갱신합니다.
 */
export async function logRoutineExecution(
  pool: Pool,
  input: {
    routineId: string;
    userId?: string;
    log_date?: string;
    slot_label?: string;
    status?: string;
    idempotency_hash?: string;
    payload?: Record<string, unknown>;
  },
  actor?: AuditActor,
): Promise<{ log: PersistedRoutineLog; deduplicated: boolean } | null> {
  if (!isUuid(input.routineId)) {
    return null;
  }
  const rlsUserId = input.userId ?? actor?.by;
  if (!isUuid(rlsUserId)) {
    throw new UnauthorizedError('루틴 실천 기록을 위해 유효한 인증 사용자 ID(UUID)가 필요합니다.');
  }

  return withTransaction(pool, async (client) => {
    await setRlsUserContext(client, rlsUserId.trim());
    const locked = await lockForUpdate(
      client,
      'public.routines',
      'routine_id',
      input.routineId,
      'routine_id::text, owner_user_id::text, streak_days_count',
    );
    if (!locked) {
      return null;
    }

    if (input.idempotency_hash) {
      const existing = await client.query<RoutineLogDbRow>(
        `SELECT routine_log_id::text, routine_id::text, owner_user_id::text,
                log_date, slot_label_code, status_code, executed_at
         FROM public.routine_logs
         WHERE idempotency_hash = $1
           AND deleted_yn = FALSE
         LIMIT 1`,
        [input.idempotency_hash],
      );
      if (existing.rows[0]) {
        return {
          log: mapRoutineLogRow(existing.rows[0]),
          deduplicated: true,
        };
      }
    }

    const ownerUserId = String(locked.owner_user_id);
    const createAudit = buildCreateAudit(actor ?? { by: ownerUserId });
    const updateAudit = buildUpdateAudit(actor ?? { by: ownerUserId });
    const logDate = input.log_date ?? new Date().toISOString().slice(0, 10);

    const inserted = await client.query<RoutineLogDbRow>(
      `INSERT INTO public.routine_logs (
         routine_id, owner_user_id, log_date, slot_label_code,
         status_code, log_payload_json, idempotency_hash,
         created_sys, created_by, updated_sys, updated_by
       ) VALUES ($1::uuid, $2::uuid, $3::date, $4, $5, $6::jsonb, $7, $8, $9, $10, $11)
       RETURNING routine_log_id::text, routine_id::text, owner_user_id::text,
                 log_date, slot_label_code, status_code, executed_at`,
      [
        input.routineId,
        isUuid(input.userId) ? input.userId!.trim() : ownerUserId,
        logDate,
        input.slot_label ?? null,
        input.status ?? 'COMPLETED',
        JSON.stringify(input.payload ?? {}),
        input.idempotency_hash ?? null,
        createAudit.created_sys,
        createAudit.created_by,
        createAudit.updated_sys,
        createAudit.updated_by,
      ],
    );

    await client.query(
      `UPDATE public.routines
       SET streak_days_count = streak_days_count + 1,
           updated_sys = $1,
           updated_at = CURRENT_TIMESTAMP,
           updated_by = $2,
           version = version + 1
       WHERE routine_id = $3::uuid
         AND deleted_yn = FALSE`,
      [updateAudit.updated_sys, updateAudit.updated_by, input.routineId],
    );

    return {
      log: mapRoutineLogRow(inserted.rows[0]),
      deduplicated: false,
    };
  }, input.userId);
}
