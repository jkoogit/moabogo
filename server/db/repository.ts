import type { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { DatabaseUnavailableError } from './pool';

export interface QueryExecutor {
  query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: readonly unknown[],
  ): Promise<QueryResult<R>>;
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
 * Execute a callback inside a PostgreSQL transaction (BEGIN / COMMIT / ROLLBACK).
 */
export async function withTransaction<T>(
  pool: Pool,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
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
  const audit = buildUpdateAudit(actor);
  const params: unknown[] = [audit.updated_sys, audit.updated_by, id];
  let versionClause = '';
  if (expectedVersion !== undefined) {
    params.push(expectedVersion);
    versionClause = ` AND version = $${params.length}`;
  }

  const updateRes = await executor.query(
    `UPDATE ${tableName}
        SET deleted_yn = TRUE,
            deleted_at = CURRENT_TIMESTAMP,
            updated_sys = $1,
            updated_by = $2,
            version = version + 1
      WHERE ${idColumn} = $3
        AND deleted_yn = FALSE${versionClause}
      RETURNING ${idColumn}, version`,
    params,
  );

  if ((updateRes.rowCount ?? 0) > 0) {
    return true;
  }

  if (expectedVersion !== undefined) {
    const existsRes = await executor.query(
      `SELECT version FROM ${tableName} WHERE ${idColumn} = $1 AND deleted_yn = FALSE`,
      [id],
    );
    if ((existsRes.rowCount ?? 0) > 0) {
      throw new OptimisticLockError(tableName, expectedVersion);
    }
  }

  return false;
}

const PG_CONNECTION_ERROR_CODES = new Set([
  'ECONNREFUSED',
  'ENOTFOUND',
  'ETIMEDOUT',
  'EHOSTUNREACH',
  '57P01',
  '57P02',
  '57P03',
  '08001',
  '08006',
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
