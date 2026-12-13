import type { Pool } from 'pg';
import {
  buildCreateAudit,
  buildUpdateAudit,
  isUuid,
  lockForUpdate,
  runWithRls,
  softDeleteById,
  UnauthorizedError,
  withTransaction,
  type AuditActor,
  type QueryExecutor,
} from '../db/repository';
import { resolveUserAndGroupLedger } from './contextResolver';

export interface RecurringRuleRecord {
  recurring_rule_id: string;
  ledger_id: string;
  owner_user_id: string;
  txn_type_code: 'INCOME' | 'EXPENSE';
  rule_name: string;
  recurring_amount: number;
  day_of_month_count: number;
  category_code: string;
  notify_enabled_yn: boolean;
  active_yn: boolean;
  last_executed_ym: string | null;
  last_executed_at: string | null;
  version: number;
  created_at: string;
}

export interface RecurringCronRunResult {
  targetYm: string;
  targetDay: number;
  evaluatedRules: number;
  executedCount: number;
  skippedCount: number;
  createdTransactionIds: string[];
}

interface RecurringRuleDbRow {
  recurring_rule_id: string;
  ledger_id: string;
  owner_user_id: string;
  txn_type_code: string;
  rule_name: string;
  recurring_amount: string | number;
  day_of_month_count: number;
  category_code: string;
  notify_enabled_yn: boolean;
  active_yn: boolean;
  last_executed_ym: string | null;
  last_executed_at: Date | string | null;
  version: number;
  created_at: Date | string;
}

function toIso(v: Date | string | null): string | null {
  if (!v) return null;
  return v instanceof Date ? v.toISOString() : String(v);
}

function mapRuleRow(row: RecurringRuleDbRow): RecurringRuleRecord {
  return {
    recurring_rule_id: row.recurring_rule_id,
    ledger_id: row.ledger_id,
    owner_user_id: row.owner_user_id,
    txn_type_code: row.txn_type_code === 'EXPENSE' ? 'EXPENSE' : 'INCOME',
    rule_name: row.rule_name,
    recurring_amount: Number(row.recurring_amount),
    day_of_month_count: Number(row.day_of_month_count),
    category_code: row.category_code,
    notify_enabled_yn: Boolean(row.notify_enabled_yn),
    active_yn: Boolean(row.active_yn),
    last_executed_ym: row.last_executed_ym ? row.last_executed_ym.trim() : null,
    last_executed_at: toIso(row.last_executed_at),
    version: Number(row.version),
    created_at: toIso(row.created_at) ?? new Date().toISOString(),
  };
}

/**
 * @concurrency IDEMPOTENT_APPEND (read-only)
 * 가계부별 고정수입/정기지출 규칙 목록을 조회합니다.
 */
export async function listRecurringRules(
  executor: QueryExecutor,
  ledgerId: string,
  userId?: string,
): Promise<RecurringRuleRecord[]> {
  if (!isUuid(ledgerId)) {
    return [];
  }
  const res = await runWithRls(executor, userId, (exec) =>
    exec.query<RecurringRuleDbRow>(
      `SELECT recurring_rule_id::text, ledger_id::text, owner_user_id::text,
              txn_type_code, rule_name, recurring_amount, day_of_month_count,
              category_code, notify_enabled_yn, active_yn,
              last_executed_ym, last_executed_at, version, created_at
       FROM public.ledger_recurring_rules
       WHERE ledger_id = $1::uuid
         AND deleted_yn = FALSE
       ORDER BY day_of_month_count ASC, created_at DESC`,
      [ledgerId],
    ),
  );
  return res.rows.map(mapRuleRow);
}

/**
 * @concurrency IDEMPOTENT_APPEND
 * 고정수입/정기지출 규칙을 생성합니다.
 */
