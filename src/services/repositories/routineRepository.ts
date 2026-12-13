// ============================================================================
// src/services/repositories/routineRepository.ts
// 모아루틴(MoaRoutine) 도메인 Repository 추상화 (DI 포트 경유)
// - 정책 6.2: API_ONLY 또는 오프라인 상태에서는 더미 루틴 대신 빈 배열 반환
// ============================================================================

import type { RoutineItem } from '../../contracts';
import { apiClient } from '../apiClient';
import type { IRoutineLocalAdapter, IRoutineRepository } from '../ports';
import { type RepositoryContext, shouldUseOfflineFallback } from './repositoryContract';

let activeRoutinePort: IRoutineLocalAdapter | null = null;

/** [DI 포트 등록] 모아루틴 로컬 어댑터 주입 */
export function configureRoutinePort(port: IRoutineLocalAdapter | null): void {
  activeRoutinePort = port;
}

export const routineRepository: IRoutineRepository = {
  listRoutines(ctx?: RepositoryContext): RoutineItem[] {
    if (!activeRoutinePort || ctx?.mode === 'API_ONLY' || ctx?.isOffline) return [];
    return activeRoutinePort.listRoutines();
  },

  async fetchRoutines(ctx?: RepositoryContext): Promise<RoutineItem[]> {
    if (ctx?.mode === 'LOCAL_ONLY') {
      return activeRoutinePort ? activeRoutinePort.listRoutines() : [];
    }
    if (ctx?.isOffline) {
      return [];
    }
    try {
      return await apiClient.get<RoutineItem[]>('/api/v1/routines', { signal: ctx?.signal });
    } catch (err) {
      if (shouldUseOfflineFallback(err, ctx)) {
        return activeRoutinePort ? activeRoutinePort.listRoutines() : [];
      }
      throw err;
    }
  },
};
