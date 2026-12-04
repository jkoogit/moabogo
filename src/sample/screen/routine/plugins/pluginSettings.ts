// ============================================================================
// src/sample/screen/routine/plugins/pluginSettings.ts
// 모아루틴 4대 플러그인 동적 ON/OFF 설정 (SSOT & LocalStorage 영속화)
// ============================================================================

import { RoutineCategory } from '../types';
import { clientStorage } from '../../../../shared/lib/clientStorage';

export interface RoutinePluginSettings {
  HEALTH_MEDICINE: boolean;
  LIFE_PHONE: boolean;
  BIZ_TAX: boolean;
  FINANCE_CARD_SETTLE: boolean;
}

export const DEFAULT_ROUTINE_PLUGIN_SETTINGS: RoutinePluginSettings = {
  HEALTH_MEDICINE: true,
  LIFE_PHONE: true,
  BIZ_TAX: true,
  FINANCE_CARD_SETTLE: true,
};

export const ROUTINE_PLUGIN_SETTINGS_KEY = 'moabogo_routine_plugin_settings_v1';
export const ROUTINE_PLUGIN_SETTINGS_EVENT = 'moabogo_routine_plugin_settings_changed';

export function loadRoutinePluginSettings(): RoutinePluginSettings {
  const parsed = clientStorage.getJson<Partial<RoutinePluginSettings> | null>(
    ROUTINE_PLUGIN_SETTINGS_KEY,
    null
  );
  if (!parsed) return { ...DEFAULT_ROUTINE_PLUGIN_SETTINGS };
  return {
    HEALTH_MEDICINE: parsed.HEALTH_MEDICINE ?? true,
    LIFE_PHONE: parsed.LIFE_PHONE ?? true,
    BIZ_TAX: parsed.BIZ_TAX ?? true,
    FINANCE_CARD_SETTLE: parsed.FINANCE_CARD_SETTLE ?? true,
  };
}

export function saveRoutinePluginSettings(settings: RoutinePluginSettings): void {
  clientStorage.setJson(ROUTINE_PLUGIN_SETTINGS_KEY, settings);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(ROUTINE_PLUGIN_SETTINGS_EVENT, { detail: settings })
    );
  }
}

export function isPluginCategoryEnabled(
  category: RoutineCategory,
  settings?: RoutinePluginSettings
): boolean {
  const current = settings || loadRoutinePluginSettings();
  return current[category] ?? true;
}
