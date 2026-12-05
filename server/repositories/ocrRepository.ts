import type { Pool } from 'pg';
import type {
  OcrEngineType,
  OcrResult,
  OCRTask,
  OcrTaskStatus,
} from '../../src/contracts/index';
import {
  buildCreateAudit,
  buildUpdateAudit,
  isUuid,
  lockForUpdate,
  withTransaction,
  type AuditActor,
  type QueryExecutor,
} from '../db/repository';
import { resolveUserAndGroupLedger } from './contextResolver';

interface OcrTaskJoinedRow {
  task_id: string;
  owner_user_id: string;
  source_image_hash: string;
  engine_type_code: string;
  status_code: string;
  retry_count: number;
  created_at: Date | string;
  updated_at: Date | string;
  user_mapped_json: Record<string, unknown> | null;
}

export interface CreateOcrTaskResult {
  task: OCRTask;
  deduplicated: boolean;
}

function toIsoString(val: Date | string): string {
  return val instanceof Date ? val.toISOString() : String(val);
}

function mapOcrTaskRow(row: OcrTaskJoinedRow): OCRTask {
  const mapped = row.user_mapped_json;
  const ocrResult =
    mapped && typeof mapped === 'object' && 'merchant_name' in mapped
      ? (mapped as unknown as OcrResult)
      : undefined;

  return {
    task_id: row.task_id,
    user_id: row.owner_user_id,
    image_hash: row.source_image_hash,
    status: row.status_code as OcrTaskStatus,
    ocr_result: ocrResult,
    retry_count: Number(row.retry_count ?? 0),
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
}

const SELECT_OCR_TASK_BASE = `
  SELECT t.task_id::text,
         t.owner_user_id::text,
         t.source_image_hash,
         t.engine_type_code,
         t.status_code,
         t.retry_count,
         t.created_at,
         t.updated_at,
         r.user_mapped_json
  FROM public.ocr_tasks t
  LEFT JOIN public.ocr_extraction_results r
    ON r.task_id = t.task_id
   AND r.deleted_yn = FALSE
`;

/**
 * @concurrency IDEMPOTENT_APPEND (read-only)
 * 이미지 SHA-256 해시로 기존 OCR 작업을 조회합니다.
 */
export async function findOcrTaskByImageHash(
  executor: QueryExecutor,
  imageHash: string,
): Promise<OCRTask | null> {
  const res = await executor.query<OcrTaskJoinedRow>(
    `${SELECT_OCR_TASK_BASE}
     WHERE t.source_image_hash = $1
       AND t.deleted_yn = FALSE
     ORDER BY t.created_at DESC
     LIMIT 1`,
    [imageHash],
  );
  return res.rows[0] ? mapOcrTaskRow(res.rows[0]) : null;
}

/**
 * @concurrency IDEMPOTENT_APPEND (read-only)
 * task_id(UUID)로 OCR 작업 및 추출 결과를 조회합니다.
 */
export async function getOcrTaskById(
  executor: QueryExecutor,
  taskId: string,
): Promise<OCRTask | null> {
  if (!isUuid(taskId)) {
    return null;
  }
  const res = await executor.query<OcrTaskJoinedRow>(
    `${SELECT_OCR_TASK_BASE}
     WHERE t.task_id = $1::uuid
       AND t.deleted_yn = FALSE
     LIMIT 1`,
    [taskId.trim()],
  );
  return res.rows[0] ? mapOcrTaskRow(res.rows[0]) : null;
}

/**
 * @concurrency IDEMPOTENT_APPEND
 * 동일 이미지 해시가 있으면 기존 OCR 작업을 반환하고, 없으면 PROCESSING 상태로 신규 등록합니다.
 */
export async function createOrGetOcrTask(
  pool: Pool,
  input: {
    imageHash: string;
    engineType: OcrEngineType;
    targetDomain?: string;
    userId?: string;
  },
  actor?: AuditActor,
): Promise<CreateOcrTaskResult> {
  return withTransaction(pool, async (client) => {
    const existing = await findOcrTaskByImageHash(client, input.imageHash);
    if (existing) {
      return { task: existing, deduplicated: true };
    }

    const ctx = await resolveUserAndGroupLedger(client, {
      userId: input.userId,
      actor,
    });
    const audit = buildCreateAudit(actor ?? { by: ctx.userId });

    const inserted = await client.query<OcrTaskJoinedRow>(
      `INSERT INTO public.ocr_tasks (
         owner_user_id, source_image_hash, target_domain_code,
         engine_type_code, status_code,
         created_sys, created_by, updated_sys, updated_by
       ) VALUES ($1, $2, $3, $4, 'PROCESSING', $5, $6, $7, $8)
       RETURNING task_id::text, owner_user_id::text, source_image_hash,
                 engine_type_code, status_code, retry_count,
                 created_at, updated_at, NULL::jsonb AS user_mapped_json`,
      [
        ctx.userId,
        input.imageHash,
        input.targetDomain ?? 'LEDGER',
        input.engineType,
        audit.created_sys,
        audit.created_by,
        audit.updated_sys,
        audit.updated_by,
      ],
    );

    return {
      task: mapOcrTaskRow(inserted.rows[0]),
      deduplicated: false,
    };
  });
}

/**
 * @concurrency PESSIMISTIC_FOR_UPDATE
 * OCR 작업 행을 잠그고 COMPLETED 상태 및 추출 결과를 단일 트랜잭션으로 저장합니다.
 */
export async function completeOcrTask(
  pool: Pool,
  input: {
    taskId: string;
    result: OcrResult;
    processingMs?: number;
  },
  actor?: AuditActor,
): Promise<OCRTask | null> {
  if (!isUuid(input.taskId)) {
    return null;
  }

  return withTransaction(pool, async (client) => {
    const locked = await lockForUpdate(
      client,
      'public.ocr_tasks',
      'task_id',
      input.taskId,
      'task_id::text, owner_user_id::text, status_code',
    );
    if (!locked) {
      return null;
    }

    const ownerUserId = String(locked.owner_user_id);
    const updateAudit = buildUpdateAudit(actor ?? { by: ownerUserId });
    const createAudit = buildCreateAudit(actor ?? { by: ownerUserId });

    const updatedTask = await client.query<OcrTaskJoinedRow>(
      `UPDATE public.ocr_tasks
       SET status_code = 'COMPLETED',
           processing_ms_count = $1,
           updated_sys = $2,
           updated_at = CURRENT_TIMESTAMP,
           updated_by = $3,
           version = version + 1
       WHERE task_id = $4::uuid
         AND deleted_yn = FALSE
       RETURNING task_id::text, owner_user_id::text, source_image_hash,
                 engine_type_code, status_code, retry_count,
                 created_at, updated_at, NULL::jsonb AS user_mapped_json`,
      [
        input.processingMs ?? 600,
        updateAudit.updated_sys,
        updateAudit.updated_by,
        input.taskId,
      ],
    );

    if (!updatedTask.rows[0]) {
      return null;
    }

    await client.query(
      `INSERT INTO public.ocr_extraction_results (
         task_id, owner_user_id, user_mapped_json, review_state_json,
         created_sys, created_by, updated_sys, updated_by
       ) VALUES ($1::uuid, $2::uuid, $3::jsonb, $4::jsonb, $5, $6, $7, $8)`,
      [
        input.taskId,
        ownerUserId,
        JSON.stringify(input.result),
        JSON.stringify({
          is_validated: input.result.is_validated,
          flagged_fields: input.result.flagged_fields,
        }),
        createAudit.created_sys,
        createAudit.created_by,
        createAudit.updated_sys,
        createAudit.updated_by,
      ],
    );

    return {
      ...mapOcrTaskRow(updatedTask.rows[0]),
      ocr_result: input.result,
    };
  });
}

/**
 * @concurrency PESSIMISTIC_FOR_UPDATE
 * 비동기 OCR 처리 실패 시 FAILED 상태와 오류 메시지를 기록합니다.
 */
export async function failOcrTask(
  pool: Pool,
  taskId: string,
  errorMessage: string,
  actor?: AuditActor,
): Promise<void> {
  if (!isUuid(taskId)) {
    return;
  }
  await withTransaction(pool, async (client) => {
    const locked = await lockForUpdate(
      client,
      'public.ocr_tasks',
      'task_id',
      taskId,
      'task_id::text, owner_user_id::text',
    );
    if (!locked) {
      return;
    }
    const audit = buildUpdateAudit(actor ?? { by: String(locked.owner_user_id) });
    await client.query(
      `UPDATE public.ocr_tasks
       SET status_code = 'FAILED',
           error_message_text = $1,
           retry_count = retry_count + 1,
           updated_sys = $2,
           updated_at = CURRENT_TIMESTAMP,
           updated_by = $3,
           version = version + 1
       WHERE task_id = $4::uuid
         AND deleted_yn = FALSE`,
      [errorMessage, audit.updated_sys, audit.updated_by, taskId],
    );
  });
}
