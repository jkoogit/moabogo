// ============================================================================
// src/sample/data/servicePreferencesPool.ts
// 모아부릉·모아데이·모아루틴·오프라인·전서비스 공통 사용자설정 SSOT 풀
// DB 매핑: user_service_preferences (service_code = 'CAR'|'DAY'|'ROUTINE'|'OFFLINE'|'LEDGER')
// ============================================================================

import type {
  CarMaintenanceDefaultPreset,
  CarMaintenanceRuleType,
  CarPreferencesState,
  CarUserSettings,
  CommonServicePreferences,
  DisplaySettings,
  OfflineSyncPreferences,
  RoutineExtendedPreferences,
  Vehicle,
} from '../../contracts';

export type {
  CarMaintenanceDefaultPreset,
  CarPreferencesState,
  CommonServicePreferences,
  OfflineSyncPreferences,
  RoutineExtendedPreferences,
};

const DEFAULT_CAR_VEHICLES: Vehicle[] = [
  {
    vehicle_id: 'veh-1',
    owner_user_id: 'user-1',
    shared_ledger_id: 'led-1',
    nickname: '우리집 쏘렌토',
    plate_number: '12가 3456',
    manufacturer: '기아 (KIA)',
    model_name: '쏘렌토 하이브리드 MQ4',
    model_year: 2023,
    fuel_type: 'HYBRID',
    current_odometer_km: 48520,
    is_primary: true,
    is_active: true,
    created_at: '2026-01-10',
    updated_at: '2026-11-24',
  },
  {
    vehicle_id: 'veh-2',
    owner_user_id: 'user-1',
    shared_ledger_id: 'led-2',
    nickname: '출퇴근 레이 EV',
    plate_number: '78나 9012',
    manufacturer: '기아 (KIA)',
    model_name: '더 뉴 레이 EV',
    model_year: 2024,
    fuel_type: 'EV',
    current_odometer_km: 14200,
    is_primary: false,
    is_active: true,
    created_at: '2026-03-15',
    updated_at: '2026-11-20',
  },
];

const DEFAULT_CAR_SETTINGS: CarUserSettings = {
  sync_to_day_targets: ['INSURANCE', 'LEGAL_INSPECTION'],
  auto_reconcile_duplicates: true,
  privacy_mask_plate_number: true,
};

const DEFAULT_DAY_DISPLAY_SETTINGS: DisplaySettings = {
  masterLedger: true,
  masterDuty: true,
  masterGoal: true,
  masterRoutine: true,
  masterDiary: true,
  itemBilling: true,
  itemFixedExpense: true,
  itemSalary: true,
  itemMyDuty: true,
  itemAllDuty: true,
  itemSubstitute: true,
  itemGoalDeadline: true,
  itemGoalMilestone: true,
  itemRoutineMedicine: true,
  itemRoutineTax: true,
  pastYearsCount: 3,
  collectImages: true,
  collectAudio: true,
  collectDocs: true,
  panelPosition: 'RIGHT',
  isHistoryVisible: true,
  isHistoryContentCollapsed: false,
};

/* -------------------------------------------------------------------------
   1. 모아부릉 (CAR) 차량 목록, 프라이버시, 모아데이 투영, 소모품 주기 프리셋
   ------------------------------------------------------------------------- */

export const DEFAULT_CAR_MAINTENANCE_PRESETS: CarMaintenanceDefaultPreset[] = [
  { ruleType: 'ENGINE_OIL', label: '엔진오일 & 필터 세트', intervalMonths: 6, intervalKm: 10000, alertDaysBefore: 14 },
  { ruleType: 'AIR_FILTER', label: '에어컨/캐빈 필터', intervalMonths: 6, intervalKm: 10000, alertDaysBefore: 14 },
  { ruleType: 'TIRE_ROTATION', label: '타이어 위치교환', intervalMonths: 12, intervalKm: 15000, alertDaysBefore: 14 },
  { ruleType: 'LEGAL_INSPECTION', label: '정기종합검사', intervalMonths: 24, alertDaysBefore: 30 },
  { ruleType: 'INSURANCE_RENEWAL', label: '자동차보험 갱신', intervalMonths: 12, alertDaysBefore: 30 },
  { ruleType: 'PARKING_PASS', label: '월 정기주차권 갱신', intervalMonths: 1, alertDaysBefore: 3 },
];

