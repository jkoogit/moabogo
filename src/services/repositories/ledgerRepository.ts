// ============================================================================
// src/services/repositories/ledgerRepository.ts
// 가계부(Ledger) 및 거래내역(Transaction) 도메인 Repository 추상화 계층
// - WP-01: 공유 계약(src/contracts) <-> camelCase DTO 변환 어댑터 경계 명시
// - WP-02/03: 하드코딩 더미 폴백 제거, LOCAL_ONLY 시 주입된 어댑터만 사용하고 장애 시 빈 목록 반환 (정책 6.2)
// ============================================================================

import type { Ledger, Transaction } from '../../contracts';
import { apiClient } from '../apiClient';
import type {
  CreateLedgerInput,
  CreateTransactionInput,
  ILedgerLocalAdapter,
  ILedgerRepository,
  LedgerDto,
  TransactionDto,
} from '../ports';
import { RepositoryContext, shouldUseOfflineFallback } from './repositoryContract';

export type { CreateLedgerInput, CreateTransactionInput, LedgerDto, TransactionDto };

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

export const ledgerRepository: ILedgerRepository = {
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

/** 5P-05 고도화 백로그(BKL-OCR-03, BKL-FIX-04, BKL-EXP-06) 백엔드 API 어댑터 */
export const p05FinanceApi = {
  async parseCardStatement(
    csvText: string,
    issuer?: string,
    ctx?: RepositoryContext
  ): Promise<unknown> {
    return apiClient.post('/api/v1/ledgers/parsers/card-statement', {
      csv_text: csvText,
      issuer,
    }, { signal: ctx?.signal });
  },

  async runRecurringIncomeCron(runDate?: string, ctx?: RepositoryContext): Promise<unknown> {
    return apiClient.post('/api/v1/cron/recurring-incomes/run', {
      run_date: runDate,
    }, { signal: ctx?.signal });
  },

  async submitBankStatementBatch(
    payload: { ledger_id?: string; files: unknown[] },
    ctx?: RepositoryContext
  ): Promise<unknown> {
    return apiClient.post('/api/v1/bank-imports/batch', payload, {
      signal: ctx?.signal,
      idempotencyKey: ctx?.idempotencyKey,
    });
  },

  async searchOcrProofs(query: string, ctx?: RepositoryContext): Promise<unknown> {
    return apiClient.get(`/api/v1/ocr/search?q=${encodeURIComponent(query)}`, {
      signal: ctx?.signal,
    });
  },

  async listRecurringRules(ledgerId: string, ctx?: RepositoryContext): Promise<unknown[]> {
    return apiClient.get<unknown[]>(
      `/api/v1/ledgers/${encodeURIComponent(ledgerId)}/recurring-rules`,
      { signal: ctx?.signal }
    );
  },

  async createRecurringRule(
    ledgerId: string,
    input: { ruleName: string; amount: number; dayOfMonth: number; categoryName?: string },
    ctx?: RepositoryContext
  ): Promise<unknown> {
    return apiClient.post(
      `/api/v1/ledgers/${encodeURIComponent(ledgerId)}/recurring-rules`,
      {
        rule_name: input.ruleName,
        amount: input.amount,
        day_of_month: input.dayOfMonth,
        category_name: input.categoryName,
      },
      { signal: ctx?.signal, idempotencyKey: ctx?.idempotencyKey, transformRequest: false }
    );
  },

  async updateRecurringRule(
    ruleId: string,
    input: { activeYn?: boolean; amount?: number; dayOfMonth?: number },
    ctx?: RepositoryContext
  ): Promise<unknown> {
    return apiClient.patch(
      `/api/v1/ledgers/recurring-rules/${encodeURIComponent(ruleId)}`,
      {
        active_yn: input.activeYn,
        amount: input.amount,
        day_of_month: input.dayOfMonth,
      },
      { signal: ctx?.signal, transformRequest: false }
    );
  },

  async deleteRecurringRule(ruleId: string, ctx?: RepositoryContext): Promise<unknown> {
    return apiClient.delete(
      `/api/v1/ledgers/recurring-rules/${encodeURIComponent(ruleId)}`,
      { signal: ctx?.signal }
    );
  },

  async listBankImports(ctx?: RepositoryContext): Promise<unknown[]> {
    return apiClient.get<unknown[]>('/api/v1/bank-imports', { signal: ctx?.signal });
  },

  async hybridExtractOcr(
    payload: { imageBase64?: string; rawText?: string; ledgerId?: string },
    ctx?: RepositoryContext
  ): Promise<unknown> {
    return apiClient.post(
      '/api/v1/ocr/hybrid-extract',
      {
        image_base64: payload.imageBase64,
        raw_text: payload.rawText,
        ledger_id: payload.ledgerId,
      },
      { signal: ctx?.signal, timeoutMs: 30000, transformRequest: false }
    );
  },
};
