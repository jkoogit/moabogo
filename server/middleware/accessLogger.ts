import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

const SENSITIVE_HEADERS = new Set([
  'authorization',
  'cookie',
  'set-cookie',
  'x-host-token',
  'x-api-key',
  'proxy-authorization',
]);

const OBSERVABLE_HEADERS = [
  'user-agent',
  'origin',
  'referer',
  'x-client-platform',
  'content-type',
  'x-request-id',
] as const;

const SAFE_REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;

export interface AccessLogEntry {
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  event: 'http_access';
  requestId: string;
  method: string;
  path: string;
  statusCode: number;
  latencyMs: number;
  ip: string;
  userId: string | null;
  streamType?: 'sse';
  headers: Record<string, string>;
}

export interface AccessLoggerOptions {
  /** 테스트/커스텀 전송용 로그 싱크 (기본값: stdout JSON 한 줄 출력) */
  sink?: (entry: AccessLogEntry) => void;
  /** 특정 요청을 액세스 로깅에서 제외할 때 사용 */
  skip?: (req: Request) => boolean;
}

function resolveRequestId(req: Request): string {
  const incoming = req.header('x-request-id')?.trim();
  if (incoming && SAFE_REQUEST_ID_PATTERN.test(incoming)) {
    return incoming;
  }
  return crypto.randomUUID();
}

function maskRequestHeaders(req: Request): Record<string, string> {
  const masked: Record<string, string> = {};

  for (const [rawKey, rawVal] of Object.entries(req.headers)) {
    const key = rawKey.toLowerCase();
    if (SENSITIVE_HEADERS.has(key)) {
      masked[key] = '[REDACTED]';
      continue;
    }
    if ((OBSERVABLE_HEADERS as readonly string[]).includes(key) && rawVal !== undefined) {
      masked[key] = Array.isArray(rawVal) ? rawVal.join(', ') : String(rawVal);
    }
  }

  return masked;
}

/**
 * JSON 구조화 HTTP 액세스 로거 미들웨어.
 * - X-Request-Id 발급/승계, 민감 헤더([REDACTED]) 마스킹, query string 제거
 * - SSE 스트림(text/event-stream)은 finish/close 단일 가드 및 streamType: 'sse'로 구분 기록
 */
export function createAccessLoggerMiddleware(options: AccessLoggerOptions = {}) {
  const sink =
    options.sink ??
    ((entry: AccessLogEntry) => {
      console.log(JSON.stringify(entry));
    });

  return (req: Request, res: Response, next: NextFunction): void => {
    const requestId = resolveRequestId(req);
    res.setHeader('X-Request-Id', requestId);
    res.locals.requestId = requestId;

    if (options.skip?.(req)) {
      next();
      return;
    }

    const startNs = process.hrtime.bigint();
    let logged = false;

    const emitLog = () => {
      if (logged) return;
      logged = true;

      const elapsedMs = Number(process.hrtime.bigint() - startNs) / 1_000_000;
      const latencyMs = Math.round(elapsedMs * 100) / 100;
      const statusCode = res.statusCode || 200;
      const contentType = String(res.getHeader('content-type') ?? '').toLowerCase();
      const isSse = contentType.includes('text/event-stream');
      const authUser = res.locals.authUser as { userId?: string } | undefined;

      const entry: AccessLogEntry = {
        timestamp: new Date().toISOString(),
        level: statusCode >= 500 ? 'error' : statusCode >= 400 ? 'warn' : 'info',
        event: 'http_access',
        requestId,
        method: req.method,
        path: req.originalUrl.split('?')[0] || req.path,
        statusCode,
        latencyMs,
        ip: req.ip || req.socket.remoteAddress || 'unknown',
        userId: authUser?.userId ?? null,
        ...(isSse ? { streamType: 'sse' as const } : {}),
        headers: maskRequestHeaders(req),
      };

      sink(entry);
    };

    res.on('finish', emitLog);
    res.on('close', emitLog);
    next();
  };
}
