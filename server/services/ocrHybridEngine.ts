import { lookup as dnsLookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import type {
  OcrEngineType,
  OcrExtractionSourceCode,
  OcrResult,
} from '../../src/contracts/index';

export const INTERACTIVE_TASK_PRIORITY = 100;
export const BATCH_TASK_PRIORITY = 10;
export const HIDDEN_LAYER_GARBLE_LIMIT = 1.0;
export const VISIBLE_LAYER_GARBLE_LIMIT = 3.0;
export const MAX_PDF_BYTES = 15 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_PDF_PAGES = 30;
export const DEFAULT_CACHE_RULE_VERSION = 'v2';

export type TextLayerType = 'visible' | 'hidden' | 'none';

export interface BinaryValidationResult {
  valid: boolean;
  detectedMime: 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp' | 'unknown';
  byteLength: number;
  reason?: string;
}

export interface TextLayerAssessment {
  layerType: TextLayerType;
  garbleScore: number;
  shouldFallbackToRasterOcr: boolean;
  extractionSource: OcrExtractionSourceCode;
}

export interface SsrfCheckResult {
  allowed: boolean;
  reason?: string;
}

export interface SsrfLookupAddress {
  address: string;
  family: number;
}

export interface ValidateEndpointOptions {
  /** 테스트 DI용 DNS 해석 함수 (미지정 시 node:dns/promises lookup 사용) */
  lookup?: (hostname: string) => Promise<SsrfLookupAddress[]>;
}

const CHOSEONG_LIST = [
  'ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ',
  'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ',
];

/**
 * Data URL 또는 순수 Base64 문자열에서 바이트 버퍼를 디코딩하고 Magic Bytes를 검증합니다.
 */
export function validateUploadBinary(
  rawPayload: string,
  claimedMime?: string,
  pageCount?: number,
): BinaryValidationResult {
  const trimmed = rawPayload.trim();
  const base64Body = trimmed.includes(',') ? trimmed.split(',').slice(1).join(',') : trimmed;
  const compactBase64 = base64Body.replace(/\s+/g, '');
  if (!compactBase64) {
    return { valid: false, detectedMime: 'unknown', byteLength: 0, reason: '빈 파일 페이로드입니다.' };
  }

  // Buffer.from 할당 전 Base64 길이로 예상 바이트 크기를 사전 계산해 대용량 메모리 스파이크 차단
  const paddingMatch = compactBase64.match(/=+$/);
  const paddingLen = paddingMatch ? paddingMatch[0].length : 0;
  const estimatedBytes = Math.max(0, Math.floor((compactBase64.length * 3) / 4) - paddingLen);
  const precheckLimit =
    claimedMime && claimedMime.startsWith('image/') ? MAX_IMAGE_BYTES : MAX_PDF_BYTES;
  if (estimatedBytes > precheckLimit) {
    return {
      valid: false,
      detectedMime: 'unknown',
      byteLength: estimatedBytes,
      reason: `업로드 파일 크기가 허용 상한(${precheckLimit / (1024 * 1024)}MB)을 초과했습니다.`,
    };
  }

  const buf = Buffer.from(compactBase64, 'base64');
  const byteLength = buf.byteLength;

  if (byteLength === 0) {
    return { valid: false, detectedMime: 'unknown', byteLength: 0, reason: '빈 파일 페이로드입니다.' };
  }

  let detectedMime: BinaryValidationResult['detectedMime'] = 'unknown';
  if (buf.subarray(0, 5).toString('ascii') === '%PDF-') {
    detectedMime = 'application/pdf';
  } else if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    detectedMime = 'image/jpeg';
  } else if (
    buf.length >= 4 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    detectedMime = 'image/png';
  } else if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    detectedMime = 'image/webp';
  }

  if (detectedMime === 'unknown') {
    return {
      valid: false,
      detectedMime,
      byteLength,
      reason: '지원되지 않는 파일 시그니처(Magic Bytes 불일치)입니다.',
    };
  }

  if (claimedMime && claimedMime !== detectedMime) {
    const isImageAlias =
      claimedMime.startsWith('image/') && detectedMime.startsWith('image/');
    if (!isImageAlias) {
      return {
        valid: false,
        detectedMime,
        byteLength,
        reason: `선언된 MIME(${claimedMime})과 실제 시그니처(${detectedMime})가 일치하지 않습니다.`,
      };
    }
  }

  if (detectedMime === 'application/pdf') {
    if (byteLength > MAX_PDF_BYTES) {
      return {
        valid: false,
        detectedMime,
        byteLength,
        reason: `PDF 파일 크기가 상한(${MAX_PDF_BYTES / (1024 * 1024)}MB)을 초과했습니다.`,
      };
    }
    if (typeof pageCount === 'number' && pageCount > MAX_PDF_PAGES) {
      return {
        valid: false,
        detectedMime,
        byteLength,
        reason: `PDF 페이지 수(${pageCount}p)가 상한(${MAX_PDF_PAGES}p)을 초과했습니다.`,
      };
    }
  } else if (byteLength > MAX_IMAGE_BYTES) {
    return {
      valid: false,
      detectedMime,
      byteLength,
      reason: `이미지 크기가 상한(${MAX_IMAGE_BYTES / (1024 * 1024)}MB)을 초과했습니다.`,
    };
  }

  return { valid: true, detectedMime, byteLength };
}

