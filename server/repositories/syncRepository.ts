import type { Pool } from 'pg';
import {
  buildCreateAudit,
  buildUpdateAudit,
  isUuid,
  lockForUpdate,
  runWithRls,
  setRlsUserContext,
  withTransaction,
  type AuditActor,
  type QueryExecutor,
} from '../db/repository';
import { resolveUserAndGroupLedger } from './contextResolver';
import { createTransaction } from './ledgerRepository';

export interface SyncBatchItemInput {
  id: string;
  idempotency_key: string;
  type?: string;
  operation_type?: string;
  entity_id?: string;
  title?: string;
  amount?: number;
  ledger_id?: string;
  ledger_name?: string;
  category?: string;
  memo?: string;
  client_version?: number;
  client_updated_at_ms?: number;
  force_overwrite?: boolean;
}

export interface SyncQueueLogEntry {
  queue_id: string;
  idempotency_key: string;
  entity_id: string;
  status: 'SYNCED' | 'STALE_CONFLICT' | 'DISCARDED' | 'PENDING';
  server_version: number;
  server_updated_at_ms: number;
  conflict_resolution?: string;
  synced_at: string;
  version: number;
}

export interface SyncBatchItemResult {
  id: string;
  idempotency_key: string;
  status: 'SYNCED' | 'STALE_CONFLICT';
  idempotent_replay: boolean;
  conflict_resolution?: string;
  server_version: number;
  server_updated_at_ms: number;
  conflict_reason?: string;
}

export interface SyncResolveInput {
  id: string;
  idempotency_key?: string;
  entity_id?: string;
  action: 'OVERWRITE' | 'DISCARD';
  summary_title?: string;
}

interface SyncQueueDbRow {
  queue_id: string;
  owner_user_id: string;
  idempotency_hash: string;
  entity_type_code: string;
  entity_id: string | null;
  operation_type_code: string;
  summary_title: string;
  payload_json: Record<string, unknown>;
  client_version_count: number;
  sync_status_code: string;
  conflict_resolution_code: string | null;
  synced_at: Date | string | null;
  updated_at: Date | string;
  version: number;
}

function toMs(val: Date | string | null | undefined, fallbackMs: number): number {
  if (!val) return fallbackMs;
  const parsed = val instanceof Date ? val.getTime() : Date.parse(String(val));
  return Number.isFinite(parsed) ? parsed : fallbackMs;
}

function mapQueueRow(row: SyncQueueDbRow): SyncQueueLogEntry {
  const payloadEntityId =
    typeof row.payload_json?.client_entity_id === 'string'
      ? row.payload_json.client_entity_id
      : undefined;
  const nowMs = Date.now();
  const syncedMs = toMs(row.synced_at ?? row.updated_at, nowMs);
  return {
    queue_id: row.queue_id,
    idempotency_key: row.idempotency_hash,
    entity_id: row.entity_id ?? payloadEntityId ?? row.queue_id,
    status: (row.sync_status_code as SyncQueueLogEntry['status']) || 'PENDING',
    server_version: row.version,
    server_updated_at_ms: syncedMs,
    conflict_resolution: row.conflict_resolution_code ?? undefined,
    synced_at:
      row.synced_at instanceof Date
        ? row.synced_at.toISOString()
        : row.synced_at
          ? String(row.synced_at)
          : new Date(syncedMs).toISOString(),
    version: row.version,
  };
}

async function resolveOwnerAndLedger(
  executor: QueryExecutor,
  userId?: string,
  ledgerId?: string,
): Promise<{ userId: string; ledgerId: string }> {
  return resolveUserAndGroupLedger(executor, { userId, ledgerId });
}

/**
 * @concurrency IDEMPOTENT_APPEND (read-only)
 * 동기화 완료/이력 큐 목록을 조회합니다.
 */
