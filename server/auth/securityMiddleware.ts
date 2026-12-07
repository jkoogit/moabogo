import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import {
  appendDecoyAuditLog,
  createDecoyTrapPayload,
  createShadowDecoyReadResponse,
  isIssuedHoneyToken,
  type DecoyAuditLog,
} from '../decoy/decoyFixtures';
import { getDbPool } from '../db/pool';
import {
  persistDecoyAuditLog,
  upsertDecoyQuarantineInDb,
} from '../repositories/decoyRepository';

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

// ============================================================================
// 7차계획(050007) 7P-01: Honeypot Sinkhole + 실서비스 차단 이중 방어 미들웨어
// ============================================================================

export const DECOY_TRACE_COOKIE_NAME = 'mb_hv_trace';

export const SCANNER_TRAP_PATHS = new Set<string>([
  '/.env',
  '/.env.local',
  '/.git/config',
  '/.git/head',
  '/docker-compose.yml',
  '/wp-admin',
  '/wp-login.php',
  '/xmlrpc.php',
  '/phpmyadmin',
  '/actuator/env',
  '/api/v1/admin/dump',
  '/api/v1/users/export',
  '/api/v1/debug/vars',
]);

const AI_CRAWLER_AND_SCANNER_UA_RE =
  /gptbot|chatgpt-user|oai-searchbot|claudebot|claude-web|anthropic-ai|ccbot|google-extended|bytespider|perplexitybot|applebot-extended|diffbot|omgili|sqlmap|nikto|nuclei|masscan|zgrab|dirbuster|gobuster|ffuf|wfuzz|acunetix|nessus|wpscan|nmap/i;

export interface DecoyQuarantineEntry {
  id: string;
  clientIp: string;
  fingerprint: string;
  traceId: string;
  reason: string;
  quarantinedAt: string;
  expiresAt: number;
  hitCount: number;
}

export interface DecoyHoneypotOptions {
  enabled?: boolean;
  ttlMs?: number;
  rateLimitMax?: number;
  cookieSecret?: string;
  maxEntries?: number;
  shadowReadRouting?: boolean;
  tarpitMs?: number;
  probeThreshold?: number;
  probeWindowMs?: number;
}

const PROCESS_FALLBACK_COOKIE_SECRET = crypto.randomBytes(32).toString('hex');

export function resolveDecoyHoneypotEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const raw = env.ENABLE_DECOY_HONEYPOT?.trim().toLowerCase();
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  return env.NODE_ENV !== 'production';
}

function resolvePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number(raw.trim());
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

function resolveDecoyCookieSecret(
  override?: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  return (
    override?.trim() ||
    env.DECOY_COOKIE_SECRET?.trim() ||
    env.AUTH_JWT_SECRET?.trim() ||
    PROCESS_FALLBACK_COOKIE_SECRET
  );
}

export function normalizeSecurityPath(rawPath: string): string {
  const clean = rawPath.split('?')[0].trim().toLowerCase().replace(/\/+$/, '');
  return clean || '/';
}

export function computeClientFingerprint(req: Request): string {
  const ja3 = req.header('x-ja3-fingerprint') ?? req.header('cf-ja3-hash') ?? '';
  const ja4 = req.header('x-ja4-fingerprint') ?? '';
  const raw = [
    req.header('user-agent') ?? '',
    req.header('accept') ?? '',
    req.header('accept-language') ?? '',
    req.header('accept-encoding') ?? '',
    ja3,
    ja4,
  ].join('|');
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 32);
}

export function extractHoneyTokenFromRequest(req: Request): string | null {
  const auth = req.header('authorization')?.trim();
  if (auth) {
    const match = /^Bearer\s+(.+)$/i.exec(auth);
    if (match && match[1].trim().startsWith('mb_ht_')) {
      return match[1].trim();
    }
  }
  const apiKey = req.header('x-api-key')?.trim();
  if (apiKey && apiKey.startsWith('mb_ht_')) {
    return apiKey;
  }
  if (typeof req.query?.api_key === 'string' && req.query.api_key.trim().startsWith('mb_ht_')) {
    return req.query.api_key.trim();
  }
  return null;
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key) {
      result[key] = decodeURIComponent(val);
    }
  }
  return result;
}

export function signDecoyTraceToken(traceId: string, secret: string): string {
  const sig = crypto.createHmac('sha256', secret).update(traceId).digest('hex');
  return `${traceId}.${sig}`;
}