export async function createRecurringRule(
  pool: Pool,
  input: {
    ledgerId: string;
    userId?: string;
    txnTypeCode?: 'INCOME' | 'EXPENSE';
    ruleName: string;
    recurringAmount: number;
    dayOfMonth: number;
    categoryCode: string;
    notifyEnabled?: boolean;
  },
  actor?: AuditActor,
): Promise<RecurringRuleRecord> {
  if (!isUuid(input.userId)) {
    throw new UnauthorizedError('고정수입 규칙 생성을 위해 유효한 인증 사용자 ID(UUID)가 필요합니다.');
  }
  return withTransaction(pool, async (client) => {
    const ctx = await resolveUserAndGroupLedger(client, {
      userId: input.userId,
      ledgerId: input.ledgerId,
      actor,
    });
    const audit = buildCreateAudit(actor ?? { by: ctx.userId });
    const clampedDay = Math.min(31, Math.max(1, Math.round(input.dayOfMonth)));

    const res = await client.query<RecurringRuleDbRow>(
      `INSERT INTO public.ledger_recurring_rules (
         ledger_id, owner_user_id, txn_type_code, rule_name,
         recurring_amount, day_of_month_count, category_code,
         notify_enabled_yn, active_yn,
         created_sys, created_by, updated_sys, updated_by
       ) VALUES (
         $1::uuid, $2::uuid, $3, $4,
         $5, $6, $7,
         $8, TRUE,
         $9, $10, $11, $12
       )
       RETURNING recurring_rule_id::text, ledger_id::text, owner_user_id::text,
                 txn_type_code, rule_name, recurring_amount, day_of_month_count,
                 category_code, notify_enabled_yn, active_yn,
                 last_executed_ym, last_executed_at, version, created_at`,
      [
        ctx.ledgerId,
        ctx.userId,
        input.txnTypeCode ?? 'INCOME',
        input.ruleName.trim(),
        input.recurringAmount,
        clampedDay,
        input.categoryCode.trim() || '급여',
        input.notifyEnabled ?? true,
        audit.created_sys,
        audit.created_by,
        audit.updated_sys,
        audit.updated_by,
      ],
    );

    return mapRuleRow(res.rows[0]);
  }, input.userId.trim());
}

/**
 * @concurrency PESSIMISTIC_FOR_UPDATE
 * 규칙 알림 설정 또는 활성 상태를 토글합니다.
 */
export async function updateRecurringRuleStatus(
  pool: Pool,
  ruleId: string,
  patch: { notifyEnabled?: boolean; activeYn?: boolean },
  actor?: AuditActor,
  userId?: string,
): Promise<RecurringRuleRecord | null> {
  if (!isUuid(ruleId)) {
    return null;
  }
  if (!isUuid(userId)) {
    throw new UnauthorizedError('고정수입 규칙 수정을 위해 유효한 인증 사용자 ID(UUID)가 필요합니다.');
  }
  return withTransaction(pool, async (client) => {
    const locked = await lockForUpdate(
      client,
      'public.ledger_recurring_rules',
      'recurring_rule_id',
      ruleId,
      'recurring_rule_id::text, owner_user_id::text',
    );
    if (!locked) {
      return null;
    }
    const audit = buildUpdateAudit(actor ?? { by: String(locked.owner_user_id) });
    const res = await client.query<RecurringRuleDbRow>(
      `UPDATE public.ledger_recurring_rules
       SET notify_enabled_yn = COALESCE($1, notify_enabled_yn),
           active_yn = COALESCE($2, active_yn),
           updated_sys = $3,
           updated_at = CURRENT_TIMESTAMP,
           updated_by = $4,
           version = version + 1
       WHERE recurring_rule_id = $5::uuid
         AND deleted_yn = FALSE
       RETURNING recurring_rule_id::text, ledger_id::text, owner_user_id::text,
                 txn_type_code, rule_name, recurring_amount, day_of_month_count,
                 category_code, notify_enabled_yn, active_yn,
                 last_executed_ym, last_executed_at, version, created_at`,
      [
        patch.notifyEnabled ?? null,
        patch.activeYn ?? null,
        audit.updated_sys,
        audit.updated_by,
        ruleId,
      ],
    );
    return res.rows[0] ? mapRuleRow(res.rows[0]) : null;
  }, userId.trim());
}