export const CAR_PREFS_STORAGE_KEY = 'moabogo_car_preferences_v1';
export const CAR_PREFS_UPDATED_EVENT = 'moabogo_car_preferences_updated';

export function maskPlateNumber(plateNumber: string, shouldMask: boolean): string {
  if (!shouldMask || !plateNumber) return plateNumber;
  const trimmed = plateNumber.trim();
  if (trimmed.length <= 2) return '**';
  return `${trimmed.slice(0, -2)}**`;
}

export function loadCarPreferences(): CarPreferencesState {
  const fallback: CarPreferencesState = {
    vehicles: DEFAULT_CAR_VEHICLES,
    settings: DEFAULT_CAR_SETTINGS,
    maintenancePresets: DEFAULT_CAR_MAINTENANCE_PRESETS,
  };
  try {
    const raw = localStorage.getItem(CAR_PREFS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      vehicles:
        Array.isArray(parsed?.vehicles) && parsed.vehicles.length > 0
          ? parsed.vehicles
          : DEFAULT_CAR_VEHICLES,
      settings: {
        ...DEFAULT_CAR_SETTINGS,
        ...(parsed?.settings || {}),
      },
      maintenancePresets:
        Array.isArray(parsed?.maintenancePresets) && parsed.maintenancePresets.length > 0
          ? parsed.maintenancePresets
          : DEFAULT_CAR_MAINTENANCE_PRESETS,
    };
  } catch {
    return fallback;
  }
}

export function saveCarPreferences(next: CarPreferencesState): void {
  try {
    localStorage.setItem(CAR_PREFS_STORAGE_KEY, JSON.stringify(next));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(CAR_PREFS_UPDATED_EVENT, { detail: next }));
    }
  } catch (err) {
    console.error('Failed to save car preferences:', err);
  }
}

/* -------------------------------------------------------------------------
   2. 모아데이 (DAY) 표시·수집 설정 양방향 SSOT (moabogo_day_settings_v2)
   ------------------------------------------------------------------------- */
export const DAY_SETTINGS_STORAGE_KEY = 'moabogo_day_settings_v2';
export const DAY_SETTINGS_UPDATED_EVENT = 'moabogo_day_settings_updated';

export function loadDayDisplaySettings(): DisplaySettings {
  try {
    const raw = localStorage.getItem(DAY_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_DAY_DISPLAY_SETTINGS };
    return { ...DEFAULT_DAY_DISPLAY_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_DAY_DISPLAY_SETTINGS };
  }
}

export function saveDayDisplaySettings(settings: DisplaySettings): void {
  try {
    localStorage.setItem(DAY_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(DAY_SETTINGS_UPDATED_EVENT, { detail: settings }));
    }
  } catch (err) {
    console.error('Failed to save day display settings:', err);
  }
}

/* -------------------------------------------------------------------------
   3. 모아루틴 (ROUTINE) 운영 세부 기본값
   ------------------------------------------------------------------------- */

export const DEFAULT_ROUTINE_EXTENDED_PREFS: RoutineExtendedPreferences = {
  defaultBriefingTime: '08:30',
  streakGraceDays: 0,
  mvnoDefaultMaxLines: 5,
  taxReminderDaysBefore: 3,
};

export const ROUTINE_EXTENDED_STORAGE_KEY = 'moabogo_routine_extended_prefs_v1';
export const ROUTINE_EXTENDED_UPDATED_EVENT = 'moabogo_routine_extended_prefs_updated';

export function loadRoutineExtendedPreferences(): RoutineExtendedPreferences {
  try {
    const raw = localStorage.getItem(ROUTINE_EXTENDED_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_ROUTINE_EXTENDED_PREFS };
    return { ...DEFAULT_ROUTINE_EXTENDED_PREFS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_ROUTINE_EXTENDED_PREFS };
  }
}

