import type { Pool } from 'pg';
import type {
  LedgerBindingOption,
  StandaloneEvent,
  StandaloneEventParticipant,
  StandaloneEventType,
  Transaction,
} from '../../src/contracts/index';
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

interface EventDbRow {
  event_id: string;
  owner_user_id: string | null;
  event_type_code: string;
  event_title: string;
  total_amount: string | number;
  binding_option_code: string;
  created_at: Date | string;
}

interface ParticipantDbRow {
  participant_id: string;
  event_id: string;
  user_id: string | null;
  guest_id: string | null;
  guest_name: string | null;
  due_amount: string | number;
  settled_yn: boolean;
  mapped_yn: boolean;
}

interface TransactionInsertRow {
  transaction_id: string;
  ledger_id: string;
  user_id: string;
  transaction_type_code: string;
  amount: string | number;
  merchant_name: string | null;
  category_name: string | null;
  occurred_at: Date | string;
  is_asset_transfer_yn: boolean;
  created_at: Date | string;
  note_text: string | null;
}

function toIsoString(val: Date | string): string {
  return val instanceof Date ? val.toISOString() : String(val);
}

function mapParticipantRow(row: ParticipantDbRow): StandaloneEventParticipant {
  const isGuest = Boolean(row.guest_id) || !row.user_id;
  return {
    participant_id: row.participant_id,
    user_id: row.user_id ?? undefined,
    name: row.guest_name ?? '참가자',
    is_guest: isGuest,
    amount_due: Number(row.due_amount),
    is_settled: Boolean(row.settled_yn),
    is_mapped: Boolean(row.mapped_yn),
  };
}

function mapTransactionRow(row: TransactionInsertRow): Transaction {
  return {
    transaction_id: row.transaction_id,
    ledger_id: row.ledger_id,
    user_id: row.user_id,
    transaction_type: row.transaction_type_code as Transaction['transaction_type'],
    amount: Number(row.amount),
    merchant_name: row.merchant_name ?? '',
    category_name: row.category_name ?? '모임/정산',
    transaction_date: toIsoString(row.occurred_at),
    is_asset_transfer: Boolean(row.is_asset_transfer_yn),
    created_at: toIsoString(row.created_at),
    note: row.note_text ?? undefined,
  };
}

/**
 * @concurrency IDEMPOTENT_APPEND (read-only)
 * 독립 정산 이벤트 및 참가자 목록을 조회합니다.
 */
export async function listStandaloneEvents(
  executor: QueryExecutor,
  ownerUserId?: string,
): Promise<StandaloneEvent[]> {
  return runWithRls(executor, ownerUserId, async (exec) => {
    const eventsRes = await exec.query<EventDbRow>(
      `SELECT event_id::text, owner_user_id::text, event_type_code, event_title,
              total_amount, binding_option_code, created_at
       FROM public.standalone_events
       WHERE deleted_yn = FALSE
         AND owner_user_id = $1::uuid
       ORDER BY created_at DESC`,
      [ownerUserId!.trim()],
    );

    if (eventsRes.rows.length === 0) {
      return [];
    }

    const eventIds = eventsRes.rows.map((r) => r.event_id);
    const participantsRes = await exec.query<ParticipantDbRow>(
      `SELECT participant_id::text, event_id::text, user_id::text,
              guest_id, guest_name, due_amount, settled_yn, mapped_yn
       FROM public.event_participants
       WHERE event_id = ANY($1::uuid[])
         AND deleted_yn = FALSE
       ORDER BY created_at ASC`,
      [eventIds],
    );

    const byEvent = new Map<string, StandaloneEventParticipant[]>();
    for (const row of participantsRes.rows) {
      const list = byEvent.get(row.event_id) ?? [];
      list.push(mapParticipantRow(row));
      byEvent.set(row.event_id, list);
    }

    return eventsRes.rows.map((row) => {
      const participants = byEvent.get(row.event_id) ?? [];
      return {
        event_id: row.event_id,
        created_by: row.owner_user_id ?? '',
        event_type: row.event_type_code as StandaloneEventType,
        event_title: row.event_title,
        total_amount: Number(row.total_amount),
        binding_option: row.binding_option_code as LedgerBindingOption,
        has_guests: participants.some((p) => p.is_guest),
        created_at: toIsoString(row.created_at),
        participants,
      };
    });
  });
}