export async function deleteRecurringRule(
  pool: Pool,
  ruleId: string,
  actor?: AuditActor,
  userId?: string,
): Promise<boolean> {
  if (!isUuid(ruleId)) {
    return false;
  }
  if (!isUuid(userId)) {
    throw new UnauthorizedError('고정수입 규칙 삭제를 위해 유효한 인증 사용자 ID(UUID)가 필요합니다.');
  }
  return withTransaction(pool, async (client) => {
    return softDeleteById(client, 'public.ledger_recurring_rules', 'recurring_rule_id', ruleId, actor);
  }, userId.trim());
}

/**
 * @concurrency PESSIMISTIC_FOR_UPDATE
 * 고정수입/정기지출 자동 스케줄러(Cron): 지정일(말일 보정 포함) 도래 규칙을 월 1회 멱등 기장합니다.
 */
export async function runRecurringIncomeSchedule(
  pool: Pool,
  runAt: Date = new Date(),
  actor?: AuditActor,
  userId?: string,
): Promise<RecurringCronRunResult> {
  const year = runAt.getUTCFullYear();
  const month = runAt.getUTCMonth() + 1;
  const day = runAt.getUTCDate();
  const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const targetYm = `${year}-${String(month).padStart(2, '0')}`;

  return withTransaction(pool, async (client) => {
    const candidates = await client.query<RecurringRuleDbRow>(
      `SELECT recurring_rule_id::text, ledger_id::text, owner_user_id::text,
              txn_type_code, rule_name, recurring_amount, day_of_month_count,
              category_code, notify_enabled_yn, active_yn,
              last_executed_ym, last_executed_at, version, created_at
       FROM public.ledger_recurring_rules
       WHERE deleted_yn = FALSE
         AND active_yn = TRUE
         AND (
           day_of_month_count <= $1
           OR ($1 = $2 AND day_of_month_count > $2)
         )
         AND (last_executed_ym IS NULL OR last_executed_ym <> $3)
       FOR UPDATE SKIP LOCKED`,
      [day, lastDayOfMonth, targetYm],
    );

    const createdTransactionIds: string[] = [];
    let skippedCount = 0;

    for (const rule of candidates.rows) {
      if (Number(rule.recurring_amount) <= 0) {
        skippedCount += 1;
        continue;
      }

      const audit = buildCreateAudit(actor ?? { by: rule.owner_user_id, sys: 'CRON_SCHEDULER' });
      const txnRes = await client.query<{ transaction_id: string }>(
        `INSERT INTO public.transactions (
           ledger_id, owner_user_id, txn_type_code, txn_amount,
           merchant_name, category_code, txn_occurred_at,
           asset_transfer_yn, note_text,
           created_sys, created_by, updated_sys, updated_by
         ) VALUES (
           $1::uuid, $2::uuid, $3, $4,
           $5, $6, $7::timestamptz,
           FALSE, $8,
           $9, $10, $11, $12
         )
         RETURNING transaction_id::text`,
        [
          rule.ledger_id,
          rule.owner_user_id,
          rule.txn_type_code,
          rule.recurring_amount,
          rule.rule_name,
          rule.category_code,
          runAt.toISOString(),
          `[고정수입 Cron 자동기장 ${targetYm}] ${rule.rule_name}`,
          audit.created_sys,
          audit.created_by,
          audit.updated_sys,
          audit.updated_by,
        ],
      );

      if (txnRes.rows[0]?.transaction_id) {
        createdTransactionIds.push(txnRes.rows[0].transaction_id);
      }

      await client.query(
        `UPDATE public.ledger_recurring_rules
         SET last_executed_ym = $1,
             last_executed_at = CURRENT_TIMESTAMP,
             updated_sys = $2,
             updated_at = CURRENT_TIMESTAMP,
             updated_by = $3,
             version = version + 1
         WHERE recurring_rule_id = $4::uuid`,
        [targetYm, audit.updated_sys, audit.updated_by, rule.recurring_rule_id],
      );
    }

    return {
      targetYm,
      targetDay: day,
      evaluatedRules: candidates.rows.length,
      executedCount: createdTransactionIds.length,
      skippedCount,
      createdTransactionIds,
    };
  }, isUuid(userId) ? userId.trim() : undefined);
}
