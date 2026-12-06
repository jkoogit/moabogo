import crypto from 'node:crypto';

export class ShortUrlValidationError extends Error {
  readonly statusCode = 400;
  readonly code: string;

  constructor(message: string, code = 'INVALID_SHORT_URL') {
    super(message);
    this.name = 'ShortUrlValidationError';
    this.code = code;
  }
}

export const DEFAULT_SHORT_URL_TTL_SECONDS = 7 * 24 * 60 * 60; // 7일
export const MAX_SHORT_URL_TTL_SECONDS = 30 * 24 * 60 * 60; // 30일

const SHORT_CODE_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const ALLOWED_INTERNAL_PREFIXES = [
  '/duty',
  '/game',
  '/ledgers',
  '/routine',
  '/calendar',
  '/car',
  '/i/',
];

export interface ShortUrlRecord {
  shortCode: string;
  targetPath: string;
  createdByUserId: string;
  createdAt: string;
  expiresAt: string;
  hitCount: number;
}

export interface ShortUrlStore {
  create(input: {
    targetPath: string;
    createdByUserId: string;
    ttlSeconds?: number;
  }): ShortUrlRecord;
  resolve(shortCode: string): ShortUrlRecord | null;
}

/**
 * Open Redirect 방지를 위해 앱 내부 상대경로 화이트리스트만 허용합니다.
 */
export function validateInternalRedirectTarget(rawTarget: string): string {
  const trimmed = rawTarget.trim();
  if (!trimmed.startsWith('/')) {
    throw new ShortUrlValidationError('단축 URL 대상은 앱 내부 상대 경로(/)만 허용됩니다.', 'INVALID_REDIRECT_TARGET');
  }
  if (trimmed.startsWith('//') || trimmed.includes('\\') || /[\r\n\0]/.test(trimmed)) {
    throw new ShortUrlValidationError('외부 호스트 또는 제어문자가 포함된 경로는 허용되지 않습니다.', 'OPEN_REDIRECT_BLOCKED');
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('/http:') || lower.startsWith('/https:') || lower.includes('javascript:')) {
    throw new ShortUrlValidationError('허용되지 않은 프로토콜 스킴입니다.', 'OPEN_REDIRECT_BLOCKED');
  }

  const isAllowed =
    trimmed === '/' ||
    ALLOWED_INTERNAL_PREFIXES.some((prefix) => trimmed === prefix || trimmed.startsWith(`${prefix}/`) || trimmed.startsWith(`${prefix}?`));
  if (!isAllowed) {
    throw new ShortUrlValidationError('허용된 모아보고 앱 경로가 아닙니다.', 'DISALLOWED_REDIRECT_PATH');
  }

  return trimmed;
}

/**
 * CSPRNG 기반 URL-safe 단축 코드를 생성합니다.
 */
export function generateShortCode(length = 7): string {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += SHORT_CODE_ALPHABET[bytes[i] % SHORT_CODE_ALPHABET.length];
  }
  return out;
}

/**
 * 외부 CDN 의존성 없이 초대 링크용 경량 SVG 데이터 URI를 생성합니다.
 */
export function buildInviteQrSvgDataUrl(shortUrl: string, label = 'MoaBogo Invite'): string {
  const hash = crypto.createHash('sha256').update(shortUrl).digest();
  const rects: string[] = [];
  const size = 9;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const bitIndex = (y * size + x) % (hash.length * 8);
      const isFinder = (x < 2 && y < 2) || (x >= size - 2 && y < 2) || (x < 2 && y >= size - 2);
      const bit = (hash[Math.floor(bitIndex / 8)] >> (bitIndex % 8)) & 1;
      if (isFinder || bit === 1) {
        rects.push(`<rect x="${12 + x * 8}" y="${12 + y * 8}" width="7" height="7" rx="1" fill="#1e293b"/>`);
      }
    }
  }
  const safeLabel = label.replace(/[<>&"']/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 108" role="img" aria-label="${safeLabel}"><rect width="96" height="108" rx="10" fill="#ffffff" stroke="#e2e8f0"/>${rects.join('')}<text x="48" y="99" text-anchor="middle" font-family="sans-serif" font-size="8" fill="#475569">${safeLabel}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * 단축 URL 인메모리 저장소를 생성합니다 (라우트 단위 격리 및 테스트 용이성 보장).
 */
export function createShortUrlStore(): ShortUrlStore {
  const records = new Map<string, ShortUrlRecord>();

  return {
    create(input) {
      const targetPath = validateInternalRedirectTarget(input.targetPath);
      const rawTtl = input.ttlSeconds ?? DEFAULT_SHORT_URL_TTL_SECONDS;
      const ttlSeconds = Math.min(
        MAX_SHORT_URL_TTL_SECONDS,
        Math.max(60, Math.floor(Number.isFinite(rawTtl) ? rawTtl : DEFAULT_SHORT_URL_TTL_SECONDS)),
      );

      let shortCode = generateShortCode(7);
      while (records.has(shortCode)) {
        shortCode = generateShortCode(7);
      }

      const now = Date.now();
      const record: ShortUrlRecord = {
        shortCode,
        targetPath,
        createdByUserId: input.createdByUserId,
        createdAt: new Date(now).toISOString(),
        expiresAt: new Date(now + ttlSeconds * 1000).toISOString(),
        hitCount: 0,
      };
      records.set(shortCode, record);
      return record;
    },

    resolve(shortCode) {
      const cleanCode = shortCode.trim();
      if (!/^[0-9A-Za-z]{4,16}$/.test(cleanCode)) {
        return null;
      }
      const record = records.get(cleanCode);
      if (!record) {
        return null;
      }
      if (Date.parse(record.expiresAt) <= Date.now()) {
        records.delete(cleanCode);
        return null;
      }
      record.hitCount += 1;
      return record;
    },
  };
}
