// ============================================================================
// src/contracts/game.ts
// 모아게임(사다리·룰렛)·매장 풀 및 개인화 프리셋 공유 계약 (SSOT)
// ============================================================================

/** [매장 카테고리] 카페 · 점심 · 저녁 · 디저트 · 간식 · 사용자정의 */
export type StoreCategoryType = 'CAFE' | 'LUNCH' | 'DINNER' | 'DESSERT' | 'SNACK' | 'CUSTOM';

/** [매장 메뉴 항목] 매장별 주문 가능 음료/음식 메뉴 계약 */
export interface StoreMenuItem {
  /** [메뉴 식별자] 메뉴 고유 ID */
  id: string;
  /** [메뉴 명칭] 표시 이름 */
  name: string;
  /** [단가] 원화 가격 */
  price: number;
  /** [카테고리 명칭] 메뉴 분류명 */
  categoryName: string;
  /** [대표 메뉴 여부] 시그니처 메뉴 여부 */
  isSignature?: boolean;
  /** [메뉴 소개 여부] 비로그인 게스트 홈 등 메뉴 소개 영역 노출 여부 */
  isMenuIntro?: boolean;
  /** [배지] 인기/추천 등 배지 문자열 */
  badge?: string;
  /** [온도 옵션] HOT | ICE | BOTH */
  temperature?: 'HOT' | 'ICE' | 'BOTH';
  /** [메뉴 설명] 상세 설명 */
  description?: string;
  /** [아이콘 명칭] */
  iconName?: string;
  /** [이미지 URL] 메뉴 썸네일 이미지 경로 */
  imageUrl?: string;
}

/** [매장 프리셋] 게임·주문 연계 시스템/사용자 매장 마스터 계약 */
export interface StorePreset {
  /** [매장 식별자] 매장 고유 ID */
  id: string;
  /** [매장 명칭] */
  name: string;
  /** [브랜드/파트너] */
  partnerBrand?: string;
  /** [운영사] */
  operator?: string;
  /** [매장 카테고리] */
  category: StoreCategoryType;
  /** [카테고리 라벨] */
  categoryLabel: string;
  /** [위치 메모] */
  locationMemo: string;
  /** [네이버 예약 URL] */
  naverBookingUrl?: string;
  /** [배너 이미지] */
  bannerImage?: string;
  /** [테마 색상] HEX 코드 */
  themeColor: string;
  /** [메뉴 카테고리 목록] */
  menuCategories: string[];
  /** [메뉴 목록] */
  menus: StoreMenuItem[];
  /** [기본 프리셋 여부] */
  isPresetDefault?: boolean;
  /** [수정일시] */
  updatedAt: string;
}

/** [사다리 역할 프리셋] 사다리타기 목표·인원·당첨 역할 프리셋 계약 */
export interface LadderGoalPreset {
  /** [프리셋 식별자] */
  id: string;
  /** [분류] COFFEE | LUNCH | DUTY */
  category: 'COFFEE' | 'LUNCH' | 'DUTY';
  /** [제목] */
  title: string;
  /** [설명] */
  description: string;
  /** [참가자 수] */
  playerCount: number;
  /** [당첨자 수] */
  winnerCount: number;
  /** [연계 매장 ID] */
  storeId?: string;
  /** [연계 매장명] */
  storeName?: string;
  /** [역할 슬롯 목록] */
  roles: Array<{
    label: string;
    type: 'PAY' | 'PICKUP' | 'CLEAN' | 'PASS';
    color: string;
    badgeText?: string;
  }>;
}

/** [룰렛 항목] 룰렛 슬라이스 개별 항목 계약 */
export interface RoulettePresetItem {
  /** [항목 식별자] */
  id: string;
  /** [항목 명칭] */
  name: string;
  /** [아이콘] */
  icon?: string;
  /** [가중치] 확률 비중 */
  weight: number;
}

/** [룰렛 프리셋] 룰렛 게임 구성 프리셋 계약 */
export interface RoulettePreset {
  /** [프리셋 식별자] */
  id: string;
  /** [분류] LUNCH | DUTY | PENALTY | COFFEE | CUSTOM */
  category: 'LUNCH' | 'DUTY' | 'PENALTY' | 'COFFEE' | 'CUSTOM';
  /** [제목] */
  title: string;
  /** [설명] */
  description: string;
  /** [아이콘] */
  icon: string;
  /** [항목 목록] */
  items: RoulettePresetItem[];
}

/** [사용자 단골 매장 설정] 선택 매장 및 즐겨찾기 매장 목록 */
export interface UserStorePreference {
  /** [기본 선택 매장 ID] */
  selectedStoreId: string;
  /** [단골 매장 ID 목록] */
  myStoreIds: string[];
}

/** [사용자 사다리 개인 프리셋] 사용자 맞춤/복제 사다리 프리셋 */
export interface UserLadderPreset extends LadderGoalPreset {
  /** [직접 생성 여부] */
  isCustomCreated?: boolean;
  /** [원본 시스템 프리셋 ID] */
  importedFromSystemId?: string;
  /** [생성일시] */
  createdAt: string;
  /** [연동 원천 유형] DIRECT | GOAL | DUTY */
  sourceType?: 'DIRECT' | 'GOAL' | 'DUTY';
  /** [연동 원천 ID] */
  sourceId?: string;
  /** [연동 원천 명칭] */
  sourceName?: string;
  /** [초기 연결 인원수] */
  originalMemberCount?: number;
  /** [초기 연결 구성원 목록] */
  originalMembers?: string[];
}

/** [사용자 룰렛 개인 프리셋] 사용자 맞춤/복제 룰렛 프리셋 */
export interface UserRoulettePreset extends RoulettePreset {
  /** [직접 생성 여부] */
  isCustomCreated?: boolean;
  /** [원본 시스템 프리셋 ID] */
  importedFromSystemId?: string;
  /** [생성일시] */
  createdAt: string;
  /** [연동 원천 유형] DIRECT | GOAL | DUTY */
  sourceType?: 'DIRECT' | 'GOAL' | 'DUTY';
  /** [연동 원천 ID] */
  sourceId?: string;
  /** [연동 원천 명칭] */
  sourceName?: string;
  /** [초기 연결 인원수] */
  originalMemberCount?: number;
  /** [초기 연결 구성원 목록] */
  originalMembers?: string[];
}

/** [프리셋 원천 동기화 상태] 목표/당번 구성원 변경 감지 결과 */
export interface PresetSourceSyncStatus {
  /** [변경 여부] */
  hasChanged: boolean;
  /** [현재 원천 인원수] */
  currentCount: number;
  /** [기존 저장 인원수] */
  originalCount: number;
  /** [원천 제목] */
  sourceTitle: string;
  /** [현재 구성원 이름 목록] */
  currentMembers: string[];
}
