import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ApiError } from '../../src/services/apiClient';
import { ledgerRepository, p05FinanceApi } from '../../src/services/repositories/ledgerRepository';
import { financeRepository } from '../../src/services/repositories/financeRepository';
import { goalRepository } from '../../src/services/repositories/goalRepository';
import { dutyRepository } from '../../src/services/repositories/dutyRepository';

describe('Wave 2 실 DB 연동 계약: 재무·목표·빠른등록 API 및 폴백 마스킹 차단', () => {
  it('API_ONLY 모드에서 ledgerRepository / goalRepository 503 장애 시 폴백 없이 ApiError 를 전파한다', async () => {
    const prevFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ error: 'DB_UNAVAILABLE', code: 'DB_UNAVAILABLE' }), {
        status: 503,
        headers: { 'content-type': 'application/json' },
      });

    try {
      await assert.rejects(
        () => ledgerRepository.listLedgers({ mode: 'API_ONLY' }),
        (err: unknown) => err instanceof ApiError && err.status === 503,
      );
      await assert.rejects(
        () => goalRepository.fetchGoals({ mode: 'API_ONLY' }),
        (err: unknown) => err instanceof ApiError && err.status === 503,
      );
    } finally {
      globalThis.fetch = prevFetch;
    }
  });

  it('SCR-LED-01 / SCR-QCK-01 거래 등록 시 X-Idempotency-Key 전달 및 409 중복 오류 전파를 보장한다', async () => {
    const prevFetch = globalThis.fetch;
    let capturedHeaders: Record<string, string> = {};
    globalThis.fetch = async (_input, init) => {
      const headers = new Headers(init?.headers);
      headers.forEach((v, k) => {
        capturedHeaders[k.toLowerCase()] = v;
      });
      return new Response(
        JSON.stringify({ warning: 'DUPLICATE_TRANSACTION', message: '중복 거래 감지' }),
        { status: 409, headers: { 'content-type': 'application/json' } },
      );
    };

    try {
      await assert.rejects(
        () =>
          ledgerRepository.createTransaction(
            'led-1',
            {
              transactionType: 'EXPENSE',
              amount: 12000,
              merchantName: '스타벅스',
              categoryName: '카페',
              transactionDate: '2026-12-08',
              isAssetTransfer: false,
            },
            { mode: 'API_ONLY', idempotencyKey: 'qck_mon_test_123' },
          ),
        (err: unknown) => err instanceof ApiError && err.status === 409 && err.isConflict,
      );
      assert.equal(capturedHeaders['x-idempotency-key'], 'qck_mon_test_123');
    } finally {
      globalThis.fetch = prevFetch;
    }
  });

  it('SCR-MON-01 용돈 요청/지급, 차용증 등록/상환 및 p05FinanceApi 반복규칙/은행배치 엔드포인트를 호출한다', async () => {
    const prevFetch = globalThis.fetch;
    const calledUrls: string[] = [];
    globalThis.fetch = async (input) => {
      calledUrls.push(String(input));
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    };

    try {
      await financeRepository.requestAllowance({ amount: 30000, reason: '교재' }, { mode: 'API_ONLY' });
      await financeRepository.payAllowance('allow-1', 'TOSS', { mode: 'API_ONLY' });
      await financeRepository.createLoan(
        { borrowerName: '홍길동', amount: 50000, dueDate: '2026-12-31' },
        { mode: 'API_ONLY' },
      );
      await financeRepository.repayLoan('loan-1', { amount: 10000 }, { mode: 'API_ONLY' });
      await p05FinanceApi.listRecurringRules('led-1', { mode: 'API_ONLY' });
      await p05FinanceApi.listBankImports({ mode: 'API_ONLY' });

      assert.ok(calledUrls.some((u) => u.endsWith('/api/v1/allowance/request')));
      assert.ok(calledUrls.some((u) => u.endsWith('/api/v1/allowance/allow-1/pay')));
      assert.ok(calledUrls.some((u) => u.endsWith('/api/v1/loans')));
      assert.ok(calledUrls.some((u) => u.endsWith('/api/v1/loans/loan-1/repay')));
      assert.ok(calledUrls.some((u) => u.endsWith('/api/v1/ledgers/led-1/recurring-rules')));
      assert.ok(calledUrls.some((u) => u.endsWith('/api/v1/bank-imports')));
    } finally {
      globalThis.fetch = prevFetch;
    }
  });

  it('SCR-GOL-01/02 및 SCR-QCK-02 목표 생성, 실천 기록, 당번 인증 엔드포인트를 호출한다', async () => {
    const prevFetch = globalThis.fetch;
    const calledUrls: string[] = [];
    globalThis.fetch = async (input) => {
      calledUrls.push(String(input));
      return new Response(JSON.stringify({ ok: true }), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      });
    };

    try {
      await goalRepository.createGoal(
        { title: '만보 걷기', category: 'HABIT', targetValue: 10000, unit: '보' },
        { mode: 'API_ONLY' },
      );
      await goalRepository.addGoalLog(
        'goal-1',
        { recordedValue: 5000, memo: '저녁 산책' },
        { mode: 'API_ONLY', idempotencyKey: 'qck_act_goal_1' },
      );
      await dutyRepository.submitDutyProof(
        'duty-1',
        { memo: '분리수거 완료' },
        { mode: 'API_ONLY', idempotencyKey: 'qck_act_duty_1' },
      );

      assert.ok(calledUrls.some((u) => u.endsWith('/api/v1/goals')));
      assert.ok(calledUrls.some((u) => u.endsWith('/api/v1/goals/goal-1/logs')));
      assert.ok(calledUrls.some((u) => u.endsWith('/api/v1/duties/duty-1/proof')));
    } finally {
      globalThis.fetch = prevFetch;
    }
  });
});
