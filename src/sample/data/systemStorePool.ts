// 모아보고 시스템 매장 풀 (System Store Pool) 및 사다리 역할 프리셋
// SSOT: docs/04.데이터 / SCR-SET-01 & SCR-GNT-01 공유 데이터

import { INITIAL_GOAL_LIST } from './goal-mock-data';
import { dutyRepository } from '../../services';

export type StoreCategoryType = 'CAFE' | 'LUNCH' | 'DINNER' | 'DESSERT' | 'SNACK' | 'CUSTOM';

export interface StoreMenuItem {
  id: string;
  name: string;
  price: number;
  categoryName: string;
  isSignature?: boolean;
  badge?: string;
  temperature?: 'HOT' | 'ICE' | 'BOTH';
  description?: string;
  iconName?: string;
  imageUrl?: string;
}

export interface StorePreset {
  id: string;
  name: string;
  partnerBrand?: string;
  operator?: string;
  category: StoreCategoryType;
  categoryLabel: string;
  locationMemo: string;
  naverBookingUrl?: string;
  bannerImage?: string;
  themeColor: string;
  menuCategories: string[];
  menus: StoreMenuItem[];
  isPresetDefault?: boolean;
  updatedAt: string;
}

export interface LadderGoalPreset {
  id: string;
  category: 'COFFEE' | 'LUNCH' | 'DUTY';
  title: string;
  description: string;
  playerCount: number; // 참가자수
  winnerCount: number; // 당첨자수
  storeId?: string; // 연계 매장 ID
  storeName?: string; // 연계 매장명
  roles: Array<{
    label: string;
    type: 'PAY' | 'PICKUP' | 'CLEAN' | 'PASS';
    color: string;
    badgeText?: string;
  }>;
}

import type { RoulettePreset, RoulettePresetItem } from '../../contracts';
import { PUBLIC_DEFAULT_LADDER_PRESETS, PUBLIC_DEFAULT_ROULETTE_PRESETS, PUBLIC_DEFAULT_STORE_CATALOG } from '../../shared/lib/gameStoreCatalog';

export type { RoulettePreset, RoulettePresetItem };

export const LADDER_ROLE_PRESETS: LadderGoalPreset[] = PUBLIC_DEFAULT_LADDER_PRESETS;
export const ROULETTE_PRESETS: RoulettePreset[] = PUBLIC_DEFAULT_ROULETTE_PRESETS;
export const SYSTEM_STORE_POOL: StorePreset[] = PUBLIC_DEFAULT_STORE_CATALOG;

// 로컬 스토리지 헬퍼 함수
const LOCAL_STORAGE_KEY_USER_STORES = 'moabogo_user_stores_v1';

export interface UserStorePreference {
  selectedStoreId: string;
  myStoreIds: string[];
}

export function loadUserStorePreference(): UserStorePreference {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY_USER_STORES);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.myStoreIds)) {
        return parsed;
      }
    }
  } catch (err) {
    console.error('Failed to load user stores:', err);
  }
  // 기본값: PLUS CAFE 45층과 진진만두국이 기본 내 단골 매장으로 등록
  return {
    selectedStoreId: 'sys_store_pluscafe_45f',
    myStoreIds: ['sys_store_pluscafe_45f', 'sys_store_yeouido_jinjin'],
  };
}

export function saveUserStorePreference(pref: UserStorePreference): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY_USER_STORES, JSON.stringify(pref));
  } catch (err) {
    console.error('Failed to save user stores:', err);
  }
}

