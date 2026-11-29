// ============================================================================
// src/services/repositories/goalRepository.ts
// 모아목표(MoaGoal) 도메인 Repository 추상화 (DI 포트 경유)
// - 정책 6.2: API_ONLY 또는 오프라인 상태에서는 더미 목표 대신 빈 배열([]) 반환
// ============================================================================

import type { GoalItem } from '../../contracts';
import { apiClient } from '../apiClient';
import type { IGoalLocalAdapter, IGoalRepository } from '../ports';
import { type RepositoryContext, shouldUseOfflineFallback } from './repositoryContract';

let activeGoalPort: IGoalLocalAdapter | null = null;

/** [DI 포트 등록] 모아목표 로컬 어댑터 주입 */
export function configureGoalPort(port: IGoalLocalAdapter | null): void {
  activeGoalPort = port;
}

function canUseLocalGoalPort(ctx?: RepositoryContext): boolean {
  if (!activeGoalPort) return false;
  if (ctx?.mode === 'API_ONLY' || ctx?.isOffline) return false;
  return true;
}

export const goalRepository: IGoalRepository = {
  listGoals(ctx?: RepositoryContext): GoalItem[] {
    if (!canUseLocalGoalPort(ctx)) return [];
    return activeGoalPort!.listGoals();
  },

  async fetchGoals(ctx?: RepositoryContext): Promise<GoalItem[]> {
    if (ctx?.mode === 'LOCAL_ONLY') {
      return activeGoalPort ? activeGoalPort.listGoals() : [];
    }
    if (ctx?.isOffline) {
      return [];
    }
    try {
      return await apiClient.get<GoalItem[]>('/api/v1/goals', { signal: ctx?.signal });
    } catch (err) {
      if (shouldUseOfflineFallback(err, ctx)) {
        return activeGoalPort ? activeGoalPort.listGoals() : [];
      }
      throw err;
    }
  },

  getGoalById(id: string, ctx?: RepositoryContext): GoalItem | null {
    if (!canUseLocalGoalPort(ctx)) return null;
    return activeGoalPort!.getGoalById(id);
  },
};