export function verifyDecoyTraceToken(token: string | undefined, secret: string): string | null {
  if (!token) return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const traceId = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!traceId || !providedSig || !/^[a-f0-9]+$/i.test(providedSig)) {
    return null;
  }
  const expectedSig = crypto.createHmac('sha256', secret).update(traceId).digest('hex');
  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    return null;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf) ? traceId : null;
}

export function createDecoyQuarantineStore(maxEntries = 10_000) {
  const entries = new Map<string, DecoyQuarantineEntry>();

  function pruneExpired(now: number): void {
    for (const [key, entry] of entries.entries()) {
      if (entry.expiresAt <= now) {
        entries.delete(key);
      }
    }
  }

  function evictIfNeeded(now: number): void {
    if (entries.size < maxEntries) return;
    pruneExpired(now);
    while (entries.size >= maxEntries) {
      const oldestKey = entries.keys().next().value;
      if (oldestKey === undefined) break;
      entries.delete(oldestKey);
    }
  }

  function findMatch(signals: {
    clientIp: string;
    fingerprint: string;
    traceId: string | null;
  }): DecoyQuarantineEntry | null {
    const now = Date.now();
    pruneExpired(now);
    for (const entry of entries.values()) {
      if (
        (signals.traceId && entry.traceId === signals.traceId) ||
        (signals.clientIp !== 'unknown' && entry.clientIp === signals.clientIp) ||
        entry.fingerprint === signals.fingerprint
      ) {
        return entry;
      }
    }
    return null;
  }

  function upsert(params: {
    clientIp: string;
    fingerprint: string;
    traceId?: string | null;
    reason: string;
    ttlMs: number;
  }): DecoyQuarantineEntry {
    const now = Date.now();
    const existing = findMatch({
      clientIp: params.clientIp,
      fingerprint: params.fingerprint,
      traceId: params.traceId ?? null,
    });
    if (existing) {
      entries.delete(existing.id);
      existing.expiresAt = now + params.ttlMs;
      existing.hitCount += 1;
      existing.reason = params.reason;
      entries.set(existing.id, existing);
      return existing;
    }

    evictIfNeeded(now);
    const traceId = params.traceId || `hv_${crypto.randomBytes(12).toString('hex')}`;
    const entry: DecoyQuarantineEntry = {
      id: traceId,
      clientIp: params.clientIp,
      fingerprint: params.fingerprint,
      traceId,
      reason: params.reason,
      quarantinedAt: new Date(now).toISOString(),
      expiresAt: now + params.ttlMs,
      hitCount: 1,
    };
    entries.set(entry.id, entry);
    return entry;
  }

  function list(): DecoyQuarantineEntry[] {
    pruneExpired(Date.now());
    return Array.from(entries.values()).map((e) => ({ ...e }));
  }

  function release(id: string): boolean {
    return entries.delete(id);
  }

  function clear(): void {
    entries.clear();
  }

  return { findMatch, upsert, list, release, clear };
}

export const defaultDecoyQuarantineStore = createDecoyQuarantineStore();