// 시스템 백오피스(/system)와 사용자 환경설정(SCR-SET-01) 간 동적 매장 풀 공급 헬퍼
export function getSystemStorePool(): StorePreset[] {
  try {
    const raw = localStorage.getItem('moabogo_system_stores_pool');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        // PLUS CAFE 45층에 RTD 카테고리가 없는 구버전 스토리지 데이터 자동 현행화 (RTD 7종 포함 35종)
        const plusStore = parsed.find((s: StorePreset) => s.id === 'sys_store_pluscafe_45f');
        if (plusStore && (!plusStore.menuCategories.some((c: string) => c.includes('RTD')) || plusStore.menus.length < 35 || !plusStore.menus[0]?.imageUrl?.startsWith('/images/menu/pluscafe/'))) {
          const defaultPlus = SYSTEM_STORE_POOL.find((s) => s.id === 'sys_store_pluscafe_45f');
          if (defaultPlus) {
            plusStore.menuCategories = defaultPlus.menuCategories;
            plusStore.menus = defaultPlus.menus;
            localStorage.setItem('moabogo_system_stores_pool', JSON.stringify(parsed));
          }
        }
        return parsed;
      }
    }
  } catch (err) {
    console.error('Failed to load system store pool:', err);
  }
  return SYSTEM_STORE_POOL;
}

/* =========================================================================
   사용자 맞춤 개인화 프리셋 및 개인 매장 스토리지 헬퍼 (User Personalization)
   ========================================================================= */

export const STORAGE_KEY_USER_CUSTOM_STORES = 'moabogo_user_custom_stores_v1';
export const STORAGE_KEY_USER_PERSONAL_LADDER = 'moabogo_user_personal_ladder_presets_v1';
export const STORAGE_KEY_USER_PERSONAL_ROULETTE = 'moabogo_user_personal_roulette_presets_v1';

export interface UserLadderPreset extends LadderGoalPreset {
  isCustomCreated?: boolean; // 사용자가 직접 수동 등록했는지 여부
  importedFromSystemId?: string; // 시스템 기초 프리셋에서 복제된 경우 원본 ID
  createdAt: string;
  sourceType?: 'DIRECT' | 'GOAL' | 'DUTY';
  sourceId?: string;
  sourceName?: string;
  originalMemberCount?: number;
  originalMembers?: string[];
}

export interface UserRoulettePreset extends RoulettePreset {
  isCustomCreated?: boolean; // 사용자가 직접 수동 등록했는지 여부
  importedFromSystemId?: string; // 시스템 기초 프리셋에서 복제된 경우 원본 ID
  createdAt: string;
  sourceType?: 'DIRECT' | 'GOAL' | 'DUTY';
  sourceId?: string;
  sourceName?: string;
  originalMemberCount?: number;
  originalMembers?: string[];
}

export interface PresetSourceSyncStatus {
  hasChanged: boolean;
  currentCount: number;
  originalCount: number;
  sourceTitle: string;
  currentMembers: string[];
}

export function checkPresetSourceSyncStatus(
  preset: UserLadderPreset | UserRoulettePreset
): PresetSourceSyncStatus {
  if (!preset.sourceType || preset.sourceType === 'DIRECT' || !preset.sourceId) {
    return { hasChanged: false, currentCount: 0, originalCount: 0, sourceTitle: '', currentMembers: [] };
  }

  const originalCount = preset.originalMemberCount || 0;

  if (preset.sourceType === 'GOAL') {
    const goal = INITIAL_GOAL_LIST.find((g) => g.id === preset.sourceId);
    if (!goal) {
      return { hasChanged: false, currentCount: originalCount, originalCount, sourceTitle: preset.sourceName || '', currentMembers: [] };
    }
    const currentMembers = goal.companions.map((c) => c.name);
    const hasChanged =
      currentMembers.length !== originalCount ||
      (preset.originalMembers ? currentMembers.some((m, idx) => m !== preset.originalMembers?.[idx]) : false);
    return {
      hasChanged,
      currentCount: currentMembers.length,
      originalCount,
      sourceTitle: goal.title,
      currentMembers,
    };
  }

  if (preset.sourceType === 'DUTY') {
    const duty = dutyRepository.listDuties().find((d) => d.duty_id === preset.sourceId);
    if (!duty) {
      return { hasChanged: false, currentCount: originalCount, originalCount, sourceTitle: preset.sourceName || '', currentMembers: [] };
    }
    const currentMembers = duty.participants.map((p) => p.name);
    const hasChanged =
      currentMembers.length !== originalCount ||
      (preset.originalMembers ? currentMembers.some((m, idx) => m !== preset.originalMembers?.[idx]) : false);
    return {
      hasChanged,
      currentCount: currentMembers.length,
      originalCount,
      sourceTitle: duty.duty_title,
      currentMembers,
    };
  }

  return { hasChanged: false, currentCount: originalCount, originalCount, sourceTitle: '', currentMembers: [] };
}