export interface CreateStandaloneEventInput {
  event_type?: StandaloneEventType;
  event_title: string;
  total_amount: number;
  binding_option?: LedgerBindingOption;
  userId?: string;
  ledgerId?: string;
  participants: Array<{
    user_id?: string;
    name: string;
    is_guest?: boolean;
  }>;
}

/**
 * @concurrency PESSIMISTIC_FOR_UPDATE
 * 독립 1/N 정산 이벤트를 생성하고 AUTO_LINK 시 가계부 거래를 단일 트랜잭션으로 등록합니다.
 */
export async function createStandaloneEventSettlement(
  pool: Pool,
  input: CreateStandaloneEventInput,
  actor?: AuditActor,
): Promise<StandaloneEvent> {
  const rlsUserId = input.userId ?? actor?.by;
  if (!isUuid(rlsUserId)) {
    throw new UnauthorizedError('정산 이벤트 생성을 위해 유효한 인증 사용자 ID(UUID)가 필요합니다.');
  }
  const totalAmount = Number(input.total_amount);
  if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
    throw new DomainConflictError('INVALID_EVENT_AMOUNT', '정산 총액은 0보다 큰 유한한 숫자여야 합니다.');
  }
  if (!Array.isArray(input.participants) || input.participants.length === 0) {
    throw new DomainConflictError('INVALID_PARTICIPANTS', '정산 참가자가 1명 이상 필요합니다.');
  }
  return withTransaction(pool, async (client) => {
    const ctx = await resolveUserAndGroupLedger(client, {
      userId: input.userId,
      ledgerId: input.ledgerId,
      actor,
    });
    const audit = buildCreateAudit(actor ?? { by: ctx.userId });
    const eventType = input.event_type ?? 'SETTLEMENT_1_N';
    const bindingOption = input.binding_option ?? 'ASK_AFTER';

    const eventRes = await client.query<EventDbRow>(
      `INSERT INTO public.standalone_events (
         owner_user_id, event_type_code, event_title, total_amount, binding_option_code,
         created_sys, created_by, updated_sys, updated_by
       ) VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING event_id::text, owner_user_id::text, event_type_code,
                 event_title, total_amount, binding_option_code, created_at`,
      [
        ctx.userId,
        eventType,
        input.event_title,
        Number(input.total_amount),
        bindingOption,
        audit.created_sys,
        audit.created_by,
        audit.updated_sys,
        audit.updated_by,
      ],
    );
    const eventRow = eventRes.rows[0];
    const splitAmount = Math.round(Number(input.total_amount) / input.participants.length);

    const insertedParticipants: StandaloneEventParticipant[] = [];
    for (let idx = 0; idx < input.participants.length; idx++) {
      const p = input.participants[idx];
      const isGuest = Boolean(p.is_guest);
      const participantUserId =
        !isGuest && isUuid(p.user_id)
          ? p.user_id!.trim()
          : !isGuest
            ? ctx.userId
            : null;
      const guestId = isGuest ? `guest-${idx + 1}` : null;
      const isSettled = Boolean(participantUserId && participantUserId === ctx.userId);
      const isMapped = !isGuest;

      const pRes = await client.query<ParticipantDbRow>(
        `INSERT INTO public.event_participants (
           event_id, user_id, guest_id, guest_name, due_amount, settled_yn, mapped_yn,
           created_sys, created_by, updated_sys, updated_by
         ) VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING participant_id::text, event_id::text, user_id::text,
                   guest_id, guest_name, due_amount, settled_yn, mapped_yn`,
        [
          eventRow.event_id,
          participantUserId,
          guestId,
          p.name,
          splitAmount,
          isSettled,
          isMapped,
          audit.created_sys,
          audit.created_by,
          audit.updated_sys,
          audit.updated_by,
        ],
      );
      insertedParticipants.push(mapParticipantRow(pRes.rows[0]));
    }

    const hasGuests = insertedParticipants.some((p) => p.is_guest);
    if (bindingOption === 'AUTO_LINK' && !hasGuests) {
      await lockForUpdate(client, 'public.ledgers', 'ledger_id', ctx.ledgerId, 'ledger_id');
      await client.query(
        `INSERT INTO public.transactions (
           ledger_id, user_id, transaction_type_code, amount,
           merchant_name, category_name, occurred_at, is_asset_transfer_yn, note_text,
           created_sys, created_by, updated_sys, updated_by
         ) VALUES ($1::uuid, $2::uuid, 'EXPENSE', $3, $4, '모임/정산', CURRENT_TIMESTAMP, FALSE, $5, $6, $7, $8, $9)`,
        [
          ctx.ledgerId,
          ctx.userId,
          Number(input.total_amount),
          input.event_title,
          `[자동 연동] ${input.event_title} (${input.participants.length}인 분할)`,
          audit.created_sys,
          audit.created_by,
          audit.updated_sys,
          audit.updated_by,
        ],
      );
    }

    return {
      event_id: eventRow.event_id,
      created_by: eventRow.owner_user_id ?? ctx.userId,
      event_type: eventRow.event_type_code as StandaloneEventType,
      event_title: eventRow.event_title,
      total_amount: Number(eventRow.total_amount),
      binding_option: eventRow.binding_option_code as LedgerBindingOption,
      has_guests: hasGuests,
      created_at: toIsoString(eventRow.created_at),
      participants: insertedParticipants,
    };
  }, rlsUserId.trim());
}

