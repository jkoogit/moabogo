import type { Pool } from 'pg';
import type { MoaAllowance, MoaLoan } from '../../src/contracts/index';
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
import { createTransaction } from './ledgerRepository';
import { findOrCreateSocialUser } from './userRepository';

type RepaymentEntry = MoaLoan['repayments'][number];

export interface PersistedMoaAllowance extends MoaAllowance {
  version: number;
}

export interface PersistedMoaLoan extends MoaLoan {
  version: number;
}

interface AllowanceDbRow {
  allowance_id: string;
  requester_user_id: string;
  requester_name: string | null;
  approver_user_id: string | null;
  approver_name: string | null;
  payout_ledger_id: string | null;
  request_amount: string | number;
  reason_text: string | null;
  status_code: string;
  linked_transaction_id: string | null;
  created_at: Date | string;
  updated_at: Date | string;
  updated_sys: string;
  version: number;
}

interface LoanDbRow {
  loan_id: string;
  lender_user_id: string;
  lender_name: string | null;
  borrower_user_id: string;
  borrower_name: string | null;
  linked_ledger_id: string | null;
  principal_amount: string | number;
  remaining_amount: string | number;
  due_date: Date | string;
  status_code: string;
  repay_history_json: RepaymentEntry[];
  created_at: Date | string;
  version: number;
}

function mapAllowanceRow(row: AllowanceDbRow): PersistedMoaAllowance {
  const isPaid = row.status_code === 'PAID';
  const paymentMethod = row.updated_sys?.startsWith('PAY:')
    ? row.updated_sys.slice(4)
    : undefined;
  return {
    allowance_id: row.allowance_id,
    requester_id: row.requester_user_id,
    requester_name: row.requester_name || '가족구성원',
    approver_id: row.approver_user_id ?? '',
    approver_name: row.approver_name || '보호자',
    amount: Number(row.request_amount),
    reason: row.reason_text ?? '',
    status: (row.status_code as MoaAllowance['status']) || 'REQUESTED',
    created_at:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    paid_at: isPaid
      ? row.updated_at instanceof Date
        ? row.updated_at.toISOString()
        : String(row.updated_at)
      : undefined,
    payment_method: paymentMethod as MoaAllowance['payment_method'],
    version: row.version,
  };
}

function mapLoanRow(row: LoanDbRow): PersistedMoaLoan {
  const dueDate =
    row.due_date instanceof Date
      ? row.due_date.toISOString().slice(0, 10)
      : String(row.due_date).slice(0, 10);
  return {
    loan_id: row.loan_id,
    lender_id: row.lender_user_id,
    lender_name: row.lender_name || '채권자',
    borrower_id: row.borrower_user_id,
    borrower_name: row.borrower_name || '차용인',
    amount: Number(row.principal_amount),
    remaining_amount: Number(row.remaining_amount),
    due_date: dueDate,
    status: (row.status_code as MoaLoan['status']) || 'ACTIVE',
    created_at:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    repayments: Array.isArray(row.repay_history_json) ? row.repay_history_json : [],
    version: row.version,
  };
}

async function resolveDefaultUserAndGroupLedger(
  executor: QueryExecutor,
  userId?: string,
): Promise<{ userId: string; nickname: string; ledgerId: string }> {
  return resolveUserAndGroupLedger(executor, { userId });
}

/**
 * @concurrency IDEMPOTENT_APPEND (read-only)
 * 모아용돈 요청 목록을 조회합니다.
 */
export async function listAllowances(
  executor: QueryExecutor,
  userId?: string,
): Promise<PersistedMoaAllowance[]> {
  const res = await runWithRls(executor, userId, (exec) =>
    exec.query<AllowanceDbRow>(
      `SELECT a.allowance_id::text, a.requester_user_id::text,
              req_u.nickname_name AS requester_name,
              a.approver_user_id::text,
              app_u.nickname_name AS approver_name,
              a.payout_ledger_id::text, a.request_amount, a.reason_text,
              a.status_code, a.linked_transaction_id::text,
              a.created_at, a.updated_at, a.updated_sys, a.version
         FROM public.moa_allowances a
         LEFT JOIN public.users req_u ON req_u.user_id = a.requester_user_id
         LEFT JOIN public.users app_u ON app_u.user_id = a.approver_user_id
        WHERE a.deleted_yn = FALSE
        ORDER BY a.created_at DESC`,
    ),
  );
  return res.rows.map(mapAllowanceRow);
}

