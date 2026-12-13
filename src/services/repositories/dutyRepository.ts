// ============================================================================
// src/services/repositories/dutyRepository.ts
// 모아당번(MoaDuty) 도메인 Repository 추상화 (DI 포트 경유)
// - 정책 6.2: API_ONLY 또는 오프라인 상태에서는 더미 당번 대신 빈 배열 반환
// ============================================================================

import type {
  DutyCategory,
  DutyExecutionLog,
  DutyInvitation,
  MoaDuty,
  SubstituteSettlementItem,
} from '../../contracts';
import { apiClient } from '../apiClient';
import type { IDutyLocalAdapter, IDutyRepository } from '../ports';
import { type RepositoryContext, shouldUseOfflineFallback } from './repositoryContract';

let activeDutyPort: IDutyLocalAdapter | null = null;

/** [DI 포트 등록] 모아당번 로컬 어댑터 주입 */
export function configureDutyPort(port: IDutyLocalAdapter | null): void {
  activeDutyPort = port;
}

function canUseLocalDutyPort(ctx?: RepositoryContext): boolean {
  if (!activeDutyPort) return false;
  if (ctx?.mode === 'API_ONLY' || ctx?.isOffline) return false;
  return true;
}

export const dutyRepository: IDutyRepository = {
  listDuties(ctx?: RepositoryContext): MoaDuty[] {
    if (!canUseLocalDutyPort(ctx)) return [];
    return activeDutyPort!.listDuties();
  },

  async fetchDuties(ctx?: RepositoryContext): Promise<MoaDuty[]> {
    if (ctx?.mode === 'LOCAL_ONLY') {
      return activeDutyPort ? activeDutyPort.listDuties() : [];
    }
    if (ctx?.isOffline) {
      return [];
    }
    try {
      return await apiClient.get<MoaDuty[]>('/api/v1/duties', {
        signal: ctx?.signal,
        transformResponse: false,
      });
    } catch (err) {
      if (shouldUseOfflineFallback(err, ctx)) {
        return activeDutyPort ? activeDutyPort.listDuties() : [];
      }
      throw err;
    }
  },

  async submitDutyProof(
    dutyId: string,
    input: { memo?: string; photoUrl?: string; executedAt?: string },
    ctx?: RepositoryContext
  ): Promise<Record<string, unknown>> {
    if (ctx?.mode === 'LOCAL_ONLY') {
      return { success: true, dutyId, memo: input.memo ?? '' };
    }
    return apiClient.post<Record<string, unknown>>(
      `/api/v1/duties/${encodeURIComponent(dutyId)}/proof`,
      {
        memo: input.memo,
        photo_url: input.photoUrl,
        executed_at: input.executedAt,
      },
      {
        signal: ctx?.signal,
        idempotencyKey: ctx?.idempotencyKey,
        transformRequest: false,
      }
    );
  },

  listDutyCategories(ctx?: RepositoryContext): DutyCategory[] {
    if (!canUseLocalDutyPort(ctx)) return [];
    return activeDutyPort!.listDutyCategories();
  },

  listDutyLogs(ctx?: RepositoryContext): DutyExecutionLog[] {
    if (!canUseLocalDutyPort(ctx)) return [];
    return activeDutyPort!.listDutyLogs();
  },

  listSubstituteSettlements(ctx?: RepositoryContext): SubstituteSettlementItem[] {
    if (!canUseLocalDutyPort(ctx)) return [];
    return activeDutyPort!.listSubstituteSettlements();
  },

  listInvitations(ctx?: RepositoryContext): DutyInvitation[] {
    if (!canUseLocalDutyPort(ctx)) return [];
    return activeDutyPort!.listInvitations();
  },
};