export async function listSyncQueue(
  executor: QueryExecutor,
  ownerUserId?: string,
): Promise<SyncQueueLogEntry[]> {
  const params: unknown[] = [];
  let ownerClause = '';
  if (isUuid(ownerUserId)) {
    params.push(ownerUserId.trim());
    ownerClause = ' AND owner_user_id = $1';
  }
  const res = await runWithRls(executor, ownerUserId, (exec) =>
    exec.query<SyncQueueDbRow>(
      `SELECT queue_id::text, owner_user_id::text, idempotency_hash,
              entity_type_code, entity_id::text, operation_type_code,
              summary_title, payload_json, client_version_count,
              sync_status_code, conflict_resolution_code,
              synced_at, updated_at, version
         FROM public.offline_sync_queue
        WHERE deleted_yn = FALSE${ownerClause}
        ORDER BY queued_at DESC
        LIMIT 200`,
      params,
    ),
  );
  return res.rows.map(mapQueueRow);
}

/**
 * @concurrency IDEMPOTENT_APPEND (table: offline_sync_queue, transactions)
 * 오프라인 동기화 배치를 단일 트랜잭션으로 처리합니다.
 * - 동일 idempotency_hash가 이미 SYNCED 상태이면 재적용 없이 멱등 반환합니다.
 * - 동일 entity_id의 서버 버전이 더 높으면 conflict_policy에 따라 AUTO_OVERWRITE 또는 STALE_CONFLICT를 반환합니다.
 */
