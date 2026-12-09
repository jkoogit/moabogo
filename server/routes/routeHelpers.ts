import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { Pool } from 'pg';
import type { AuthenticatedUser } from '../auth/authMiddleware';
import { DatabaseUnavailableError } from '../db/pool';
import {
  DomainConflictError,
  isDbConnectionError,
  OptimisticLockError,
  RepositoryValidationError,
  UnauthorizedError,
} from '../db/repository';
import { DuplicateTransactionError } from '../repositories/ledgerRepository';
import { EmailVerificationError } from '../services/emailVerificationService';
import { OAuthServiceError } from '../services/oauthService';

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
  if (err instanceof EmailVerificationError || err instanceof OAuthServiceError) {
    res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
    });
    return;
  }
  if (err instanceof RepositoryValidationError) {
    res.status(400).json({
      error: err.message,
      code: err.code,
    });
    return;
  }
  if (err instanceof UnauthorizedError) {
    res.status(401).json({
      error: err.message,
      code: err.code,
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

/**
 * 서명 검증을 통과한 인증 컨텍스트(res.locals.authUser)에서만 사용자 ID를 추출합니다.
 * x-user-id 헤더나 query.user_id 등 클라이언트가 임의로 변조 가능한 값은 신뢰하지 않습니다.
 */
export function resolveRequestUserId(_req: Request, res?: Response): string | undefined {
  const authUser = res?.locals?.authUser as AuthenticatedUser | undefined;
  const userId = authUser?.userId?.trim();
  return userId || undefined;
}

/**
 * 요청 본문의 금액 필드가 유한한 양수(> 0)인지 검증합니다.
 * 음수, 0, NaN, Infinity, 비숫자 문자열은 null을 반환합니다.
 */
export function parsePositiveAmount(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') {
    return null;
  }
  const num = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isFinite(num) || num <= 0) {
    return null;
  }
  return num;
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

/**
 * Express 4 비동기 라우트 핸들러 래퍼.
 * 미처리 Promise 거부를 next(err)로 전달해 전역 에러 미들웨어가 일관되게 처리하도록 보장합니다.
 */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown> | unknown,
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
