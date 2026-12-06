import assert from 'node:assert/strict';
import http from 'node:http';
import { describe, it } from 'node:test';
import express from 'express';
import type { Pool } from 'pg';
import { signAuthToken } from '../../server/auth/tokenService';
import { hashHostToken } from '../../server/repositories/gameRoomRepository';
import { registerP05V1Routes } from '../../server/routes/p05V1Routes';
import {
  claimSeatAtomically,
  computeAuthoritativeLadder,
  computeAuthoritativeRoulette,
  verifyGameResultSignature,
  verifyHostToken,
} from '../../server/services/gameSecurityEngine';
import { validateInternalRedirectTarget } from '../../server/services/shortUrlService';

const TEST_USER_TOKEN = signAuthToken({ userId: '01950000-0000-7000-8000-000000000001' });
const AUTH_JSON_HEADERS = {
  'content-type': 'application/json',
  Authorization: `Bearer ${TEST_USER_TOKEN}`,
};

function createGameMockPool() {
  const rooms = new Map<
    string,
    {
      room_id: string;
      room_code: string;
      host_token_hash: string;
      game_type_code: string;
      room_state_json: Record<string, unknown>;
      expires_at: string;
    }
  >();

  const queryHandler = async (sql: string, params: unknown[] = []) => {
    const norm = sql.replace(/\s+/g, ' ').trim();
    if (norm === 'BEGIN' || norm === 'COMMIT' || norm === 'ROLLBACK') {
      return { rows: [], rowCount: 0 };
    }
    if (norm.includes('pg_advisory_xact_lock')) {
      return { rows: [{ pg_advisory_xact_lock: '' }], rowCount: 1 };
    }
    if (norm.startsWith('INSERT INTO public.game_live_rooms')) {
      const roomCode = String(params[0]);
      const hostTokenHash = String(params[1]);
      const gameTypeCode = String(params[2]);
      const stateJson = JSON.parse(String(params[3])) as Record<string, unknown>;
      const expiresAt = String(params[4]);
      const existing = rooms.get(roomCode);
      const row = {
        room_id: existing?.room_id ?? '01950000-0000-7000-8000-000000000099',
        room_code: roomCode,
        host_token_hash: existing?.host_token_hash ?? hostTokenHash,
        game_type_code: gameTypeCode,
        room_state_json: stateJson,
        expires_at: expiresAt,
      };
      rooms.set(roomCode, row);
      return { rows: [row], rowCount: 1 };
    }
    if (norm.includes('FROM public.game_live_rooms')) {
      const roomCode = String(params[0]);
      const row = rooms.get(roomCode);
      return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
    }
    if (norm.startsWith('UPDATE public.game_live_rooms')) {
      const stateJson = JSON.parse(String(params[0])) as Record<string, unknown>;
      const roomId = String(params[1]);
      for (const row of rooms.values()) {
        if (row.room_id === roomId) {
          row.room_state_json = stateJson;
          return { rows: [row], rowCount: 1 };
        }
      }
      return { rows: [], rowCount: 0 };
    }
    return { rows: [], rowCount: 0 };
  };

  const pool = {
    query: queryHandler,
    connect: async () => ({
      query: queryHandler,
      release: () => undefined,
    }),
  } as unknown as Pool;

  return { pool };
}