/**
 * @concurrency IDEMPOTENT_APPEND
 * 새 모아용돈 요청을 생성합니다.
 */
export async function requestAllowance(
  executor: QueryExecutor,
  input: {
    amount: number;
    reason: string;
    requester_name?: string;
    requester_user_id?: string;
    approver_user_id?: string;
  },
  actor?: AuditActor,
): Promise<PersistedMoaAllowance> {
  const rlsUserId = isUuid(input.approver_user_id)
    ? input.approver_user_id.trim()
    : input.requester_user_id;
  const reqAmount = Number(input.amount);
  if (!Number.isFinite(reqAmount) || reqAmount <= 0) {
    throw new DomainConflictError('INVALID_ALLOWANCE_AMOUNT', '용돈 요청 금액은 0보다 큰 유한한 숫자여야 합니다.');
  }
  return runWithRls(executor, rlsUserId, async (exec) => {
    const ctx = await resolveDefaultUserAndGroupLedger(exec, rlsUserId);
  let requesterId = isUuid(input.requester_user_id)
    ? input.requester_user_id.trim()
    : undefined;
  let requesterName = input.requester_name?.trim() || '가명_자녀03';

  if (!requesterId) {
    const reqUser = await findOrCreateSocialUser(exec, {
      provider: 'GUEST',
      nickname: requesterName,
      email: `${requesterName}@guest.moabogo.local`,
    });
    requesterId = reqUser.user_id;
    requesterName = reqUser.nickname;
  }

  const audit = buildCreateAudit(actor ?? { by: requesterId });
  const res = await exec.query<AllowanceDbRow>(
    `INSERT INTO public.moa_allowances (
       requester_user_id, approver_user_id, payout_ledger_id,
       request_amount, reason_text, status_code,
       created_sys, created_by, updated_sys, updated_by
     ) VALUES ($1, $2, $3, $4, $5, 'REQUESTED', $6, $7, $8, $9)
     RETURNING allowance_id::text, requester_user_id::text,
               $10::text AS requester_name,
               approver_user_id::text,
               $11::text AS approver_name,
               payout_ledger_id::text, request_amount, reason_text,
               status_code, linked_transaction_id::text,
               created_at, updated_at, updated_sys, version`,
    [
      requesterId,
      ctx.userId,
      ctx.ledgerId,
      Number(input.amount),
      input.reason.trim(),
      audit.created_sys,
      audit.created_by,
      audit.updated_sys,
      audit.updated_by,
      requesterName,
      ctx.nickname,
    ],
  );
  return mapAllowanceRow(res.rows[0]);
  });
}

/**
 * @concurrency PESSIMISTIC_FOR_UPDATE (parent: moa_allowances)
 * 용돈을 지급 완료(PAID) 처리하고 가족 내부 자산이동 거래(asset_transfer_yn=TRUE)를 원자적으로 생성합니다.
 */
