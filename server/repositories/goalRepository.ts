import type { Pool } from 'pg';
import type {
  CompanionUser,
  GoalCategory,
  GoalItem,
  GoalStatus,
} from '../../src/contracts/index';
import {
  buildCreateAudit,
  buildUpdateAudit,
  isUuid,
  lockForUpdate,
  runWithRls,
  UnauthorizedError,
  withTransaction,
  type AuditActor,
  type QueryExecutor,
} from '../db/repository';
import { resolveUserAndGroupLedger } from './contextResolver';

interface GoalDbRow {
  goal_id: string;
  owner_user_id: string;
  goal_title: string;
  category_code: string;
  status_code: string;
  start_date: Date | string;
  end_date: Date | string;
  target_value_qty: string | number;
  unit_name: string;
  fixed_rule_text: string | null;
  input_rule_text: string | null;
  celebration_rule_text: string | null;
  penalty_rule_text: string | null;
  cheer_count: number;
}

interface GoalMemberDbRow {
  goal_member_id: string;
  goal_id: string;
  user_id: string | null;
  member_name: string;
  goal_role_code: string;
  allowance_target_yn: boolean;
  current_value_qty: string | number;
  achievement_rate: string | number;
  status_code: string;
}

interface GoalLogDbRow {
  goal_log_id: string;
  goal_id: string;
  goal_member_id: string;
  executed_date: Date | string;
  recorded_value_qty: string | number;
  memo_text: string | null;
}

export interface PersistedGoalLog {
  goal_log_id: string;
  goal_id: string;
  goal_member_id: string;
  executed_date: string;
  recorded_value: number;
  memo?: string;
}

const CATEGORY_LABELS: Record<GoalCategory, string> = {
  HABIT: '생활습관',
  FINANCE: '재무저축',
  STUDY: '자격증학습',
  BOOK: '도서문화',
  SAVING: '소비절약',
};

function toDateStr(val: Date | string): string {
  return val instanceof Date ? val.toISOString().slice(0, 10) : String(val).slice(0, 10);
}

function mapGoalMemberRow(
  row: GoalMemberDbRow,
  targetValue: number,
): CompanionUser {
  const currentValue = Number(row.current_value_qty ?? 0);
  const achievementRate = Number(row.achievement_rate ?? 0);
  return {
    id: row.goal_member_id,
    name: row.member_name,
    isAllowanceTarget: Boolean(row.allowance_target_yn),
    progress: `${currentValue} / ${targetValue}`,
    status: row.status_code === 'COMPLETED' ? 'COMPLETED' : 'IN_PROGRESS',
    currentValue,
    targetValue,
    achievementRate,
  };
}

/**
 * @concurrency IDEMPOTENT_APPEND (read-only)
 * 모아목표 및 동행원 목록을 조회합니다.
 */
export async function listGoals(
  executor: QueryExecutor,
  ownerUserId?: string,
): Promise<GoalItem[]> {
  return runWithRls(executor, ownerUserId, async (exec) => {
    const goalsRes = await exec.query<GoalDbRow>(
      `SELECT goal_id::text, owner_user_id::text, goal_title, category_code,
              status_code, start_date, end_date, target_value_qty, unit_name,
              fixed_rule_text, input_rule_text, celebration_rule_text,
              penalty_rule_text, cheer_count
       FROM public.moa_goals
       WHERE deleted_yn = FALSE
         AND owner_user_id = $1::uuid
       ORDER BY created_at DESC`,
      [ownerUserId!.trim()],
    );

    if (goalsRes.rows.length === 0) {
      return [];
    }

    const goalIds = goalsRes.rows.map((r) => r.goal_id);
    const membersRes = await exec.query<GoalMemberDbRow>(
    `SELECT goal_member_id::text, goal_id::text, user_id::text, member_name,
            goal_role_code, allowance_target_yn, current_value_qty,
            achievement_rate, status_code
     FROM public.moa_goal_members
     WHERE goal_id = ANY($1::uuid[])
       AND deleted_yn = FALSE
     ORDER BY created_at ASC`,
    [goalIds],
  );

  const membersByGoal = new Map<string, GoalMemberDbRow[]>();
  for (const m of membersRes.rows) {
    const list = membersByGoal.get(m.goal_id) ?? [];
    list.push(m);
    membersByGoal.set(m.goal_id, list);
  }

  return goalsRes.rows.map((row) => {
    const targetValue = Number(row.target_value_qty ?? 0);
    const memberRows = membersByGoal.get(row.goal_id) ?? [];
    const companions = memberRows
      .filter((m) => m.goal_role_code !== 'VIEWER')
      .map((m) => mapGoalMemberRow(m, targetValue));
    const currentTotal = companions.reduce((sum, c) => sum + c.currentValue, 0);
    const progressRate =
      targetValue > 0
        ? Math.min(100, Math.round((currentTotal / targetValue) * 100))
        : 0;
    const category = row.category_code as GoalCategory;

    return {
      id: row.goal_id,
      title: row.goal_title,
      category,
      categoryLabel: CATEGORY_LABELS[category] ?? '생활습관',
      period: `${toDateStr(row.start_date)} ~ ${toDateStr(row.end_date)}`,
      dDay: toDateStr(row.end_date),
      nextSchedule: toDateStr(row.end_date),
      myRole: 'MANAGER',
      status: row.status_code as GoalStatus,
      progressRate,
      targetValue,
      currentTotal,
      unit: row.unit_name,
      fixedRule: row.fixed_rule_text ?? '',
      inputRule: row.input_rule_text ?? '',
      celebrationRule: row.celebration_rule_text ?? '',
      penaltyRule: row.penalty_rule_text ?? '',
      companions,
      viewers: memberRows
        .filter((m) => m.goal_role_code === 'VIEWER')
        .map((m) => ({ id: m.goal_member_id, name: m.member_name, note: '' })),
      cheerCount: Number(row.cheer_count ?? 0),
      userCheered: false,
      comments: [],
      records: [],
      recentRecords: [],
    };
  });
  });
}