/**
 * PDFit textLayerQuality 패턴 기반 한글/영문 깨짐 신호(per100)를 계산합니다.
 */
export function calculateGarbleScore(text: string): number {
  const normalized = text.normalize('NFC');
  const nonSpaceChars = normalized.replace(/\s+/g, '');
  if (nonSpaceChars.length === 0) {
    return 100;
  }

  const spacedLatin = (normalized.match(/\b(?:[A-Za-z]\s+){2,}[A-Za-z]\b/g) ?? []).length;
  const han = (nonSpaceChars.match(/[\u4E00-\u9FFF]/g) ?? []).length;
  const jamo = (nonSpaceChars.match(/[\u1100-\u11FF\u3131-\u318E]/g) ?? []).length;
  const dya = (nonSpaceChars.match(/댸|뎌|댜|뎨|뵤/g) ?? []).length;
  const odd = (nonSpaceChars.match(/[\uFFFD\u0000-\u0008\u000B\u000C\u000E-\u001F]/g) ?? []).length;

  const rawScore = ((spacedLatin + 2 * han + 2 * jamo + 2 * dya + 3 * odd) * 100) / nonSpaceChars.length;
  return Number(Math.min(100, rawScore).toFixed(2));
}

/**
 * PDF 텍스트 레이어 유형과 깨짐 점수를 판정해 Zero-OCR vs 래스터 OCR 폴백을 결정합니다.
 */
export function assessTextLayerQuality(
  layerType: TextLayerType,
  extractedText: string,
  preferUserKey = false,
): TextLayerAssessment {
  if (layerType === 'none' || !extractedText.trim()) {
    return {
      layerType: 'none',
      garbleScore: 100,
      shouldFallbackToRasterOcr: true,
      extractionSource: preferUserKey ? 'BYO_VISION_API' : 'EASYOCR_LOCAL',
    };
  }

  const garbleScore = calculateGarbleScore(extractedText);
  if (layerType === 'visible') {
    const corrupted = garbleScore >= VISIBLE_LAYER_GARBLE_LIMIT;
    return {
      layerType,
      garbleScore,
      shouldFallbackToRasterOcr: corrupted,
      extractionSource: corrupted
        ? preferUserKey
          ? 'BYO_VISION_API'
          : 'EASYOCR_LOCAL'
        : 'TEXT_LAYER_VISIBLE',
    };
  }

  const shouldFallback = garbleScore >= HIDDEN_LAYER_GARBLE_LIMIT;
  return {
    layerType: 'hidden',
    garbleScore,
    shouldFallbackToRasterOcr: shouldFallback,
    extractionSource: shouldFallback
      ? preferUserKey
        ? 'BYO_VISION_API'
        : 'EASYOCR_LOCAL'
      : 'TEXT_LAYER_HIDDEN',
  };
}

/**
 * 주민/외국인등록번호, 카드번호(15·16자리), 계좌번호/전화번호 등 민감 PII를 마스킹합니다.
 */
export function maskSensitivePii(rawText: string): string {
  return rawText
    // 주민등록번호 및 외국인등록번호 (뒷자리 1~8)
    .replace(/\b(\d{6})[-.\s]?([1-8]\d{6})\b/g, '$1-*******')
    // 16자리 카드번호
    .replace(/\b(\d{4})[-\s]?(\d{4})[-\s]?(\d{4})[-\s]?(\d{4})\b/g, '$1-****-****-$4')
    // 15자리 카드번호 (AMEX 등 4-6-5)
    .replace(/\b(\d{4})[-\s]?(\d{6})[-\s]?(\d{5})\b/g, '$1-******-$3')
    // 휴대폰 번호
    .replace(/\b(01[016789])[-\s]?(\d{3,4})[-\s]?(\d{4})\b/g, '$1-****-$3')
    // 구분자 포함 계좌번호
    .replace(/\b(\d{3,4})[-\s](\d{2,6})[-\s](\d{4,6})\b/g, '$1-****-$3')
    // 계좌 컨텍스트 동반 무구분 계좌번호 (10~14자리)
    .replace(
      /(계좌(?:번호)?|입금|출금|이체|송금|은행)(\s*[:：]?\s*)(\d{3})\d{4,8}(\d{3})\b/g,
      '$1$2$3****$4',
    )
    // 독립 무구분 계좌번호 (11~14자리, YYYYMMDD 타임스탬프 및 금액('원') 제외)
    .replace(/\b(?!\d{8}(?=\d{3,6}\b))(?!\d+\s*원)(\d{3})\d{5,8}(\d{3})\b/g, (full, p1, p2, offset, src) => {
      if (/^(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])/.test(full)) {
        return full;
      }
      const after = src.slice(offset + full.length);
      if (/^\s*원/.test(after)) {
        return full;
      }
      return `${p1}****${p2}`;
    });
}