export async function payAllowance(
  pool: Pool,
  allowanceId: string,
  input: { payment_method?: string; approver_user_id?: string },
  actor?: AuditActor,
): Promise<PersistedMoaAllowance | null> {
  if (!isUuid(allowanceId)) {
    return null;
  }
  const rlsUserId = input.approver_user_id ?? actor?.by;
  if (!isUuid(rlsUserId)) {
    throw new UnauthorizedError('용돈 지급 처리를 위해 유효한 인증 사용자 ID(UUID)가 필요합니다.');
  }

  return withTransaction(pool, async (client) => {
    const locked = await lockForUpdate<{
      allowance_id: string;
      requester_user_id: string;
      approver_user_id: string | null;
      payout_ledger_id: string | null;
      request_amount: string | number;
      reason_text: string | null;
      status_code: string;
    }>(
      client,
      'public.moa_allowances',
      'allowance_id',
      allowanceId,
      'allowance_id::text, requester_user_id::text, approver_user_id::text, payout_ledger_id::text, request_amount, reason_text, status_code',
    );
    if (!locked) {
      return null;
    }
    if (locked.status_code === 'PAID') {
      throw new DomainConflictError(
        'ALLOWANCE_ALREADY_PAID',
        '이미 지급 완료된 용돈 요청입니다.',
      );
    }

    const ctx = await resolveDefaultUserAndGroupLedger(
      client,
      input.approver_user_id ?? locked.approver_user_id ?? undefined,
    );
    const reqUserRes = await client.query<{ nickname_name: string }>(
      `SELECT nickname_name FROM public.users WHERE user_id = $1`,
      [locked.requester_user_id],
    );
    const requesterName = reqUserRes.rows[0]?.nickname_name ?? '가족구성원';
    const paymentMethod = input.payment_method?.trim() || 'TOSS';

    const tx = await createTransaction(
      client,
      {
        ledger_id: locked.payout_ledger_id ?? ctx.ledgerId,
        user_id: ctx.userId,
        transaction_type: 'TRANSFER',
        amount: Number(locked.request_amount),
        merchant_name: `${requesterName} 용돈 지급 (${paymentMethod})`,
        category_name: '가족 내부 이동',
        transaction_date: new Date().toISOString(),
        is_asset_transfer: true,
        note: `모아용돈 지급 완료: ${locked.reason_text ?? ''}`,
      },
      actor ?? { by: ctx.userId },
    );

    const audit = buildUpdateAudit(actor ?? { sys: `PAY:${paymentMethod}`, by: ctx.userId });
    const updated = await client.query<AllowanceDbRow>(
      `UPDATE public.moa_allowances
          SET status_code = 'PAID',
              approver_user_id = COALESCE(approver_user_id, $1),
              linked_transaction_id = $2,
              updated_sys = $3,
              updated_by = $4,
              version = version + 1
        WHERE allowance_id = $5 AND deleted_yn = FALSE
      RETURNING allowance_id::text, requester_user_id::text,
                $6::text AS requester_name,
                approver_user_id::text,
                $7::text AS approver_name,
                payout_ledger_id::text, request_amount, reason_text,
                status_code, linked_transaction_id::text,
                created_at, updated_at, updated_sys, version`,
      [
        ctx.userId,
        tx.transaction_id,
        `PAY:${paymentMethod}`,
        audit.updated_by,
        allowanceId,
        requesterName,
        ctx.nickname,
      ],
    );

    return mapAllowanceRow(updated.rows[0]);
  }, rlsUserId.trim());
}

/**
 * @concurrency IDEMPOTENT_APPEND (read-only)
 * 모아빌림 대여 내역 목록을 조회합니다.
 */
export async function listLoans(
  executor: QueryExecutor,
  userId?: string,
): Promise<PersistedMoaLoan[]> {
  const res = await runWithRls(executor, userId, (exec) =>
    exec.query<LoanDbRow>(
      `SELECT l.loan_id::text, l.lender_user_id::text,
              lu.nickname_name AS lender_name,
              l.borrower_user_id::text,
              bu.nickname_name AS borrower_name,
              l.linked_ledger_id::text,
              l.principal_amount, l.remaining_amount, l.due_date,
              l.status_code, l.repay_history_json, l.created_at, l.version
         FROM public.moa_loans l
         LEFT JOIN public.users lu ON lu.user_id = l.lender_user_id
         LEFT JOIN public.users bu ON bu.user_id = l.borrower_user_id
        WHERE l.deleted_yn = FALSE
        ORDER BY l.created_at DESC`,
    ),
  );
  return res.rows.map(mapLoanRow);
}

/**
 * @concurrency PESSIMISTIC_FOR_UPDATE (parent: ledgers)
 * 새 사적 대여를 등록하고 자산 이동 거래(asset_transfer_yn=TRUE)를 함께 기록합니다.
 */