export async function processSyncBatch(
  pool: Pool,
  input: {
    conflict_policy?: 'MANUAL_CONFIRM' | 'AUTO_OVERWRITE';
    items: SyncBatchItemInput[];
    userId?: string;
  },
  actor?: AuditActor,
): Promise<{ synced_count: number; conflict_count: number; results: SyncBatchItemResult[] }> {
  const conflictPolicy = input.conflict_policy ?? 'MANUAL_CONFIRM';

  const results = await withTransaction(pool, async (client) => {
    if (isUuid(input.userId)) {
      await setRlsUserContext(client, input.userId.trim());
    }
    const { userId, ledgerId } = await resolveOwnerAndLedger(client, input.userId);
    await setRlsUserContext(client, userId);
    const audit = buildCreateAudit(actor ?? { by: userId });
    const updateAudit = buildUpdateAudit(actor ?? { by: userId });
    const itemResults: SyncBatchItemResult[] = [];

    for (const item of input.items) {
      const idempotencyKey = (item.idempotency_key || item.id).trim();
      const rawEntityKey = (item.entity_id || item.id).trim();
      const entityUuid = isUuid(rawEntityKey) ? rawEntityKey : null;
      const clientVersion = Math.max(1, Number(item.client_version || 1));
      const clientUpdatedAtMs = Number(item.client_updated_at_ms || Date.now());

      // 1) 멱등키 중복 검사
      const existingByKey = await client.query<SyncQueueDbRow>(
        `SELECT queue_id::text, owner_user_id::text, idempotency_hash,
                entity_type_code, entity_id::text, operation_type_code,
                summary_title, payload_json, client_version_count,
                sync_status_code, conflict_resolution_code,
                synced_at, updated_at, version
           FROM public.offline_sync_queue
          WHERE idempotency_hash = $1 AND owner_user_id = $2::uuid AND deleted_yn = FALSE
          FOR UPDATE`,
        [idempotencyKey, userId],
      );

      if (existingByKey.rows[0]?.sync_status_code === 'SYNCED' && !item.force_overwrite) {
        const row = existingByKey.rows[0];
        itemResults.push({
          id: item.id,
          idempotency_key: idempotencyKey,
          status: 'SYNCED',
          idempotent_replay: true,
          server_version: row.version,
          server_updated_at_ms: toMs(row.synced_at ?? row.updated_at, Date.now()),
        });
        continue;
      }

      // 2) 동일 엔티티 서버 최신 버전 대사
      let serverVersion = 0;
      let serverTs = 0;
      let serverTitle = '';
      if (entityUuid) {
        const latestEntityRes = await client.query<{
          version: number;
          updated_at: Date | string;
          summary_title: string;
        }>(
          `SELECT version, updated_at, summary_title
             FROM public.offline_sync_queue
            WHERE entity_id = $1 AND owner_user_id = $2::uuid AND deleted_yn = FALSE AND sync_status_code = 'SYNCED'
            ORDER BY version DESC, updated_at DESC
            LIMIT 1
            FOR UPDATE`,
          [entityUuid, userId],
        );
        if (latestEntityRes.rows[0]) {
          serverVersion = latestEntityRes.rows[0].version;
          serverTs = toMs(latestEntityRes.rows[0].updated_at, Date.now());
          serverTitle = latestEntityRes.rows[0].summary_title;
        }
      }

      const hasVersionConflict = serverVersion > clientVersion;
      if (hasVersionConflict && !item.force_overwrite) {
        if (conflictPolicy === 'AUTO_OVERWRITE' && clientUpdatedAtMs >= serverTs) {
          const nextVer = serverVersion + 1;
          await upsertSyncQueueRow(client, {
            existingQueueId: existingByKey.rows[0]?.queue_id,
            ownerUserId: userId,
            idempotencyKey,
            entityType: item.type || 'LEDGER_EXPENSE',
            entityUuid,
            operationType: item.operation_type || 'UPDATE',
            summaryTitle: item.title || '자동 LWW 병합 항목',
            payload: { ...item, client_entity_id: rawEntityKey },
            clientVersion,
            syncStatus: 'SYNCED',
            conflictResolution: 'AUTO_OVERWRITE',
            nextVersion: nextVer,
            audit,
            updateAudit,
          });
          itemResults.push({
            id: item.id,
            idempotency_key: idempotencyKey,
            status: 'SYNCED',
            idempotent_replay: false,
            conflict_resolution: 'AUTO_OVERWRITE',
            server_version: nextVer,
            server_updated_at_ms: clientUpdatedAtMs,
          });
          continue;
        }

        await upsertSyncQueueRow(client, {
          existingQueueId: existingByKey.rows[0]?.queue_id,
          ownerUserId: userId,
          idempotencyKey,
          entityType: item.type || 'LEDGER_EXPENSE',
          entityUuid,
          operationType: item.operation_type || 'UPDATE',
          summaryTitle: item.title || '충돌 대기 항목',
          payload: { ...item, client_entity_id: rawEntityKey },
          clientVersion,
          syncStatus: 'STALE_CONFLICT',
          conflictResolution: null,
          nextVersion: serverVersion,
          audit,
          updateAudit,
        });
        itemResults.push({
          id: item.id,
          idempotency_key: idempotencyKey,
          status: 'STALE_CONFLICT',
          idempotent_replay: false,
          server_version: serverVersion,
          server_updated_at_ms: serverTs,
          conflict_reason:
            serverTitle || `서버에 더 최신 버전(v${serverVersion})이 존재합니다. (LWW 수동 확인 필요)`,
        });
        continue;
      }

      // 3) 정상 신규/갱신 동기화 반영
      const nextVer = Math.max(clientVersion, serverVersion) + (item.force_overwrite ? 1 : 0);
      const nowMs = Date.now();
      let createdTxId: string | undefined;

      if (item.type === 'LEDGER_EXPENSE' && Number(item.amount || 0) > 0 && item.title) {
        const targetLedgerId = isUuid(item.ledger_id) ? item.ledger_id.trim() : ledgerId;
        const createdTx = await createTransaction(
          client,
          {
            ledger_id: targetLedgerId,
            user_id: userId,
            transaction_type: 'EXPENSE',
            amount: Number(item.amount),
            merchant_name: item.title,
            category_name: item.category || '기타',
            transaction_date: new Date(clientUpdatedAtMs).toISOString(),
            is_asset_transfer: false,
            note: `[오프라인 동기화 멱등키: ${idempotencyKey}]`,
          },
          actor ?? { by: userId },
        );
        createdTxId = createdTx.transaction_id;
      }

      await upsertSyncQueueRow(client, {
        existingQueueId: existingByKey.rows[0]?.queue_id,
        ownerUserId: userId,
        idempotencyKey,
        entityType: item.type || 'LEDGER_EXPENSE',
        entityUuid: entityUuid ?? (createdTxId ?? null),
        operationType: item.operation_type || 'CREATE',
        summaryTitle: item.title || '동기화 완료 항목',
        payload: { ...item, client_entity_id: rawEntityKey, linked_transaction_id: createdTxId },
        clientVersion,
        syncStatus: 'SYNCED',
        conflictResolution: item.force_overwrite ? 'MANUAL_OVERWRITE' : null,
        nextVersion: nextVer,
        audit,
        updateAudit,
      });

      itemResults.push({
        id: item.id,
        idempotency_key: idempotencyKey,
        status: 'SYNCED',
        idempotent_replay: false,
        server_version: nextVer,
        server_updated_at_ms: nowMs,
      });
    }

    return itemResults;
  });

  return {
    synced_count: results.filter((r) => r.status === 'SYNCED').length,
    conflict_count: results.filter((r) => r.status === 'STALE_CONFLICT').length,
    results,
  };
}

