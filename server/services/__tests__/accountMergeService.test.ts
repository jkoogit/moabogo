import assert from 'node:assert/strict';
import {
  approveMergeRequest,
  cancelMergeRequest,
  createMergeRequest,
  rejectMergeRequest,
} from '../accountMergeService';

function createMockPool() {
  const queries: Array<{ sql: string; params?: unknown[] }> = [];
  const client = {
    query: async (sql: string, params?: unknown[]) => {
      queries.push({ sql, params });
      if (sql.includes('FROM public.account_merge_requests WHERE id = $1 FOR UPDATE')) {
        return {
          rows: [
            {
              id: 1,
              requester_user_id: 10,
              target_user_id: 20,
              status_code: 'PENDING',
              expires_at: new Date(Date.now() + 60_000).toISOString(),
              locked_until: null,
              failed_attempts: 0,
              pin_salt: 'salt',
              pin_hash: 'invalid',
            },
          ],
        };
      }
      if (sql.includes('information_schema.columns')) {
        return { rows: [{ exists: false }] };
      }
      return { rows: [], rowCount: 1 };
    },
    release: () => undefined,
  };

  const pool = {
    connect: async () => client,
    query: async (sql: string, params?: unknown[]) => {
      queries.push({ sql, params });
      if (sql.includes('INSERT INTO public.account_merge_requests')) {
        return { rows: [{ id: 1, expires_at: new Date(Date.now() + 60_000).toISOString() }] };
      }
      return { rows: [], rowCount: 1 };
    },
  };

  return { pool: pool as never, queries };
}

async function runTests() {
  const { pool } = createMockPool();

  // 1. PIN 형식 검증
  await assert.rejects(
    () =>
      createMergeRequest(pool, {
        requesterUserId: 10,
        targetUserId: 20,
        targetProviderCode: 'KAKAO',
        targetProviderId: 'kakao_123',
        pin: '12ab',
      }),
    /INVALID_PIN_FORMAT/,
  );

  // 2. 동일 사용자 병합 차단
  await assert.rejects(
    () =>
      createMergeRequest(pool, {
        requesterUserId: 10,
        targetUserId: 10,
        targetProviderCode: 'KAKAO',
        targetProviderId: 'kakao_123',
        pin: '123456',
      }),
    /SAME_USER_MERGE_NOT_ALLOWED/,
  );

  // 3. 정상 요청 생성
  const created = await createMergeRequest(pool, {
    requesterUserId: 10,
    targetUserId: 20,
    targetProviderCode: 'KAKAO',
    targetProviderId: 'kakao_123',
    pin: '123456',
  });
  assert.equal(created.id, 1);

  // 4. 잘못된 PIN 승인 시 INVALID_MERGE_PIN
  await assert.rejects(
    () =>
      approveMergeRequest(pool, {
        requestId: 1,
        actorUserId: 20,
        mainUserId: 20,
        pin: '000000',
      }),
    /INVALID_MERGE_PIN/,
  );

  // 5. 거부 및 취소 정상 처리
  await rejectMergeRequest(pool, { requestId: 1, actorUserId: 20 });
  await cancelMergeRequest(pool, { requestId: 1, actorUserId: 10 });

  console.log('✓ accountMergeService tests passed');
}

void runTests();
