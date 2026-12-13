import {
  buildCreateAudit,
  isUuid,
  runWithRls,
  type AuditActor,
  type QueryExecutor,
} from '../db/repository';

export const MAX_CALENDAR_RANGE_DAYS = 93;
export const MAX_CALENDAR_EVENTS_LIMIT = 200;

export class CalendarValidationError extends Error {
  readonly statusCode = 400;
  readonly code: string;

  constructor(message: string, code = 'INVALID_CALENDAR_QUERY') {
    super(message);
    this.name = 'CalendarValidationError';
    this.code = code;
  }
}

export interface UnifiedCalendarItem {
  id: string;
  kind: 'SCHEDULE' | 'DIARY';
  source_type: string;
  title: string;
  date: string;
  start_time: string | null;
  end_date: string | null;
  all_day: boolean;
  status: string;
  related_amount: number | null;
  color_code: string;
  important: boolean;
  mood_emoji?: string | null;
}

export interface CalendarDateRange {
  fromDate: string;
  toDate: string;
}

interface DayScheduleRow {
  schedule_id: string;
  source_type_code: string;
  schedule_title: string;
  start_date: Date | string;
  start_time: string | null;
  end_date: Date | string | null;
  all_day_yn: boolean;
  status_code: string;
  related_amount: string | number | null;
  color_code: string;
  important_yn: boolean;
}

interface DayDiaryRow {
  diary_id: string;
  diary_date: Date | string;
  diary_mode_code: string;
  mood_emoji_code: string | null;
  content_markdown_text: string | null;
}

function toDateOnlyString(val: Date | string): string {
  if (val instanceof Date) {
    return val.toISOString().slice(0, 10);
  }
  return String(val).slice(0, 10);
}

function isUndefinedTableError(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && (err as { code?: string }).code === '42P01');
}

/**
 * 캘린더 조회 날짜 범위(기본: 당월, 최대 93일)를 검증합니다.
 */