async function upsertSyncQueueRow(
  client: QueryExecutor,
  params: {
    existingQueueId?: string;
    ownerUserId: string;
    idempotencyKey: string;
    entityType: string;
    entityUuid: string | null;
    operationType: string;
    summaryTitle: string;
    payload: Record<string, unknown>;
    clientVersion: number;
    syncStatus: 'SYNCED' | 'STALE_CONFLICT' | 'DISCARDED';
    conflictResolution: string | null;
    nextVersion: number;
    audit: ReturnType<typeof buildCreateAudit>;
    updateAudit: ReturnType<typeof buildUpdateAudit>;
  },
): Promise<void> {
  if (params.existingQueueId) {
    await client.query(
      `UPDATE public.offline_sync_queue
          SET sync_status_code = $1,
              conflict_resolution_code = $2,
              summary_title = $3,
              payload_json = $4::jsonb,
              synced_at = CASE WHEN $1 = 'SYNCED' THEN CURRENT_TIMESTAMP ELSE synced_at END,
              updated_sys = $5,
              updated_by = $6,
              version = $7
        WHERE queue_id = $8 AND deleted_yn = FALSE`,
      [
        params.syncStatus,
        params.conflictResolution,
        params.summaryTitle,
        JSON.stringify(params.payload),
        params.updateAudit.updated_sys,
        params.updateAudit.updated_by,
        params.nextVersion,
        params.existingQueueId,
      ],
    );
    return;
  }

  await client.query(
    `INSERT INTO public.offline_sync_queue (
       owner_user_id, idempotency_hash, entity_type_code, entity_id,
       operation_type_code, summary_title, payload_json, client_version_count,
       sync_status_code, conflict_resolution_code, synced_at,
       created_sys, created_by, updated_sys, updated_by, version
     ) VALUES (
       $1, $2, $3, $4,
       $5, $6, $7::jsonb, $8,
       $9, $10, CASE WHEN $9::varchar = 'SYNCED' THEN CURRENT_TIMESTAMP ELSE NULL END,
       $11, $12, $13, $14, $15
     )`,
    [
      params.ownerUserId,
      params.idempotencyKey,
      params.entityType,
      params.entityUuid,
      params.operationType,
      params.summaryTitle,
      JSON.stringify(params.payload),
      params.clientVersion,
      params.syncStatus,
      params.conflictResolution,
      params.audit.created_sys,
      params.audit.created_by,
      params.audit.updated_sys,
      params.audit.updated_by,
      params.nextVersion,
    ],
  );
}