/**
 * @concurrency IDEMPOTENT_APPEND
 * 모아목표와 기본 동행원을 생성합니다.
 */
export async function createGoal(
  pool: Pool,
  input: {
    userId?: string;
    title: string;
    category?: GoalCategory;
    start_date?: string;
    end_date?: string;
    target_value: number;
    unit?: string;
    fixed_rule?: string;
    member_name?: string;
  },
  actor?: AuditActor,
): Promise<GoalItem> {
  const rlsUserId = input.userId ?? actor?.by;
  if (!isUuid(rlsUserId)) {
    throw new UnauthorizedError('목표 생성을 위해 유효한 인증 사용자 ID(UUID)가 필요합니다.');
  }
  return withTransaction(pool, async (client) => {
    const ctx = await resolveUserAndGroupLedger(client, {
      userId: input.userId,
      actor,
    });
    const audit = buildCreateAudit(actor ?? { by: ctx.userId });
    const startDate = input.start_date ?? new Date().toISOString().slice(0, 10);
    const endDate = input.end_date ?? startDate;
    const category = input.category ?? 'HABIT';

    const goalRes = await client.query<GoalDbRow>(
      `INSERT INTO public.moa_goals (
         owner_user_id, linked_ledger_id, goal_title, category_code,
         status_code, start_date, end_date, target_value_qty, unit_name, fixed_rule_text,
         created_sys, created_by, updated_sys, updated_by
       ) VALUES ($1::uuid, $2::uuid, $3, $4, 'IN_PROGRESS', $5::date, $6::date, $7, $8, $9, $10, $11, $12, $13)
       RETURNING goal_id::text, owner_user_id::text, goal_title, category_code,
                 status_code, start_date, end_date, target_value_qty, unit_name,
                 fixed_rule_text, input_rule_text, celebration_rule_text,
                 penalty_rule_text, cheer_count`,
      [
        ctx.userId,
        ctx.ledgerId,
        input.title,
        category,
        startDate,
        endDate,
        Number(input.target_value),
        input.unit ?? '회',
        input.fixed_rule ?? null,
        audit.created_sys,
        audit.created_by,
        audit.updated_sys,
        audit.updated_by,
      ],
    );
    const goalRow = goalRes.rows[0];

    const memberRes = await client.query<GoalMemberDbRow>(
      `INSERT INTO public.moa_goal_members (
         goal_id, user_id, member_name, goal_role_code,
         created_sys, created_by, updated_sys, updated_by
       ) VALUES ($1::uuid, $2::uuid, $3, 'MANAGER', $4, $5, $6, $7)
       RETURNING goal_member_id::text, goal_id::text, user_id::text, member_name,
                 goal_role_code, allowance_target_yn, current_value_qty,
                 achievement_rate, status_code`,
      [
        goalRow.goal_id,
        ctx.userId,
        input.member_name ?? ctx.nickname,
        audit.created_sys,
        audit.created_by,
        audit.updated_sys,
        audit.updated_by,
      ],
    );

    const targetValue = Number(goalRow.target_value_qty ?? 0);
    return {
      id: goalRow.goal_id,
      title: goalRow.goal_title,
      category,
      categoryLabel: CATEGORY_LABELS[category] ?? '생활습관',
      period: `${toDateStr(goalRow.start_date)} ~ ${toDateStr(goalRow.end_date)}`,
      dDay: toDateStr(goalRow.end_date),
      nextSchedule: toDateStr(goalRow.end_date),
      myRole: 'MANAGER',
      status: goalRow.status_code as GoalStatus,
      progressRate: 0,
      targetValue,
      currentTotal: 0,
      unit: goalRow.unit_name,
      fixedRule: goalRow.fixed_rule_text ?? '',
      inputRule: '',
      celebrationRule: '',
      penaltyRule: '',
      companions: [mapGoalMemberRow(memberRes.rows[0], targetValue)],
      viewers: [],
      cheerCount: 0,
      userCheered: false,
      comments: [],
      records: [],
      recentRecords: [],
    };
  }, rlsUserId.trim());
}

