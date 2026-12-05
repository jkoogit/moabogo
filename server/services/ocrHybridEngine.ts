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
  const buf = Buffer.from(base64Body, 'base64');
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
 * 주민등록번호, 카드번호, 계좌번호/전화번호 등 민감 PII를 서버 저장 및 외부 전송 전 마스킹합니다.
 */
export function maskSensitivePii(rawText: string): string {
  return rawText
    .replace(/\b(\d{6})[-.\s]?([1-4]\d{6})\b/g, '$1-*******')
    .replace(/\b(\d{4})[-\s]?(\d{4})[-\s]?(\d{4})[-\s]?(\d{4})\b/g, '$1-****-****-$4')
    .replace(/\b(01[016789])[-\s]?(\d{3,4})[-\s]?(\d{4})\b/g, '$1-****-$3')
    .replace(/\b(\d{3,4})[-\s](\d{2,6})[-\s](\d{4,6})\b/g, '$1-****-$3');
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

/**
 * BYO Vision OCR 엔드포인트 URL에 대한 SSRF 방어 가드레일입니다.
 */
export function validateByoVisionEndpoint(rawUrl: string): SsrfCheckResult {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { allowed: false, reason: '유효하지 않은 URL 형식입니다.' };
  }

  if (parsed.protocol !== 'https:') {
    return { allowed: false, reason: 'BYO Vision OCR 엔드포인트는 HTTPS만 허용됩니다.' };
  }

  const host = parsed.hostname.toLowerCase();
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

  if (
    host === '::1' ||
    host === '[::1]' ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    return { allowed: false, reason: `사설/루프백 IP(${host}) 접근은 SSRF 정책에 의해 차단됩니다.` };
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
