import type { NextFunction, Request, Response } from 'express';
import type { Pool } from 'pg';
import { DatabaseUnavailableError } from '../db/pool';
import {
  DomainConflictError,
  isDbConnectionError,
  OptimisticLockError,
} from '../db/repository';
import { DuplicateTransactionError } from '../repositories/ledgerRepository';

export function handleRouteError(res: Response, err: unknown): void {
  if (isDbConnectionError(err)) {
    res.status(503).json({
      error:
        err instanceof DatabaseUnavailableError
          ? err.message
          : '데이터베이스에 연결되어 있지 않습니다. 잠시 후 다시 시도해주세요.',
      code: 'DB_UNAVAILABLE',
    });
    return;
  }
  if (err instanceof OptimisticLockError || err instanceof DomainConflictError) {
    res.status(409).json({
      error: err.message,
      code: err.code,
    });
    return;
  }
  if (err instanceof DuplicateTransactionError) {
    res.status(409).json({
      warning: err.code,
      message: err.message,
      duplicate_id: err.duplicateId,
    });
    return;
  }
  console.error('[MoaBogo API Error]', err);
  res.status(500).json({
    error: '서버 내부 처리 중 오류가 발생했습니다.',
    code: 'INTERNAL_SERVER_ERROR',
  });
}

export function resolveRequestUserId(req: Request): string | undefined {
  const headerId = req.header('x-user-id')?.trim();
  if (headerId) return headerId;
  const queryId = typeof req.query.user_id === 'string' ? req.query.user_id.trim() : '';
  return queryId || undefined;
}

export function createRequireDbMiddleware(resolvePool: () => Pool | null) {
  return (_req: Request, res: Response, next: NextFunction) => {
    const pool = resolvePool();
    if (!pool) {
      res.status(503).json({
        error: '데이터베이스에 연결되어 있지 않습니다. 서비스 관리자에게 문의하세요.',
        code: 'DB_UNAVAILABLE',
      });
      return;
    }
    res.locals.dbPool = pool;
    next();
  };
}