/**
 * @concurrency PESSIMISTIC_FOR_UPDATE
 * 이벤트 행을 잠근 뒤 참가자의 정산 완료 여부를 토글합니다.
 */
export async function toggleParticipantSettlement(
  pool: Pool,
  eventId: string,
  participantId: string,
  actor?: AuditActor,
  userId?: string,
): Promise<StandaloneEventParticipant | null> {
  if (!isUuid(eventId) || !isUuid(participantId)) {
    return null;
  }
  const rlsUserId = userId ?? actor?.by;
  if (!isUuid(rlsUserId)) {
    throw new UnauthorizedError('참여자 정산 토글을 위해 유효한 인증 사용자 ID(UUID)가 필요합니다.');
  }

  return withTransaction(pool, async (client) => {
    const locked = await lockForUpdate(
      client,
      'public.standalone_events',
      'event_id',
      eventId,
      'event_id::text, owner_user_id::text',
    );
    if (!locked) {
      return null;
    }

    const audit = buildUpdateAudit(
      actor ?? { by: String(locked.owner_user_id ?? 'SYSTEM') },
    );

    const updated = await client.query<ParticipantDbRow>(
      `UPDATE public.event_participants
       SET settled_yn = NOT settled_yn,
           updated_sys = $1,
           updated_at = CURRENT_TIMESTAMP,
           updated_by = $2,
           version = version + 1
       WHERE event_id = $3::uuid
         AND participant_id = $4::uuid
         AND deleted_yn = FALSE
       RETURNING participant_id::text, event_id::text, user_id::text,
                 guest_id, guest_name, due_amount, settled_yn, mapped_yn`,
      [audit.updated_sys, audit.updated_by, eventId, participantId],
    );

    return updated.rows[0] ? mapParticipantRow(updated.rows[0]) : null;
  }, rlsUserId.trim());
}

/**
 * @concurrency PESSIMISTIC_FOR_UPDATE
 * 독립 이벤트 정산 내역 중 정식 회원을 선택해 가계부 지출 거래로 수동 연동합니다.
 */