// 1. 사용자 수동 등록 매장 로드/저장
export function loadUserCustomStores(): StorePreset[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_USER_CUSTOM_STORES);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch (err) {
    console.error('Failed to load user custom stores:', err);
  }
  return [];
}

export function saveUserCustomStores(stores: StorePreset[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_USER_CUSTOM_STORES, JSON.stringify(stores));
  } catch (err) {
    console.error('Failed to save user custom stores:', err);
  }
}

// 전체 매장 풀 (시스템 매장 + 사용자 수동 등록 매장 통합)
export function getAllAvailableStorePool(): StorePreset[] {
  const systemStores = getSystemStorePool();
  const customStores = loadUserCustomStores();
  return [...systemStores, ...customStores];
}

// 2. 사용자 개인 사다리 프리셋 로드/저장
export function loadUserPersonalLadderPresets(): UserLadderPreset[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_USER_PERSONAL_LADDER);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch (err) {
    console.error('Failed to load user personal ladder presets:', err);
  }
  return [];
}

export function saveUserPersonalLadderPresets(presets: UserLadderPreset[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_USER_PERSONAL_LADDER, JSON.stringify(presets));
  } catch (err) {
    console.error('Failed to save user personal ladder presets:', err);
  }
}

// 3. 사용자 개인 룰렛 프리셋 로드/저장
export function loadUserPersonalRoulettePresets(): UserRoulettePreset[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_USER_PERSONAL_ROULETTE);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch (err) {
    console.error('Failed to load user personal roulette presets:', err);
  }
  return [];
}

export function saveUserPersonalRoulettePresets(presets: UserRoulettePreset[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_USER_PERSONAL_ROULETTE, JSON.stringify(presets));
  } catch (err) {
    console.error('Failed to save user personal roulette presets:', err);
  }
}

// 4. 시스템 기초 프리셋 -> 사용자 개인 프리셋 일괄 복제 (Deep Copy)
export function copySystemLadderPresetsToUser(
  systemPresets: LadderGoalPreset[],
  targetSystemIds: string[]
): UserLadderPreset[] {
  const current = loadUserPersonalLadderPresets();
  const newItems: UserLadderPreset[] = [];

  for (const sysId of targetSystemIds) {
    const found = systemPresets.find((p) => p.id === sysId);
    if (!found) continue;

    // 이미 같은 시스템 ID로부터 복제한 것이 있더라도 고유 새 ID로 복제
    const copied: UserLadderPreset = {
      ...JSON.parse(JSON.stringify(found)),
      id: `user_lad_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      importedFromSystemId: found.id,
      isCustomCreated: false,
      createdAt: new Date().toISOString(),
    };
    newItems.push(copied);
  }

  const updated = [...current, ...newItems];
  saveUserPersonalLadderPresets(updated);
  return updated;
}

export function copySystemRoulettePresetsToUser(
  systemPresets: RoulettePreset[],
  targetSystemIds: string[]
): UserRoulettePreset[] {
  const current = loadUserPersonalRoulettePresets();
  const newItems: UserRoulettePreset[] = [];

  for (const sysId of targetSystemIds) {
    const found = systemPresets.find((p) => p.id === sysId);
    if (!found) continue;

    const copied: UserRoulettePreset = {
      ...JSON.parse(JSON.stringify(found)),
      id: `user_rou_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      importedFromSystemId: found.id,
      isCustomCreated: false,
      createdAt: new Date().toISOString(),
    };
    newItems.push(copied);
  }

  const updated = [...current, ...newItems];
  saveUserPersonalRoulettePresets(updated);
  return updated;
}

