import type { OcrResult } from '../../src/contracts/index';
import {
  maskSensitivePii,
  parseStructuredOcrText,
  validateByoVisionEndpoint,
  type ValidateEndpointOptions,
} from './ocrHybridEngine';

export const DEFAULT_BYO_VISION_TIMEOUT_MS = 25_000;
export const DEFAULT_BYO_VISION_MODEL = 'gpt-4o-mini';

const BYO_OCR_SYSTEM_PROMPT = [
  'You are a strict financial receipt and document OCR transcription engine.',
  'Transcribe only visible text accurately in Korean/English without guessing or fabricating values.',
  'Include merchant name (가맹점: ...), transaction date (YYYY-MM-DD), and total amount (합계: ...원) when present.',
].join(' ');

export interface ByoVisionCallInput {
  endpointUrl: string;
  apiKey: string;
  imageBase64?: string;
  mimeType?: string;
  extractedText?: string;
  fileName?: string;
  model?: string;
  timeoutMs?: number;
}

export interface ByoVisionQueue {
  enqueue<T>(endpointUrl: string, task: () => Promise<T>): Promise<T>;
}

export interface ByoVisionAdapterOptions {
  fetchImpl?: typeof fetch;
  lookup?: ValidateEndpointOptions['lookup'];
  queue?: ByoVisionQueue;
}

export type ByoVisionCallResult =
  | {
      ok: true;
      rawText: string;
      structured: OcrResult;
      processingMs: number;
    }
  | {
      ok: false;
      code: 'SSRF_BLOCKED' | 'HTTP_ERROR' | 'TIMEOUT' | 'EMPTY_OUTPUT' | 'NETWORK_ERROR';
      reason: string;
      status?: number;
    };

/**
 * Vision API 응답에서 마크다운 코드펜스와 불필요한 공백을 제거하고 NFC 정규화합니다.
 */
