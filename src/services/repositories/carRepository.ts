// ============================================================================
// src/services/repositories/carRepository.ts
// 모아부릉(MoaCar) 운행·정비·중복지출 대사 Repository 추상화 (DI 포트 경유)
// - 정책 6.2: API_ONLY 또는 오프라인 상태에서는 더미 목록 대신 빈 결과 반환
// ============================================================================

import type {
  CarInsurancePreset,
  DuplicateExpenseCandidate,
  MoaDayScheduleCandidate,
  VehicleLog,
  VehicleMaintenanceRule,
} from '../../contracts';
import { apiClient } from '../apiClient';
import type { ICarLocalAdapter, ICarRepository } from '../ports';
import { type RepositoryContext, shouldUseOfflineFallback } from './repositoryContract';

let activeCarPort: ICarLocalAdapter | null = null;

/** [DI 포트 등록] 모아부릉 로컬 어댑터 주입 */
export function configureCarPort(port: ICarLocalAdapter | null): void {
  activeCarPort = port;
}

function canUseLocalCarPort(ctx?: RepositoryContext): boolean {
  if (!activeCarPort) return false;
  if (ctx?.mode === 'API_ONLY' || ctx?.isOffline) return false;
  return true;
}

export const carRepository: ICarRepository = {
  listVehicleLogs(ctx?: RepositoryContext): VehicleLog[] {
    if (!canUseLocalCarPort(ctx)) return [];
    return activeCarPort!.listVehicleLogs();
  },

  async fetchVehicleLogs(ctx?: RepositoryContext): Promise<VehicleLog[]> {
    if (ctx?.mode === 'LOCAL_ONLY') {
      return activeCarPort ? activeCarPort.listVehicleLogs() : [];
    }
    if (ctx?.isOffline) {
      return [];
    }
    try {
      return await apiClient.get<VehicleLog[]>('/api/v1/cars/logs', {
        signal: ctx?.signal,
        transformResponse: false,
      });
    } catch (err) {
      if (shouldUseOfflineFallback(err, ctx)) {
        return activeCarPort ? activeCarPort.listVehicleLogs() : [];
      }
      throw err;
    }
  },

  listMaintenanceRules(ctx?: RepositoryContext): VehicleMaintenanceRule[] {
    if (!canUseLocalCarPort(ctx)) return [];
    return activeCarPort!.listMaintenanceRules();
  },

  listDuplicateCandidates(ctx?: RepositoryContext): DuplicateExpenseCandidate[] {
    if (!canUseLocalCarPort(ctx)) return [];
    return activeCarPort!.listDuplicateCandidates();
  },

  listDaySchedulePool(ctx?: RepositoryContext): MoaDayScheduleCandidate[] {
    if (!canUseLocalCarPort(ctx)) return [];
    return activeCarPort!.listDaySchedulePool();
  },

  getInsurancePreset(ctx?: RepositoryContext): CarInsurancePreset | null {
    if (!canUseLocalCarPort(ctx)) return null;
    return activeCarPort!.getInsurancePreset();
  },

  getPaymentTargetDetails(ctx?: RepositoryContext): Record<string, string[]> {
    if (!canUseLocalCarPort(ctx)) return {};
    return activeCarPort!.getPaymentTargetDetails();
  },
};