// 5. 엑셀/CSV 매장 템플릿 다운로드 및 파싱
export function downloadStoreExcelTemplate(): void {
  const csvContent =
    '\uFEFF' + // UTF-8 BOM
    '매장명,브랜드/운영사,카테고리(CAFE/LUNCH/DINNER/SNACK),위치메모,대표테마색상(#HEX),메뉴목록(이름:가격:카테고리:대표여부)\n' +
    '을지로 직장인커피,을지로빈스,CAFE,을지로입구역 2번출구 지하 1층,#006241,아메리카노:4500:커피:Y|카페라떼:5000:커피:N|바닐라라떼:5500:커피:N\n' +
    '여의도 불꽃분식,불꽃푸드,SNACK,여의도백화점 지하 1층,#EA580C,불꽃떡볶이:4500:분식:Y|순대:4000:분식:N|모둠튀김:5000:분식:N\n';

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', 'moabogo_store_template.csv');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function parseStoreCsvData(csvText: string): { success: boolean; stores: StorePreset[]; error?: string } {
  try {
    const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length <= 1) {
      return { success: false, stores: [], error: '데이터 행이 비어있습니다. 샘플 서식을 참고해주세요.' };
    }

    const stores: StorePreset[] = [];
    // 첫번째 행(헤더) 제외
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const cols = line.split(',');
      if (cols.length < 4) continue;

      const name = cols[0]?.trim();
      const partnerBrand = cols[1]?.trim() || '';
      const category = (cols[2]?.trim() || 'CUSTOM') as StoreCategoryType;
      const locationMemo = cols[3]?.trim() || '';
      const themeColor = cols[4]?.trim() || '#3B82F6';
      const menuRaw = cols[5]?.trim() || '';

      if (!name) continue;

      const menus: StoreMenuItem[] = [];
      const menuCats = new Set<string>();

      if (menuRaw) {
        const menuParts = menuRaw.split('|');
        menuParts.forEach((part, idx) => {
          const [mName, mPrice, mCat, mSig] = part.split(':').map((s) => s.trim());
          if (mName) {
            const catName = mCat || '대표메뉴';
            menuCats.add(catName);
            menus.push({
              id: `m_csv_${Date.now()}_${idx}`,
              name: mName,
              price: parseInt(mPrice, 10) || 0,
              categoryName: catName,
              isSignature: mSig?.toUpperCase() === 'Y',
            });
          }
        });
      }

      stores.push({
        id: `usr_store_${Date.now()}_${i}`,
        name,
        partnerBrand,
        category,
        categoryLabel:
          category === 'CAFE'
            ? '카페/음료'
            : category === 'LUNCH'
            ? '점심식사'
            : category === 'DINNER'
            ? '저녁/회식'
            : category === 'SNACK'
            ? '간식/분식'
            : '맞춤매장',
        locationMemo,
        themeColor,
        menuCategories: menuCats.size > 0 ? Array.from(menuCats) : ['대표메뉴'],
        menus,
        isPresetDefault: false,
        updatedAt: new Date().toISOString().slice(0, 10),
      });
    }

    if (stores.length === 0) {
      return { success: false, stores: [], error: '유효한 매장 행을 찾을 수 없습니다.' };
    }

    return { success: true, stores };
  } catch (err: any) {
    return { success: false, stores: [], error: `파싱 중 오류가 발생했습니다: ${err.message}` };
  }
}

// 6. 등록된 매장 및 메뉴 정보를 엑셀(CSV)로 내보내기 다운로드
export function exportUserStoresToCsv(stores: StorePreset[]): void {
  let csv = '\uFEFF' + '매장명,브랜드/운영사,카테고리(CAFE/LUNCH/DINNER/SNACK),위치메모,대표테마색상(#HEX),메뉴목록(이름:가격:카테고리:대표여부)\n';

  for (const s of stores) {
    const menuStr = s.menus
      .map((m) => `${m.name}:${m.price}:${m.categoryName || '대표'}:${m.isSignature ? 'Y' : 'N'}`)
      .join('|');
    csv += `"${s.name}","${s.partnerBrand || ''}","${s.category}","${s.locationMemo || ''}","${s.themeColor || '#006241'}","${menuStr}"\n`;
  }

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `moabogo_stores_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}




