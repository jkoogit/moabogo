// ============================================================================
// src/services/repositories/financeRepository.ts
// 정산·게임(Events), OCR 2단계 파이프라인, 사용자 OCR 키, 당번/용돈/빌림 Repository
// ============================================================================

import type { StandaloneEvent } from '../../contracts';
import { apiClient } from '../apiClient';
import type {
  CreateLoanInput,
  IFinanceRepository,
  OcrResultDto,
  OcrTaskDto,
  OcrUploadInput,
  OcrUploadResponseDto,
  RequestAllowanceInput,
  SettleEventInput,
  SettleEventParticipantInput,
  StandaloneEventDto,
  StandaloneEventParticipantDto,
} from '../ports';
import { RepositoryContext } from './repositoryContract';

export type {
  IFinanceRepository,
  OcrResultDto,
  OcrTaskDto,
  OcrUploadInput,
  OcrUploadResponseDto,
  SettleEventInput,
  SettleEventParticipantInput,
  StandaloneEventDto,
  StandaloneEventParticipantDto,
};

/** [계약 변환 어댑터] camelCase DTO -> snake_case 공유 계약(StandaloneEvent) */

export function toLegacyStandaloneEvent(dto: StandaloneEventDto): StandaloneEvent {
  return {
    event_id: dto.eventId,
    created_by: dto.createdBy,
    event_type: dto.eventType,
    event_title: dto.eventTitle,
    total_amount: dto.totalAmount,
    binding_option: dto.bindingOption,
    has_guests: dto.hasGuests,
    created_at: dto.createdAt,
    participants: (dto.participants || []).map((p) => ({
      participant_id: p.participantId,
      user_id: p.userId,
      name: p.name,
      is_guest: p.isGuest,
      amount_due: p.amountDue,
      is_settled: p.isSettled,
      is_mapped: p.isMapped,
    })),
  };
}

export const financeRepository: IFinanceRepository = {
  async listEvents(ctx?: RepositoryContext): Promise<StandaloneEventDto[]> {
    return apiClient.get<StandaloneEventDto[]>('/api/v1/events', { signal: ctx?.signal });
  },

  async settleEvent(input: SettleEventInput, ctx?: RepositoryContext): Promise<StandaloneEventDto> {
    return apiClient.post<StandaloneEventDto>('/api/v1/events/settle', input, {
      signal: ctx?.signal,
      idempotencyKey: ctx?.idempotencyKey,
    });
  },

  async linkEventToLedger(
    eventId: string,
    ledgerId?: string,
    ctx?: RepositoryContext
  ): Promise<Record<string, unknown>> {
    return apiClient.post<Record<string, unknown>>(
      `/api/v1/events/${encodeURIComponent(eventId)}/link-to-ledger`,
      { ledgerId },
      {
        signal: ctx?.signal,
        idempotencyKey: ctx?.idempotencyKey,
      }
    );
  },

  async uploadOcrReceipt(
    input: OcrUploadInput,
    ctx?: RepositoryContext
  ): Promise<OcrUploadResponseDto> {
    return apiClient.post<OcrUploadResponseDto>('/api/v1/ocr/upload', input, {
      signal: ctx?.signal,
      timeoutMs: 30000,
      idempotencyKey: ctx?.idempotencyKey,
    });
  },

  async getOcrTask(taskId: string, ctx?: RepositoryContext): Promise<OcrTaskDto> {
    return apiClient.get<OcrTaskDto>(`/api/v1/ocr/tasks/${encodeURIComponent(taskId)}`, {
      signal: ctx?.signal,
    });
  },

  async updateUserOcrKey(
    personalOcrKey: string,
    ctx?: RepositoryContext
  ): Promise<{ success: boolean; personalOcrKey: string }> {
    return apiClient.post<{ success: boolean; personalOcrKey: string }>(
      '/api/v1/user/ocr-key',
      { personalOcrKey },
      { signal: ctx?.signal }
    );
  },

  async listDuties<T = Record<string, unknown>>(ctx?: RepositoryContext): Promise<T[]> {
    return apiClient.get<T[]>('/api/v1/duties', { signal: ctx?.signal });
  },

  async listAllowances<T = Record<string, unknown>>(ctx?: RepositoryContext): Promise<T[]> {
    return apiClient.get<T[]>('/api/v1/allowance', { signal: ctx?.signal });
  },

  async requestAllowance<T = Record<string, unknown>>(
    input: RequestAllowanceInput,
    ctx?: RepositoryContext
  ): Promise<T> {
    return apiClient.post<T>(
      '/api/v1/allowance/request',
      {
        amount: input.amount,
        reason: input.reason,
        requester_name: input.requesterName,
        requester_user_id: input.requesterUserId,
      },
      {
        signal: ctx?.signal,
        idempotencyKey: ctx?.idempotencyKey,
        transformRequest: false,
      }
    );
  },

  async payAllowance<T = Record<string, unknown>>(
    allowanceId: string,
    paymentMethod: string,
    ctx?: RepositoryContext
  ): Promise<T> {
    return apiClient.post<T>(
      `/api/v1/allowance/${encodeURIComponent(allowanceId)}/pay`,
      { payment_method: paymentMethod },
      {
        signal: ctx?.signal,
        idempotencyKey: ctx?.idempotencyKey,
        transformRequest: false,
      }
    );
  },

  async listLoans<T = Record<string, unknown>>(ctx?: RepositoryContext): Promise<T[]> {
    return apiClient.get<T[]>('/api/v1/loans', { signal: ctx?.signal });
  },

  async createLoan<T = Record<string, unknown>>(
    input: CreateLoanInput,
    ctx?: RepositoryContext
  ): Promise<T> {
    return apiClient.post<T>(
      '/api/v1/loans',
      {
        borrower_name: input.borrowerName,
        amount: input.amount,
        due_date: input.dueDate,
        note: input.note,
        ledger_id: input.ledgerId,
      },
      {
        signal: ctx?.signal,
        idempotencyKey: ctx?.idempotencyKey,
        transformRequest: false,
      }
    );
  },

  async repayLoan<T = Record<string, unknown>>(
    loanId: string,
    input: { amount: number; note?: string },
    ctx?: RepositoryContext
  ): Promise<T> {
    return apiClient.post<T>(
      `/api/v1/loans/${encodeURIComponent(loanId)}/repay`,
      {
        amount: input.amount,
        note: input.note,
      },
      {
        signal: ctx?.signal,
        idempotencyKey: ctx?.idempotencyKey,
        transformRequest: false,
      }
    );
  },
};