export function cleanOcrOutput(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:[a-zA-Z0-9_-]+)?\s*\r?\n?([\s\S]*?)\r?\n?```$/);
  const unwrapped = fenceMatch ? fenceMatch[1] : trimmed;
  return unwrapped.replace(/\0/g, '').trim().normalize('NFC');
}

/**
 * 엔드포인트 origin별 동시성 상한(기본 1)을 강제하는 비동기 작업 큐를 생성합니다.
 */
export function createByoVisionQueue(concurrency = 1): ByoVisionQueue {
  const limit = Math.max(1, Math.floor(concurrency));
  const activeCounts = new Map<string, number>();
  const waiters = new Map<string, Array<() => void>>();

  const acquire = (origin: string): Promise<void> => {
    const current = activeCounts.get(origin) ?? 0;
    if (current < limit) {
      activeCounts.set(origin, current + 1);
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      const list = waiters.get(origin) ?? [];
      list.push(resolve);
      waiters.set(origin, list);
    });
  };

  const release = (origin: string): void => {
    const list = waiters.get(origin);
    if (list && list.length > 0) {
      const next = list.shift();
      if (list.length === 0) {
        waiters.delete(origin);
      }
      next?.();
      return;
    }
    const current = activeCounts.get(origin) ?? 0;
    if (current <= 1) {
      activeCounts.delete(origin);
    } else {
      activeCounts.set(origin, current - 1);
    }
  };

  return {
    async enqueue<T>(endpointUrl: string, task: () => Promise<T>): Promise<T> {
      let origin = endpointUrl;
      try {
        origin = new URL(endpointUrl).origin;
      } catch {
        // invalid URL is handled by validateByoVisionEndpoint
      }
      await acquire(origin);
      try {
        return await task();
      } finally {
        release(origin);
      }
    },
  };
}

const defaultByoVisionQueue = createByoVisionQueue(1);

function isSupportedVisionImageMime(mimeType?: string): boolean {
  if (!mimeType) return true;
  const normalized = mimeType.toLowerCase().split(';')[0].trim();
  return normalized === 'image/jpeg' || normalized === 'image/png' || normalized === 'image/webp';
}
function buildDataUrl(rawPayload: string, mimeType = 'image/jpeg'): string {
  const trimmed = rawPayload.trim();
  if (trimmed.startsWith('data:')) {
    return trimmed;
  }
  return `data:${mimeType};base64,${trimmed}`;
}

function extractMessageContent(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return '';
  const choices = (payload as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return '';
  const message = (choices[0] as { message?: { content?: unknown } })?.message;
  const content = message?.content;
  if (typeof content === 'string') {
    return content;
  }
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string') {
          return (part as { text: string }).text;
        }
        return '';
      })
      .filter(Boolean)
      .join('\n');
  }
  return '';
}

/**
 * OpenAI 호환 BYO Vision OCR 어댑터:
 * 1) validateByoVisionEndpoint로 HTTPS + DNS/IP SSRF 차단
 * 2) PII 마스킹 후 엔드포인트별 동시성 큐에서 fetch(..., { redirect: 'error' }) 실행
 * 3) 코드펜스 정제 및 구조화 파싱 반환
 */
export async function invokeByoVisionOcr(
  input: ByoVisionCallInput,
  options: ByoVisionAdapterOptions = {},
): Promise<ByoVisionCallResult> {
  const ssrf = await validateByoVisionEndpoint(input.endpointUrl, {
    lookup: options.lookup,
  });
  if (!ssrf.allowed) {
    return {
      ok: false,
      code: 'SSRF_BLOCKED',
      reason: ssrf.reason ?? 'SSRF 정책에 의해 차단된 엔드포인트입니다.',
    };
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const queue = options.queue ?? defaultByoVisionQueue;
  const timeoutMs = input.timeoutMs ?? DEFAULT_BYO_VISION_TIMEOUT_MS;

  const userContent: Array<Record<string, unknown>> = [];
  const safeText = input.extractedText ? maskSensitivePii(input.extractedText) : '';
  userContent.push({
    type: 'text',
    text: safeText
      ? `다음 저품질/부분 텍스트와 이미지를 참고하여 영수증/증빙 내역을 정확히 전사해 주세요.\n\n[사전추출(마스킹됨)]\n${safeText.slice(0, 4000)}`
      : '첨부된 영수증/증빙 이미지에서 가맹점명, 거래일자, 합계 금액 및 주요 품목을 전사해 주세요.',
  });

  if (input.imageBase64 && input.imageBase64.trim() !== '' && isSupportedVisionImageMime(input.mimeType)) {
    userContent.push({
      type: 'image_url',
      image_url: {
        url: buildDataUrl(input.imageBase64, input.mimeType || 'image/jpeg'),
      },
    });
  }

  const requestBody = {
    model: input.model || DEFAULT_BYO_VISION_MODEL,
    temperature: 0,
    messages: [
      { role: 'system', content: BYO_OCR_SYSTEM_PROMPT },
      { role: 'user', content: userContent },
    ],
  };

  const startedAt = Date.now();
  return queue.enqueue(input.endpointUrl, async () => {
    try {
      const response = await fetchImpl(input.endpointUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          Authorization: `Bearer ${input.apiKey}`,
        },
        body: JSON.stringify(requestBody),
        redirect: 'error',
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!response.ok) {
        return {
          ok: false,
          code: 'HTTP_ERROR',
          status: response.status,
          reason: `BYO Vision API가 HTTP ${response.status} 오류를 반환했습니다.`,
        };
      }

      const json = (await response.json()) as unknown;
      const cleaned = cleanOcrOutput(extractMessageContent(json));
      if (!cleaned) {
        return {
          ok: false,
          code: 'EMPTY_OUTPUT',
          reason: 'BYO Vision API 응답에서 유효한 OCR 텍스트를 추출하지 못했습니다.',
        };
      }

      const safeOutput = maskSensitivePii(cleaned);
      const structured = parseStructuredOcrText(safeOutput, {
        fallbackName: input.fileName,
        engineUsed: 'USER_KEY_OCR',
        extractionSource: 'BYO_VISION_API',
      });

      return {
        ok: true,
        rawText: safeOutput,
        structured,
        processingMs: Math.max(1, Date.now() - startedAt),
      };
    } catch (err) {
      if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
        return {
          ok: false,
          code: 'TIMEOUT',
          reason: `BYO Vision API 요청이 제한 시간(${timeoutMs}ms)을 초과했습니다.`,
        };
      }
      return {
        ok: false,
        code: 'NETWORK_ERROR',
        reason: err instanceof Error ? err.message : 'BYO Vision API 네트워크 호출에 실패했습니다.',
      };
    }
  });
}
