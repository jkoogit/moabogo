import crypto from 'node:crypto';
import type { Pool } from 'pg';
import {
  buildCreateAudit,
  isUuid,
  runWithRls,
  setRlsUserContext,
  UnauthorizedError,
  withTransaction,
  type AuditActor,
  type QueryExecutor,
} from '../db/repository';
import { resolveUserAndGroupLedger } from './contextResolver';

export interface BankBatchItemInput {
  transactionDate: string;
  description: string;
  depositAmount?: number;
  withdrawAmount?: number;
  inferredType?: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  categoryName?: string;
}

export interface BankBatchFileInput {
  fileName?: string;
  bankCode: string;
  accountNoMasked: string;
  unregisteredAccount?: boolean;
  items: BankBatchItemInput[];
}

export interface BankBatchFileResult {
  importId: string;
  bankCode: string;
  accountNoMasked: string;
  deduplicatedFile: boolean;
  importedCount: number;
  duplicateSkippedCount: number;
  createdTransactionIds: string[];
}

export interface BankBatchProcessResult {
  totalFiles: number;
  totalImportedCount: number;
  totalDuplicateSkippedCount: number;
  files: BankBatchFileResult[];
}

export interface BankImportHistoryRecord {
  import_id: string;
  bank_code: string;
  account_no_masked: string;
  collected_start_date: string;
  collected_end_date: string;
  unregistered_account_yn: boolean;
  imported_count: number;
  duplicate_skipped_count: number;
  created_at: string;
}

/**
 * @concurrency IDEMPOTENT_APPEND (read-only)
 * 통장 거래내역 배치 업로드 이력을 조회합니다.
 */
export async function listBankStatementImports(
  executor: QueryExecutor,
  userId?: string,
  limit = 20,
): Promise<BankImportHistoryRecord[]> {
  const params: unknown[] = [Math.min(100, Math.max(1, limit))];
  let userClause = '';
  if (userId && isUuid(userId)) {
    params.push(userId);
    userClause = ` AND owner_user_id = $2::uuid`;
  }

  interface ImportRow {
    import_id: string;
    bank_code: string;
    account_no_masked: string;
    collected_start_date: Date | string;
    collected_end_date: Date | string;
    unregistered_account_yn: boolean;
    imported_count: number;
    duplicate_skipped_count: number;
    created_at: Date | string;
  }

  const res = await runWithRls(executor, userId, (exec) =>
    exec.query<ImportRow>(
      `SELECT import_id::text, bank_code, account_no_masked,
              collected_start_date, collected_end_date,
              unregistered_account_yn, imported_count,
              COALESCE(duplicate_skipped_count, 0) AS duplicate_skipped_count,
              created_at
       FROM public.bank_statement_imports
       WHERE deleted_yn = FALSE${userClause}
       ORDER BY created_at DESC
       LIMIT $1`,
      params,
    ),
  );

  const toStr = (d: Date | string) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10));
  return res.rows.map((r) => ({
    import_id: r.import_id,
    bank_code: r.bank_code,
    account_no_masked: r.account_no_masked,
    collected_start_date: toStr(r.collected_start_date),
    collected_end_date: toStr(r.collected_end_date),
    unregistered_account_yn: Boolean(r.unregistered_account_yn),
    imported_count: Number(r.imported_count),
    duplicate_skipped_count: Number(r.duplicate_skipped_count),
    created_at: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
  }));
}

/**
 * @concurrency IDEMPOTENT_APPEND
 * 다중 통장/카드 내역 파일을 청크 단위로 검증·중복 대사 후 atomic_expenses 및 transactions에 배치 적재합니다.
 */
