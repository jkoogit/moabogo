import crypto from 'crypto';
import {
  buildCreateAudit,
  buildUpdateAudit,
  type AuditActor,
  type QueryExecutor,
} from '../db/repository';

export type GameLiveType = 'LADDER' | 'ROULETTE' | 'SETTLEMENT';

export interface PersistedGameRoomPayload {
  hostTabId: string;
  hostName: string;
  isClosed: boolean;
  closedAt?: number;
  finalResult?: unknown;
  data: Record<string, unknown>;
  lastActive: number;
  createdAt: number;
}

export interface PersistedGameRoomRecord {
  roomId: string;
  roomCode: string;
  gameType: GameLiveType;
  hostTokenHash: string;
  state: PersistedGameRoomPayload;
  expiresAt: string;
}

interface GameLiveRoomDbRow {
  room_id: string;
  room_code: string;
  host_token_hash: string;
  game_type_code: string;
  room_state_json: PersistedGameRoomPayload;
  expires_at: Date | string;
}

/**
 * 방장 인증 토큰을 단방향 SHA-256 해시로 변환합니다. (평문 DB 저장 방지)
 */
export function hashHostToken(hostToken: string): string {
  return crypto.createHash('sha256').update(hostToken).digest('hex');
}

function mapRoomRow(row: GameLiveRoomDbRow): PersistedGameRoomRecord {
  return {
    roomId: row.room_id,
    roomCode: row.room_code,
    gameType: row.game_type_code as GameLiveType,
    hostTokenHash: row.host_token_hash,
    state: row.room_state_json,
    expiresAt:
      row.expires_at instanceof Date
        ? row.expires_at.toISOString()
        : String(row.expires_at),
  };
}

/**
 * @concurrency IDEMPOTENT_APPEND
 * 실시간 게임방 상태를 public.game_live_rooms에 Write-Through Upsert합니다 (TTL 2시간).
 */
export async function upsertGameRoom(
  executor: QueryExecutor,
  input: {
    roomCode: string;
    gameType: GameLiveType;
    hostTokenHash: string;
    state: PersistedGameRoomPayload;
    ttlMs?: number;
  },
  actor?: AuditActor,
): Promise<PersistedGameRoomRecord> {
  const createAudit = buildCreateAudit(actor ?? { by: 'GUEST_GAME_HOST' });
  const updateAudit = buildUpdateAudit(actor ?? { by: 'GUEST_GAME_HOST' });
  const ttlMs = input.ttlMs ?? 2 * 60 * 60 * 1000;
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();

  const res = await executor.query<GameLiveRoomDbRow>(
    `INSERT INTO public.game_live_rooms (
       room_code, host_token_hash, game_type_code, room_state_json, expires_at,
       created_sys, created_by, updated_sys, updated_by
     ) VALUES ($1, $2, $3, $4::jsonb, $5::timestamptz, $6, $7, $8, $9)
     ON CONFLICT (room_code) DO UPDATE SET
       game_type_code = EXCLUDED.game_type_code,
       room_state_json = EXCLUDED.room_state_json,
       expires_at = EXCLUDED.expires_at,
       deleted_yn = FALSE,
       deleted_at = NULL,
       updated_sys = $10,
       updated_at = CURRENT_TIMESTAMP,
       updated_by = $11,
       version = public.game_live_rooms.version + 1
     RETURNING room_id::text, room_code, host_token_hash,
               game_type_code, room_state_json, expires_at`,
    [
      input.roomCode,
      input.hostTokenHash,
      input.gameType,
      JSON.stringify(input.state),
      expiresAt,
      createAudit.created_sys,
      createAudit.created_by,
      createAudit.updated_sys,
      createAudit.updated_by,
      updateAudit.updated_sys,
      updateAudit.updated_by,
    ],
  );

  return mapRoomRow(res.rows[0]);
}

/**
 * @concurrency IDEMPOTENT_APPEND (read-only)
 * 만료되지 않은(expires_at > CURRENT_TIMESTAMP) 게임방 상태를 조회합니다.
 */
export async function getActiveGameRoom(
  executor: QueryExecutor,
  roomCode: string,
): Promise<PersistedGameRoomRecord | null> {
  const res = await executor.query<GameLiveRoomDbRow>(
    `SELECT room_id::text, room_code, host_token_hash,
            game_type_code, room_state_json, expires_at
     FROM public.game_live_rooms
     WHERE room_code = $1
       AND deleted_yn = FALSE
       AND expires_at > CURRENT_TIMESTAMP
     LIMIT 1`,
    [roomCode],
  );
  return res.rows[0] ? mapRoomRow(res.rows[0]) : null;
}

/**
 * @concurrency IDEMPOTENT_APPEND
 * TTL 만료된 게임방을 Soft-delete 처리합니다.
 */
export async function purgeExpiredGameRooms(
  executor: QueryExecutor,
  actor?: AuditActor,
): Promise<number> {
  const audit = buildUpdateAudit(actor ?? { by: 'GAME_TTL_CLEANER' });
  const res = await executor.query(
    `UPDATE public.game_live_rooms
     SET deleted_yn = TRUE,
         deleted_at = CURRENT_TIMESTAMP,
         updated_sys = $1,
         updated_at = CURRENT_TIMESTAMP,
         updated_by = $2,
         version = version + 1
     WHERE deleted_yn = FALSE
       AND expires_at <= CURRENT_TIMESTAMP`,
    [audit.updated_sys, audit.updated_by],
  );
  return res.rowCount ?? 0;
}
