import type { Pool } from 'pg';
import type {
  Ledger,
  LedgerRole,
  LedgerType,
  Transaction,
  TransactionType,
} from '../../src/contracts/index';
import {
  buildCreateAudit,
  runWithRls,
  softDeleteById,
  withTransaction,
  type AuditActor,
  type QueryExecutor,
} from '../db/repository';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface LedgerDbRow {
  ledger_id: string;
  owner_user_id: string;
  ledger_name: string;
  ledger_type_code: string;
  sub_type_code: string;
  created_at: Date | string;
  version: number;
}

interface TransactionDbRow {
  transaction_id: string;
  ledger_id: string;
  owner_user_id: string | null;
  txn_type_code: string;
  txn_amount: string | number;
  merchant_name: string | null;
  category_code: string | null;
  txn_occurred_at: Date | string;
  asset_transfer_yn: boolean;
  note_text: string | null;
  created_at: Date | string;
  version: number;
}

export interface PersistedLedger extends Ledger {
  version: number;
}

export interface PersistedTransaction extends Transaction {
  version: number;
}

export class DuplicateTransactionError extends Error {
  readonly code = 'DUPLICATE_SUSPECTED';
  readonly statusCode = 409;
  readonly duplicateId: string;

  constructor(duplicateId: string) {
    super('동일 날짜, 동일 금액, 동일 가맹점의 내역이 이미 존재합니다.');
    this.name = 'DuplicateTransactionError';
    this.duplicateId = duplicateId;
  }
}

function mapLedgerRow(row: LedgerDbRow, role: LedgerRole = 'OWNER'): PersistedLedger {
  return {
    ledger_id: row.ledger_id,
    owner_id: row.owner_user_id,
    ledger_name: row.ledger_name,
    ledger_type: row.ledger_type_code as LedgerType,
    is_instance: row.sub_type_code === 'INSTANCE',
    role,
    created_at:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    version: row.version,
  };
}

function mapTransactionRow(row: TransactionDbRow): PersistedTransaction {
  return {
    transaction_id: row.transaction_id,
    ledger_id: row.ledger_id,
    user_id: row.owner_user_id ?? '',
    transaction_type: row.txn_type_code as TransactionType,
    amount: Number(row.txn_amount),
    merchant_name: row.merchant_name ?? '',
    category_name: row.category_code ?? '기타',
    transaction_date:
      row.txn_occurred_at instanceof Date
        ? row.txn_occurred_at.toISOString()
        : String(row.txn_occurred_at),
    is_asset_transfer: row.asset_transfer_yn,
    created_at:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    note: row.note_text ?? '',
    version: row.version,
  };
}

export async function listLedgers(
  executor: QueryExecutor,
  ownerUserId?: string,
): Promise<PersistedLedger[]> {
  const res = await runWithRls(executor, ownerUserId, (exec) =>
    exec.query<LedgerDbRow>(
      `SELECT ledger_id::text, owner_user_id::text, ledger_name,
              ledger_type_code, sub_type_code, created_at, version
         FROM public.ledgers
        WHERE deleted_yn = FALSE
          AND (
            owner_user_id = $1::uuid
            OR EXISTS (
              SELECT 1
                FROM public.ledger_members lm
               WHERE lm.ledger_id = ledgers.ledger_id
                 AND lm.user_id = $1::uuid
                 AND lm.deleted_yn = FALSE
            )
          )
        ORDER BY created_at DESC`,
      [ownerUserId!.trim()],
    ),
  );
  return res.rows.map((r) => mapLedgerRow(r));
}

export async function createLedger(
  pool: Pool,
  input: {
    owner_id: string;
    owner_name?: string;
    ledger_name: string;
    ledger_type?: LedgerType;
    is_instance?: boolean;
  },
  actor?: AuditActor,
): Promise<PersistedLedger> {
  if (!UUID_REGEX.test(input.owner_id)) {
    throw new Error('유효한 소유자 ID가 아닙니다.');
  }
  const audit = buildCreateAudit(actor ?? { by: input.owner_id });
  const ledgerType = input.ledger_type ?? 'GROUP';
  const subType = input.is_instance ? 'INSTANCE' : 'STANDARD';
  const periodType = input.is_instance ? 'SHORT_TERM' : 'LONG_TERM';

  return withTransaction(pool, async (client) => {
    const ledgerRes = await client.query<LedgerDbRow>(
      `INSERT INTO public.ledgers (
         owner_user_id, ledger_name, ledger_type_code, period_type_code, sub_type_code,
         created_sys, created_by, updated_sys, updated_by
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING ledger_id::text, owner_user_id::text, ledger_name,
                 ledger_type_code, sub_type_code, created_at, version`,
      [
        input.owner_id,
        input.ledger_name.trim(),
        ledgerType,
        periodType,
        subType,
        audit.created_sys,
        audit.created_by,
        audit.updated_sys,
        audit.updated_by,
      ],
    );
    const created = ledgerRes.rows[0];

    await client.query(
      `INSERT INTO public.ledger_members (
         ledger_id, user_id, member_name, role_code,
         created_sys, created_by, updated_sys, updated_by
       ) VALUES ($1, $2, $3, 'OWNER', $4, $5, $6, $7)`,
      [
        created.ledger_id,
        input.owner_id,
        input.owner_name?.trim() || '소유자',
        audit.created_sys,
        audit.created_by,
        audit.updated_sys,
        audit.updated_by,
      ],
    );

    return mapLedgerRow(created, 'OWNER');
  }, input.owner_id);
}

