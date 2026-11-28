// ============================================================================
// src/services/repositories/ledgerRepository.ts
// 가계부(Ledger) 및 거래내역(Transaction) 도메인 Repository 추상화 계층
// - WP-01: 공유 계약(src/contracts) <-> camelCase DTO 변환 어댑터 경계 명시
// - WP-02/03: 하드코딩 더미 폴백 제거, LOCAL_ONLY 시 주입된 어댑터만 사용하고 장애 시 빈 목록 반환 (정책 6.2)
// ============================================================================

import type { Ledger, LedgerRole, LedgerType, Transaction, TransactionType } from '../../contracts';
import { apiClient } from '../apiClient';
import type { ILedgerLocalAdapter } from '../ports';
import { RepositoryContext, shouldUseOfflineFallback } from './repositoryContract';

/** [가계부 DTO] 프론트엔드 camelCase 직렬화 가계부 데이터 전송 객체 */
export interface LedgerDto {
  /** [가계부 식별자] */
  ledgerId: string;
  /** [소유자 식별자] */
  ownerId: string;
  /** [가계부 명칭] */
  ledgerName: string;
  /** [가계부 유형] */
  ledgerType: LedgerType;
  /** [인스턴스 여부] */
  isInstance?: boolean;
  /** [구성원 권한] */
  role?: LedgerRole;
  /** [생성일시] */
  createdAt: string;
}

/** [가계부 생성 입력] 신규 가계부 개설 요청 DTO */
export interface CreateLedgerInput {
  ledgerName: string;
  ledgerType: LedgerType;
  isInstance?: boolean;
}

/** [거래 DTO] 프론트엔드 camelCase 직렬화 거래 원장 데이터 전송 객체 */
export interface TransactionDto {
  /** [거래 식별자] */
  transactionId: string;
  /** [가계부 식별자] */
  ledgerId: string;
  /** [사용자 식별자] */
  userId: string;
  /** [거래 유형] */
  transactionType: TransactionType;
  /** [거래 금액] */
  amount: number;
  /** [가맹점 명칭] */
  merchantName: string;
  /** [카테고리 명칭] */
  categoryName: string;
  /** [거래 일시] */
  transactionDate: string;
  /** [자산이동 여부] */
  isAssetTransfer: boolean;
  /** [생성일시] */
  createdAt: string;
  /** [거래 메모] */
  note?: string;
}

/** [거래 생성 입력] 신규 거래 기장 요청 DTO */
export interface CreateTransactionInput {
  transactionType: TransactionType;
  amount: number;
  merchantName: string;
  categoryName: string;
  transactionDate: string;
  isAssetTransfer: boolean;
  note?: string;
  force?: boolean;
}

let activeLocalAdapter: ILedgerLocalAdapter | null = null;

/** [DI 포트 등록] LOCAL_ONLY 모드 전용 가계부 로컬 어댑터 주입 */
export function registerLedgerLocalAdapter(adapter: ILedgerLocalAdapter | null): void {
  activeLocalAdapter = adapter;
}

/** [계약 변환 어댑터] snake_case 공유 계약(Ledger) -> camelCase DTO */
export function toLedgerDto(contract: Ledger): LedgerDto {
  return {
    ledgerId: contract.ledger_id,
    ownerId: contract.owner_id,
    ledgerName: contract.ledger_name,
    ledgerType: contract.ledger_type,
    isInstance: contract.is_instance,
    role: contract.role,
    createdAt: contract.created_at,
  };
}

/** [계약 변환 어댑터] camelCase DTO -> snake_case 공유 계약(Ledger) */
export function toLegacyLedger(dto: LedgerDto): Ledger {
  return {
    ledger_id: dto.ledgerId,
    owner_id: dto.ownerId,
    ledger_name: dto.ledgerName,
    ledger_type: dto.ledgerType,
    is_instance: dto.isInstance,
    role: dto.role,
    created_at: dto.createdAt,
  };
}

