import {
  buildCreateAudit,
  isUuid,
  type AuditActor,
  type QueryExecutor,
} from '../db/repository';
import { listLedgers } from './ledgerRepository';
import { findOrCreateSocialUser, getLatestActiveUser } from './userRepository';

/**
 * 요청자 UUID 및 기본 GROUP 가계부 UUID를 안전하게 조회/생성합니다.
 * Pool 또는 트랜잭션 PoolClient(QueryExecutor) 모두에서 동작합니다.
 */
export async function resolveUserAndGroupLedger(
  executor: QueryExecutor,
  options?: {
    userId?: string;
    ledgerId?: string;
    actor?: AuditActor;
  },
): Promise<{ userId: string; nickname: string; ledgerId: string }> {
  const activeUser = await getLatestActiveUser(executor);
  let resolvedUserId = isUuid(options?.userId)
    ? options!.userId!.trim()
    : activeUser?.user_id;
  let nickname = activeUser?.nickname ?? '모아보고_기본사용자';

  if (!resolvedUserId) {
    const created = await findOrCreateSocialUser(
      executor,
      { provider: 'KAKAO', nickname },
      options?.actor,
    );
    resolvedUserId = created.user_id;
    nickname = created.nickname;
  }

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