export async function createLoan(
  pool: Pool,
  input: {
    borrower_name: string;
    amount: number;
    due_date: string;
    note?: string;
    lender_user_id?: string;
    ledger_id?: string;
  },
  actor?: AuditActor,
): Promise<PersistedMoaLoan> {
  const rlsUserId = input.lender_user_id ?? actor?.by;
  if (!isUuid(rlsUserId)) {
    throw new UnauthorizedError('사적 대여 등록을 위해 유효한 인증 사용자 ID(UUID)가 필요합니다.');
  }
  const loanAmount = Number(input.amount);
  if (!Number.isFinite(loanAmount) || loanAmount <= 0) {
    throw new DomainConflictError('INVALID_LOAN_AMOUNT', '대여 금액은 0보다 큰 유한한 숫자여야 합니다.');
  }
  return withTransaction(pool, async (client) => {
    const ctx = await resolveDefaultUserAndGroupLedger(client, input.lender_user_id);
    const ledgerId = isUuid(input.ledger_id) ? input.ledger_id.trim() : ctx.ledgerId;
    await lockForUpdate(client, 'public.ledgers', 'ledger_id', ledgerId, 'ledger_id');
    const borrowerName = input.borrower_name.trim();

    const borrowerUser = await findOrCreateSocialUser(client, {
      provider: 'GUEST',
      nickname: borrowerName,
      email: `${borrowerName}@borrower.moabogo.local`,
    });

    const amount = Number(input.amount);
    const audit = buildCreateAudit(actor ?? { by: ctx.userId });

    const inserted = await client.query<LoanDbRow>(
      `INSERT INTO public.moa_loans (
         lender_user_id, borrower_user_id, linked_ledger_id,
         principal_amount, remaining_amount, due_date, status_code, repay_history_json,
         created_sys, created_by, updated_sys, updated_by
       ) VALUES ($1, $2, $3, $4, $4, $5::date, 'ACTIVE', '[]'::jsonb, $6, $7, $8, $9)
       RETURNING loan_id::text, lender_user_id::text,
                 $10::text AS lender_name,
                 borrower_user_id::text,
                 $11::text AS borrower_name,
                 linked_ledger_id::text,
                 principal_amount, remaining_amount, due_date,
                 status_code, repay_history_json, created_at, version`,
      [
        ctx.userId,
        borrowerUser.user_id,
        ledgerId,
        amount,
        input.due_date,
        audit.created_sys,
        audit.created_by,
        audit.updated_sys,
        audit.updated_by,
        ctx.nickname,
        borrowerName,
      ],
    );

    await createTransaction(
      client,
      {
        ledger_id: ledgerId,
        user_id: ctx.userId,
        transaction_type: 'TRANSFER',
        amount,
        merchant_name: `[모아빌림] ${borrowerName} 대여`,
        category_name: '자산 이동 / 채권·부채',
        transaction_date: new Date().toISOString(),
        is_asset_transfer: true,
        note: input.note?.trim() || `만기 변제 예정일: ${input.due_date}`,
      },
      actor ?? { by: ctx.userId },
    );

    return mapLoanRow(inserted.rows[0]);
  }, rlsUserId.trim());
}

/**
 * @concurrency PESSIMISTIC_FOR_UPDATE (parent: moa_loans)
 * 대여금을 상환 처리하고 잔여 원금 차감 및 자산 회수 거래를 원자적으로 기록합니다.
 */
