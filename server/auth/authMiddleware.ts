import type { NextFunction, Request, Response } from 'express';
import { verifyAuthToken, type AuthRole } from './tokenService';

export interface AuthenticatedUser {
  userId: string;
  role: AuthRole;
  tokenId: string;
}

/**
 * Authorization 헤더에서 Bearer 토큰을 추출합니다.
 */
export function extractBearerToken(req: Request): string | null {
  const authHeader = req.header('authorization')?.trim();
  if (!authHeader) return null;
  const match = /^Bearer\s+(.+)$/i.exec(authHeader);
  return match ? match[1].trim() : null;
}

/**
 * 서명된 JWT 액세스 토큰을 검증하고 res.locals.authUser를 주입하는 인증 미들웨어.
 * 미인증·만료·변조 토큰 요청은 401 Unauthorized로 차단합니다.
 */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({
      error: '로그인이 필요합니다. 유효한 인증 토큰이 없습니다.',
      code: 'UNAUTHORIZED',
    });
    return;
  }

  let claims = null;
  try {
    claims = verifyAuthToken(token);
  } catch (err) {
    console.error('[MoaBogo Auth Config Error]', err);
    res.status(500).json({
      error: '인증 구성 오류가 발생했습니다.',
      code: 'AUTH_CONFIG_ERROR',
    });
    return;
  }

  if (!claims) {
    res.status(401).json({
      error: '인증 토큰이 유효하지 않거나 만료되었습니다.',
      code: 'UNAUTHORIZED',
    });
    return;
  }

  const authUser: AuthenticatedUser = {
    userId: claims.sub,
    role: claims.role,
    tokenId: claims.jti,
  };
  res.locals.authUser = authUser;
  next();
}

/**
 * 특정 역할(Role) 목록 중 하나 이상을 만족하는지 검증하는 권한 미들웨어.
 */
export function requireRole(allowedRoles: AuthRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const authUser = res.locals.authUser as AuthenticatedUser | undefined;
    if (!authUser) {
      res.status(401).json({
        error: '인증이 필요합니다.',
        code: 'UNAUTHORIZED',
      });
      return;
    }
    if (!allowedRoles.includes(authUser.role)) {
      res.status(403).json({
        error: '해당 리소스에 접근할 권한이 없습니다.',
        code: 'FORBIDDEN',
        requiredRoles: allowedRoles,
        currentRole: authUser.role,
      });
      return;
    }
    next();
  };
}

/**
 * 관리자(ADMIN) 또는 운영자(OPS) 역할을 요구하는 인가 미들웨어.
 * 반드시 requireAuth 이후에 실행되어야 합니다.
 */
export function requireAdminOrOpsRole(req: Request, res: Response, next: NextFunction): void {
  requireRole(['ADMIN', 'OPS'])(req, res, next);
}

/**
 * 모듈라 모놀리스 / 내부 도메인 간 통신 전용 가드 (X-Internal-Service-Key + X-Timestamp 재전송 방어)
 */
export function requireInternalServiceAuth(req: Request, res: Response, next: NextFunction): void {
  const internalKey = req.header('x-internal-service-key')?.trim();
  const expectedKey = process.env.INTERNAL_SERVICE_SECRET || process.env.SESSION_SECRET;

  if (internalKey && expectedKey && internalKey === expectedKey) {
    // 타임스탬프 재전송 공격 방어 (±5분 유효성 검증)
    const timestampHeader = req.header('x-timestamp')?.trim();
    if (timestampHeader) {
      const clientTime = Number(timestampHeader);
      const now = Date.now();
      const maxDeltaMs = 5 * 60 * 1000; // 5분
      if (Number.isNaN(clientTime) || Math.abs(now - clientTime) > maxDeltaMs) {
        res.status(401).json({
          error: '요청 시간이 만료되었거나 유효하지 않습니다. (Replay Attack Prevention)',
          code: 'TIMESTAMP_EXPIRED',
        });
        return;
      }
    }

    next();
    return;
  }

  // 내부 키가 없는 경우 ADMIN/OPS 인증 토큰으로 폴백 검증
  requireAuth(req, res, () => {
    requireAdminOrOpsRole(req, res, next);
  });
}