/**
 * @concurrency PESSIMISTIC_FOR_UPDATE
 * 목표 및 동행원 행을 잠그고 실천 기록을 저장하며 달성률을 원자적으로 갱신합니다.
 */
export async function logGoalExecution(
  pool: Pool,
  input: {
    goalId: string;
    goalMemberId?: string;
    recordedValue: number;
    executedDate?: string;
    memo?: string;
    userId?: string;
  },
  actor?: AuditActor,
): Promise<{ log: PersistedGoalLog; achievement_rate: number } | null> {
  if (!isUuid(input.goalId)) {
    return null;
  }
  const rlsUserId = input.userId ?? actor?.by;
  if (!isUuid(rlsUserId)) {
    throw new UnauthorizedError('목표 실천 기록을 위해 유효한 인증 사용자 ID(UUID)가 필요합니다.');
  }

  return withTransaction(pool, async (client) => {
    const lockedGoal = await lockForUpdate(
      client,
      'public.moa_goals',
      'goal_id',
      input.goalId,
      'goal_id::text, owner_user_id::text, target_value_qty',
    );
    if (!lockedGoal) {
      return null;
    }

    let targetMemberId = isUuid(input.goalMemberId)
      ? input.goalMemberId!.trim()
      : undefined;

    if (!targetMemberId) {
      const mRes = await client.query<{ goal_member_id: string }>(
        `SELECT goal_member_id::text
         FROM public.moa_goal_members
         WHERE goal_id = $1::uuid
           AND deleted_yn = FALSE
         ORDER BY created_at ASC
         LIMIT 1`,
        [input.goalId],
      );
      targetMemberId = mRes.rows[0]?.goal_member_id;
    }

    if (!targetMemberId) {
      return null;
    }

    const lockedMember = await lockForUpdate(
      client,
      'public.moa_goal_members',
      'goal_member_id',
      targetMemberId,
      'goal_member_id::text, current_value_qty',
    );
    if (!lockedMember) {
      return null;
    }

    const ownerUserId = String(lockedGoal.owner_user_id);
    const createAudit = buildCreateAudit(actor ?? { by: ownerUserId });
    const updateAudit = buildUpdateAudit(actor ?? { by: ownerUserId });
    const executedDate =
      input.executedDate ?? new Date().toISOString().slice(0, 10);

    const insertedLog = await client.query<GoalLogDbRow>(
      `INSERT INTO public.moa_goal_logs (
         goal_id, goal_member_id, executed_date, recorded_value_qty, memo_text,
         created_sys, created_by, updated_sys, updated_by
       ) VALUES ($1::uuid, $2::uuid, $3::date, $4, $5, $6, $7, $8, $9)
       RETURNING goal_log_id::text, goal_id::text, goal_member_id::text,
                 executed_date, recorded_value_qty, memo_text`,
      [
        input.goalId,
        targetMemberId,
        executedDate,
        Number(input.recordedValue),
        input.memo ?? null,
        createAudit.created_sys,
        createAudit.created_by,
        createAudit.updated_sys,
        createAudit.updated_by,
      ],
    );

    const newCurrent =
      Number(lockedMember.current_value_qty ?? 0) + Number(input.recordedValue);
    const targetValue = Number(lockedGoal.target_value_qty ?? 0);
    const rate =
      targetValue > 0
        ? Math.min(100, Number(((newCurrent / targetValue) * 100).toFixed(2)))
        : 0;
    const memberStatus = rate >= 100 ? 'COMPLETED' : 'IN_PROGRESS';

    await client.query(
      `UPDATE public.moa_goal_members
       SET current_value_qty = $1,
           achievement_rate = $2,
           status_code = $3,
           updated_sys = $4,
           updated_at = CURRENT_TIMESTAMP,
           updated_by = $5,
           version = version + 1
       WHERE goal_member_id = $6::uuid
         AND deleted_yn = FALSE`,
      [
        newCurrent,
        rate,
        memberStatus,
        updateAudit.updated_sys,
        updateAudit.updated_by,
        targetMemberId,
      ],
    );

    const row = insertedLog.rows[0];
    return {
      log: {
        goal_log_id: row.goal_log_id,
        goal_id: row.goal_id,
        goal_member_id: row.goal_member_id,
        executed_date: toDateStr(row.executed_date),
        recorded_value: Number(row.recorded_value_qty),
        memo: row.memo_text ?? undefined,
      },
      achievement_rate: rate,
    };
  }, rlsUserId.trim());
}
