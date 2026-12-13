// ============================================================================
// src/shared/lib/preferencesDefaults.ts
// 서비스 설정·대시보드 프리셋·외부 거래계좌 순수 스키마 상수 및 헬퍼
// - 더미 사용자/시드 데이터 0건: 프로덕션 번들 포함 안전
// ============================================================================

import type {
  AccountServiceType,
  CarMaintenanceDefaultPreset,
  DashboardModuleConfig,
  DashboardModuleId,
  DashboardPreset,
  ExternalAccountTreeNode,
  ExternalTransactionAccount,
} from '../../contracts';

/** 차량 번호판 마스킹 (뒤 2자리 비식별화) */
export function maskPlateNumber(plateNumber: string, shouldMask: boolean): string {
  if (!shouldMask || !plateNumber) return plateNumber;
  const trimmed = plateNumber.trim();
  if (trimmed.length <= 2) return '**';
  return `${trimmed.slice(0, -2)}**`;
}

/** 모아부릉 소모품/법정검사 기본 주기 스키마 상수 */
export const DEFAULT_CAR_MAINTENANCE_PRESETS: CarMaintenanceDefaultPreset[] = [
  { ruleType: 'ENGINE_OIL', label: '엔진오일 & 필터 세트', intervalMonths: 6, intervalKm: 10000, alertDaysBefore: 14 },
  { ruleType: 'AIR_FILTER', label: '에어컨/캐빈 필터', intervalMonths: 6, intervalKm: 10000, alertDaysBefore: 14 },
  { ruleType: 'TIRE_ROTATION', label: '타이어 위치교환', intervalMonths: 12, intervalKm: 15000, alertDaysBefore: 14 },
  { ruleType: 'LEGAL_INSPECTION', label: '정기종합검사', intervalMonths: 24, alertDaysBefore: 30 },
  { ruleType: 'INSURANCE_RENEWAL', label: '자동차보험 갱신', intervalMonths: 12, alertDaysBefore: 30 },
  { ruleType: 'PARKING_PASS', label: '월 정기주차권 갱신', intervalMonths: 1, alertDaysBefore: 3 },
];

/** 전 서비스 공통 지출 카테고리 기본 정렬 순서 */
export const DEFAULT_EXPENSE_CATEGORY_ORDER: string[] = [
  '식비 & 장보기',
  '카페 & 디저트',
  '교통 & 주유',
  '주거 & 통신',
  '쇼핑 & 생활용품',
  '문화 & 여가',
];

export const CAR_PREFS_UPDATED_EVENT = 'moabogo_car_preferences_updated';
export const DAY_SETTINGS_UPDATED_EVENT = 'moabogo_day_settings_updated';
export const ROUTINE_EXTENDED_UPDATED_EVENT = 'moabogo_routine_extended_prefs_updated';
export const OFFLINE_PREFS_UPDATED_EVENT = 'moabogo_offline_prefs_updated';
export const COMMON_PREFS_UPDATED_EVENT = 'moabogo_common_service_prefs_updated';

export const DASHBOARD_STORAGE_KEY = 'moabogo_dashboard_config_v3';
export const DASHBOARD_PRESET_STORAGE_KEY = 'moabogo_dashboard_preset_v1';
export const DASHBOARD_UPDATED_EVENT = 'moabogo_dashboard_config_updated';

