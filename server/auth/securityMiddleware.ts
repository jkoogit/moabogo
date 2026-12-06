import type { NextFunction, Request, Response } from 'express';

const DEFAULT_DEV_ORIGINS = new Set([
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]);

function resolveAllowedOrigins(): Set<string> | null {
  const raw = process.env.CORS_ALLOWED_ORIGINS?.trim();
  if (!raw) {
    return process.env.NODE_ENV === 'production' ? new Set<string>() : DEFAULT_DEV_ORIGINS;
  }
  if (raw === '*') return null;
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

/**
 * 보안 응답 헤더(nosniff, X-Frame-Options, Referrer-Policy 등) 및 CORS 허용 정책을 적용합니다.
 */
export function createSecurityHeadersAndCorsMiddleware() {
  const allowedOrigins = resolveAllowedOrigins();

  return (req: Request, res: Response, next: NextFunction): void => {
    res.setHeader('X-Application-Name', 'MoaBogo');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-XSS-Protection', '0');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

    const origin = req.header('origin');
    if (origin) {
      const isAllowed = allowedOrigins === null || allowedOrigins.has(origin);
      if (isAllowed) {
        res.setHeader('Access-Control-Allow-Origin', allowedOrigins === null ? '*' : origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Content-Type, Authorization, X-Idempotency-Key, X-Client-Platform, X-Host-Token',
        );
      } else if (req.method === 'OPTIONS') {
        res.status(403).json({ error: '허용되지 않은 CORS 출처입니다.', code: 'CORS_FORBIDDEN' });
        return;
      }
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    next();
  };
}

export interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
  keyPrefix?: string;
}

/**
 * 외부 의존성 없는 경량 인메모리 고정 윈도우 Rate Limiter 미들웨어.
 */
export function createRateLimitMiddleware(options: RateLimitOptions) {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of buckets.entries()) {
      if (entry.resetAt <= now) {
        buckets.delete(key);
      }
    }
  }, Math.max(30_000, options.windowMs));
  cleanupTimer.unref?.();

  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${options.keyPrefix ?? 'global'}:${ip}`;
    const now = Date.now();
    const existing = buckets.get(key);

    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    existing.count += 1;
    if (existing.count > options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.',
        code: 'RATE_LIMIT_EXCEEDED',
      });
      return;
    }

    next();
  };
}
