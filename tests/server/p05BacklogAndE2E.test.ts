import assert from 'node:assert/strict';
import http from 'node:http';
import { describe, it } from 'node:test';
import express from 'express';
import type { Pool } from 'pg';
import { signAuthToken } from '../../server/auth/tokenService';
import { registerP05V1Routes, type P05RoutesOptions } from '../../server/routes/p05V1Routes';
import { searchOcrResults } from '../../server/repositories/ocrRepository';
import {
  cleanOcrOutput,
  createByoVisionQueue,
  invokeByoVisionOcr,
} from '../../server/services/byoVisionAdapter';

const TEST_USER_TOKEN = signAuthToken({ userId: '01950000-0000-7000-8000-000000000001' });
const AUTH_JSON_HEADERS = {
  'content-type': 'application/json',
  Authorization: `Bearer ${TEST_USER_TOKEN}`,
};
import {
  escapeCsvCell,
  parseCardStatementCsv,
  sanitizeCsvFormulaCell,
} from '../../server/services/cardStatementParser';
import {
  assessTextLayerQuality,
  calculateGarbleScore,
  extractChoseong,
  isBlockedSsrfIp,
  maskSensitivePii,
  parseStructuredOcrText,
  validateByoVisionEndpoint,
  validateUploadBinary,
} from '../../server/services/ocrHybridEngine';