/** 대시보드 기본 12종 위젯 메타 정의 */
export const DASHBOARD_DEFAULT_MODULES: DashboardModuleConfig[] = [
  {
    id: 'bookshelf',
    enabled: true,
    title: '가계부 책꽂이 (Bookshelf)',
    category: '가계부',
    description: '관리 중인 개인/그룹/인스턴스 가계부 덱 및 카드/목록 전환',
    detailFeatures: ['3D 카툰 책장 시각화', '가계부 즉시 전환', '잔액 및 예산 한눈에 보기'],
  },
  {
    id: 'inbound_radar',
    enabled: true,
    title: '요청된 머니 (Inbound Money)',
    category: '요청머니',
    description: '도착한 모임 정산 및 용돈 지급 요청 모니터링 & 간편 송금',
    detailFeatures: ['실시간 정산 요청 알림', '원터치 간편 송금', '미수금 대사'],
  },
  {
    id: 'financial_brief',
    enabled: true,
    title: '가계부 금융 & 순수 생활비 브리핑',
    category: '가계부',
    description: '현재 활성 가계부의 순수 생활비(자산이동 분리) 및 예산 소진율',
    detailFeatures: ['단일 귀속성 자산이동 분리', '월간 예산 소진율 게이지', '이중계상 방지'],
  },
  {
    id: 'duty_widget',
    enabled: true,
    title: '모아당번 일상 위젯',
    category: '일상',
    description: '직교 3상태머신 기반 당번 과업 및 대신수행 즉시 승인',
    detailFeatures: ['오늘의 당번 체크', '사진 인증 및 대행 승인', '정산 상태 연동'],
  },
  {
    id: 'goal_widget',
    enabled: true,
    title: '모아목표 일상 위젯',
    category: '일상',
    description: '동행원/관람원 챌린지 및 오늘 걸음수/저축 1초 체크인',
    detailFeatures: ['목표 달성률 시각화', '동행원 응원 메시지', '1초 빠른 체크인'],
  },
  {
    id: 'day_widget',
    enabled: true,
    title: '모아데이 전역 일정 & 다이어리',
    category: '라이프',
    description: '4대 서비스 통합 일정 미리보기 및 N년 전 오늘 회고 요약',
    detailFeatures: ['가계부·당번·목표·루틴 통합 일정', 'D-Day 임박 일정 강조', 'SCR-DAY-01 원클릭 이동'],
  },
  {
    id: 'routine_widget',
    enabled: true,
    title: '모아루틴 타임라인 & 스트릭',
    category: '라이프',
    description: '사용자설정 플러그인 연동 오늘의 루틴 체크인 & 연속 스트릭',
    detailFeatures: ['설정 ON/OFF 동적 필터링', '12일 미니 스트릭 트래커', '원클릭 오늘 루틴 완료'],
  },
  {
    id: 'car_widget',
    enabled: true,
    title: '모아부릉 내 차 관리',
    category: '라이프',
    description: '대표 차량 Odometer · 보험/소모품 D-Day · 당월 유지비 요약',
    detailFeatures: ['대표차량 주행거리 & 번호판 마스킹', '소모품·보험 D-Day 경보', 'SCR-CAR-01 원클릭 이동'],
  },
  {
    id: 'money_balance_widget',
    enabled: true,
    title: '모아머니 가족 대차대조표',
    category: '요청머니',
    description: '지급대기·총대여·기상환·순채권 4대 KPI 및 지급시점 주머니 연동',
    detailFeatures: ['가족 간 순 채권 잔액 요약', '지급 시 출금 가계부 결정', 'TRANSFER 이중계상 차단'],
  },
  {
    id: 'mypage_widget',
    enabled: true,
    title: '마이페이지 프로필 & 대표계좌',
    category: '프로필',
    description: '내 대표 송금계좌 원클릭 복사 및 참여 가계부·4대 라이프 요약',
    detailFeatures: ['대표 수신계좌 원터치 복사', '계좌번호 PII 마스킹 보호', 'SCR-MYP-01 프로필 허브 이동'],
  },
  {
    id: 'quick_game',
    enabled: true,
    title: '게임·정산 즉시실행 퀵런처',
    category: '게임',
    description: '로그인 사용자 전용 프리셋(사다리/룰렛) 원클릭 즉시 플레이',
    detailFeatures: ['저장된 모임 멤버 연동', '사다리 & 룰렛 즉시 플레이', '결과 가계부 직행'],
  },
  {
    id: 'activity_feed',
    enabled: true,
    title: '활동이력 타임라인',
    category: '활동이력',
    description: '가계부·머니·당번·목표·게임 실시간 통합 타임라인 피드',
    detailFeatures: ['실시간 종합 활동 이력', '필터링 검색', '상세 거래 팝업 연결'],
  },
];

export const DASHBOARD_PRESET_ORDER_MAP: Record<DashboardPreset, DashboardModuleId[]> = {
  DEFAULT: [
    'bookshelf',
    'inbound_radar',
    'financial_brief',
    'duty_widget',
    'goal_widget',
    'day_widget',
    'routine_widget',
    'car_widget',
    'money_balance_widget',
    'mypage_widget',
    'quick_game',
    'activity_feed',
  ],
  FINANCE_FIRST: [
    'bookshelf',
    'financial_brief',
    'money_balance_widget',
    'mypage_widget',
    'inbound_radar',
    'car_widget',
    'routine_widget',
    'day_widget',
    'duty_widget',
    'goal_widget',
    'quick_game',
    'activity_feed',
  ],
  LIFE_FIRST: [
    'day_widget',
    'routine_widget',
    'car_widget',
    'duty_widget',
    'goal_widget',
    'mypage_widget',
    'money_balance_widget',
    'financial_brief',
    'inbound_radar',
    'bookshelf',
    'quick_game',
    'activity_feed',
  ],
  QUICK_GAME: [
    'quick_game',
    'day_widget',
    'routine_widget',
    'car_widget',
    'inbound_radar',
    'money_balance_widget',
    'mypage_widget',
    'bookshelf',
    'financial_brief',
    'duty_widget',
    'goal_widget',
    'activity_feed',
  ],
};

export const DASHBOARD_PRESET_LABELS: Record<DashboardPreset, { title: string; desc: string }> = {
  DEFAULT: {
    title: '기본 균형형',
    desc: '가계부와 모아데이·루틴·머니·마이페이지를 균형 있게 배치합니다.',
  },
  FINANCE_FIRST: {
    title: '금융 자산 집중형',
    desc: '장부와 생활비 브리핑, 모아머니 대차대조표·계좌를 전진 배치합니다.',
  },
  LIFE_FIRST: {
    title: '일상 협업 중심형',
    desc: '모아데이 일정과 모아루틴·당번·목표 위젯을 최상단에 배치합니다.',
  },
  QUICK_GAME: {
    title: '게임·모임 빠른실행형',
    desc: '모임 정산 퀵런처와 일정·요청머니를 빠르게 실행할 수 있도록 배치합니다.',
  },
};