export function saveRoutineExtendedPreferences(prefs: RoutineExtendedPreferences): void {
  try {
    localStorage.setItem(ROUTINE_EXTENDED_STORAGE_KEY, JSON.stringify(prefs));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(ROUTINE_EXTENDED_UPDATED_EVENT, { detail: prefs }));
    }
  } catch (err) {
    console.error('Failed to save routine extended preferences:', err);
  }
}

/* -------------------------------------------------------------------------
   4. 오프라인·세션 (OFFLINE) 동기화 및 충돌 정책
   ------------------------------------------------------------------------- */

export const DEFAULT_OFFLINE_SYNC_PREFS: OfflineSyncPreferences = {
  autoSyncIntervalSec: 30,
  defaultConflictPolicy: 'MANUAL_CONFIRM',
};

export const OFFLINE_PREFS_STORAGE_KEY = 'moabogo_offline_prefs_v1';
export const OFFLINE_PREFS_UPDATED_EVENT = 'moabogo_offline_prefs_updated';

export function loadOfflineSyncPreferences(): OfflineSyncPreferences {
  try {
    const raw = localStorage.getItem(OFFLINE_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_OFFLINE_SYNC_PREFS };
    return { ...DEFAULT_OFFLINE_SYNC_PREFS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_OFFLINE_SYNC_PREFS };
  }
}

export function saveOfflineSyncPreferences(prefs: OfflineSyncPreferences): void {
  try {
    localStorage.setItem(OFFLINE_PREFS_STORAGE_KEY, JSON.stringify(prefs));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(OFFLINE_PREFS_UPDATED_EVENT, { detail: prefs }));
    }
  } catch (err) {
    console.error('Failed to save offline sync preferences:', err);
  }
}

/* -------------------------------------------------------------------------
   5. 전 서비스 공통 (LEDGER · MYP · 전 서비스 개인 알림)
   ------------------------------------------------------------------------- */

export const DEFAULT_EXPENSE_CATEGORY_ORDER: string[] = [
  '식비 & 장보기',
  '카페 & 디저트',
  '교통 & 주유',
  '주거 & 통신',
  '쇼핑 & 생활용품',
  '문화 & 여가',
];

export const DEFAULT_COMMON_SERVICE_PREFS: CommonServicePreferences = {
  defaultLedgerId: 'led-1',
  expenseCategoryOrder: [...DEFAULT_EXPENSE_CATEGORY_ORDER],
  mypageQuickAccountCopy: true,
  mypageProfileVisibility: 'PUBLIC_GROUP',
  notifyCar: true,
  notifyDay: true,
  notifyRoutine: true,
};

export const COMMON_PREFS_STORAGE_KEY = 'moabogo_common_service_prefs_v1';
export const COMMON_PREFS_UPDATED_EVENT = 'moabogo_common_service_prefs_updated';

export function loadCommonServicePreferences(): CommonServicePreferences {
  try {
    const raw = localStorage.getItem(COMMON_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_COMMON_SERVICE_PREFS };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_COMMON_SERVICE_PREFS,
      ...parsed,
      expenseCategoryOrder:
        Array.isArray(parsed?.expenseCategoryOrder) && parsed.expenseCategoryOrder.length > 0
          ? parsed.expenseCategoryOrder
          : [...DEFAULT_EXPENSE_CATEGORY_ORDER],
    };
  } catch {
    return { ...DEFAULT_COMMON_SERVICE_PREFS };
  }
}

export function saveCommonServicePreferences(prefs: CommonServicePreferences): void {
  try {
    localStorage.setItem(COMMON_PREFS_STORAGE_KEY, JSON.stringify(prefs));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(COMMON_PREFS_UPDATED_EVENT, { detail: prefs }));
    }
  } catch (err) {
    console.error('Failed to save common service preferences:', err);
  }
}
