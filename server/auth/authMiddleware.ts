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
 * 관리자(ADMIN) 또는 운영자(OPS) 역할을 요구하는 인가 미들웨어.
 * 반드시 requireAuth 이후에 실행되어야 합니다.
 */
export function requireAdminOrOpsRole(req: Request, res: Response, next: NextFunction): void {
  const authUser = res.locals.authUser as AuthenticatedUser | undefined;
  if (!authUser) {
    res.status(401).json({
      error: '인증이 필요합니다.',
      code: 'UNAUTHORIZED',
    });
    return;
  }

  if (authUser.role !== 'ADMIN' && authUser.role !== 'OPS') {
    res.status(403).json({
      error: '운영자 또는 관리자 권한이 필요합니다.',
      code: 'FORBIDDEN',
    });
    return;
  }

  next();
}