/** [계약 변환 어댑터] snake_case 공유 계약(Transaction) -> camelCase DTO */
export function toTransactionDto(contract: Transaction): TransactionDto {
  return {
    transactionId: contract.transaction_id,
    ledgerId: contract.ledger_id,
    userId: contract.user_id,
    transactionType: contract.transaction_type,
    amount: contract.amount,
    merchantName: contract.merchant_name,
    categoryName: contract.category_name,
    transactionDate: contract.transaction_date,
    isAssetTransfer: contract.is_asset_transfer,
    createdAt: contract.created_at,
    note: contract.note,
  };
}

/** [계약 변환 어댑터] camelCase DTO -> snake_case 공유 계약(Transaction) */
export function toLegacyTransaction(dto: TransactionDto): Transaction {
  return {
    transaction_id: dto.transactionId,
    ledger_id: dto.ledgerId,
    user_id: dto.userId,
    transaction_type: dto.transactionType,
    amount: dto.amount,
    merchant_name: dto.merchantName,
    category_name: dto.categoryName,
    transaction_date: dto.transactionDate,
    is_asset_transfer: dto.isAssetTransfer,
    created_at: dto.createdAt,
    note: dto.note,
  };
}

export const ledgerRepository = {
  async listLedgers(ctx?: RepositoryContext): Promise<LedgerDto[]> {
    if (ctx?.mode === 'LOCAL_ONLY') {
      return activeLocalAdapter ? activeLocalAdapter.listLedgers().map(toLedgerDto) : [];
    }
    if (ctx?.isOffline) {
      // 정책 6.2: 실 DB/네트워크 미연결 시 더미데이터를 폴백 노출하지 않고 빈 결과("조회된 결과가 없습니다.") 유지
      return [];
    }
    try {
      return await apiClient.get<LedgerDto[]>('/api/v1/ledgers', { signal: ctx?.signal });
    } catch (err) {
      if (shouldUseOfflineFallback(err, ctx)) {
        return [];
      }
      throw err;
    }
  },

  async createLedger(input: CreateLedgerInput, ctx?: RepositoryContext): Promise<LedgerDto> {
    if (ctx?.mode === 'LOCAL_ONLY' && activeLocalAdapter) {
      return toLedgerDto(activeLocalAdapter.createLedger(input));
    }
    if (ctx?.mode === 'LOCAL_ONLY' || ctx?.isOffline) {
      return {
        ledgerId: `led-offline-${Date.now()}`,
        ownerId: 'offline-local-user',
        ledgerName: input.ledgerName.trim(),
        ledgerType: input.ledgerType,
        isInstance: Boolean(input.isInstance),
        role: 'OWNER',
        createdAt: new Date().toISOString().split('T')[0],
      };
    }
    return apiClient.post<LedgerDto>('/api/v1/ledgers', input, {
      signal: ctx?.signal,
      idempotencyKey: ctx?.idempotencyKey,
    });
  },

  async listTransactions(ledgerId: string, ctx?: RepositoryContext): Promise<TransactionDto[]> {
    if (ctx?.mode === 'LOCAL_ONLY') {
      return activeLocalAdapter
        ? activeLocalAdapter.listTransactions(ledgerId).map(toTransactionDto)
        : [];
    }
    if (ctx?.isOffline) {
      return [];
    }
    try {
      return await apiClient.get<TransactionDto[]>(
        `/api/v1/ledgers/${encodeURIComponent(ledgerId)}/transactions`,
        { signal: ctx?.signal }
      );
    } catch (err) {
      if (shouldUseOfflineFallback(err, ctx)) {
        return [];
      }
      throw err;
    }
  },

  async createTransaction(
    ledgerId: string,
    input: CreateTransactionInput,
    ctx?: RepositoryContext
  ): Promise<TransactionDto> {
    return apiClient.post<TransactionDto>(
      `/api/v1/ledgers/${encodeURIComponent(ledgerId)}/transactions`,
      input,
      {
        signal: ctx?.signal,
        idempotencyKey: ctx?.idempotencyKey,
      }
    );
  },

  async deleteTransaction(
    transactionId: string,
    ctx?: RepositoryContext
  ): Promise<{ success: boolean; deletedId: string }> {
    return apiClient.delete<{ success: boolean; deletedId: string }>(
      `/api/v1/transactions/${encodeURIComponent(transactionId)}`,
      {
        signal: ctx?.signal,
        idempotencyKey: ctx?.idempotencyKey,
      }
    );
  },
};
