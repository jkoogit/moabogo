import assert from 'node:assert/strict';
import test from 'node:test';
import type { QueryResult } from 'pg';
import type { QueryExecutor } from '../../server/db/repository';
import {
  getActiveGameRoom,
  hashHostToken,
  purgeExpiredGameRooms,
  upsertGameRoom,
} from '../../server/repositories/gameRoomRepository';

function createMockExecutor(
  handler: (
    sql: string,
    params?: readonly unknown[],
  ) => { rows: unknown[]; rowCount?: number },
): { executor: QueryExecutor; queries: Array<{ sql: string; params?: readonly unknown[] }> } {
  const queries: Array<{ sql: string; params?: readonly unknown[] }> = [];
  const executor: QueryExecutor = {
    async query(sql: string, params?: readonly unknown[]) {
      queries.push({ sql, params });
      const res = handler(sql, params);
      return {
        rows: res.rows,
        rowCount: res.rowCount ?? res.rows.length,
      } as unknown as QueryResult;
    },
  };
  return { executor, queries };
}

test('hashHostToken produces deterministic SHA-256 hex digest without plaintext', () => {
  const token = 'secret-host-token-1234';
  const digest = hashHostToken(token);
  assert.equal(digest.length, 64);
  assert.notEqual(digest, token);
  assert.equal(digest, hashHostToken(token));
});

test('upsertGameRoom persists state with hashed host token and getActiveGameRoom filters expired rooms', async () => {
  const tokenHash = hashHostToken('host-123');
  const { executor, queries } = createMockExecutor((sql) => {
    if (sql.includes('INSERT INTO public.game_live_rooms')) {
      return {
        rows: [{
          room_id: '77777777-7777-7777-7777-777777777777',
          room_code: 'LAD-TEST01',
          host_token_hash: tokenHash,
          game_type_code: 'LADDER',
          room_state_json: {
            hostTabId: 'tab-1',
            hostName: '방장',
            isClosed: false,
            data: { step: 'READY' },
            lastActive: 1000,
            createdAt: 1000,
          },
          expires_at: new Date(Date.now() + 7200_000),
        }],
      };
    }
    if (sql.includes('FROM public.game_live_rooms') && sql.includes('expires_at > CURRENT_TIMESTAMP')) {
      return {
        rows: [{
          room_id: '77777777-7777-7777-7777-777777777777',
          room_code: 'LAD-TEST01',
          host_token_hash: tokenHash,
          game_type_code: 'LADDER',
          room_state_json: {
            hostTabId: 'tab-1',
            hostName: '방장',
            isClosed: false,
            data: { step: 'READY' },
            lastActive: 1000,
            createdAt: 1000,
          },
          expires_at: new Date(Date.now() + 7200_000),
        }],
      };
    }
    if (sql.includes('UPDATE public.game_live_rooms') && sql.includes('deleted_yn = TRUE')) {
      return { rows: [], rowCount: 2 };
    }
    return { rows: [] };
  });

  const saved = await upsertGameRoom(executor, {
    roomCode: 'LAD-TEST01',
    gameType: 'LADDER',
    hostTokenHash: tokenHash,
    state: {
      hostTabId: 'tab-1',
      hostName: '방장',
      isClosed: false,
      data: { step: 'READY' },
      lastActive: 1000,
      createdAt: 1000,
    },
  });
  assert.equal(saved.roomCode, 'LAD-TEST01');
  assert.equal(saved.hostTokenHash, tokenHash);
  assert.ok(queries.some((q) => q.sql.includes('ON CONFLICT (room_code) DO UPDATE')));

  const active = await getActiveGameRoom(executor, 'LAD-TEST01');
  assert.equal(active?.gameType, 'LADDER');
  assert.equal(active?.state.hostName, '방장');

  const purged = await purgeExpiredGameRooms(executor);
  assert.equal(purged, 2);
});