export async function processBankStatementBatch(
  pool: Pool,
  input: {
    ledgerId?: string;
    userId?: string;
    files: BankBatchFileInput[];
  },
  actor?: AuditActor,
): Promise<BankBatchProcessResult> {
  const rlsUserId = input.userId ?? actor?.by;
  if (!isUuid(rlsUserId)) {
    throw new UnauthorizedError('통장 배치 적재를 위해 유효한 인증 사용자 ID(UUID)가 필요합니다.');
  }
  return withTransaction(pool, async (client) => {
    await setRlsUserContext(client, rlsUserId.trim());
    const ctx = await resolveUserAndGroupLedger(client, {
      userId: rlsUserId.trim(),
      ledgerId: input.ledgerId,
      actor,
    });
    const audit = buildCreateAudit(actor ?? { by: ctx.userId, sys: 'BANK_BATCH' });

    const fileResults: BankBatchFileResult[] = [];
    let totalImportedCount = 0;
    let totalDuplicateSkippedCount = 0;

    for (const file of input.files) {
      const normalizedHash = crypto
        .createHash('sha256')
        .update(
          JSON.stringify({
            bankCode: file.bankCode,
            accountNoMasked: file.accountNoMasked,
            items: file.items,
          }),
        )
        .digest('hex');

      // 동일 사용자·파일 해시 동시 배치 요청 시 중복 임포트 생성 방지
      await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [
        `bank_import:${ctx.userId}:${normalizedHash}`,
      ]);

      const existingImport = await client.query<{
        import_id: string;
        imported_count: number;
        duplicate_skipped_count: number;
      }>(
        `SELECT import_id::text, imported_count, COALESCE(duplicate_skipped_count, 0) AS duplicate_skipped_count
         FROM public.bank_statement_imports
         WHERE owner_user_id = $1::uuid
           AND source_file_hash = $2
           AND deleted_yn = FALSE
         LIMIT 1`,
        [ctx.userId, normalizedHash],
      );

      if (existingImport.rows[0]) {
        const row = existingImport.rows[0];
        fileResults.push({
          importId: row.import_id,
          bankCode: file.bankCode,
          accountNoMasked: file.accountNoMasked,
          deduplicatedFile: true,
          importedCount: Number(row.imported_count),
          duplicateSkippedCount: Number(row.duplicate_skipped_count),
          createdTransactionIds: [],
        });
        continue;
      }

      const dates = file.items
        .map((it) => it.transactionDate.slice(0, 10))
        .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
        .sort();
      const startDate = dates[0] ?? new Date().toISOString().slice(0, 10);
      const endDate = dates[dates.length - 1] ?? startDate;

      const importInsert = await client.query<{ import_id: string }>(
        `INSERT INTO public.bank_statement_imports (
           owner_user_id, bank_code, account_no_masked,
           collected_start_date, collected_end_date,
           unregistered_account_yn, source_file_hash,
           imported_count, duplicate_skipped_count,
           created_sys, created_by, updated_sys, updated_by
         ) VALUES (
           $1::uuid, $2, $3,
           $4::date, $5::date,
           $6, $7,
           0, 0,
           $8, $9, $10, $11
         )
         RETURNING import_id::text`,
        [
          ctx.userId,
          file.bankCode.trim() || 'BANK',
          file.accountNoMasked.trim() || '****',
          startDate,
          endDate,
          Boolean(file.unregisteredAccount),
          normalizedHash,
          audit.created_sys,
          audit.created_by,
          audit.updated_sys,
          audit.updated_by,
        ],
      );
      const importId = importInsert.rows[0].import_id;

      let importedCount = 0;
      let duplicateSkippedCount = 0;
      const createdTransactionIds: string[] = [];

      // 배치 내 중복도 함께 탐지하기 위한 인메모리 키 세트
      const batchSeenKeys = new Set<string>();

      for (const item of file.items) {
        const deposit = Number(item.depositAmount ?? 0);
        const withdraw = Number(item.withdrawAmount ?? 0);
        const amount = Math.abs(deposit > 0 ? deposit : withdraw);
        if (!Number.isFinite(amount) || amount <= 0) {
          continue;
        }

        const txnType =
          item.inferredType ?? (deposit > 0 ? 'INCOME' : 'EXPENSE');
        const dateKey = item.transactionDate.slice(0, 10);
        const merchant = item.description.trim() || '통장 거래';
        const dedupKey = `${dateKey}|${amount}|${merchant}`;

        let isDuplicate = batchSeenKeys.has(dedupKey);
        let existingTxnId: string | null = null;

        if (!isDuplicate) {
          const dupCheck = await client.query<{ transaction_id: string }>(
            `SELECT transaction_id::text
             FROM public.transactions
             WHERE ledger_id = $1::uuid
               AND deleted_yn = FALSE
               AND txn_occurred_at::date = $2::date
               AND txn_amount = $3
               AND COALESCE(merchant_name, '') = $4
             LIMIT 1`,
            [ctx.ledgerId, dateKey, amount, merchant],
          );
          if (dupCheck.rows[0]) {
            isDuplicate = true;
            existingTxnId = dupCheck.rows[0].transaction_id;
          }
        }

        if (isDuplicate) {
          duplicateSkippedCount += 1;
          if (existingTxnId) {
            await client.query(
              `INSERT INTO public.expense_duplicate_candidates (
                 primary_expense_id, candidate_expense_id, similarity_score,
                 resolution_status_code,
                 created_sys, created_by, updated_sys, updated_by
               ) VALUES ($1::uuid, $2::uuid, 100.00, 'AUTO_SKIPPED', $3, $4, $5, $6)`,
              [
                existingTxnId,
                importId,
                audit.created_sys,
                audit.created_by,
                audit.updated_sys,
                audit.updated_by,
              ],
            );
          }
          continue;
        }

        batchSeenKeys.add(dedupKey);

        const atomicInsert = await client.query<{ atomic_expense_id: string }>(
          `INSERT INTO public.atomic_expenses (
             owner_user_id, import_id, final_amount, merchant_name,
             standard_category_code, payment_method_code, source_type_code,
             occurred_at, reconcile_status_code, allocation_status_code,
             created_sys, created_by, updated_sys, updated_by
           ) VALUES (
             $1::uuid, $2::uuid, $3, $4,
             $5, 'BANK_TRANSFER', 'BANK_BATCH',
             $6::timestamptz, 'MATCHED', 'ALLOCATED',
             $7, $8, $9, $10
           )
           RETURNING atomic_expense_id::text`,
          [
            ctx.userId,
            importId,
            amount,
            merchant,
            item.categoryName?.trim() || '기타',
            item.transactionDate.includes('T')
              ? item.transactionDate
              : `${dateKey}T12:00:00.000Z`,
            audit.created_sys,
            audit.created_by,
            audit.updated_sys,
            audit.updated_by,
          ],
        );

        const txnInsert = await client.query<{ transaction_id: string }>(
          `INSERT INTO public.transactions (
             ledger_id, owner_user_id, txn_type_code, txn_amount,
             merchant_name, category_code, txn_occurred_at,
             asset_transfer_yn, note_text,
             created_sys, created_by, updated_sys, updated_by
           ) VALUES (
             $1::uuid, $2::uuid, $3, $4,
             $5, $6, $7::timestamptz,
             $8, $9,
             $10, $11, $12, $13
           )
           RETURNING transaction_id::text`,
          [
            ctx.ledgerId,
            ctx.userId,
            txnType,
            amount,
            merchant,
            item.categoryName?.trim() || '기타',
            item.transactionDate.includes('T')
              ? item.transactionDate
              : `${dateKey}T12:00:00.000Z`,
            txnType === 'TRANSFER',
            `[통장배치:${file.bankCode}] atomic=${atomicInsert.rows[0].atomic_expense_id}`,
            audit.created_sys,
            audit.created_by,
            audit.updated_sys,
            audit.updated_by,
          ],
        );

        importedCount += 1;
        createdTransactionIds.push(txnInsert.rows[0].transaction_id);
      }

      await client.query(
        `UPDATE public.bank_statement_imports
         SET imported_count = $1,
             duplicate_skipped_count = $2,
             updated_at = CURRENT_TIMESTAMP,
             version = version + 1
         WHERE import_id = $3::uuid`,
        [importedCount, duplicateSkippedCount, importId],
      );

      totalImportedCount += importedCount;
      totalDuplicateSkippedCount += duplicateSkippedCount;
      fileResults.push({
        importId,
        bankCode: file.bankCode,
        accountNoMasked: file.accountNoMasked,
        deduplicatedFile: false,
        importedCount,
        duplicateSkippedCount,
        createdTransactionIds,
      });
    }

    return {
      totalFiles: input.files.length,
      totalImportedCount,
      totalDuplicateSkippedCount,
      files: fileResults,
    };
  });
}