async function withServer(
  resolvePool: () => Pool | null,
  fn: (baseUrl: string) => Promise<void>,
  extraOptions: Omit<P05RoutesOptions, 'resolvePool'> = {},
): Promise<void> {
  const app = express();
  app.use(express.json());
  registerP05V1Routes(app, { resolvePool, ...extraOptions });
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

function createMockDbPool() {
  const queries: Array<{ sql: string; params: unknown[] }> = [];
  const fakeTaskId = '01950000-0000-7000-8000-000000000010';
  const fakeUserId = '01950000-0000-7000-8000-000000000001';
  const fakeLedgerId = '01950000-0000-7000-8000-000000000002';

  const queryHandler = async (sql: string, params: unknown[] = []) => {
    queries.push({ sql, params });
    const norm = sql.replace(/\s+/g, ' ').trim();

    if (norm === 'BEGIN' || norm === 'COMMIT' || norm === 'ROLLBACK') {
      return { rows: [], rowCount: 0 };
    }
    if (norm.includes('FROM public.users')) {
      return { rows: [{ user_id: fakeUserId }], rowCount: 1 };
    }
    if (norm.includes('FROM public.ledgers')) {
      return { rows: [{ ledger_id: fakeLedgerId }], rowCount: 1 };
    }
    if (norm.includes('FROM public.ocr_tasks') && norm.includes('SELECT') && !norm.includes('INSERT')) {
      if (norm.includes('FOR UPDATE')) {
        return { rows: [{ task_id: fakeTaskId, owner_user_id: fakeUserId, status_code: 'PROCESSING' }], rowCount: 1 };
      }
      if (norm.includes('t.source_image_hash = $1')) {
        return { rows: [], rowCount: 0 };
      }
    }
    if (norm.startsWith('INSERT INTO public.ocr_tasks')) {
      return {
        rows: [{
          task_id: fakeTaskId,
          owner_user_id: fakeUserId,
          source_image_hash: String(params[1] ?? 'hash'),
          engine_type_code: 'EASY_OCR_LOCAL',
          status_code: 'PROCESSING',
          retry_count: 0,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          source_mime_type: 'application/pdf',
          page_index: 0,
          page_count: 1,
          roi_coords_json: null,
          priority_score: 100,
          extraction_source_code: 'TEXT_LAYER_VISIBLE',
          garble_score: 0,
          cache_rule_version: 'v2',
          user_mapped_json: null,
        }],
        rowCount: 1,
      };
    }
    if (norm.startsWith('UPDATE public.ocr_tasks')) {
      return {
        rows: [{
          task_id: fakeTaskId,
          owner_user_id: fakeUserId,
          source_image_hash: 'hash',
          engine_type_code: 'EASY_OCR_LOCAL',
          status_code: 'COMPLETED',
          retry_count: 0,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          source_mime_type: 'application/pdf',
          page_index: 0,
          page_count: 1,
          roi_coords_json: null,
          priority_score: 100,
          extraction_source_code: 'TEXT_LAYER_VISIBLE',
          garble_score: 0,
          cache_rule_version: 'v2',
          user_mapped_json: null,
        }],
        rowCount: 1,
      };
    }
    if (norm.includes('FROM public.ocr_extraction_results r')) {
      return {
        rows: [{
          task_id: fakeTaskId,
          result_id: '01950000-0000-7000-8000-000000000011',
          user_mapped_json: {
            merchant_name: '스타벅스 강남점',
            amount: 12500,
            transaction_date: '2026-12-05T12:00:00.000Z',
          },
          redacted_raw_text: '가맹점: 스타벅스 강남점 합계: 12,500원',
          extraction_source_code: 'TEXT_LAYER_VISIBLE',
          page_index: 0,
          roi_coords_json: null,
          created_at: new Date().toISOString(),
        }],
        rowCount: 1,
      };
    }
    if (norm.includes('FROM public.ledger_recurring_rules') && norm.includes('FOR UPDATE SKIP LOCKED')) {
      return {
        rows: [{
          recurring_rule_id: '01950000-0000-7000-8000-000000000020',
          ledger_id: fakeLedgerId,
          owner_user_id: fakeUserId,
          txn_type_code: 'INCOME',
          rule_name: '정기 급여',
          recurring_amount: 4500000,
          day_of_month_count: 25,
          category_code: '급여',
          notify_enabled_yn: true,
          active_yn: true,
          last_executed_ym: null,
          last_executed_at: null,
          version: 1,
          created_at: new Date().toISOString(),
        }],
        rowCount: 1,
      };
    }
    if (norm.startsWith('INSERT INTO public.transactions')) {
      return { rows: [{ transaction_id: '01950000-0000-7000-8000-000000000099' }], rowCount: 1 };
    }
    if (norm.startsWith('INSERT INTO public.bank_statement_imports')) {
      return { rows: [{ import_id: '01950000-0000-7000-8000-000000000030' }], rowCount: 1 };
    }
    if (norm.startsWith('INSERT INTO public.atomic_expenses')) {
      return { rows: [{ atomic_expense_id: '01950000-0000-7000-8000-000000000040' }], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  };

  const pool = {
    query: queryHandler,
    connect: async () => ({
      query: queryHandler,
      release: () => undefined,
    }),
  } as unknown as Pool;

  return { pool, queries };
}

describe('5P-05 잔여 고도화 백로그 (BKL-OCR-03 / BKL-FIX-04 / BKL-EXP-06) 통합 E2E 검증', () => {
  it('BKL-OCR-03: Magic Bytes, garbleSignals, 초성 추출, PII 마스킹 및 SSRF 차단이 정확히 동작한다', async () => {
    const pdfBase64 = Buffer.from('%PDF-1.7\n1 0 obj\n', 'ascii').toString('base64');
    const pdfCheck = validateUploadBinary(pdfBase64, 'application/pdf', 5);
    assert.equal(pdfCheck.valid, true);
    assert.equal(pdfCheck.detectedMime, 'application/pdf');

    const overPageCheck = validateUploadBinary(pdfBase64, 'application/pdf', 35);
    assert.equal(overPageCheck.valid, false);

    const fakeExe = Buffer.from('MZ\x90\x00', 'ascii').toString('base64');
    const badCheck = validateUploadBinary(fakeExe, 'application/pdf', 1);
    assert.equal(badCheck.valid, false);

    // Base64 사전 길이 초과 차단 (Buffer.from 선할당 방지)
    const oversizedBase64 = 'A'.repeat(14 * 1024 * 1024); // ~10.5MB (> MAX_IMAGE_BYTES 10MB)
    const overImageCheck = validateUploadBinary(oversizedBase64, 'image/png');
    assert.equal(overImageCheck.valid, false);
    assert.match(overImageCheck.reason ?? '', /허용 상한/);

    const cleanAssessment = assessTextLayerQuality('visible', '가맹점: 스타벅스\n합계: 12,500원');
    assert.equal(cleanAssessment.shouldFallbackToRasterOcr, false);
    assert.equal(cleanAssessment.extractionSource, 'TEXT_LAYER_VISIBLE');

    const garbledHidden = assessTextLayerQuality('hidden', '댸뎌댜 ㅁㄴㅇㄹ \uFFFD\uFFFD');
    assert.equal(garbledHidden.shouldFallbackToRasterOcr, true);
    assert.ok(calculateGarbleScore('댸뎌댜 ㅁㄴㅇㄹ') >= 1.0);

    assert.equal(extractChoseong('스타벅스 강남점'), 'ㅅㅌㅂㅅㄱㄴㅈ');

    const masked = maskSensitivePii(
      '주민번호 900101-1234567 외국인 920202-6123456 카드16 1234-5678-9012-3456 카드15 3712-345678-90123 연락처 010-1234-5678 계좌번호: 110123456789 일시 20261206153000 금액 15000000000원',
    );
    assert.ok(!masked.includes('1234567'));
    assert.ok(!masked.includes('6123456'));
    assert.ok(masked.includes('1234-****-****-3456'));
    assert.ok(masked.includes('3712-******-90123'));
    assert.ok(masked.includes('010-****-5678'));
    assert.ok(masked.includes('계좌번호: 110****789'));
    assert.ok(masked.includes('20261206153000'));
    assert.ok(masked.includes('15000000000원'));

    assert.equal((await validateByoVisionEndpoint('http://127.0.0.1:5432')).allowed, false);
    assert.equal((await validateByoVisionEndpoint('https://postgres:5432')).allowed, false);
    assert.equal((await validateByoVisionEndpoint('https://192.168.0.5/v1')).allowed, false);
    assert.equal((await validateByoVisionEndpoint('https://100.64.0.1/v1')).allowed, false);
    assert.equal((await validateByoVisionEndpoint('https://0.0.0.0/v1')).allowed, false);
    assert.equal((await validateByoVisionEndpoint('https://[::ffff:127.0.0.1]/v1')).allowed, false);
    assert.equal((await validateByoVisionEndpoint('https://[fc00::1]/v1')).allowed, false);
    assert.equal((await validateByoVisionEndpoint('https://[fe80::1]/v1')).allowed, false);
    assert.equal(isBlockedSsrfIp('::ffff:7f00:1'), true);
    assert.equal(isBlockedSsrfIp('8.8.8.8'), false);

    // DNS Rebinding / 내부 IP 해석 차단 검증
    const rebindBlocked = await validateByoVisionEndpoint('https://rebind.example.com/v1', {
      lookup: async () => [{ address: '169.254.169.254', family: 4 }],
    });
    assert.equal(rebindBlocked.allowed, false);

    const publicAllowed = await validateByoVisionEndpoint('https://api.openai.com/v1/chat/completions', {
      lookup: async () => [{ address: '104.18.7.192', family: 4 }],
    });
    assert.equal(publicAllowed.allowed, true);

    const parsed = parseStructuredOcrText('가맹점: 이마트 성수점\n2026-12-05\n결제금액: 48,900원', {
      engineUsed: 'EASY_OCR_LOCAL',
      extractionSource: 'TEXT_LAYER_VISIBLE',
      garbleScore: 0,
    });
    assert.equal(parsed.merchant_name, '이마트 성수점');
    assert.equal(parsed.amount, 48900);
    assert.equal(parsed.is_validated, true);
  });

  it('BKL-FIX-04: 6대 카드사(신한/삼성/현대/KB국민/롯데/우리) 명세서 CSV를 자동 식별하고 정규화한다', () => {
    const samples: Array<{ csv: string; expectedIssuer: string }> = [
      { csv: '이용일,이용가맹점,이용금액,할부개월\n2026-12-01,스타벅스,"5,500",일시불', expectedIssuer: 'SHINHAN' },
      { csv: '승인일자,가맹점명,승인금액,할부\n2026-12-02,삼성디지털프라자,120000,3개월', expectedIssuer: 'SAMSUNG' },
      { csv: '이용일자,가맹점,결제원금,할부구분\n2026-12-03,현대백화점,89000,일시불', expectedIssuer: 'HYUNDAI' },
      { csv: '거래일시,이용가맹점명,이용금액,할부회차\n2026-12-04,KB편의점,3200,일시불', expectedIssuer: 'KB' },
      { csv: '승인일,가맹점명,이용금액,할부\n2026-12-04,롯데마트,45000,일시불', expectedIssuer: 'LOTTE' },
      { csv: '사용일,가맹점명,청구금액,할부\n2026-12-05,우리약국,11000,일시불', expectedIssuer: 'WOORI' },
    ];

    for (const s of samples) {
      const res = parseCardStatementCsv(s.csv);
      assert.equal(res.issuer, s.expectedIssuer);
      assert.equal(res.parsedCount, 1);
      assert.ok(res.totalAmount > 0);
    }

    // 환불/취소 음수 부호 보존 및 CSV 수식 인젝션 방어 검증
    const refundAndFormulaCsv = [
      '이용일,이용가맹점,이용금액,할부개월',
      '2026-12-01,스타벅스,10000,일시불',
      "2026-12-02,=CMD|'/C calc'!A0,-4000,일시불",
    ].join('\n');
    const refundRes = parseCardStatementCsv(refundAndFormulaCsv);
    assert.equal(refundRes.parsedCount, 2);
    assert.equal(refundRes.items[1].amount, -4000);
    assert.equal(refundRes.totalAmount, 6000);
    assert.equal(refundRes.items[1].merchantName, "'=CMD|'/C calc'!A0");
    assert.equal(sanitizeCsvFormulaCell('+SUM(A1:A2)'), "'+SUM(A1:A2)");
    assert.equal(escapeCsvCell('=1+1,2'), `"'=1+1,2"`);
  });

  it('HTTP E2E: DB 미연결 시 503 차단 및 SSRF 403 차단 후 Mock Pool로 전 API 파이프라인을 완결한다', async () => {
    await withServer(() => null, async (baseUrl) => {
      const ssrfRes = await fetch(`${baseUrl}/api/v1/ocr/validate-endpoint`, {
        method: 'POST',
        headers: AUTH_JSON_HEADERS,
        body: JSON.stringify({ endpoint_url: 'http://127.0.0.1:5432' }),
      });
      assert.equal(ssrfRes.status, 403);

      const dbDownRes = await fetch(`${baseUrl}/api/v1/bank-imports`, {
        headers: { Authorization: `Bearer ${TEST_USER_TOKEN}` },
      });
      assert.equal(dbDownRes.status, 503);

      const parserRes = await fetch(`${baseUrl}/api/v1/ledgers/parsers/card-statement`, {
        method: 'POST',
        headers: AUTH_JSON_HEADERS,
        body: JSON.stringify({
          csv_text: '이용일,이용가맹점,이용금액,할부개월\n2026-12-05,스타벅스,6500,일시불',
        }),
      });
      assert.equal(parserRes.status, 200);
      const parsedBody = await parserRes.json() as { parsedCount: number };
      assert.equal(parsedBody.parsedCount, 1);
    });

    const { pool } = createMockDbPool();
    await withServer(() => pool, async (baseUrl) => {
      // 1. 하이브리드 PDF 텍스트 추출
      const ocrRes = await fetch(`${baseUrl}/api/v1/ocr/hybrid-extract`, {
        method: 'POST',
        headers: AUTH_JSON_HEADERS,
        body: JSON.stringify({
          file_name: 'card_bill.pdf',
          claimed_mime: 'application/pdf',
          text_layer_type: 'visible',
          extracted_text: '가맹점: 스타벅스 강남점\n2026-12-05\n결제금액: 12,500원',
          priority_mode: 'INTERACTIVE',
        }),
      });
      assert.equal(ocrRes.status, 200);
      const ocrJson = await ocrRes.json() as { task: { status: string; ocr_result: { amount: number } } };
      assert.equal(ocrJson.task.status, 'COMPLETED');
      assert.equal(ocrJson.task.ocr_result.amount, 12500);

      // 2. 초성 통합 검색
      const searchRes = await fetch(`${baseUrl}/api/v1/ocr/search?q=${encodeURIComponent('ㅅㅌㅂㅅ')}`, {
        headers: { Authorization: `Bearer ${TEST_USER_TOKEN}` },
      });
      assert.equal(searchRes.status, 200);
      const searchJson = await searchRes.json() as { items: Array<{ merchant_name: string }> };
      assert.equal(searchJson.items.length, 1);
      assert.equal(searchJson.items[0].merchant_name, '스타벅스 강남점');

      // 3. 고정수입 Cron 실행
      const cronRes = await fetch(`${baseUrl}/api/v1/cron/recurring-incomes/run`, {
        method: 'POST',
        headers: AUTH_JSON_HEADERS,
        body: JSON.stringify({ run_date: '2026-12-25T09:00:00.000Z' }),
      });
      assert.equal(cronRes.status, 200);
      const cronJson = await cronRes.json() as { executedCount: number };
      assert.equal(cronJson.executedCount, 1);

      // 4. 통장 다중 파일 배치 및 배치 내 중복 자동 필터링
      const batchRes = await fetch(`${baseUrl}/api/v1/bank-imports/batch`, {
        method: 'POST',
        headers: AUTH_JSON_HEADERS,
        body: JSON.stringify({
          files: [
            {
              bankCode: 'KB',
              accountNoMasked: '123-****-5678',
              items: [
                { transactionDate: '2026-12-01', description: '월급', depositAmount: 4500000 },
                { transactionDate: '2026-12-01', description: '월급', depositAmount: 4500000 },
                { transactionDate: '2026-12-02', description: '스타벅스', withdrawAmount: 5500 },
              ],
            },
          ],
        }),
      });
      assert.equal(batchRes.status, 201);
      const batchJson = await batchRes.json() as {
        totalImportedCount: number;
        totalDuplicateSkippedCount: number;
      };
      assert.equal(batchJson.totalImportedCount, 2);
      assert.equal(batchJson.totalDuplicateSkippedCount, 1);
    });
  });

  it('BKL-OCR-03 Phase 4: BYO Vision 보안 어댑터(redirect:error, PII 마스킹, 동시성 큐, Opt-in, 로컬 폴백) 및 초성 공백 검색 방어', async () => {
    // 1. cleanOcrOutput 코드펜스 제거
    assert.equal(
      cleanOcrOutput('```markdown\n가맹점: 스타벅스\n합계: 5,500원\n```'),
      '가맹점: 스타벅스\n합계: 5,500원',
    );

    // 2. 엔드포인트 origin별 동시성=1 직렬화 및 예외 후 슬롯 해제
    const queue = createByoVisionQueue(1);
    const events: string[] = [];
    await Promise.allSettled([
      queue.enqueue('https://api.openai.com/v1/chat/completions', async () => {
        events.push('t1-start');
        await new Promise((r) => setTimeout(r, 15));
        events.push('t1-end');
        throw new Error('boom');
      }),
      queue.enqueue('https://api.openai.com/v1/chat/completions', async () => {
        events.push('t2-start');
        events.push('t2-end');
      }),
    ]);
    assert.deepEqual(events, ['t1-start', 't1-end', 't2-start', 't2-end']);

    // 3. SSRF 차단 시 fetch 미호출
    let fetchCalled = false;
    const ssrfBlocked = await invokeByoVisionOcr(
      { endpointUrl: 'https://127.0.0.1/v1/chat/completions', apiKey: 'sk-test' },
      {
        fetchImpl: (async () => {
          fetchCalled = true;
          return new Response('{}');
        }) as typeof fetch,
      },
    );
    assert.equal(ssrfBlocked.ok, false);
    if (!ssrfBlocked.ok) assert.equal(ssrfBlocked.code, 'SSRF_BLOCKED');
    assert.equal(fetchCalled, false);

    // 4. redirect: 'error' 전달, PII 마스킹 전송, 정상 파싱 검증
    let capturedRedirect: RequestInit['redirect'] | undefined;
    let capturedBody = '';
    const okRes = await invokeByoVisionOcr(
      {
        endpointUrl: 'https://api.openai.com/v1/chat/completions',
        apiKey: 'sk-test',
        extractedText: '주민 900101-1234567 카드 1234-5678-9012-3456',
      },
      {
        lookup: async () => [{ address: '104.18.7.192', family: 4 }],
        fetchImpl: (async (_url, init) => {
          capturedRedirect = init?.redirect;
          capturedBody = String(init?.body ?? '');
          return new Response(
            JSON.stringify({
              choices: [{ message: { content: '```\n가맹점: 교보문고\n2026-12-06\n합계: 18,000원\n```' } }],
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          );
        }) as typeof fetch,
      },
    );
    assert.equal(capturedRedirect, 'error');
    assert.ok(!capturedBody.includes('1234567'));
    assert.ok(!capturedBody.includes('5678-9012'));
    assert.equal(okRes.ok, true);
    if (okRes.ok) {
      assert.equal(okRes.structured.merchant_name, '교보문고');
      assert.equal(okRes.structured.amount, 18000);
      assert.equal(okRes.structured.extraction_source, 'BYO_VISION_API');
    }

    // 5. searchOcrResults 특수문자 질의 시 '%%' 전체 매칭 파라미터 미포함 검증
    const { pool, queries } = createMockDbPool();
    const fakeUserId = '01950000-0000-7000-8000-000000000001';
    await searchOcrResults(pool, { query: '!@#', userId: fakeUserId, limit: 10 });
    const searchQuery = queries.find((q) => q.sql.includes('FROM public.ocr_extraction_results'));
    assert.ok(searchQuery);
    assert.equal(searchQuery.params.length, 3); // [pattern, limit, userId] only — no '%%' choseong param
    assert.ok(!searchQuery.params.includes('%%'));

    // 6. HTTP E2E: Opt-in 미동의 400 차단, BYO Vision 성공 200, BYO 타임아웃 시 로컬 202 안전 폴백
    await withServer(
      () => pool,
      async (baseUrl) => {
        const noOptIn = await fetch(`${baseUrl}/api/v1/ocr/hybrid-extract`, {
          method: 'POST',
          headers: AUTH_JSON_HEADERS,
          body: JSON.stringify({
            text_layer_type: 'none',
            user_ocr_key: 'sk-test',
            byo_endpoint_url: 'https://api.openai.com/v1/chat/completions',
          }),
        });
        assert.equal(noOptIn.status, 400);

        const byoOk = await fetch(`${baseUrl}/api/v1/ocr/hybrid-extract`, {
          method: 'POST',
          headers: AUTH_JSON_HEADERS,
          body: JSON.stringify({
            text_layer_type: 'none',
            user_ocr_key: 'sk-test',
            byo_endpoint_url: 'https://api.openai.com/v1/chat/completions',
            byo_opt_in: true,
          }),
        });
        assert.equal(byoOk.status, 200);
        const byoOkJson = (await byoOk.json()) as { byo_vision_used: boolean };
        assert.equal(byoOkJson.byo_vision_used, true);
      },
      {
        byoVisionLookup: async () => [{ address: '104.18.7.192', family: 4 }],
        byoVisionFetch: (async () =>
          new Response(
            JSON.stringify({
              choices: [{ message: { content: '가맹점: 올리브영\n2026-12-06\n합계: 24,500원' } }],
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          )) as typeof fetch,
      },
    );

    await withServer(
      () => pool,
      async (baseUrl) => {
        const fallbackRes = await fetch(`${baseUrl}/api/v1/ocr/hybrid-extract`, {
          method: 'POST',
          headers: AUTH_JSON_HEADERS,
          body: JSON.stringify({
            text_layer_type: 'none',
            user_ocr_key: 'sk-test',
            byo_endpoint_url: 'https://api.openai.com/v1/chat/completions',
            byo_opt_in: true,
          }),
        });
        assert.equal(fallbackRes.status, 202);
        const fallbackJson = (await fallbackRes.json()) as { fallback_to_local: boolean };
        assert.equal(fallbackJson.fallback_to_local, true);
      },
      {
        byoVisionLookup: async () => [{ address: '104.18.7.192', family: 4 }],
        byoVisionFetch: (async () => {
          const err = new Error('timeout');
          err.name = 'TimeoutError';
          throw err;
        }) as typeof fetch,
      },
    );
  });
});