export function resolveCalendarDateRange(rawFrom?: string, rawTo?: string): CalendarDateRange {
  const now = new Date();
  const defaultFrom = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-01`;
  const lastDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
  const defaultTo = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

  const fromDate = rawFrom?.trim() || defaultFrom;
  const toDate = rawTo?.trim() || defaultTo;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
    throw new CalendarValidationError('날짜 형식은 YYYY-MM-DD여야 합니다.', 'INVALID_DATE_FORMAT');
  }

  const fromMs = Date.parse(`${fromDate}T00:00:00Z`);
  const toMs = Date.parse(`${toDate}T00:00:00Z`);
  if (Number.isNaN(fromMs) || Number.isNaN(toMs) || fromMs > toMs) {
    throw new CalendarValidationError('시작일(from)은 종료일(to)보다 이후일 수 없습니다.', 'INVALID_DATE_RANGE');
  }

  const diffDays = Math.floor((toMs - fromMs) / (24 * 60 * 60 * 1000)) + 1;
  if (diffDays > MAX_CALENDAR_RANGE_DAYS) {
    throw new CalendarValidationError(
      `조회 기간은 최대 ${MAX_CALENDAR_RANGE_DAYS}일까지 허용됩니다.`,
      'DATE_RANGE_TOO_LARGE',
    );
  }

  return { fromDate, toDate };
}

/**
 * @concurrency IDEMPOTENT_APPEND (read-only)
 * 모아캘린더 전역 일정(day_schedules) 및 다이어리(day_diaries)를 RLS 컨텍스트 하에 통합 조회합니다.
 */
export async function listUnifiedCalendarEvents(
  executor: QueryExecutor,
  input: {
    userId?: string;
    from?: string;
    to?: string;
    sourceType?: string;
    query?: string;
    limit?: number;
  },
): Promise<{ range: CalendarDateRange; items: UnifiedCalendarItem[] }> {
  const range = resolveCalendarDateRange(input.from, input.to);
  const limit = Math.min(MAX_CALENDAR_EVENTS_LIMIT, Math.max(1, input.limit ?? 100));
  const cleanQuery = input.query?.trim().normalize('NFC') || '';
  const sourceFilter = input.sourceType?.trim().toUpperCase() || '';

  return runWithRls(executor, input.userId, async (exec) => {
    const items: UnifiedCalendarItem[] = [];

    if (sourceFilter !== 'DIARY') {
      try {
        const params: unknown[] = [range.fromDate, range.toDate, limit];
        const clauses = [
          'deleted_yn = FALSE',
          'start_date >= $1::date',
          'start_date <= $2::date',
        ];
        if (input.userId && isUuid(input.userId)) {
          params.push(input.userId);
          clauses.push(`owner_user_id = $${params.length}::uuid`);
        }
        if (sourceFilter) {
          params.push(sourceFilter);
          clauses.push(`source_type_code = $${params.length}`);
        }
        if (cleanQuery) {
          params.push(`%${cleanQuery}%`);
          clauses.push(`schedule_title ILIKE $${params.length}`);
        }

        const schRes = await exec.query<DayScheduleRow>(
          `SELECT schedule_id::text, source_type_code, schedule_title,
                  start_date, start_time, end_date, all_day_yn,
                  status_code, related_amount, color_code, important_yn
           FROM public.day_schedules
           WHERE ${clauses.join(' AND ')}
           ORDER BY start_date ASC, created_at DESC
           LIMIT $3`,
          params,
        );

        for (const row of schRes.rows) {
          items.push({
            id: row.schedule_id,
            kind: 'SCHEDULE',
            source_type: row.source_type_code,
            title: row.schedule_title,
            date: toDateOnlyString(row.start_date),
            start_time: row.start_time ?? null,
            end_date: row.end_date ? toDateOnlyString(row.end_date) : null,
            all_day: Boolean(row.all_day_yn),
            status: row.status_code,
            related_amount: row.related_amount !== null ? Number(row.related_amount) : null,
            color_code: row.color_code || '#4F46E5',
            important: Boolean(row.important_yn),
          });
        }
      } catch (err) {
        if (!isUndefinedTableError(err)) throw err;
      }
    }

    if (!sourceFilter || sourceFilter === 'DIARY') {
      try {
        const params: unknown[] = [range.fromDate, range.toDate, limit];
        const clauses = [
          'deleted_yn = FALSE',
          'diary_date >= $1::date',
          'diary_date <= $2::date',
        ];
        if (input.userId && isUuid(input.userId)) {
          params.push(input.userId);
          clauses.push(`owner_user_id = $${params.length}::uuid`);
        }
        if (cleanQuery) {
          params.push(`%${cleanQuery}%`);
          clauses.push(`COALESCE(content_markdown_text, '') ILIKE $${params.length}`);
        }

        const diaryRes = await exec.query<DayDiaryRow>(
          `SELECT diary_id::text, diary_date, diary_mode_code,
                  mood_emoji_code, content_markdown_text
           FROM public.day_diaries
           WHERE ${clauses.join(' AND ')}
           ORDER BY diary_date DESC
           LIMIT $3`,
          params,
        );

        for (const row of diaryRes.rows) {
          const preview = (row.content_markdown_text ?? '').trim().slice(0, 60);
          items.push({
            id: row.diary_id,
            kind: 'DIARY',
            source_type: 'DIARY',
            title: preview || `${row.diary_mode_code} 일기`,
            date: toDateOnlyString(row.diary_date),
            start_time: null,
            end_date: null,
            all_day: true,
            status: 'RECORDED',
            related_amount: null,
            color_code: '#10B981',
            important: false,
            mood_emoji: row.mood_emoji_code ?? null,
          });
        }
      } catch (err) {
        if (!isUndefinedTableError(err)) throw err;
      }
    }

    items.sort((a, b) => a.date.localeCompare(b.date));
    return { range, items: items.slice(0, limit) };
  });
}

/**
 * @concurrency IDEMPOTENT_APPEND
 * 모아데이 전역 일정을 등록합니다.
 */
export async function createDaySchedule(
  executor: QueryExecutor,
  input: {
    userId?: string;
    title: string;
    startDate: string;
    sourceType?: string;
    startTime?: string;
    relatedAmount?: number | null;
    colorCode?: string;
    important?: boolean;
  },
  actor?: AuditActor,
): Promise<UnifiedCalendarItem> {
  const title = input.title.trim().slice(0, 200);
  if (!title) {
    throw new CalendarValidationError('일정 제목이 필요합니다.', 'INVALID_SCHEDULE_TITLE');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startDate.trim())) {
    throw new CalendarValidationError('유효한 start_date(YYYY-MM-DD)가 필요합니다.', 'INVALID_DATE_FORMAT');
  }

  return runWithRls(executor, input.userId, async (exec) => {
    const audit = buildCreateAudit(actor ?? (input.userId ? { by: input.userId } : undefined));
    const res = await exec.query<DayScheduleRow>(
      `INSERT INTO public.day_schedules (
         owner_user_id, source_type_code, schedule_title, start_date, start_time,
         related_amount, color_code, important_yn,
         created_sys, created_by, updated_sys, updated_by
       ) VALUES ($1::uuid, $2, $3, $4::date, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING schedule_id::text, source_type_code, schedule_title,
                 start_date, start_time, end_date, all_day_yn,
                 status_code, related_amount, color_code, important_yn`,
      [
        input.userId,
        (input.sourceType || 'PERSONAL').toUpperCase().slice(0, 40),
        title,
        input.startDate.trim(),
        input.startTime?.trim().slice(0, 10) ?? null,
        typeof input.relatedAmount === 'number' && Number.isFinite(input.relatedAmount)
          ? input.relatedAmount
          : null,
        input.colorCode?.trim().slice(0, 40) || '#4F46E5',
        Boolean(input.important),
        audit.created_sys,
        audit.created_by,
        audit.updated_sys,
        audit.updated_by,
      ],
    );
    const row = res.rows[0];
    return {
      id: row.schedule_id,
      kind: 'SCHEDULE',
      source_type: row.source_type_code,
      title: row.schedule_title,
      date: toDateOnlyString(row.start_date),
      start_time: row.start_time ?? null,
      end_date: row.end_date ? toDateOnlyString(row.end_date) : null,
      all_day: Boolean(row.all_day_yn),
      status: row.status_code,
      related_amount: row.related_amount !== null ? Number(row.related_amount) : null,
      color_code: row.color_code,
      important: Boolean(row.important_yn),
    };
  });
}
