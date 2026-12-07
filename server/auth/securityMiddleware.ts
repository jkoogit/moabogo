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

function resolveAllowedHosts(env: NodeJS.ProcessEnv = process.env): Set<string> | null {
  const raw = env.ALLOWED_HOSTS?.trim();
  if (!raw || raw === 'true' || raw === '*') {
    return null;
  }
  const hosts = raw
    .split(',')
    .map((h) => h.trim().toLowerCase().replace(/:\d+$/, ''))
    .filter(Boolean);
  return hosts.length > 0 ? new Set(hosts) : null;
}

function extractHostname(hostHeader: string | undefined): string {
  if (!hostHeader) return '';
  const trimmed = hostHeader.trim().toLowerCase();
  if (trimmed.startsWith('[')) {
    const endIdx = trimmed.indexOf(']');
    return endIdx > 0 ? trimmed.slice(0, endIdx + 1) : trimmed;
  }
  return trimmed.replace(/:\d+$/, '');
}

/**
 * ALLOWED_HOSTS 환경변수 기반 Host 헤더 검증 미들웨어.
 * 컨테이너 내부 루프백 헬스체크(/api/v1/health)는 항상 허용합니다.
 */
export function createAllowedHostsMiddleware(env: NodeJS.ProcessEnv = process.env) {
  const allowedHosts = resolveAllowedHosts(env);

  return (req: Request, res: Response, next: NextFunction): void => {
    if (allowedHosts === null) {
      next();
      return;
    }

    const hostname = extractHostname(req.header('host'));
    if (
      req.path === '/api/v1/health' &&
      (hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '[::1]')
    ) {
      next();
      return;
    }

    if (!hostname || !allowedHosts.has(hostname)) {
      res.status(403).json({
        error: '허용되지 않은 호스트(Host)입니다.',
        code: 'HOST_FORBIDDEN',
      });
      return;
    }

    next();
  };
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
  /** 버킷 맵 최대 보관 수 (기본 10,000, 초과 시 만료분 우선 정리 후 LRU 퇴거) */
  maxEntries?: number;
  /** 특정 요청을 해당 Rate Limiter 카운팅에서 제외하는 조건 함수 */
  skip?: (req: Request) => boolean;
}

/**
 * 외부 의존성 없는 경량 인메모리 고정 윈도우 Rate Limiter 미들웨어.
 * - maxEntries 상한 및 LRU 퇴거로 IP 스푸핑/대량 트래픽 시 메모리 OOM을 방지합니다.
 */
export function createRateLimitMiddleware(options: RateLimitOptions) {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  const maxEntries = Math.max(1, Math.floor(options.maxEntries ?? 10_000));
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
    if (options.skip?.(req)) {
      next();
      return;
    }

    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${options.keyPrefix ?? 'global'}:${ip}`;
    const now = Date.now();
    const existing = buckets.get(key);

    if (!existing || existing.resetAt <= now) {
      if (existing) {
        buckets.delete(key);
      }
      if (buckets.size >= maxEntries) {
        for (const [entryKey, entryVal] of buckets.entries()) {
          if (entryVal.resetAt <= now) {
            buckets.delete(entryKey);
          }
        }
        while (buckets.size >= maxEntries) {
          const oldestKey = buckets.keys().next().value;
          if (oldestKey === undefined) break;
          buckets.delete(oldestKey);
        }
      }
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    // LRU 갱신: 활성 키를 Map tail로 이동
    buckets.delete(key);
    existing.count += 1;
    buckets.set(key, existing);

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