export async function repayLoan(
  pool: Pool,
  loanId: string,
  input: { amount: number; note?: string },
  actor?: AuditActor,
  userId?: string,
): Promise<PersistedMoaLoan | null> {
  if (!isUuid(loanId)) {
    return null;
  }
  const rlsUserId = userId ?? actor?.by;
  if (!isUuid(rlsUserId)) {
    throw new UnauthorizedError('대여 상환 처리를 위해 유효한 인증 사용자 ID(UUID)가 필요합니다.');
  }

  return withTransaction(pool, async (client) => {
    const locked = await lockForUpdate<{
      loan_id: string;
      lender_user_id: string;
      borrower_user_id: string;
      linked_ledger_id: string | null;
      principal_amount: string | number;
      remaining_amount: string | number;
      due_date: Date | string;
      status_code: string;
      repay_history_json: RepaymentEntry[];
    }>(
      client,
      'public.moa_loans',
      'loan_id',
      loanId,
      'loan_id::text, lender_user_id::text, borrower_user_id::text, linked_ledger_id::text, principal_amount, remaining_amount, due_date, status_code, repay_history_json',
    );
    if (!locked) {
      return null;
    }

    const currentRemaining = Number(locked.remaining_amount);
    if (locked.status_code === 'FULLY_PAID' || currentRemaining <= 0) {
      throw new DomainConflictError(
        'LOAN_ALREADY_FULLY_PAID',
        '이미 전액 상환 완료된 대여 건입니다.',
      );
    }

    const requestedAmt = Number(input.amount);
    if (!Number.isFinite(requestedAmt) || requestedAmt <= 0) {
      throw new DomainConflictError(
        'INVALID_REPAY_AMOUNT',
        '상환 금액은 0보다 커야 합니다.',
      );
    }

    const payAmt = Math.min(requestedAmt, currentRemaining);
    const nextRemaining = Math.max(0, currentRemaining - payAmt);
    const nextStatus = nextRemaining <= 0 ? 'FULLY_PAID' : 'PARTIAL_PAID';
    const nextHistory: RepaymentEntry[] = [
      ...(Array.isArray(locked.repay_history_json) ? locked.repay_history_json : []),
      {
        date: new Date().toISOString().slice(0, 10),
        amount: payAmt,
        note: input.note?.trim() || '상환금 입금',
      },
    ];

    const namesRes = await client.query<{ user_id: string; nickname_name: string }>(
      `SELECT user_id::text, nickname_name FROM public.users WHERE user_id = ANY($1::uuid[])`,
      [[locked.lender_user_id, locked.borrower_user_id]],
    );
    const nameMap = new Map(namesRes.rows.map((r) => [r.user_id, r.nickname_name]));
    const lenderName = nameMap.get(locked.lender_user_id) ?? '채권자';
    const borrowerName = nameMap.get(locked.borrower_user_id) ?? '차용인';

    const ctx = await resolveDefaultUserAndGroupLedger(client, locked.lender_user_id);
    await createTransaction(
      client,
      {
        ledger_id: locked.linked_ledger_id ?? ctx.ledgerId,
        user_id: locked.lender_user_id,
        transaction_type: 'TRANSFER',
        amount: payAmt,
        merchant_name: `[모아빌림 상환] ${borrowerName}`,
        category_name: '자산 회수 / 채권 회수',
        transaction_date: new Date().toISOString(),
        is_asset_transfer: true,
        note: `대여금 상환 (잔여: ${nextRemaining.toLocaleString()}원)`,
      },
      actor ?? { by: locked.lender_user_id },
    );

    const audit = buildUpdateAudit(actor ?? { by: locked.lender_user_id });
    const updated = await client.query<LoanDbRow>(
      `UPDATE public.moa_loans
          SET remaining_amount = $1,
              status_code = $2,
              repay_history_json = $3::jsonb,
              updated_sys = $4,
              updated_by = $5,
              version = version + 1
        WHERE loan_id = $6 AND deleted_yn = FALSE
      RETURNING loan_id::text, lender_user_id::text,
                $7::text AS lender_name,
                borrower_user_id::text,
                $8::text AS borrower_name,
                linked_ledger_id::text,
                principal_amount, remaining_amount, due_date,
                status_code, repay_history_json, created_at, version`,
      [
        nextRemaining,
        nextStatus,
        JSON.stringify(nextHistory),
        audit.updated_sys,
        audit.updated_by,
        loanId,
        lenderName,
        borrowerName,
      ],
    );

    return mapLoanRow(updated.rows[0]);
  }, rlsUserId.trim());
}