export async function listTransactions(
  executor: QueryExecutor,
  ledgerId: string,
  userId?: string,
): Promise<PersistedTransaction[]> {
  if (!UUID_REGEX.test(ledgerId)) {
    return [];
  }
  const res = await runWithRls(executor, userId, (exec) =>
    exec.query<TransactionDbRow>(
      `SELECT transaction_id::text, ledger_id::text, owner_user_id::text,
              txn_type_code, txn_amount, merchant_name, category_code,
              txn_occurred_at, asset_transfer_yn, note_text, created_at, version
         FROM public.transactions
        WHERE ledger_id = $1 AND deleted_yn = FALSE
        ORDER BY txn_occurred_at DESC`,
      [ledgerId],
    ),
  );
  return res.rows.map(mapTransactionRow);
}

export async function createTransaction(
  executor: QueryExecutor,
  input: {
    ledger_id: string;
    user_id?: string;
    transaction_type?: TransactionType;
    amount: number;
    merchant_name: string;
    category_name?: string;
    transaction_date?: string;
    is_asset_transfer?: boolean;
    note?: string;
    force?: boolean;
  },
  actor?: AuditActor,
): Promise<PersistedTransaction> {
  if (!UUID_REGEX.test(input.ledger_id)) {
    throw new Error('유효한 가계부 ID가 아닙니다.');
  }
  const occurredAt = input.transaction_date ? new Date(input.transaction_date) : new Date();
  const dateStr = occurredAt.toISOString().slice(0, 10);
  const amountNum = Number(input.amount);
  const merchant = input.merchant_name.trim();

  const ownerUserId =
    input.user_id && UUID_REGEX.test(input.user_id) ? input.user_id : null;
  const audit = buildCreateAudit(actor ?? { by: ownerUserId ?? 'SYSTEM' });

  return runWithRls(executor, input.user_id, async (exec) => {
    if (!input.force) {
      const dupRes = await exec.query<{ transaction_id: string }>(
        `SELECT transaction_id::text
           FROM public.transactions
          WHERE ledger_id = $1
            AND deleted_yn = FALSE
            AND txn_amount = $2
            AND LOWER(TRIM(COALESCE(merchant_name, ''))) = LOWER($3)
            AND TO_CHAR(txn_occurred_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') = $4
          LIMIT 1`,
        [input.ledger_id, amountNum, merchant, dateStr],
      );
      if (dupRes.rows[0]) {
        throw new DuplicateTransactionError(dupRes.rows[0].transaction_id);
      }
    }

    const inserted = await exec.query<TransactionDbRow>(
      `INSERT INTO public.transactions (
         ledger_id, owner_user_id, txn_type_code, txn_amount,
         merchant_name, category_code, txn_occurred_at,
         asset_transfer_yn, note_text,
         created_sys, created_by, updated_sys, updated_by
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING transaction_id::text, ledger_id::text, owner_user_id::text,
                 txn_type_code, txn_amount, merchant_name, category_code,
                 txn_occurred_at, asset_transfer_yn, note_text, created_at, version`,
      [
        input.ledger_id,
        ownerUserId,
        input.transaction_type ?? 'EXPENSE',
        amountNum,
        merchant,
        input.category_name?.trim() || '기타',
        occurredAt.toISOString(),
        Boolean(input.is_asset_transfer),
        input.note ?? '',
        audit.created_sys,
        audit.created_by,
        audit.updated_sys,
        audit.updated_by,
      ],
    );

    return mapTransactionRow(inserted.rows[0]);
  });
}

/**
 * @concurrency OPTIMISTIC_LOCK (table: transactions)
 */
export async function softDeleteTransaction(
  executor: QueryExecutor,
  transactionId: string,
  actorId?: string,
  expectedVersion?: number,
): Promise<boolean> {
  if (!UUID_REGEX.test(transactionId)) {
    return false;
  }
  return runWithRls(executor, actorId, (exec) =>
    softDeleteById(
      exec,
      'public.transactions',
      'transaction_id',
      transactionId,
      { by: actorId ?? 'SYSTEM' },
      expectedVersion,
    ),
  );
}