export async function linkEventToLedger(
  pool: Pool,
  input: {
    eventId: string;
    ledgerId?: string;
    participantIds?: string[];
    userId?: string;
  },
  actor?: AuditActor,
): Promise<{ transaction: Transaction; linked_count: number } | null> {
  if (!isUuid(input.eventId)) {
    return null;
  }
  const rlsUserId = input.userId ?? actor?.by;
  if (!isUuid(rlsUserId)) {
    throw new UnauthorizedError('이벤트 가계부 연동을 위해 유효한 인증 사용자 ID(UUID)가 필요합니다.');
  }

  return withTransaction(pool, async (client) => {
    const locked = await lockForUpdate(
      client,
      'public.standalone_events',
      'event_id',
      input.eventId,
      'event_id::text, owner_user_id::text, event_title, total_amount',
    );
    if (!locked) {
      return null;
    }

    const ctx = await resolveUserAndGroupLedger(client, {
      userId: input.userId ?? (locked.owner_user_id ? String(locked.owner_user_id) : undefined),
      ledgerId: input.ledgerId,
      actor,
    });

    const pRes = await client.query<ParticipantDbRow>(
      `SELECT participant_id::text, event_id::text, user_id::text,
              guest_id, guest_name, due_amount, settled_yn, mapped_yn
       FROM public.event_participants
       WHERE event_id = $1::uuid
         AND deleted_yn = FALSE`,
      [input.eventId],
    );

    const requestedIds = Array.isArray(input.participantIds)
      ? input.participantIds.filter((id) => isUuid(id))
      : null;

    const validParticipants = pRes.rows.filter((p) => {
      const isGuest = Boolean(p.guest_id) || !p.user_id;
      if (isGuest) return false;
      if (!requestedIds) return true;
      return requestedIds.includes(p.participant_id);
    });

    if (requestedIds && validParticipants.length === 0) {
      throw new DomainConflictError(
        '연동 가능한 정식 회원 참가자가 없습니다.',
        'NO_VALID_PARTICIPANTS',
      );
    }

    const sumAmount = validParticipants.reduce(
      (acc, cur) => acc + Number(cur.due_amount),
      0,
    );
    const totalAmount = sumAmount || Number(locked.total_amount);

    const createAudit = buildCreateAudit(actor ?? { by: ctx.userId });
    const updateAudit = buildUpdateAudit(actor ?? { by: ctx.userId });

    const txRes = await client.query<TransactionInsertRow>(
      `INSERT INTO public.transactions (
         ledger_id, user_id, transaction_type_code, amount,
         merchant_name, category_name, occurred_at, is_asset_transfer_yn, note_text,
         created_sys, created_by, updated_sys, updated_by
       ) VALUES ($1::uuid, $2::uuid, 'EXPENSE', $3, $4, '모임/정산', CURRENT_TIMESTAMP, FALSE, $5, $6, $7, $8, $9)
       RETURNING transaction_id::text, ledger_id::text, user_id::text,
                 transaction_type_code, amount, merchant_name, category_name,
                 occurred_at, is_asset_transfer_yn, created_at, note_text`,
      [
        ctx.ledgerId,
        ctx.userId,
        totalAmount,
        String(locked.event_title),
        `[수동 연동] 정식 회원 ${validParticipants.length}명 분할`,
        createAudit.created_sys,
        createAudit.created_by,
        createAudit.updated_sys,
        createAudit.updated_by,
      ],
    );

    if (validParticipants.length > 0) {
      await client.query(
        `UPDATE public.event_participants
         SET mapped_yn = TRUE,
             updated_sys = $1,
             updated_at = CURRENT_TIMESTAMP,
             updated_by = $2,
             version = version + 1
         WHERE participant_id = ANY($3::uuid[])
           AND deleted_yn = FALSE`,
        [
          updateAudit.updated_sys,
          updateAudit.updated_by,
          validParticipants.map((p) => p.participant_id),
        ],
      );
    }

    return {
      transaction: mapTransactionRow(txRes.rows[0]),
      linked_count: validParticipants.length,
    };
  }, rlsUserId.trim());
}
