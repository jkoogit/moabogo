import crypto from 'node:crypto';
import type { Pool } from 'pg';
import { DomainConflictError, withTransaction } from '../db/repository';
import { hashHostToken } from '../repositories/gameRoomRepository';

export class GameSecurityError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(message: string, statusCode = 400, code = 'GAME_SECURITY_ERROR') {
    super(message);
    this.name = 'GameSecurityError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface AuthoritativeLadderResult {
  roomCode: string;
  gameType: 'LADDER';
  participantCount: number;
  winnerCount: number;
  rungs: number[][];
  winnerIndices: number[];
  seedHex: string;
  issuedAt: string;
  signature: string;
}

export interface AuthoritativeRouletteItem {
  label: string;
  weight?: number;
}

export interface AuthoritativeRouletteResult {
  roomCode: string;
  gameType: 'ROULETTE';
  winnerIndex: number;
  winnerLabel: string;
  targetAngleDeg: number;
  seedHex: string;
  issuedAt: string;
  signature: string;
}

export interface SeatClaimInput {
  roomCode: string;
  seatIndex: number;
  participantName: string;
  tabId: string;
}

export interface SeatClaimResult {
  roomCode: string;
  seatIndex: number;
  participantName: string;
  tabId: string;
  claimedAt: string;
}

function resolveGameHmacSecret(overrideSecret?: string): string {
  if (overrideSecret && overrideSecret.trim().length > 0) {
    return overrideSecret;
  }
  const envSecret = process.env.GAME_HMAC_SECRET || process.env.AUTH_JWT_SECRET;
  if (envSecret && envSecret.trim().length >= 16) {
    return envSecret;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new GameSecurityError('GAME_HMAC_SECRET 환경변수가 설정되지 않았습니다.', 500, 'SERVER_MISCONFIGURED');
  }
  return 'moabogo-dev-game-hmac-secret-key';
}

function signGamePayload(payload: Record<string, unknown>, secret?: string): string {
  const key = resolveGameHmacSecret(secret);
  const canonical = JSON.stringify(payload);
  return crypto.createHmac('sha256', key).update(canonical).digest('hex');
}

/**
 * 게임 결과 HMAC-SHA256 서명을 상수 시간(timingSafeEqual)으로 검증합니다.
 */
