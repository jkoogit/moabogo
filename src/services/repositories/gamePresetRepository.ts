// ============================================================================
// src/services/repositories/gamePresetRepository.ts
// 게임·매장 프리셋 및 사용자 개인화 프리셋 Repository 추상화 (DI 포트 경유)
// - 공용 매장 카탈로그(허니팟/백엔드 시드 참조)는 API 실연동 전까지 프로덕션(API_ONLY)에서도 제공
// ============================================================================

import type {
  LadderGoalPreset,
  RoulettePreset,
  StorePreset,
  UserLadderPreset,
  UserRoulettePreset,
  UserStorePreference,
} from '../../contracts';
import type { IGamePresetPort, IGamePresetRepository } from '../ports';
import { apiClient } from '../apiClient';
import type { RepositoryContext } from './repositoryContract';

let activeGamePresetPort: IGamePresetPort | null = null;

/** [DI 포트 등록] 게임·매장 프리셋 어댑터 주입 */
export function configureGamePresetPort(port: IGamePresetPort | null): void {
  activeGamePresetPort = port;
}

function canUseGamePresetPort(_ctx?: RepositoryContext): boolean {
  // 공용 매장 카탈로그 및 기기 개인화 프리셋은 백엔드 API(/api/v1/games/stores) 구축 전까지
  // runtimeStorageAdapter / localRepositoryAdapter를 통해 항상 제공
  return Boolean(activeGamePresetPort);
}

export const gamePresetRepository: IGamePresetRepository = {
  getSystemStorePool(ctx?: RepositoryContext): StorePreset[] {
    if (!canUseGamePresetPort(ctx)) return [];
    return activeGamePresetPort!.getSystemStorePool();
  },

  getUserStorePreference(ctx?: RepositoryContext): UserStorePreference {
    if (!canUseGamePresetPort(ctx)) {
      return { selectedStoreId: '', myStoreIds: [] };
    }
    return activeGamePresetPort!.getUserStorePreference();
  },

  saveUserStorePreference(pref: UserStorePreference): void {
    activeGamePresetPort?.saveUserStorePreference(pref);
  },

  getUserCustomStores(ctx?: RepositoryContext): StorePreset[] {
    if (!canUseGamePresetPort(ctx)) return [];
    return activeGamePresetPort!.getUserCustomStores();
  },

  saveUserCustomStores(stores: StorePreset[]): void {
    activeGamePresetPort?.saveUserCustomStores(stores);
  },

  getAllAvailableStorePool(ctx?: RepositoryContext): StorePreset[] {
    if (!canUseGamePresetPort(ctx)) return [];
    return activeGamePresetPort!.getAllAvailableStorePool();
  },

  getUserPersonalLadderPresets(ctx?: RepositoryContext): UserLadderPreset[] {
    if (!canUseGamePresetPort(ctx)) return [];
    return activeGamePresetPort!.getUserPersonalLadderPresets();
  },

  saveUserPersonalLadderPresets(presets: UserLadderPreset[]): void {
    activeGamePresetPort?.saveUserPersonalLadderPresets(presets);
  },

  getUserPersonalRoulettePresets(ctx?: RepositoryContext): UserRoulettePreset[] {
    if (!canUseGamePresetPort(ctx)) return [];
    return activeGamePresetPort!.getUserPersonalRoulettePresets();
  },

  saveUserPersonalRoulettePresets(presets: UserRoulettePreset[]): void {
    activeGamePresetPort?.saveUserPersonalRoulettePresets(presets);
  },

  copySystemLadderPresetsToUser(
    systemPresets: LadderGoalPreset[],
    targetSystemIds: string[],
    ctx?: RepositoryContext
  ): UserLadderPreset[] {
    if (!canUseGamePresetPort(ctx)) return [];
    return activeGamePresetPort!.copySystemLadderPresetsToUser(systemPresets, targetSystemIds);
  },

  copySystemRoulettePresetsToUser(
    systemPresets: RoulettePreset[],
    targetSystemIds: string[],
    ctx?: RepositoryContext
  ): UserRoulettePreset[] {
    if (!canUseGamePresetPort(ctx)) return [];
    return activeGamePresetPort!.copySystemRoulettePresetsToUser(systemPresets, targetSystemIds);
  },
};

/**
 * [6P-03 수직 실연동] 공용 매장 카탈로그 서버 API 조회 (실패 시 로컬 포트 폴백)
 */
export async function fetchSystemStorePoolFromApi(ctx?: RepositoryContext): Promise<StorePreset[]> {
  try {
    const res = await apiClient.get<{ items?: StorePreset[] }>('/api/v1/games/stores');
    if (Array.isArray(res?.items)) {
      return res.items;
    }
  } catch {
    // 게스트/오프라인/미구축 환경에서는 로컬 포트 폴백 허용
  }
  return gamePresetRepository.getSystemStorePool(ctx);
}

/**
 * [6P-03 수직 실연동] 사용자 매장 개인화 설정 서버 API 저장 및 로컬 동기화
 */
export async function saveUserStorePreferenceToApi(pref: UserStorePreference): Promise<void> {
  gamePresetRepository.saveUserStorePreference(pref);
  try {
    await apiClient.put('/api/v1/games/preferences', pref);
  } catch {
    // 오프라인/게스트 환경에서는 로컬 저장 유지
  }
}
