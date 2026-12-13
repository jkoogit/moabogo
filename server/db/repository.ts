import type { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { DatabaseUnavailableError } from './pool';

export interface QueryExecutor {
  query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: readonly unknown[],
  ): Promise<QueryResult<R>>;
}

/**
 * 4대 RDBMS 동시성 제어 전략 (@concurrency JSDoc 규약)
 * - OPTIMISTIC_LOCK: 단일 행 수정/삭제 시 version = $expected 조건 검증 (불일치 시 409)
 * - PESSIMISTIC_FOR_UPDATE: 트랜잭션 내 lockForUpdate로 부모/대상 행 잠금 후 상태·잔액 검증
 * - AGGREGATE_ROOT_LOCK: 부모+자식 일괄 저장 시 부모 version 선행 증가 후 자식 반영
 * - IDEMPOTENT_APPEND: 읽기 전용 조회 또는 idempotency_hash UNIQUE 기반 멱등 추가
 */
export type ConcurrencyStrategy =
  | 'OPTIMISTIC_LOCK'
  | 'PESSIMISTIC_FOR_UPDATE'
  | 'AGGREGATE_ROOT_LOCK'
  | 'IDEMPOTENT_APPEND';

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

const SAFE_SQL_IDENTIFIER_REGEX = /^[a-z_][a-z0-9_]*(\.[a-z_][a-z0-9_]*)?$/i;

function assertSafeIdentifier(identifier: string, label: string): string {
  const trimmed = identifier.trim();
  if (!SAFE_SQL_IDENTIFIER_REGEX.test(trimmed)) {
    throw new Error(`유효하지 않은 SQL 식별자(${label}): ${identifier}`);
  }
  return trimmed;
}

export interface AuditActor {
  sys?: string;
  by?: string;
}

export interface CreateAuditFields {
  created_sys: string;
  created_by: string;
  updated_sys: string;
  updated_by: string;
}

export interface UpdateAuditFields {
  updated_sys: string;
  updated_by: string;
}

export class OptimisticLockError extends Error {
  readonly code = 'OPTIMISTIC_LOCK_CONFLICT';
  readonly statusCode = 409;

  constructor(entityName: string, expectedVersion?: number) {
    super(
      expectedVersion !== undefined
        ? `${entityName} 낙관적 락 충돌이 발생했습니다 (기대 버전: ${expectedVersion}).`
        : `${entityName} 낙관적 락 충돌이 발생했습니다.`,
    );
    this.name = 'OptimisticLockError';
  }
}

export class UnauthorizedError extends Error {
  readonly code = 'UNAUTHORIZED';
  readonly statusCode = 401;

  constructor(message = '유효한 인증 사용자 ID(UUID)가 필요합니다.') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

export class RepositoryValidationError extends Error {
  public readonly status = 400;
  public readonly code = 'VALIDATION_ERROR';
  constructor(message: string) {
    super(message);
    this.name = 'RepositoryValidationError';
  }
}

export class DomainConflictError extends Error {
  readonly code: string;
  readonly statusCode = 409;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'DomainConflictError';
    this.code = code;
  }
}

export function buildCreateAudit(actor?: AuditActor): CreateAuditFields {
  const sys = actor?.sys?.trim() || 'WEB_APP';
  const by = actor?.by?.trim() || 'SYSTEM';
  return {
    created_sys: sys,
    created_by: by,
    updated_sys: sys,
    updated_by: by,
  };
}

export function buildUpdateAudit(actor?: AuditActor): UpdateAuditFields {
  return {
    updated_sys: actor?.sys?.trim() || 'WEB_APP',
    updated_by: actor?.by?.trim() || 'SYSTEM',
  };
}

export function assertOptimisticLock(
  rowCount: number | null | undefined,
  entityName: string,
  expectedVersion?: number,
): void {
  if (!rowCount || rowCount <= 0) {
    throw new OptimisticLockError(entityName, expectedVersion);
  }
}

/**
 * Set transaction-local PostgreSQL RLS user context (`app.current_user_id`).
 */
export async function setRlsUserContext(
  executor: QueryExecutor,
  userId?: string | null,
): Promise<void> {
  if (userId && UUID_REGEX.test(userId)) {
    await executor.query(`SELECT set_config('app.current_user_id', $1, true)`, [userId.trim()]);
  }
}

/**
 * Run a read/write query with RLS user context when `executor` is a `Pool` and `userId` is a valid UUID.
 */