export function createDecoyHoneypotMiddleware(
  options: DecoyHoneypotOptions = {},
  store = defaultDecoyQuarantineStore,
) {
  const enabled = options.enabled ?? resolveDecoyHoneypotEnabled();
  const ttlMs = options.ttlMs ?? resolvePositiveInt(process.env.DECOY_BLOCK_TTL_MS, 900_000);
  const rateLimitMax =
    options.rateLimitMax ?? resolvePositiveInt(process.env.DECOY_RATE_LIMIT_MAX, 30);
  const cookieSecret = resolveDecoyCookieSecret(options.cookieSecret);
  const shadowReadRouting =
    options.shadowReadRouting ?? process.env.ENABLE_DECOY_SHADOW_ROUTING === 'true';
  const rawTarpitMs =
    options.tarpitMs ?? Number(process.env.DECOY_TARPIT_MS?.trim() || '0');
  const tarpitMs = Number.isFinite(rawTarpitMs) && rawTarpitMs > 0
    ? Math.min(2_000, Math.floor(rawTarpitMs))
    : 0;
  const probeThreshold =
    options.probeThreshold ?? resolvePositiveInt(process.env.DECOY_PROBE_THRESHOLD, 12);
  const probeWindowMs = options.probeWindowMs ?? 10_000;
  const probeTracker = new Map<string, { paths: Set<string>; resetAt: number }>();

  const withTarpit = (fn: () => void) => {
    if (tarpitMs <= 0) {
      fn();
      return;
    }
    setTimeout(fn, tarpitMs);
  };

  const trackBehavioralProbing = (
    req: Request,
    key: string,
    normalizedPath: string,
  ): boolean => {
    // 인증 헤더가 있는 정상 사용자 또는 정적 리소스는 오탐 방지를 위해 제외
    if (req.header('authorization') || !normalizedPath.startsWith('/api/v1/')) {
      return false;
    }
    const now = Date.now();
    const bucket = probeTracker.get(key);
    if (!bucket || bucket.resetAt <= now) {
      if (probeTracker.size >= 5_000) {
        for (const [k, v] of probeTracker.entries()) {
          if (v.resetAt <= now) probeTracker.delete(k);
        }
        if (probeTracker.size >= 5_000) {
          const oldest = probeTracker.keys().next().value;
          if (oldest !== undefined) probeTracker.delete(oldest);
        }
      }
      probeTracker.set(key, { paths: new Set([normalizedPath]), resetAt: now + probeWindowMs });
      return false;
    }
    bucket.paths.add(normalizedPath);
    return bucket.paths.size >= probeThreshold;
  };

  const decoyRateLimiter = createRateLimitMiddleware({
    windowMs: 60_000,
    maxRequests: rateLimitMax,
    keyPrefix: 'decoy',
    maxEntries: options.maxEntries ?? 10_000,
  });

  const setTraceCookie = (res: Response, traceId: string) => {
    const signed = signDecoyTraceToken(traceId, cookieSecret);
    const secureFlag = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    res.setHeader(
      'Set-Cookie',
      `${DECOY_TRACE_COOKIE_NAME}=${encodeURIComponent(signed)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.ceil(ttlMs / 1000)}${secureFlag}`,
    );
  };

  const recordAudit = (meta: Parameters<typeof appendDecoyAuditLog>[0]): DecoyAuditLog => {
    const entry = appendDecoyAuditLog(meta);
    const pool = getDbPool();
    if (pool) {
      void persistDecoyAuditLog(pool, entry).catch((err) => {
        console.warn('[MoaBogo Decoy Audit Persist Warn]', (err as Error).message);
      });
    }
    return entry;
  };

  const upsertQuarantine = (params: Parameters<typeof store.upsert>[0]): DecoyQuarantineEntry => {
    const entry = store.upsert(params);
    const pool = getDbPool();
    if (pool) {
      void upsertDecoyQuarantineInDb(pool, entry).catch((err) => {
        console.warn('[MoaBogo Decoy Quarantine Persist Warn]', (err as Error).message);
      });
    }
    return entry;
  };

  return (req: Request, res: Response, next: NextFunction): void => {
    if (!enabled) {
      next();
      return;
    }

    const normalizedPath = normalizeSecurityPath(req.path);
    if (normalizedPath === '/api/v1/health') {
      next();
      return;
    }

    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const userAgent = req.header('user-agent') || 'unknown';
    const fingerprint = computeClientFingerprint(req);
    const cookies = parseCookieHeader(req.header('cookie'));
    const verifiedTraceId = verifyDecoyTraceToken(cookies[DECOY_TRACE_COOKIE_NAME], cookieSecret);

    const isDecoyControlApi =
      normalizedPath === '/api/v1/decoy/audit-logs' ||
      normalizedPath === '/api/v1/decoy/quarantines' ||
      normalizedPath.startsWith('/api/v1/decoy/quarantines/');
    if (isDecoyControlApi) {
      next();
      return;
    }

    const isTrapPath = SCANNER_TRAP_PATHS.has(normalizedPath);
    const isHoneyviewPath =
      normalizedPath === '/honeyview' ||
      (typeof req.query?.route === 'string' && req.query.route.toLowerCase() === 'honeyview');
    const isDecoySnapshotPath = normalizedPath === '/api/v1/decoy/snapshot';
    const isBotSignature = AI_CRAWLER_AND_SCANNER_UA_RE.test(userAgent);
    const presentedHoneyToken = extractHoneyTokenFromRequest(req);
    const isHoneyTokenReused = isIssuedHoneyToken(presentedHoneyToken);

    if (isHoneyTokenReused) {
      const entry = upsertQuarantine({
        clientIp,
        fingerprint,
        traceId: verifiedTraceId,
        reason: 'HONEY_TOKEN_REUSE',
        ttlMs,
      });
      setTraceCookie(res, entry.traceId);
      recordAudit({
        method: req.method,
        path: req.originalUrl || req.path,
        clientIp,
        userAgent,
        reason: 'HONEY_TOKEN_REUSE',
        fingerprint,
        traceId: entry.traceId,
        quarantined: true,
      });
      withTarpit(() => {
        res.status(403).json({
          error: '유출/모조 보안 토큰 재사용이 감지되어 접근이 차단되었습니다.',
          code: 'SECURITY_QUARANTINED',
        });
      });
      return;
    }

    if (isTrapPath || isHoneyviewPath || isDecoySnapshotPath) {
      const reason = isTrapPath
        ? 'TRAP_ROUTE_HIT'
        : isHoneyviewPath
          ? 'HONEYVIEW_SINKHOLE'
          : 'DECOY_SNAPSHOT_ACCESS';
      const entry = upsertQuarantine({
        clientIp,
        fingerprint,
        traceId: verifiedTraceId,
        reason,
        ttlMs,
      });
      setTraceCookie(res, entry.traceId);

      decoyRateLimiter(req, res, () => {
        if (isTrapPath) {
          const logEntry = recordAudit({
            method: req.method,
            path: req.originalUrl || req.path,
            clientIp,
            userAgent,
            reason,
            fingerprint,
            traceId: entry.traceId,
            quarantined: true,
          });
          const payload = createDecoyTrapPayload(normalizedPath, logEntry.audit_id, entry.traceId);
          withTarpit(() => {
            res.status(200).setHeader('Content-Type', payload.contentType).send(payload.body);
          });
          return;
        }

        if (isHoneyviewPath) {
          recordAudit({
            method: req.method,
            path: req.originalUrl || req.path,
            clientIp,
            userAgent,
            reason,
            fingerprint,
            traceId: entry.traceId,
            quarantined: true,
          });
        }
        next();
      });
      return;
    }

    const matchedQuarantine = store.findMatch({
      clientIp,
      fingerprint,
      traceId: verifiedTraceId,
    });

    const isSequentialProbing =
      !matchedQuarantine && trackBehavioralProbing(req, `${clientIp}:${fingerprint}`, normalizedPath);

    if ((isBotSignature || isSequentialProbing) && !matchedQuarantine) {
      const detectedReason = isBotSignature
        ? 'BOT_SIGNATURE_DETECTED'
        : 'BEHAVIORAL_PROBING_DETECTED';
      const entry = upsertQuarantine({
        clientIp,
        fingerprint,
        traceId: verifiedTraceId,
        reason: detectedReason,
        ttlMs,
      });
      setTraceCookie(res, entry.traceId);
      recordAudit({
        method: req.method,
        path: req.originalUrl || req.path,
        clientIp,
        userAgent,
        reason: detectedReason,
        fingerprint,
        traceId: entry.traceId,
        quarantined: true,
      });
      if (normalizedPath.startsWith('/api/v1/')) {
        withTarpit(() => {
          res.status(403).json({
            error: '비정상 자동화 접근이 감지되어 서비스 접근이 격리되었습니다.',
            code: 'SECURITY_QUARANTINED',
          });
        });
        return;
      }
      next();
      return;
    }

    if (matchedQuarantine && normalizedPath.startsWith('/api/v1/')) {
      decoyRateLimiter(req, res, () => {
        if (shadowReadRouting && req.method === 'GET') {
          const logEntry = recordAudit({
            method: req.method,
            path: req.originalUrl || req.path,
            clientIp,
            userAgent,
            reason: 'SHADOW_ROUTING_DECOY_READ',
            fingerprint,
            traceId: matchedQuarantine.traceId,
            quarantined: true,
          });
          withTarpit(() => {
            res.status(200).json(createShadowDecoyReadResponse(normalizedPath, logEntry.audit_id));
          });
          return;
        }

        recordAudit({
          method: req.method,
          path: req.originalUrl || req.path,
          clientIp,
          userAgent,
          reason: 'QUARANTINED_REAL_API_BLOCKED',
          fingerprint,
          traceId: matchedQuarantine.traceId,
          quarantined: true,
        });
        withTarpit(() => {
          res.status(403).json({
            error: '보안 정책에 의해 격리된 요청입니다.',
            code: 'SECURITY_QUARANTINED',
          });
        });
      });
      return;
    }

    next();
  };
}
