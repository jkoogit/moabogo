// ============================================================================
// src/shared/lib/storePresetUtils.ts
// 매장 프리셋 CSV 템플릿·파싱·내보내기 및 목표/당번 원천 동기화 감지 순수 유틸
// - 더미 데이터 0건: 순수 변환/직렬화 로직 전용
// ============================================================================

import type {
  GoalItem,
  MoaDuty,
  PresetSourceSyncStatus,
  StoreCategoryType,
  StoreMenuItem,
  StorePreset,
  UserLadderPreset,
  UserRoulettePreset,
} from '../../contracts';

/** 프리셋에 연결된 목표(Goal) 또는 당번(Duty) 구성원 변경 여부 계산 */
export function checkPresetSourceSyncStatus(
  preset: UserLadderPreset | UserRoulettePreset,
  goals: GoalItem[],
  duties: MoaDuty[]
): PresetSourceSyncStatus {
  if (!preset.sourceType || preset.sourceType === 'DIRECT' || !preset.sourceId) {
    return {
      hasChanged: false,
      currentCount: 0,
      originalCount: 0,
      sourceTitle: '',
      currentMembers: [],
    };
  }

  const originalCount = preset.originalMemberCount || 0;

  if (preset.sourceType === 'GOAL') {
    const goal = goals.find((g) => g.id === preset.sourceId);
    if (!goal) {
      return {
        hasChanged: false,
        currentCount: originalCount,
        originalCount,
        sourceTitle: preset.sourceName || '',
        currentMembers: [],
      };
    }
    const currentMembers = goal.companions.map((c) => c.name);
    const hasChanged =
      currentMembers.length !== originalCount ||
      (preset.originalMembers
        ? currentMembers.some((m, idx) => m !== preset.originalMembers?.[idx])
        : false);
    return {
      hasChanged,
      currentCount: currentMembers.length,
      originalCount,
      sourceTitle: goal.title,
      currentMembers,
    };
  }

  if (preset.sourceType === 'DUTY') {
    const duty = duties.find((d) => d.duty_id === preset.sourceId);
    if (!duty) {
      return {
        hasChanged: false,
        currentCount: originalCount,
        originalCount,
        sourceTitle: preset.sourceName || '',
        currentMembers: [],
      };
    }
    const currentMembers = duty.participants.map((p) => p.name);
    const hasChanged =
      currentMembers.length !== originalCount ||
      (preset.originalMembers
        ? currentMembers.some((m, idx) => m !== preset.originalMembers?.[idx])
        : false);
    return {
      hasChanged,
      currentCount: currentMembers.length,
      originalCount,
      sourceTitle: duty.duty_title,
      currentMembers,
    };
  }

  return {
    hasChanged: false,
    currentCount: originalCount,
    originalCount,
    sourceTitle: '',
    currentMembers: [],
  };
}

/** 엑셀/CSV 매장 일괄 등록용 템플릿 파일 다운로드 */
export function downloadStoreExcelTemplate(): void {
  const csvContent =
    '\uFEFF' +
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

/** CSV 텍스트를 매장 프리셋 목록으로 파싱 */
export function parseStoreCsvData(
  csvText: string
): { success: boolean; stores: StorePreset[]; error?: string } {
  try {
    const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length <= 1) {
      return {
        success: false,
        stores: [],
        error: '데이터 행이 비어있습니다. 샘플 서식을 참고해주세요.',
      };
    }

    const stores: StorePreset[] = [];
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
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      stores: [],
      error: `파싱 중 오류가 발생했습니다: ${message}`,
    };
  }
}

/** 등록된 매장 목록을 CSV 파일로 다운로드 */
export function exportUserStoresToCsv(stores: StorePreset[]): void {
  let csv =
    '\uFEFF' +
    '매장명,브랜드/운영사,카테고리(CAFE/LUNCH/DINNER/SNACK),위치메모,대표테마색상(#HEX),메뉴목록(이름:가격:카테고리:대표여부)\n';

  for (const s of stores) {
    const menuStr = s.menus
      .map(
        (m) =>
          `${m.name}:${m.price}:${m.categoryName || '대표'}:${m.isSignature ? 'Y' : 'N'}`
      )
      .join('|');
    csv += `"${s.name}","${s.partnerBrand || ''}","${s.category}","${
      s.locationMemo || ''
    }","${s.themeColor || '#006241'}","${menuStr}"\n`;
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
