import type { Pool } from 'pg';
import type {
  PaymentMethodType,
  VehicleLog,
  VehicleLogMeta,
  VehicleLogType,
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

export interface PersistedVehicle {
  vehicle_id: string;
  owner_user_id: string;
  nickname: string;
  plate_no_masked: string;
  manufacturer?: string;
  model_name: string;
  model_year?: number;
  fuel_type: string;
  current_odometer_km: number;
  is_primary: boolean;
  created_at: string;
}

interface VehicleDbRow {
  vehicle_id: string;
  owner_user_id: string;
  nickname_name: string;
  plate_no_masked: string;
  manufacturer_name: string | null;
  model_name: string;
  model_year_count: number | null;
  fuel_type_code: string;
  current_odometer_km_count: number;
  primary_yn: boolean;
  created_at: Date | string;
}

interface VehicleLogDbRow {
  vehicle_log_id: string;
  vehicle_id: string;
  owner_user_id: string;
  log_type_code: string;
  occurred_at: Date | string;
  odometer_km_count: number | null;
  txn_amount: string | number;
  payment_method_code: string;
  vendor_name: string | null;
  summary_title: string;
  detail_memo_text: string | null;
  meta_json: VehicleLogMeta | null;
  linked_expense_id: string | null;
  sync_to_day_yn: boolean;
  linked_day_schedule_id: string | null;
  duplicate_suspected_yn: boolean;
  linked_primary_log_id: string | null;
  created_at: Date | string;
}

function toIsoString(val: Date | string): string {
  return val instanceof Date ? val.toISOString() : String(val);
}

/**
 * 차량 번호판 뒷자리 마스킹 (PII 보호)
 */
export function maskPlateNo(plateNo: string): string {
  const trimmed = plateNo.trim();
  if (trimmed.length <= 4) {
    return '****';
  }
  return `${trimmed.slice(0, trimmed.length - 4)}****`;
}

function mapVehicleRow(row: VehicleDbRow): PersistedVehicle {
  return {
    vehicle_id: row.vehicle_id,
    owner_user_id: row.owner_user_id,
    nickname: row.nickname_name,
    plate_no_masked: row.plate_no_masked,
    manufacturer: row.manufacturer_name ?? undefined,
    model_name: row.model_name,
    model_year: row.model_year_count ?? undefined,
    fuel_type: row.fuel_type_code,
    current_odometer_km: Number(row.current_odometer_km_count ?? 0),
    is_primary: Boolean(row.primary_yn),
    created_at: toIsoString(row.created_at),
  };
}

function mapVehicleLogRow(row: VehicleLogDbRow): VehicleLog {
  const occurred = toIsoString(row.occurred_at);
  return {
    log_id: row.vehicle_log_id,
    vehicle_id: row.vehicle_id,
    user_id: row.owner_user_id,
    log_type: row.log_type_code as VehicleLogType,
    occurred_at: occurred.slice(0, 10),
    odometer_km: row.odometer_km_count ?? undefined,
    amount: Number(row.txn_amount),
    payment_method: row.payment_method_code as PaymentMethodType,
    vendor_name: row.vendor_name ?? '',
    summary: row.summary_title,
    detail_memo: row.detail_memo_text ?? undefined,
    meta: row.meta_json ?? {},
    linked_expense_id: row.linked_expense_id ?? undefined,
    sync_to_day: Boolean(row.sync_to_day_yn),
    linked_day_schedule_id: row.linked_day_schedule_id ?? undefined,
    is_duplicate_suspected: Boolean(row.duplicate_suspected_yn),
    linked_primary_source_id: row.linked_primary_log_id ?? undefined,
    created_at: toIsoString(row.created_at),
  };
}

/**
 * @concurrency IDEMPOTENT_APPEND (read-only)
 * 차량 운행·정비·주유 통합 이력을 조회합니다.
 */
export async function listVehicleLogs(
  executor: QueryExecutor,
  options?: { userId?: string; vehicleId?: string },
): Promise<VehicleLog[]> {
  const params: unknown[] = [];
  const clauses: string[] = ['deleted_yn = FALSE'];

  if (isUuid(options?.userId)) {
    params.push(options!.userId!.trim());
    clauses.push(`owner_user_id = $${params.length}::uuid`);
  }
  if (isUuid(options?.vehicleId)) {
    params.push(options!.vehicleId!.trim());
    clauses.push(`vehicle_id = $${params.length}::uuid`);
  }

  const res = await runWithRls(executor, options?.userId, (exec) =>
    exec.query<VehicleLogDbRow>(
      `SELECT vehicle_log_id::text, vehicle_id::text, owner_user_id::text,
              log_type_code, occurred_at, odometer_km_count, txn_amount,
              payment_method_code, vendor_name, summary_title, detail_memo_text,
              meta_json, linked_expense_id::text, sync_to_day_yn,
              linked_day_schedule_id::text, duplicate_suspected_yn,
              linked_primary_log_id::text, created_at
       FROM public.vehicle_logs
       WHERE ${clauses.join(' AND ')}
       ORDER BY occurred_at DESC, created_at DESC`,
      params,
    ),
  );

  return res.rows.map(mapVehicleLogRow);
}

/**
 * @concurrency IDEMPOTENT_APPEND
 * 사용자 차량을 등록합니다. 번호판은 마스킹하여 반환합니다.
 */
export async function createVehicle(
  pool: Pool,
  input: {
    userId?: string;
    nickname: string;
    plate_no: string;
    manufacturer?: string;
    model_name: string;
    model_year?: number;
    fuel_type?: string;
    current_odometer_km?: number;
    is_primary?: boolean;
  },
  actor?: AuditActor,
): Promise<PersistedVehicle> {
  const rlsUserId = input.userId ?? actor?.by;
  if (!isUuid(rlsUserId)) {
    throw new UnauthorizedError('차량 등록을 위해 유효한 인증 사용자 ID(UUID)가 필요합니다.');
  }
  return withTransaction(pool, async (client) => {
    await setRlsUserContext(client, rlsUserId.trim());
    const ctx = await resolveUserAndGroupLedger(client, {
      userId: rlsUserId.trim(),
      actor,
    });
    const audit = buildCreateAudit(actor ?? { by: ctx.userId });
    const masked = maskPlateNo(input.plate_no);

    const res = await client.query<VehicleDbRow>(
      `INSERT INTO public.vehicles (
         owner_user_id, shared_ledger_id, nickname_name,
         plate_no_enc, plate_no_masked, manufacturer_name, model_name,
         model_year_count, fuel_type_code, current_odometer_km_count, primary_yn,
         created_sys, created_by, updated_sys, updated_by
       ) VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
       RETURNING vehicle_id::text, owner_user_id::text, nickname_name,
                 plate_no_masked, manufacturer_name, model_name,
                 model_year_count, fuel_type_code, current_odometer_km_count,
                 primary_yn, created_at`,
      [
        ctx.userId,
        ctx.ledgerId,
        input.nickname,
        masked,
        masked,
        input.manufacturer ?? null,
        input.model_name,
        input.model_year ?? null,
        input.fuel_type ?? 'GASOLINE',
        Number(input.current_odometer_km ?? 0),
        Boolean(input.is_primary ?? true),
        audit.created_sys,
        audit.created_by,
        audit.updated_sys,
        audit.updated_by,
      ],
    );
    return mapVehicleRow(res.rows[0]);
  });
}

/**
 * @concurrency PESSIMISTIC_FOR_UPDATE
 * 차량 이력을 등록하고, 멱등키 중복 방지 및 누적 주행거리를 원자적으로 갱신합니다.
 */
export async function createVehicleLog(
  pool: Pool,
  input: {
    vehicle_id?: string;
    userId?: string;
    log_type: VehicleLogType;
    occurred_at?: string;
    odometer_km?: number;
    amount: number;
    payment_method?: PaymentMethodType;
    vendor_name?: string;
    summary: string;
    detail_memo?: string;
    meta?: VehicleLogMeta;
    idempotency_hash?: string;
  },
  actor?: AuditActor,
): Promise<{ log: VehicleLog; deduplicated: boolean }> {
  const rlsUserId = input.userId ?? actor?.by;
  if (!isUuid(rlsUserId)) {
    throw new UnauthorizedError('차량 이력 등록을 위해 유효한 인증 사용자 ID(UUID)가 필요합니다.');
  }
  return withTransaction(pool, async (client) => {
    await setRlsUserContext(client, rlsUserId.trim());
    const ctx = await resolveUserAndGroupLedger(client, {
      userId: rlsUserId.trim(),
      actor,
    });

    if (input.idempotency_hash) {
      const existing = await client.query<VehicleLogDbRow>(
        `SELECT vehicle_log_id::text, vehicle_id::text, owner_user_id::text,
                log_type_code, occurred_at, odometer_km_count, txn_amount,
                payment_method_code, vendor_name, summary_title, detail_memo_text,
                meta_json, linked_expense_id::text, sync_to_day_yn,
                linked_day_schedule_id::text, duplicate_suspected_yn,
                linked_primary_log_id::text, created_at
         FROM public.vehicle_logs
         WHERE idempotency_hash = $1
           AND deleted_yn = FALSE
         LIMIT 1`,
        [input.idempotency_hash],
      );
      if (existing.rows[0]) {
        return { log: mapVehicleLogRow(existing.rows[0]), deduplicated: true };
      }
    }

    let targetVehicleId = isUuid(input.vehicle_id)
      ? input.vehicle_id!.trim()
      : undefined;

    if (!targetVehicleId) {
      const ownVehicle = await client.query<{ vehicle_id: string }>(
        `SELECT vehicle_id::text
         FROM public.vehicles
         WHERE owner_user_id = $1::uuid
           AND deleted_yn = FALSE
         ORDER BY primary_yn DESC, created_at ASC
         LIMIT 1`,
        [ctx.userId],
      );
      targetVehicleId = ownVehicle.rows[0]?.vehicle_id;
    }

    const createAudit = buildCreateAudit(actor ?? { by: ctx.userId });
    if (!targetVehicleId) {
      const insertedVehicle = await client.query<{ vehicle_id: string }>(
        `INSERT INTO public.vehicles (
           owner_user_id, shared_ledger_id, nickname_name,
           plate_no_enc, plate_no_masked, model_name, primary_yn,
           created_sys, created_by, updated_sys, updated_by
         ) VALUES ($1::uuid, $2::uuid, '내 차량', '00가****', '00가****', '기본 차량', TRUE, $3, $4, $5, $6)
         RETURNING vehicle_id::text`,
        [
          ctx.userId,
          ctx.ledgerId,
          createAudit.created_sys,
          createAudit.created_by,
          createAudit.updated_sys,
          createAudit.updated_by,
        ],
      );
      targetVehicleId = insertedVehicle.rows[0].vehicle_id;
    }

    const lockedVehicle = await lockForUpdate(
      client,
      'public.vehicles',
      'vehicle_id',
      targetVehicleId,
      'vehicle_id::text, current_odometer_km_count',
    );

    const logRes = await client.query<VehicleLogDbRow>(
      `INSERT INTO public.vehicle_logs (
         vehicle_id, owner_user_id, log_type_code, occurred_at,
         odometer_km_count, txn_amount, payment_method_code,
         vendor_name, summary_title, detail_memo_text, meta_json, idempotency_hash,
         created_sys, created_by, updated_sys, updated_by
       ) VALUES ($1::uuid, $2::uuid, $3, $4::timestamptz, $5, $6, $7, $8, $9, $10, $11::jsonb, $12, $13, $14, $15, $16)
       RETURNING vehicle_log_id::text, vehicle_id::text, owner_user_id::text,
                 log_type_code, occurred_at, odometer_km_count, txn_amount,
                 payment_method_code, vendor_name, summary_title, detail_memo_text,
                 meta_json, linked_expense_id::text, sync_to_day_yn,
                 linked_day_schedule_id::text, duplicate_suspected_yn,
                 linked_primary_log_id::text, created_at`,
      [
        targetVehicleId,
        ctx.userId,
        input.log_type,
        input.occurred_at ?? new Date().toISOString(),
        input.odometer_km ?? null,
        Number(input.amount),
        input.payment_method ?? 'CREDIT_CARD',
        input.vendor_name ?? null,
        input.summary,
        input.detail_memo ?? null,
        JSON.stringify(input.meta ?? {}),
        input.idempotency_hash ?? null,
        createAudit.created_sys,
        createAudit.created_by,
        createAudit.updated_sys,
        createAudit.updated_by,
      ],
    );

    const currentKm = Number(lockedVehicle?.current_odometer_km_count ?? 0);
    if (
      typeof input.odometer_km === 'number' &&
      Number.isFinite(input.odometer_km) &&
      input.odometer_km > currentKm
    ) {
      const updateAudit = buildUpdateAudit(actor ?? { by: ctx.userId });
      await client.query(
        `UPDATE public.vehicles
         SET current_odometer_km_count = $1,
             updated_sys = $2,
             updated_at = CURRENT_TIMESTAMP,
             updated_by = $3,
             version = version + 1
         WHERE vehicle_id = $4::uuid
           AND deleted_yn = FALSE`,
        [
          Math.round(input.odometer_km),
          updateAudit.updated_sys,
          updateAudit.updated_by,
          targetVehicleId,
        ],
      );
    }

    return {
      log: mapVehicleLogRow(logRes.rows[0]),
      deduplicated: false,
    };
  });
}