export async function runWithRls<T>(
  executor: QueryExecutor,
  userId: string | undefined | null,
  fn: (exec: QueryExecutor) => Promise<T>,
): Promise<T> {
  if (!isUuid(userId)) {
    throw new UnauthorizedError('RLS 컨텍스트 설정을 위해 유효한 인증 사용자 ID(UUID)가 필요합니다.');
  }
  const trimmedUserId = userId.trim();
  if (
    'connect' in executor &&
    typeof (executor as Pool).connect === 'function' &&
    !('release' in executor)
  ) {
    return withTransaction(executor as Pool, (client) => fn(client), trimmedUserId);
  }
  await setRlsUserContext(executor, trimmedUserId);
  return fn(executor);
}

/**
 * Execute a callback inside a PostgreSQL transaction (BEGIN / COMMIT / ROLLBACK).
 */
export async function withTransaction<T>(
  pool: Pool,
  fn: (client: PoolClient) => Promise<T>,
  rlsUserId?: string,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await setRlsUserContext(client, rlsUserId);
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Preserve original error if ROLLBACK fails on broken connection
    }
    throw err;
  } finally {
    client.release();
  }
}

/**
 * @concurrency PESSIMISTIC_FOR_UPDATE
 * 트랜잭션(withTransaction) 내부에서 대상/부모 행을 SELECT ... FOR UPDATE로 배타 잠금합니다.
 */
export async function lockForUpdate<R extends QueryResultRow = QueryResultRow>(
  client: PoolClient,
  tableName: string,
  idColumn: string,
  id: string,
  selectColumns: string = '*',
): Promise<R | null> {
  const safeTable = assertSafeIdentifier(tableName, 'tableName');
  const safeIdCol = assertSafeIdentifier(idColumn, 'idColumn');
  const safeCols =
    selectColumns.trim() === '*'
      ? '*'
      : selectColumns
          .split(',')
          .map((c) => assertSafeIdentifier(c.trim().replace(/::[a-z0-9_]+$/i, ''), 'column') + (c.trim().match(/::[a-z0-9_]+$/i)?.[0] ?? ''))
          .join(', ');

  const res = await client.query<R>(
    `SELECT ${safeCols}
       FROM ${safeTable}
      WHERE ${safeIdCol} = $1
        AND deleted_yn = FALSE
      FOR UPDATE`,
    [id],
  );
  return res.rows[0] ?? null;
}

/**
 * Soft-delete an entity by primary key with audit columns and optional optimistic lock version.
 * Returns true if deleted, false if not found, or throws OptimisticLockError on version mismatch.
 */
export async function softDeleteById(
  executor: QueryExecutor,
  tableName: string,
  idColumn: string,
  id: string,
  actor?: AuditActor,
  expectedVersion?: number,
): Promise<boolean> {
  const safeTable = assertSafeIdentifier(tableName, 'tableName');
  const safeIdCol = assertSafeIdentifier(idColumn, 'idColumn');
  const audit = buildUpdateAudit(actor);
  const params: unknown[] = [audit.updated_sys, audit.updated_by, id];
  let versionClause = '';
  if (expectedVersion !== undefined) {
    params.push(expectedVersion);
    versionClause = ` AND version = $${params.length}`;
  }

  const updateRes = await executor.query(
    `UPDATE ${safeTable}
        SET deleted_yn = TRUE,
            deleted_at = CURRENT_TIMESTAMP,
            updated_sys = $1,
            updated_by = $2,
            version = version + 1
      WHERE ${safeIdCol} = $3
        AND deleted_yn = FALSE${versionClause}
      RETURNING ${safeIdCol}, version`,
    params,
  );

  if ((updateRes.rowCount ?? 0) > 0) {
    return true;
  }

  if (expectedVersion !== undefined) {
    const existsRes = await executor.query(
      `SELECT version FROM ${safeTable} WHERE ${safeIdCol} = $1 AND deleted_yn = FALSE`,
      [id],
    );
    if ((existsRes.rowCount ?? 0) > 0) {
      throw new OptimisticLockError(safeTable, expectedVersion);
    }
  }

  return false;
}

const PG_CONNECTION_ERROR_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'EPIPE',
  'ENOTFOUND',
  'ETIMEDOUT',
  'EHOSTUNREACH',
  '57P01',
  '57P02',
  '57P03',
  '08001',
  '08003',
  '08004',
  '08006',
  '28000',
  '28P01',
  '3D000',
  '53300',
]);

export function isDbConnectionError(err: unknown): boolean {
  if (err instanceof DatabaseUnavailableError) {
    return true;
  }
  if (!err || typeof err !== 'object') {
    return false;
  }
  const code = (err as { code?: string }).code;
  return typeof code === 'string' && PG_CONNECTION_ERROR_CODES.has(code);
}