/**
 * PG16 검색용 NFC 정규화 텍스트(최대 64,000자)를 생성합니다.
 */
export function normalizeSearchableText(rawText: string): string {
  return maskSensitivePii(rawText).normalize('NFC').slice(0, 64000);
}

/**
 * 한글 문자열에서 초성 검색 색인용 문자열을 추출합니다.
 */
export function extractChoseong(text: string): string {
  const normalized = text.normalize('NFC');
  let out = '';
  for (const ch of normalized) {
    const code = ch.charCodeAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) {
      const idx = Math.floor((code - 0xac00) / 588);
      out += CHOSEONG_LIST[idx] ?? '';
    } else if (/[A-Za-z0-9]/.test(ch)) {
      out += ch.toLowerCase();
    }
  }
  return out;
}

function ipv4ToUint32(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const oct = Number(part);
    if (oct < 0 || oct > 255) return null;
    num = (num << 8) | oct;
  }
  return num >>> 0;
}

function isBlockedIpv4(ip: string): boolean {
  const n = ipv4ToUint32(ip);
  if (n === null) return true;
  const inRange = (cidrBase: number, prefix: number): boolean => {
    const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
    return (n & mask) === (cidrBase & mask);
  };
  return (
    inRange(0x00000000, 8) || // 0.0.0.0/8 (This network)
    inRange(0x0a000000, 8) || // 10.0.0.0/8 (Private)
    inRange(0x64400000, 10) || // 100.64.0.0/10 (CGNAT)
    inRange(0x7f000000, 8) || // 127.0.0.0/8 (Loopback)
    inRange(0xa9fe0000, 16) || // 169.254.0.0/16 (Link-local / Cloud metadata)
    inRange(0xac100000, 12) || // 172.16.0.0/12 (Private)
    inRange(0xc0a80000, 16) || // 192.168.0.0/16 (Private)
    inRange(0xe0000000, 4) || // 224.0.0.0/4 (Multicast)
    inRange(0xf0000000, 4) // 240.0.0.0/4 (Reserved / Broadcast)
  );
}

function extractMappedIpv4FromIpv6(ip: string): string | null {
  const lower = ip.toLowerCase();
  const dottedMatch = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (dottedMatch) {
    return dottedMatch[1];
  }
  const hexMatch = lower.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hexMatch) {
    const hi = parseInt(hexMatch[1], 16);
    const lo = parseInt(hexMatch[2], 16);
    return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
  }
  return null;
}

/**
 * IPv4/IPv6 주소가 SSRF 차단 대상(사설·루프백·CGNAT·링크로컬·ULA·IPv4-mapped IPv6 등)인지 판별합니다.
 */
export function isBlockedSsrfIp(rawIp: string): boolean {
  const ip = rawIp.trim().replace(/^\[|\]$/g, '').split('%')[0].toLowerCase();
  const ipVersion = isIP(ip);
  if (ipVersion === 4) {
    return isBlockedIpv4(ip);
  }
  if (ipVersion === 6) {
    if (ip === '::' || ip === '::1') return true;
    const mappedV4 = extractMappedIpv4FromIpv6(ip);
    if (mappedV4) {
      return isBlockedIpv4(mappedV4);
    }
    // fc00::/7 (ULA), fe80::/10 (Link-local), ff00::/8 (Multicast)
    const firstHextet = ip.split(':')[0];
    if (firstHextet) {
      const val = parseInt(firstHextet, 16);
      if ((val & 0xfe00) === 0xfc00) return true; // fc00::/7
      if ((val & 0xffc0) === 0xfe80) return true; // fe80::/10
      if ((val & 0xff00) === 0xff00) return true; // ff00::/8
    }
    return false;
  }
  return true;
}

