import {
  buildCreateAudit,
  isUuid,
  type AuditActor,
  type QueryExecutor,
} from '../db/repository';
import { listLedgers } from './ledgerRepository';

/**
 * 요청자 UUID 및 기본 GROUP 가계부 UUID를 안전하게 조회/생성합니다.
 * Pool 또는 트랜잭션 PoolClient(QueryExecutor) 모두에서 동작합니다.
 * 인증된 userId가 없으면 Fail-Closed 원칙에 따라 즉시 거부합니다.
 */
export async function resolveUserAndGroupLedger(
  executor: QueryExecutor,
  options?: {
    userId?: string;
    ledgerId?: string;
    actor?: AuditActor;
  },
): Promise<{ userId: string; nickname: string; ledgerId: string }> {
  if (!isUuid(options?.userId)) {
    throw new Error('UNAUTHORIZED: 유효한 인증 사용자 ID(UUID)가 필요합니다.');
  }
  const resolvedUserId = options!.userId!.trim();
  const nickname = '모아보고_사용자';

  let resolvedLedgerId = isUuid(options?.ledgerId)
    ? options!.ledgerId!.trim()
    : undefined;

  if (!resolvedLedgerId) {
    const ledgers = await listLedgers(executor, resolvedUserId);
    const groupLedger = ledgers.find((l) => l.ledger_type === 'GROUP') ?? ledgers[0];
    resolvedLedgerId = groupLedger?.ledger_id;
  }

  if (!resolvedLedgerId) {
    const audit = buildCreateAudit(options?.actor ?? { by: resolvedUserId });
    const inserted = await executor.query<{ ledger_id: string }>(
      `INSERT INTO public.ledgers (
         owner_user_id, ledger_name, ledger_type_code, period_type_code, sub_type_code,
         created_sys, created_by, updated_sys, updated_by
       ) VALUES ($1, '우리집 생활비', 'GROUP', 'LONG_TERM', 'STANDARD', $2, $3, $4, $5)
       RETURNING ledger_id::text`,
      [
        resolvedUserId,
        audit.created_sys,
        audit.created_by,
        audit.updated_sys,
        audit.updated_by,
      ],
    );
    resolvedLedgerId = inserted.rows[0].ledger_id;
  }

  return {
    userId: resolvedUserId,
    nickname,
    ledgerId: resolvedLedgerId,
  };
}