/**
 * @concurrency PESSIMISTIC_FOR_UPDATE (parent: offline_sync_queue)
 * 수동 LWW 충돌 해결(OVERWRITE / DISCARD)을 처리합니다.
 */
export async function resolveSyncConflict(
  pool: Pool,
  input: SyncResolveInput,
  userId?: string,
  actor?: AuditActor,
): Promise<{
  success: boolean;
  id: string;
  status: 'SYNCED' | 'DISCARDED';
  conflict_resolution: 'MANUAL_OVERWRITE' | 'DISCARDED';
  server_version: number;
  server_updated_at_ms: number;
}> {
  return withTransaction(pool, async (client) => {
    const nowMs = Date.now();
    if (isUuid(userId)) {
      await setRlsUserContext(client, userId.trim());
    }
    const { userId: resolvedUserId } = await resolveOwnerAndLedger(client, userId);
    await setRlsUserContext(client, resolvedUserId);
    const updateAudit = buildUpdateAudit(actor ?? { by: resolvedUserId });
    const createAudit = buildCreateAudit(actor ?? { by: resolvedUserId });

    let existingRow: SyncQueueDbRow | null = null;
    if (input.idempotency_key) {
      const res = await client.query<SyncQueueDbRow>(
        `SELECT queue_id::text, owner_user_id::text, idempotency_hash,
                entity_type_code, entity_id::text, operation_type_code,
                summary_title, payload_json, client_version_count,
                sync_status_code, conflict_resolution_code,
                synced_at, updated_at, version
           FROM public.offline_sync_queue
          WHERE idempotency_hash = $1 AND owner_user_id = $2::uuid AND deleted_yn = FALSE
          FOR UPDATE`,
        [input.idempotency_key, resolvedUserId],
      );
      existingRow = res.rows[0] ?? null;
    } else if (isUuid(input.id)) {
      existingRow = await lockForUpdate<SyncQueueDbRow>(
        client,
        'public.offline_sync_queue',
        'queue_id',
        input.id,
      );
    }

    const baseVer = existingRow?.version ?? 1;
    const isOverwrite = input.action === 'OVERWRITE';
    const nextStatus = isOverwrite ? 'SYNCED' : 'DISCARDED';
    const resolution = isOverwrite ? 'MANUAL_OVERWRITE' : 'DISCARDED';
    const nextVer = isOverwrite ? baseVer + 1 : baseVer;

    if (existingRow) {
      await client.query(
        `UPDATE public.offline_sync_queue
            SET sync_status_code = $1,
                conflict_resolution_code = $2,
                summary_title = COALESCE($3, summary_title),
                synced_at = CASE WHEN $1 = 'SYNCED' THEN CURRENT_TIMESTAMP ELSE synced_at END,
                updated_sys = $4,
                updated_by = $5,
                version = $6
          WHERE queue_id = $7 AND deleted_yn = FALSE`,
        [
          nextStatus,
          resolution,
          input.summary_title ?? null,
          updateAudit.updated_sys,
          updateAudit.updated_by,
          nextVer,
          existingRow.queue_id,
        ],
      );
    } else if (input.idempotency_key) {
      const entityUuid = isUuid(input.entity_id) ? input.entity_id : null;
      await upsertSyncQueueRow(client, {
        ownerUserId: resolvedUserId,
        idempotencyKey: input.idempotency_key,
        entityType: 'LEDGER_EXPENSE',
        entityUuid,
        operationType: 'UPDATE',
        summaryTitle: input.summary_title || '수동 충돌 해결 항목',
        payload: { client_entity_id: input.entity_id || input.id },
        clientVersion: baseVer,
        syncStatus: nextStatus,
        conflictResolution: resolution,
        nextVersion: nextVer,
        audit: createAudit,
        updateAudit,
      });
    }

    return {
      success: true,
      id: input.id,
      status: nextStatus,
      conflict_resolution: resolution,
      server_version: nextVer,
      server_updated_at_ms: nowMs,
    };
  });
}
