import type { Pool } from 'pg';
import type {
  OcrEngineType,
  OcrExtractionSourceCode,
  OcrResult,
  OcrRoiCoords,
  OcrSearchItem,
  OCRTask,
  OcrTaskStatus,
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
import {
  BATCH_TASK_PRIORITY,
  DEFAULT_CACHE_RULE_VERSION,
  extractChoseong,
  maskSensitivePii,
  normalizeSearchableText,
} from '../services/ocrHybridEngine';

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
  source_mime_type?: string | null;
  page_index?: number | null;
  page_count?: number | null;
  roi_coords_json?: OcrRoiCoords | null;
  priority_score?: number | null;
  extraction_source_code?: string | null;
  garble_score?: string | number | null;
  cache_rule_version?: string | null;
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
    source_mime_type: row.source_mime_type ?? undefined,
    page_index: row.page_index ?? null,
    page_count: row.page_count ?? null,
    roi_coords: row.roi_coords_json ?? null,
    priority_score: row.priority_score != null ? Number(row.priority_score) : undefined,
    extraction_source_code: (row.extraction_source_code as OcrExtractionSourceCode | null) ?? null,
    garble_score: row.garble_score != null ? Number(row.garble_score) : null,
    cache_rule_version: row.cache_rule_version ?? undefined,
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
         t.source_mime_type,
         t.page_index,
         t.page_count,
         t.roi_coords_json,
         t.priority_score,
         t.extraction_source_code,
         t.garble_score,
         t.cache_rule_version,
         r.user_mapped_json
  FROM public.ocr_tasks t
  LEFT JOIN public.ocr_extraction_results r
    ON r.task_id = t.task_id
   AND r.deleted_yn = FALSE
`;

/**
 * @concurrency IDEMPOTENT_APPEND (read-only)
 * 이미지 SHA-256 해시(+선택적 페이지/캐시버전)로 기존 OCR 작업을 조회합니다.
 */
export async function findOcrTaskByImageHash(
  executor: QueryExecutor,
  imageHash: string,
  pageIndex?: number | null,
  cacheRuleVersion = DEFAULT_CACHE_RULE_VERSION,
  userId?: string,
): Promise<OCRTask | null> {
  const params: unknown[] = [imageHash];
  let pageClause = '';
  if (typeof pageIndex === 'number') {
    params.push(pageIndex, cacheRuleVersion);
    pageClause = ' AND COALESCE(t.page_index, -1) = $2 AND t.cache_rule_version = $3';
  }
  const res = await runWithRls(executor, userId, (exec) =>
    exec.query<OcrTaskJoinedRow>(
      `${SELECT_OCR_TASK_BASE}
       WHERE t.source_image_hash = $1
         AND t.deleted_yn = FALSE${pageClause}
       ORDER BY t.created_at DESC
       LIMIT 1`,
      params,
    ),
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
  userId?: string,
): Promise<OCRTask | null> {
  if (!isUuid(taskId)) {
    return null;
  }
  const res = await runWithRls(executor, userId, (exec) =>
    exec.query<OcrTaskJoinedRow>(
      `${SELECT_OCR_TASK_BASE}
       WHERE t.task_id = $1::uuid
         AND t.deleted_yn = FALSE
       LIMIT 1`,
      [taskId.trim()],
    ),
  );
  return res.rows[0] ? mapOcrTaskRow(res.rows[0]) : null;
}

/**
 * @concurrency IDEMPOTENT_APPEND
 * 동일 이미지 해시(+페이지+캐시버전)가 있으면 기존 OCR 작업을 반환하고,
 * 없으면 PROCESSING 상태로 신규 등록합니다.
 */
export async function createOrGetOcrTask(
  pool: Pool,
  input: {
    imageHash: string;
    engineType: OcrEngineType;
    targetDomain?: string;
    userId?: string;
    sourceMimeType?: string;
    pageIndex?: number | null;
    pageCount?: number | null;
    roiCoords?: OcrRoiCoords | null;
    priorityScore?: number;
    extractionSourceCode?: OcrExtractionSourceCode | null;
    garbleScore?: number | null;
    cacheRuleVersion?: string;
    purgeSourceAfterOcr?: boolean;
  },
  actor?: AuditActor,
): Promise<CreateOcrTaskResult> {
  const rlsUserId = input.userId ?? actor?.by;
  if (!isUuid(rlsUserId)) {
    throw new UnauthorizedError('OCR 작업 생성을 위해 유효한 인증 사용자 ID(UUID)가 필요합니다.');
  }
  return withTransaction(pool, async (client) => {
    await setRlsUserContext(client, rlsUserId.trim());
    const cacheVersion = input.cacheRuleVersion ?? DEFAULT_CACHE_RULE_VERSION;
    // 동일 사용자·이미지 해시·페이지·캐시버전 동시 요청 시 중복 INSERT 경합 방지
    await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [
      `ocr:${rlsUserId.trim()}:${input.imageHash}:${input.pageIndex ?? 0}:${cacheVersion}`,
    ]);
    const existing = await findOcrTaskByImageHash(
      client,
      input.imageHash,
      input.pageIndex,
      cacheVersion,
      rlsUserId.trim(),
    );
    if (existing) {
      return { task: existing, deduplicated: true };
    }

    const ctx = await resolveUserAndGroupLedger(client, {
      userId: rlsUserId.trim(),
      actor,
    });
    const audit = buildCreateAudit(actor ?? { by: ctx.userId });

    const inserted = await client.query<OcrTaskJoinedRow>(
      `INSERT INTO public.ocr_tasks (
         owner_user_id, source_image_hash, target_domain_code,
         engine_type_code, status_code, purge_source_after_ocr_yn,
         source_mime_type, page_index, page_count, roi_coords_json,
         priority_score, extraction_source_code, garble_score, cache_rule_version,
         created_sys, created_by, updated_sys, updated_by
       ) VALUES (
         $1, $2, $3,
         $4, 'PROCESSING', $5,
         $6, $7, $8, $9::jsonb,
         $10, $11, $12, $13,
         $14, $15, $16, $17
       )
       RETURNING task_id::text, owner_user_id::text, source_image_hash,
                 engine_type_code, status_code, retry_count,
                 created_at, updated_at,
                 source_mime_type, page_index, page_count, roi_coords_json,
                 priority_score, extraction_source_code, garble_score, cache_rule_version,
                 NULL::jsonb AS user_mapped_json`,
      [
        ctx.userId,
        input.imageHash,
        input.targetDomain ?? 'LEDGER',
        input.engineType,
        input.purgeSourceAfterOcr ?? false,
        input.sourceMimeType ?? 'image/jpeg',
        input.pageIndex ?? null,
        input.pageCount ?? null,
        input.roiCoords ? JSON.stringify(input.roiCoords) : null,
        input.priorityScore ?? BATCH_TASK_PRIORITY,
        input.extractionSourceCode ?? null,
        input.garbleScore ?? null,
        cacheVersion,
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
 * OCR 작업 행을 잠그고 COMPLETED 상태 및 추출 결과(초성/NFC 검색 색인 포함)를 단일 트랜잭션으로 저장합니다.
 */
export async function completeOcrTask(
  pool: Pool,
  input: {
    taskId: string;
    userId?: string;
    result: OcrResult;
    processingMs?: number;
    rawText?: string;
    extractionSourceCode?: OcrExtractionSourceCode;
    garbleScore?: number;
  },
  actor?: AuditActor,
): Promise<OCRTask | null> {
  if (!isUuid(input.taskId)) {
    return null;
  }

  return withTransaction(pool, async (client) => {
    if (input.userId) {
      await setRlsUserContext(client, input.userId);
    }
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
    const sourceCode = input.extractionSourceCode ?? input.result.extraction_source ?? null;
    const garbleScore = input.garbleScore ?? input.result.garble_score ?? null;

    const updatedTask = await client.query<OcrTaskJoinedRow>(
      `UPDATE public.ocr_tasks
       SET status_code = 'COMPLETED',
           processing_ms_count = $1,
           extraction_source_code = COALESCE($2, extraction_source_code),
           garble_score = COALESCE($3, garble_score),
           updated_sys = $4,
           updated_at = CURRENT_TIMESTAMP,
           updated_by = $5,
           version = version + 1
       WHERE task_id = $6::uuid
         AND deleted_yn = FALSE
       RETURNING task_id::text, owner_user_id::text, source_image_hash,
                 engine_type_code, status_code, retry_count,
                 created_at, updated_at,
                 source_mime_type, page_index, page_count, roi_coords_json,
                 priority_score, extraction_source_code, garble_score, cache_rule_version,
                 NULL::jsonb AS user_mapped_json`,
      [
        input.processingMs ?? 600,
        sourceCode,
        garbleScore,
        updateAudit.updated_sys,
        updateAudit.updated_by,
        input.taskId,
      ],
    );

    if (!updatedTask.rows[0]) {
      return null;
    }

    const combinedText = [
      input.result.merchant_name,
      input.rawText ?? '',
      `${input.result.amount}`,
    ]
      .filter(Boolean)
      .join(' ');
    const redactedRawText = maskSensitivePii(input.rawText ?? input.result.merchant_name);
    const searchableTextNfc = normalizeSearchableText(combinedText);
    const searchableChoseong = extractChoseong(input.result.merchant_name);

    await client.query(
      `INSERT INTO public.ocr_extraction_results (
         task_id, owner_user_id, redacted_raw_text,
         user_mapped_json, review_state_json,
         searchable_text_nfc, searchable_choseong,
         created_sys, created_by, updated_sys, updated_by
       ) VALUES ($1::uuid, $2::uuid, $3, $4::jsonb, $5::jsonb, $6, $7, $8, $9, $10, $11)`,
      [
        input.taskId,
        ownerUserId,
        redactedRawText,
        JSON.stringify(input.result),
        JSON.stringify({
          is_validated: input.result.is_validated,
          flagged_fields: input.result.flagged_fields,
        }),
        searchableTextNfc,
        searchableChoseong,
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
  userId?: string,
): Promise<void> {
  if (!isUuid(taskId)) {
    return;
  }
  const rlsUserId = userId ?? actor?.by;
  if (!isUuid(rlsUserId)) {
    throw new UnauthorizedError('OCR 실패 기록을 위해 유효한 인증 사용자 ID(UUID)가 필요합니다.');
  }
  await withTransaction(pool, async (client) => {
    await setRlsUserContext(client, rlsUserId.trim());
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

/**
 * @concurrency IDEMPOTENT_APPEND (read-only)
 * PG16 searchable_text_nfc(ILIKE/pg_trgm) 및 한글 초성(searchable_choseong) 기반 증빙 통합 검색
 */
export async function searchOcrResults(
  executor: QueryExecutor,
  input: {
    query: string;
    userId?: string;
    limit?: number;
  },
): Promise<OcrSearchItem[]> {
  const q = input.query.trim().normalize('NFC');
  if (!q) {
    return [];
  }
  const limit = Math.min(50, Math.max(1, input.limit ?? 20));
  const pattern = `%${q}%`;
  const choseong = extractChoseong(q);

  const params: unknown[] = [pattern, limit];
  let matchClause = `COALESCE(r.searchable_text_nfc, '') ILIKE $1`;
  if (choseong.length > 0) {
    params.push(`%${choseong}%`);
    matchClause = `(${matchClause} OR COALESCE(r.searchable_choseong, '') ILIKE $${params.length})`;
  }

  let userClause = '';
  if (input.userId && isUuid(input.userId)) {
    params.push(input.userId);
    userClause = ` AND t.owner_user_id = $${params.length}::uuid`;
  }

  interface SearchRow {
    task_id: string;
    result_id: string;
    user_mapped_json: Record<string, unknown> | null;
    redacted_raw_text: string | null;
    extraction_source_code: string | null;
    page_index: number | null;
    roi_coords_json: OcrRoiCoords | null;
    created_at: Date | string;
  }

  const res = await runWithRls(executor, input.userId, (exec) =>
    exec.query<SearchRow>(
      `SELECT t.task_id::text,
              r.result_id::text,
              r.user_mapped_json,
              r.redacted_raw_text,
              t.extraction_source_code,
              t.page_index,
              t.roi_coords_json,
              r.created_at
       FROM public.ocr_extraction_results r
       INNER JOIN public.ocr_tasks t
         ON t.task_id = r.task_id
        AND t.deleted_yn = FALSE
       WHERE r.deleted_yn = FALSE
         AND ${matchClause}${userClause}
       ORDER BY r.created_at DESC
       LIMIT $2`,
      params,
    ),
  );

  return res.rows.map((row) => {
    const mapped = row.user_mapped_json ?? {};
    return {
      task_id: row.task_id,
      result_id: row.result_id,
      merchant_name: String(mapped.merchant_name ?? ''),
      amount: Number(mapped.amount ?? 0),
      transaction_date: String(mapped.transaction_date ?? ''),
      redacted_snippet: String(row.redacted_raw_text ?? '').slice(0, 160),
      extraction_source_code: (row.extraction_source_code as OcrExtractionSourceCode | null) ?? null,
      page_index: row.page_index ?? null,
      roi_coords: row.roi_coords_json ?? null,
      created_at: toIsoString(row.created_at),
    };
  });
}