/**
 * BYO Vision OCR 엔드포인트 URL에 대한 SSRF 방어 가드레일입니다.
 * 호스트명 사전 검사 후 비동기 DNS 해석(dns.lookup)으로 실제 IP 대역까지 검증합니다.
 */
export async function validateByoVisionEndpoint(
  rawUrl: string,
  options: ValidateEndpointOptions = {},
): Promise<SsrfCheckResult> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { allowed: false, reason: '유효하지 않은 URL 형식입니다.' };
  }

  if (parsed.protocol !== 'https:') {
    return { allowed: false, reason: 'BYO Vision OCR 엔드포인트는 HTTPS만 허용됩니다.' };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const blockedHosts = new Set([
    'localhost',
    'postgres',
    'moabogo-postgres',
    'moabogo-ocr',
    'redis',
    'metadata.google.internal',
  ]);
  if (blockedHosts.has(host) || host.endsWith('.local') || host.endsWith('.internal')) {
    return { allowed: false, reason: `내부 호스트(${host}) 접근은 SSRF 정책에 의해 차단됩니다.` };
  }

  if (isIP(host) !== 0) {
    if (isBlockedSsrfIp(host)) {
      return { allowed: false, reason: `사설/루프백/예약 IP(${host}) 접근은 SSRF 정책에 의해 차단됩니다.` };
    }
    return { allowed: true };
  }

  const lookupFn =
    options.lookup ??
    (async (hostname: string) => {
      const records = await dnsLookup(hostname, { all: true });
      return records.map((r) => ({ address: r.address, family: r.family }));
    });

  let resolved: SsrfLookupAddress[];
  try {
    resolved = await lookupFn(host);
  } catch {
    return { allowed: false, reason: `호스트(${host}) DNS 해석에 실패했습니다.` };
  }

  if (!resolved || resolved.length === 0) {
    return { allowed: false, reason: `호스트(${host})에 대한 유효한 IP 주소를 찾을 수 없습니다.` };
  }

  for (const entry of resolved) {
    if (isBlockedSsrfIp(entry.address)) {
      return {
        allowed: false,
        reason: `호스트(${host})가 차단된 내부/사설 IP(${entry.address})로 해석되어 SSRF 정책에 의해 차단됩니다.`,
      };
    }
  }

  return { allowed: true };
}

/**
 * 텍스트 레이어 또는 OCR 추출 원문에서 가맹점명, 합계 금액, 거래일자를 구조화 파싱합니다.
 */
export function parseStructuredOcrText(
  rawText: string,
  options: {
    fallbackName?: string;
    engineUsed: OcrEngineType;
    extractionSource: OcrExtractionSourceCode;
    garbleScore?: number;
  },
): OcrResult {
  const sanitized = maskSensitivePii(rawText).normalize('NFC');
  const lines = sanitized
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const merchantMatch =
    sanitized.match(/(?:가맹점|상호|매장)\s*[:：]\s*([^\r\n]+)/) ??
    lines.find((line) => !/^\d{4}[-./]\d{2}/.test(line) && !/^\d[\d,]*원?$/.test(line));
  const merchantName =
    typeof merchantMatch === 'string'
      ? merchantMatch.slice(0, 60)
      : merchantMatch?.[1]?.trim().slice(0, 60) || options.fallbackName || '미확인 가맹점';

  const amountMatches = [...sanitized.matchAll(/(?:합계|결제금액|총액|금액)\s*[:：]?\s*([\d,]{3,12})\s*원?/g)];
  const rawAmountStr =
    amountMatches.length > 0
      ? amountMatches[amountMatches.length - 1][1]
      : sanitized.match(/([\d,]{3,12})\s*원/)?.[1];
  const parsedAmount = rawAmountStr ? Number(rawAmountStr.replace(/,/g, '')) : 0;

  const dateMatch = sanitized.match(/(20\d{2})[-./](\d{1,2})[-./](\d{1,2})/);
  const txDate = dateMatch
    ? `${dateMatch[1]}-${dateMatch[2].padStart(2, '0')}-${dateMatch[3].padStart(2, '0')}T12:00:00.000Z`
    : new Date().toISOString();

  const flaggedFields: string[] = [];
  if (!parsedAmount || Number.isNaN(parsedAmount)) {
    flaggedFields.push('amount');
  }
  if (!merchantName || merchantName === '미확인 가맹점') {
    flaggedFields.push('merchant_name');
  }

  return {
    merchant_name: merchantName,
    amount: Number.isFinite(parsedAmount) ? parsedAmount : 0,
    transaction_date: txDate,
    is_validated: flaggedFields.length === 0,
    flagged_fields: flaggedFields,
    engine_used: options.engineUsed,
    extraction_source: options.extractionSource,
    garble_score: options.garbleScore,
  };
}