async function withServer(
  resolvePool: () => Pool | null,
  fn: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const app = express();
  app.use(express.json());
  registerP05V1Routes(app, { resolvePool });
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

describe('BKL-LAD-03 (게임공유 보안강화) & BKL-DUT-01 (단축 URL · QR) 검증', () => {
  it('BKL-LAD-03: CSPRNG 사다리/룰렛 결과 생성, HMAC 서명 검증 및 변조 차단이 동작한다', () => {
    const ladder = computeAuthoritativeLadder({
      roomCode: 'LAD-TEST01',
      participantCount: 5,
      winnerCount: 2,
      secret: 'unit-test-hmac-secret-1234',
    });
    assert.equal(ladder.winnerIndices.length, 2);
    const { signature, ...unsigned } = ladder;
    assert.equal(verifyGameResultSignature(unsigned, signature, 'unit-test-hmac-secret-1234'), true);
    assert.equal(
      verifyGameResultSignature({ ...unsigned, winnerIndices: [0, 1, 2] }, signature, 'unit-test-hmac-secret-1234'),
      false,
    );

    const roulette = computeAuthoritativeRoulette({
      roomCode: 'ROU-TEST01',
      items: [
        { label: '아메리카노', weight: 2 },
        { label: '카페라떼', weight: 1 },
        { label: '치즈케이크', weight: 1 },
      ],
      secret: 'unit-test-hmac-secret-1234',
    });
    const { signature: rSig, ...rUnsigned } = roulette;
    assert.equal(verifyGameResultSignature(rUnsigned, rSig, 'unit-test-hmac-secret-1234'), true);
    assert.equal(verifyHostToken('raw-secret-token', hashHostToken('raw-secret-token')), true);
    assert.equal(verifyHostToken('wrong-token', hashHostToken('raw-secret-token')), false);
  });

  it('BKL-LAD-03: pg_advisory_xact_lock 기반 좌석 점유 및 HTTP E2E 방장 권위 결과 확정을 검증한다', async () => {
    const { pool } = createGameMockPool();
    await withServer(() => pool, async (baseUrl) => {
      const createRes = await fetch(`${baseUrl}/api/v1/games/rooms`, {
        method: 'POST',
        headers: AUTH_JSON_HEADERS,
        body: JSON.stringify({ room_code: 'LAD-SEC01', game_type: 'LADDER', host_name: '모아방장' }),
      });
      assert.equal(createRes.status, 201);
      const created = (await createRes.json()) as { room_code: string; host_token: string };
      assert.equal(created.room_code, 'LAD-SEC01');
      assert.ok(created.host_token.length >= 32);

      // 1번 좌석 선점 성공
      const claim1 = await claimSeatAtomically(pool, {
        roomCode: 'LAD-SEC01',
        seatIndex: 1,
        participantName: '철수',
        tabId: 'tab-a',
      });
      assert.equal(claim1.seatIndex, 1);

      // 다른 tabId가 1번 좌석 선점 시도 시 409 SEAT_ALREADY_CLAIMED (서비스 & HTTP)
      await assert.rejects(
        () =>
          claimSeatAtomically(pool, {
            roomCode: 'LAD-SEC01',
            seatIndex: 1,
            participantName: '영희',
            tabId: 'tab-b',
          }),
        (err: Error) => err.name === 'DomainConflictError',
      );

      const conflictRes = await fetch(`${baseUrl}/api/v1/games/rooms/LAD-SEC01/claim-seat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ seat_index: 1, participant_name: '영희', tab_id: 'tab-b' }),
      });
      assert.equal(conflictRes.status, 409);

      // 잘못된 방장 토큰으로 결과 확정 시도 시 403
      const badResolve = await fetch(`${baseUrl}/api/v1/games/rooms/LAD-SEC01/resolve`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ host_token: 'forged-token', participant_count: 4, winner_count: 1 }),
      });
      assert.equal(badResolve.status, 403);

      // 정상 방장 토큰으로 결과 확정 시 200 + HMAC 서명 포함
      const okResolve = await fetch(`${baseUrl}/api/v1/games/rooms/LAD-SEC01/resolve`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          host_token: created.host_token,
          participant_count: 4,
          winner_count: 1,
        }),
      });
      assert.equal(okResolve.status, 200);
      const resolvedJson = (await okResolve.json()) as {
        result: { signature: string; winnerIndices: number[] };
      };
      assert.equal(resolvedJson.result.winnerIndices.length, 1);
      assert.match(resolvedJson.result.signature, /^[0-9a-f]{64}$/);

      // 이미 종료된 방에 대한 중복 resolve 시도 시 409 GAME_ROOM_CLOSED 차단
      const dupResolve = await fetch(`${baseUrl}/api/v1/games/rooms/LAD-SEC01/resolve`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          host_token: created.host_token,
          participant_count: 4,
          winner_count: 1,
        }),
      });
      assert.equal(dupResolve.status, 409);
    });
  });

  it('BKL-DUT-01: Open Redirect 차단, 단축 URL 생성, QR SVG 데이터 및 /i/:shortCode 302 리다이렉트를 검증한다', async () => {
    assert.throws(() => validateInternalRedirectTarget('https://evil.example.com/phish'));
    assert.throws(() => validateInternalRedirectTarget('//evil.example.com'));
    assert.throws(() => validateInternalRedirectTarget('/\\evil.example.com'));
    assert.throws(() => validateInternalRedirectTarget('/admin/secret'));
    assert.equal(validateInternalRedirectTarget('/duty/join?code=TEAM01'), '/duty/join?code=TEAM01');

    await withServer(() => null, async (baseUrl) => {
      const blockedRes = await fetch(`${baseUrl}/api/v1/short-urls`, {
        method: 'POST',
        headers: AUTH_JSON_HEADERS,
        body: JSON.stringify({ target_path: 'https://evil.example.com' }),
      });
      assert.equal(blockedRes.status, 400);

      const createRes = await fetch(`${baseUrl}/api/v1/short-urls`, {
        method: 'POST',
        headers: AUTH_JSON_HEADERS,
        body: JSON.stringify({ target_path: '/duty/join?code=TEAM01', label: '모아당번 초대' }),
      });
      assert.equal(createRes.status, 201);
      const created = (await createRes.json()) as {
        short_code: string;
        short_path: string;
        qr_svg_data_url: string;
      };
      assert.ok(created.short_path.startsWith('/i/'));
      assert.ok(created.qr_svg_data_url.startsWith('data:image/svg+xml;utf8,'));

      const redirectRes = await fetch(`${baseUrl}${created.short_path}`, { redirect: 'manual' });
      assert.equal(redirectRes.status, 302);
      assert.equal(redirectRes.headers.get('location'), '/duty/join?code=TEAM01');

      const notFoundRes = await fetch(`${baseUrl}/i/UNKNOWN99`, { redirect: 'manual' });
      assert.equal(notFoundRes.status, 404);
    });
  });
});