export function verifyGameResultSignature(
  payloadWithoutSignature: Record<string, unknown>,
  signatureHex: string,
  secret?: string,
): boolean {
  if (!/^[0-9a-f]{64}$/i.test(signatureHex)) {
    return false;
  }
  const expectedHex = signGamePayload(payloadWithoutSignature, secret);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const providedBuf = Buffer.from(signatureHex, 'hex');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

/**
 * 방장 토큰 평문과 DB 저장 SHA-256 해시를 상수 시간으로 비교 검증합니다.
 */
export function verifyHostToken(rawHostToken: string, storedHashHex: string): boolean {
  if (!rawHostToken || !/^[0-9a-f]{64}$/i.test(storedHashHex)) {
    return false;
  }
  const computedBuf = Buffer.from(hashHostToken(rawHostToken), 'hex');
  const storedBuf = Buffer.from(storedHashHex, 'hex');
  if (computedBuf.length !== storedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(computedBuf, storedBuf);
}

/**
 * CSPRNG(crypto.randomInt) 기반 서버 권위 사다리 가로줄 및 당첨 결과를 생성하고 HMAC 서명합니다.
 */
export function computeAuthoritativeLadder(input: {
  roomCode: string;
  participantCount: number;
  winnerCount: number;
  stepCount?: number;
  secret?: string;
}): AuthoritativeLadderResult {
  const participantCount = Math.min(16, Math.max(2, Math.floor(input.participantCount)));
  const winnerCount = Math.min(participantCount - 1, Math.max(1, Math.floor(input.winnerCount)));
  const stepCount = Math.min(16, Math.max(4, Math.floor(input.stepCount ?? 8)));

  const rungs: number[][] = [];
  for (let row = 0; row < stepCount; row++) {
    const rowRungs = new Array<number>(participantCount - 1).fill(0);
    for (let col = 0; col < participantCount - 1; col++) {
      const prevHasRung = col > 0 && rowRungs[col - 1] === 1;
      if (!prevHasRung && crypto.randomInt(0, 100) < 45) {
        rowRungs[col] = 1;
      }
    }
    rungs.push(rowRungs);
  }

  // Fisher-Yates shuffle using CSPRNG for target prize slots
  const slots = Array.from({ length: participantCount }, (_, idx) => idx);
  for (let i = slots.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  const winnerTargets = new Set(slots.slice(0, winnerCount));

  const winnerIndices: number[] = [];
  for (let startCol = 0; startCol < participantCount; startCol++) {
    let col = startCol;
    for (let row = 0; row < stepCount; row++) {
      if (col < participantCount - 1 && rungs[row][col] === 1) {
        col += 1;
      } else if (col > 0 && rungs[row][col - 1] === 1) {
        col -= 1;
      }
    }
    if (winnerTargets.has(col)) {
      winnerIndices.push(startCol);
    }
  }

  const seedHex = crypto.randomBytes(16).toString('hex');
  const issuedAt = new Date().toISOString();
  const basePayload = {
    roomCode: input.roomCode,
    gameType: 'LADDER' as const,
    participantCount,
    winnerCount,
    rungs,
    winnerIndices,
    seedHex,
    issuedAt,
  };
  const signature = signGamePayload(basePayload, input.secret);
  return { ...basePayload, signature };
}

/**
 * CSPRNG(crypto.randomInt) 기반 서버 권위 가중치 룰렛 결과를 생성하고 HMAC 서명합니다.
 */
export function computeAuthoritativeRoulette(input: {
  roomCode: string;
  items: AuthoritativeRouletteItem[];
  secret?: string;
}): AuthoritativeRouletteResult {
  const validItems = input.items.filter((it) => it.label.trim().length > 0);
  if (validItems.length < 2) {
    throw new GameSecurityError('룰렛 항목은 최소 2개 이상이어야 합니다.', 400, 'INVALID_ROULETTE_ITEMS');
  }

  const normalizedWeights = validItems.map((it) =>
    typeof it.weight === 'number' && Number.isFinite(it.weight) && it.weight > 0
      ? Math.round(it.weight * 100)
      : 100,
  );
  const totalWeight = normalizedWeights.reduce((acc, w) => acc + w, 0);
  let pick = crypto.randomInt(0, totalWeight);
  let winnerIndex = 0;
  for (let i = 0; i < normalizedWeights.length; i++) {
    if (pick < normalizedWeights[i]) {
      winnerIndex = i;
      break;
    }
    pick -= normalizedWeights[i];
  }

  const sliceDeg = 360 / validItems.length;
  const centerDeg = winnerIndex * sliceDeg + sliceDeg / 2;
  const spins = 4 + crypto.randomInt(0, 4);
  const targetAngleDeg = Number((spins * 360 + (360 - centerDeg)).toFixed(2));

  const seedHex = crypto.randomBytes(16).toString('hex');
  const issuedAt = new Date().toISOString();
  const basePayload = {
    roomCode: input.roomCode,
    gameType: 'ROULETTE' as const,
    winnerIndex,
    winnerLabel: validItems[winnerIndex].label.trim(),
    targetAngleDeg,
    seedHex,
    issuedAt,
  };
  const signature = signGamePayload(basePayload, input.secret);
  return { ...basePayload, signature };
}

/**
 * PostgreSQL 트랜잭션 기반 pg_advisory_xact_lock + FOR UPDATE로 좌석을 원자적으로 점유합니다.
 * 동일 좌석이 이미 다른 tabId에 의해 점유된 경우 409 SEAT_ALREADY_CLAIMED를 반환합니다.
 */
export async function claimSeatAtomically(
  pool: Pool,
  input: SeatClaimInput,
): Promise<SeatClaimResult> {
  if (!Number.isInteger(input.seatIndex) || input.seatIndex < 0 || input.seatIndex > 31) {
    throw new GameSecurityError('유효하지 않은 좌석 번호입니다.', 400, 'INVALID_SEAT_INDEX');
  }
  const cleanName = input.participantName.trim().slice(0, 40);
  if (!cleanName || !input.tabId.trim()) {
    throw new GameSecurityError('참가자 이름과 탭 식별자가 필요합니다.', 400, 'INVALID_SEAT_CLAIM');
  }

  return withTransaction(pool, async (client) => {
    const lockKey = `game_room_seat:${input.roomCode}`;
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [lockKey]);

    const roomRes = await client.query<{
      room_id: string;
      room_state_json: Record<string, unknown>;
    }>(
      `SELECT room_id::text, room_state_json
       FROM public.game_live_rooms
       WHERE room_code = $1
         AND deleted_yn = FALSE
         AND expires_at > CURRENT_TIMESTAMP
       FOR UPDATE`,
      [input.roomCode],
    );

    const row = roomRes.rows[0];
    if (!row) {
      throw new GameSecurityError('유효하거나 활성화된 게임방을 찾을 수 없습니다.', 404, 'GAME_ROOM_NOT_FOUND');
    }

    const state = { ...(row.room_state_json ?? {}) };
    if (state.isClosed === true) {
      throw new DomainConflictError('이미 종료된 게임방입니다.', 'GAME_ROOM_CLOSED');
    }

    const data = { ...((state.data as Record<string, unknown>) ?? {}) };
    const seats = { ...((data.seats as Record<string, { participantName: string; tabId: string; claimedAt: string }>) ?? {}) };
    const seatKey = String(input.seatIndex);
    const existing = seats[seatKey];

    if (existing && existing.tabId !== input.tabId) {
      throw new DomainConflictError('이미 동료가 선점한 자리입니다.', 'SEAT_ALREADY_CLAIMED');
    }

    const claimedAt = new Date().toISOString();
    seats[seatKey] = {
      participantName: cleanName,
      tabId: input.tabId.trim(),
      claimedAt,
    };
    data.seats = seats;
    state.data = data;
    state.lastActive = Date.now();

    await client.query(
      `UPDATE public.game_live_rooms
       SET room_state_json = $1::jsonb,
           updated_at = CURRENT_TIMESTAMP,
           version = version + 1
       WHERE room_id = $2::uuid`,
      [JSON.stringify(state), row.room_id],
    );

    return {
      roomCode: input.roomCode,
      seatIndex: input.seatIndex,
      participantName: cleanName,
      tabId: input.tabId.trim(),
      claimedAt,
    };
  });
}
