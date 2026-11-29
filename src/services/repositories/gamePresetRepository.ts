// ============================================================================
// src/services/repositories/gamePresetRepository.ts
// 게임·매장 프리셋 및 사용자 개인화 프리셋 Repository 추상화 (DI 포트 경유)
// - 정책 6.2: API_ONLY 또는 오프라인 상태에서는 시스템 매장 풀 대신 빈 배열 반환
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
import type { RepositoryContext } from './repositoryContract';

let activeGamePresetPort: IGamePresetPort | null = null;

/** [DI 포트 등록] 게임·매장 프리셋 어댑터 주입 */
export function configureGamePresetPort(port: IGamePresetPort | null): void {
  activeGamePresetPort = port;
}

function canUseSystemPool(ctx?: RepositoryContext): boolean {
  if (!activeGamePresetPort) return false;
  if (ctx?.mode === 'API_ONLY' || ctx?.isOffline) return false;
  return true;
}

export const gamePresetRepository: IGamePresetRepository = {
  getSystemStorePool(ctx?: RepositoryContext): StorePreset[] {
    if (!canUseSystemPool(ctx)) return [];
    return activeGamePresetPort!.getSystemStorePool();
  },

  getUserStorePreference(ctx?: RepositoryContext): UserStorePreference {
    if (!canUseSystemPool(ctx)) {
      return { selectedStoreId: '', myStoreIds: [] };
    }
    return activeGamePresetPort!.getUserStorePreference();
  },

  saveUserStorePreference(pref: UserStorePreference): void {
    activeGamePresetPort?.saveUserStorePreference(pref);
  },

  getUserCustomStores(ctx?: RepositoryContext): StorePreset[] {
    if (!activeGamePresetPort || ctx?.isOffline) return [];
    return activeGamePresetPort.getUserCustomStores();
  },

  saveUserCustomStores(stores: StorePreset[]): void {
    activeGamePresetPort?.saveUserCustomStores(stores);
  },

  getAllAvailableStorePool(ctx?: RepositoryContext): StorePreset[] {
    if (!canUseSystemPool(ctx)) return [];
    return activeGamePresetPort!.getAllAvailableStorePool();
  },

  getUserPersonalLadderPresets(ctx?: RepositoryContext): UserLadderPreset[] {
    if (!activeGamePresetPort || ctx?.isOffline) return [];
    return activeGamePresetPort.getUserPersonalLadderPresets();
  },

  saveUserPersonalLadderPresets(presets: UserLadderPreset[]): void {
    activeGamePresetPort?.saveUserPersonalLadderPresets(presets);
  },

  getUserPersonalRoulettePresets(ctx?: RepositoryContext): UserRoulettePreset[] {
    if (!activeGamePresetPort || ctx?.isOffline) return [];
    return activeGamePresetPort.getUserPersonalRoulettePresets();
  },

  saveUserPersonalRoulettePresets(presets: UserRoulettePreset[]): void {
    activeGamePresetPort?.saveUserPersonalRoulettePresets(presets);
  },

  copySystemLadderPresetsToUser(
    systemPresets: LadderGoalPreset[],
    targetSystemIds: string[],
    ctx?: RepositoryContext
  ): UserLadderPreset[] {
    if (!canUseSystemPool(ctx)) return [];
    return activeGamePresetPort!.copySystemLadderPresetsToUser(systemPresets, targetSystemIds);
  },

  copySystemRoulettePresetsToUser(
    systemPresets: RoulettePreset[],
    targetSystemIds: string[],
    ctx?: RepositoryContext
  ): UserRoulettePreset[] {
    if (!canUseSystemPool(ctx)) return [];
    return activeGamePresetPort!.copySystemRoulettePresetsToUser(systemPresets, targetSystemIds);
  },
};
