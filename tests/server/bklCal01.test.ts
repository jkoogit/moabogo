import assert from 'node:assert/strict';
import http from 'node:http';
import { describe, it } from 'node:test';
import express from 'express';
import type { Pool } from 'pg';
import { signAuthToken } from '../../server/auth/tokenService';
import { resolveCalendarDateRange } from '../../server/repositories/calendarRepository';
import { registerP05V1Routes } from '../../server/routes/p05V1Routes';

const TEST_USER_TOKEN = signAuthToken({ userId: '01950000-0000-7000-8000-000000000001' });
const AUTH_JSON_HEADERS = {
  'content-type': 'application/json',
  Authorization: `Bearer ${TEST_USER_TOKEN}`,
};

function createCalendarMockPool() {
  const queryHandler = async (sql: string) => {
    const norm = sql.replace(/\s+/g, ' ').trim();
    if (norm === 'BEGIN' || norm === 'COMMIT' || norm === 'ROLLBACK' || norm.includes('set_config')) {
      return { rows: [], rowCount: 0 };
    }
    if (norm.includes('FROM public.day_schedules')) {
      return {
        rows: [
          {
            schedule_id: '01950000-0000-7000-8000-000000000301',
            source_type_code: 'LEDGER',
            schedule_title: '카드 대금 결제일',
            start_date: '2026-12-10',
            start_time: '09:00',
            end_date: null,
            all_day_yn: false,
            status_code: 'PENDING',
            related_amount: '150000',
            color_code: '#4F46E5',
            important_yn: true,
          },
        ],
        rowCount: 1,
      };
    }
    if (norm.includes('FROM public.day_diaries')) {
      return {
        rows: [
          {
            diary_id: '01950000-0000-7000-8000-000000000401',
            diary_date: '2026-12-06',
            diary_mode_code: 'THREE_LINES',
            mood_emoji_code: '😊',
            content_markdown_text: '오늘 백로그 4종 정리 완료',
          },
        ],
        rowCount: 1,
      };
    }
    if (norm.startsWith('INSERT INTO public.day_schedules')) {
      return {
        rows: [
          {
            schedule_id: '01950000-0000-7000-8000-000000000302',
            source_type_code: 'PERSONAL',
            schedule_title: '치과 정기검진',
            start_date: '2026-12-15',
            start_time: '14:00',
            end_date: null,
            all_day_yn: false,
            status_code: 'PENDING',
            related_amount: null,
            color_code: '#4F46E5',
            important_yn: false,
          },
        ],
        rowCount: 1,
      };
    }
    return { rows: [], rowCount: 0 };
  };

  return {
    query: queryHandler,
    connect: async () => ({
      query: queryHandler,
      release: () => undefined,
    }),
  } as unknown as Pool;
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

describe('BKL-CAL-01: 모아캘린더 전역 일정 통합 조회 및 등록 검증', () => {
  it('93일 초과 기간 및 역전된 날짜 범위를 400으로 차단하고 통합 일정/일기를 정렬 반환한다', async () => {
    assert.throws(() => resolveCalendarDateRange('2026-01-01', '2026-12-31'));
    assert.throws(() => resolveCalendarDateRange('2026-12-20', '2026-12-01'));
    const valid = resolveCalendarDateRange('2026-12-01', '2026-12-31');
    assert.equal(valid.fromDate, '2026-12-01');

    const pool = createCalendarMockPool();
    await withServer(() => pool, async (baseUrl) => {
      const badRange = await fetch(
        `${baseUrl}/api/v1/calendar/events?from=2026-01-01&to=2026-12-31`,
        { headers: { Authorization: `Bearer ${TEST_USER_TOKEN}` } },
      );
      assert.equal(badRange.status, 400);

      const listRes = await fetch(
        `${baseUrl}/api/v1/calendar/events?from=2026-12-01&to=2026-12-31`,
        { headers: { Authorization: `Bearer ${TEST_USER_TOKEN}` } },
      );
      assert.equal(listRes.status, 200);
      const body = (await listRes.json()) as {
        items: Array<{ kind: string; date: string; title: string }>;
      };
      assert.equal(body.items.length, 2);
      assert.equal(body.items[0].kind, 'DIARY');
      assert.equal(body.items[1].kind, 'SCHEDULE');

      const createRes = await fetch(`${baseUrl}/api/v1/calendar/schedules`, {
        method: 'POST',
        headers: AUTH_JSON_HEADERS,
        body: JSON.stringify({
          title: '치과 정기검진',
          start_date: '2026-12-15',
          start_time: '14:00',
        }),
      });
      assert.equal(createRes.status, 201);
      const created = (await createRes.json()) as { title: string; date: string };
      assert.equal(created.title, '치과 정기검진');
      assert.equal(created.date, '2026-12-15');
    });
  });
});
