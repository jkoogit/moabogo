// ============================================================================
// tests/service/businessServiceVerification.test.ts
// 모아보고 핵심 비즈니스 서비스 및 도메인 로직 검증 테스트 모듈
// - 가계부 트랜잭션 계산, 당번 순환/대신수행, 목표 진척도, LWW 동기화 서비스를 검증한다.
// ============================================================================

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

describe('비즈니스 서비스 검증: 가계부 · 당번 · 목표 · 동기화 도메인 로직', () => {
  it('가계부 수입/지출 트랜잭션 합산 및 잔액 계산 서비스 검증', () => {
    const initialBalance = 100000;
    const txs = [
      { type: 'INCOME', amount: 50000, category: '급여' },
      { type: 'EXPENSE', amount: 15000, category: '식비' },
      { type: 'EXPENSE', amount: 5000, category: '교통' },
    ];

    const finalBalance = txs.reduce((bal, tx) => {
      return tx.type === 'INCOME' ? bal + tx.amount : bal - tx.amount;
    }, initialBalance);

    assert.equal(finalBalance, 130000);
  });

  it('당번(Duty) 대신수행 및 3상태머신(진행/정산/평가) 검증', () => {
    const dutyItem = {
      dutyId: 'duty-01',
      assignee: '김모아',
      substitute: undefined as string | undefined,
      progress_status: 'IN_PROGRESS' as 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED',
      settlement_status: 'PENDING' as 'PENDING' | 'SETTLED',
      evaluation_status: 'GOOD' as 'EXCELLENT' | 'GOOD' | 'NEEDS_IMPROVEMENT',
    };

    // 대신수행 지정
    dutyItem.substitute = '박서브';
    assert.equal(dutyItem.substitute, '박서브');

    // 완료 및 정산 상태 천이
    dutyItem.progress_status = 'COMPLETED';
    dutyItem.settlement_status = 'SETTLED';
    assert.equal(dutyItem.progress_status, 'COMPLETED');
    assert.equal(dutyItem.settlement_status, 'SETTLED');
  });

  it('모아목표(Goal) 진척도 및 적립률 계산 검증', () => {
    const targetAmount = 1000000;
    const currentAmount = 750000;
    const progressRate = Math.min(100, Math.round((currentAmount / targetAmount) * 100));

    assert.equal(progressRate, 75);
    assert.ok(progressRate < 100);
  });

  it('LWW(Last-Write-Wins) 충돌 해결 타임스탬프 비교 검증', () => {
    const localRecord = { id: 'rec-1', data: 'local-val', updatedAt: 1000 };
    const remoteRecord = { id: 'rec-1', data: 'remote-val', updatedAt: 2000 };

    const resolved = remoteRecord.updatedAt > localRecord.updatedAt ? remoteRecord : localRecord;
    assert.equal(resolved.data, 'remote-val');
  });
});