/** 대시보드 프리셋 순서 적용 (12개 위젯 무손실 재정렬) */
export function applyDashboardPreset(
  preset: DashboardPreset,
  currentModules: DashboardModuleConfig[]
): DashboardModuleConfig[] {
  const order = DASHBOARD_PRESET_ORDER_MAP[preset];
  const moduleMap = new Map<DashboardModuleId, DashboardModuleConfig>();
  currentModules.forEach((m) => moduleMap.set(m.id, m));

  const reordered: DashboardModuleConfig[] = [];
  order.forEach((id) => {
    const mod = moduleMap.get(id);
    if (mod) {
      reordered.push({ ...mod, enabled: true });
      moduleMap.delete(id);
    }
  });

  moduleMap.forEach((mod) => reordered.push(mod));
  return reordered;
}

/** 외부 거래계좌 서비스 용도 라벨 메타 */
export const SERVICE_PURPOSE_LABELS: Record<
  AccountServiceType,
  { label: string; icon: string; desc: string }
> = {
  DEFAULT: { label: '기본계좌', icon: '⭐', desc: '모든 서비스 기본 자동 적용' },
  ALLOWANCE: { label: '용돈송금', icon: '💰', desc: '가계부 용돈 수령/지급' },
  GOAL_CHEER: { label: '목표응원', icon: '🔥', desc: '모아목표 응원 송금' },
  LIVING: { label: '생활결제', icon: '🛒', desc: '생활비 및 장보기 결제' },
  MEETING: { label: '모임회비', icon: '👥', desc: '회비 및 1/N 정산' },
};

/** 트리 노드별 소속 외부 거래계좌 수 재귀 계산 */
export function attachCountsToTree(
  nodes: ExternalAccountTreeNode[],
  accounts: ExternalTransactionAccount[]
): ExternalAccountTreeNode[] {
  return nodes.map((node) => {
    let count = 0;
    if (node.id === 'root') {
      count = accounts.length;
    } else {
      const getAllChildIds = (item: ExternalAccountTreeNode): string[] => {
        let ids = [item.id];
        if (item.children) {
          item.children.forEach((c) => {
            ids = ids.concat(getAllChildIds(c));
          });
        }
        return ids;
      };
      const scopeIds = new Set(getAllChildIds(node));
      count = accounts.filter((a) => scopeIds.has(a.folderId)).length;
    }

    const updatedChildren = node.children
      ? attachCountsToTree(node.children, accounts)
      : undefined;
    return {
      ...node,
      count,
      children: updatedChildren,
    };
  });
}

/** 외부 거래계좌 폴더 스코프 + 키워드 필터링 및 사용 빈도순 정렬 (순수 함수) */
export function filterAndSortExternalAccounts(
  accounts: ExternalTransactionAccount[],
  tree: ExternalAccountTreeNode[],
  query: string,
  folderId: string = 'root'
): ExternalTransactionAccount[] {
  const trimmed = query.trim().toLowerCase();
  let scoped = accounts;

  if (folderId !== 'root') {
    const getAllScopeIds = (items: ExternalAccountTreeNode[], target: string): string[] => {
      for (const item of items) {
        if (item.id === target) {
          const ids = [item.id];
          const collect = (c: ExternalAccountTreeNode) => {
            ids.push(c.id);
            if (c.children) c.children.forEach(collect);
          };
          if (item.children) item.children.forEach(collect);
          return ids;
        }
        if (item.children) {
          const res = getAllScopeIds(item.children, target);
          if (res.length > 0) return res;
        }
      }
      return [target];
    };
    const allowedFolderIds = new Set(getAllScopeIds(tree, folderId));
    scoped = accounts.filter((a) => allowedFolderIds.has(a.folderId));
  }

  if (!trimmed) {
    return [...scoped].sort((a, b) => b.usageCount - a.usageCount);
  }

  return scoped
    .filter(
      (acc) =>
        acc.accountHolder.toLowerCase().includes(trimmed) ||
        acc.bankName.toLowerCase().includes(trimmed) ||
        acc.accountNo.includes(trimmed) ||
        (acc.depositor && acc.depositor.toLowerCase().includes(trimmed)) ||
        (acc.memo && acc.memo.toLowerCase().includes(trimmed))
    )
    .sort((a, b) => b.usageCount - a.usageCount);
}

/** 외부 거래계좌 번호 마스킹 (앞 3자리 + **** + 뒤 3자리) */
export function maskExternalAccountNo(accountNo: string): string {
  if (!accountNo) return '';
  const clean = accountNo.replace(/\s+/g, '');
  if (clean.length <= 6) return clean;
  return `${clean.slice(0, 3)}-****-${clean.slice(-3)}`;
}
