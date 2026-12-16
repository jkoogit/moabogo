// ============================================================================
// src/contracts/preferences.ts
// 전 서비스 사용자 설정·차량·모아데이 표시·계좌·시스템 거버넌스 공유 계약 (SSOT)
// - FND-05 해소: sample/data 및 services가 screen/car, screen/day를 역참조하지 않도록 계약 하강
// ============================================================================

/** [차량 연료 유형] 모아부릉 차량 연료 구분 */
export type VehicleFuelType = 'GASOLINE' | 'DIESEL' | 'HYBRID' | 'EV' | 'LPG';

/** [차량 소모품 규칙 유형] 소모품 교체·법정검사·보험·주차 주기 코드 */
export type CarMaintenanceRuleType =
  | 'ENGINE_OIL'
  | 'AIR_FILTER'
  | 'TIRE_ROTATION'
  | 'LEGAL_INSPECTION'
  | 'INSURANCE_RENEWAL'
  | 'PARKING_PASS';

/** [차량 마스터] 모아부릉 등록 차량 정보 계약 (vehicles 테이블 대응) */
export interface Vehicle {
  /** [차량 식별자] 차량 고유 ID */
  vehicle_id: string;
  /** [소유자 식별자] 등록 사용자 ID */
  owner_user_id: string;
  /** [공유 가계부 식별자] 차량 지출이 연동되는 가족/모임 가계부 ID */
  shared_ledger_id?: string;
  /** [차량 별칭] 화면 표시용 애칭 (예: 우리집 쏘렌토) */
  nickname: string;
  /** [차량 번호] 번호판 문자열 (PII 마스킹 렌더링 지원) */
  plate_number: string;
  /** [제조사] 자동차 제조사 명칭 */
  manufacturer: string;
  /** [모델명] 세부 차종 명칭 */
  model_name: string;
  /** [연식] 제조 연도 */
  model_year: number;
  /** [연료 유형] GASOLINE | DIESEL | HYBRID | EV | LPG */
  fuel_type: VehicleFuelType;
  /** [현재 주행거리] 누적 오도미터(km) */
  current_odometer_km: number;
  /** [대표 차량 여부] 기본 선택 차량 여부 */
  is_primary: boolean;
  /** [활성 여부] 운행 중인 차량 여부 */
  is_active: boolean;
  /** [생성일시] 등록 일자 */
  created_at: string;
  /** [수정일시] 최종 갱신 일자 */
  updated_at: string;
}

/** [모아부릉 투영 대상] 모아데이 캘린더에 투영할 차량 이벤트 유형 */
export type CarDayProjectionTarget =
  | 'INSURANCE'
  | 'LEGAL_INSPECTION'
  | 'CONSUMABLES'
  | 'PARKING_PASS';

/** [모아부릉 사용자 설정] 차량 관리 프라이버시 및 중복 대사·캘린더 투영 설정 */
export interface CarUserSettings {
  /** [모아데이 투영 대상 목록] 캘린더에 표시할 차량 알림 항목 */
  sync_to_day_targets: CarDayProjectionTarget[];
  /** [중복 자동대사 여부] 동일 일자·수단·금액 지출 자동 대사 토글 */
  auto_reconcile_duplicates: boolean;
  /** [번호판 PII 마스킹 여부] 화면 내 차량번호 마스킹 기본값 */
  privacy_mask_plate_number: boolean;
}

/** [소모품 기본 프리셋] 차량 소모품/검사 교체 주기 기본 설정 */
export interface CarMaintenanceDefaultPreset {
  /** [소모품 규칙 유형] ENGINE_OIL | AIR_FILTER | ... */
  ruleType: CarMaintenanceRuleType;
  /** [프리셋 명칭] 표시 라벨 */
  label: string;
  /** [교체 주기 월수] 개월 단위 교체 주기 */
  intervalMonths?: number;
  /** [교체 주기 거리] 주행거리(km) 단위 교체 주기 */
  intervalKm?: number;
  /** [사전 알림 일수] 만기 D-Day 알림 시작 일수 */
  alertDaysBefore: number;
}

/** [모아부릉 통합 설정 상태] 차량 목록·설정·소모품 프리셋 SSOT 상태 */
export interface CarPreferencesState {
  /** [등록 차량 목록] 사용자 관리 차량 목록 */
  vehicles: Vehicle[];
  /** [모아부릉 사용자 설정] 투영·자동대사·마스킹 설정 */
  settings: CarUserSettings;
  /** [소모품 기본 프리셋 목록] 소모품 교체 주기 프리셋 */
  maintenancePresets: CarMaintenanceDefaultPreset[];
}

/** [모아데이 뷰 모드] 캘린더 화면 전환 모드 */
export type DayViewMode = 'MONTH' | 'WEEK' | 'DAY' | 'AGENDA';

/** [모아데이 서비스 유형] 캘린더에 투영되는 원천 서비스 구분 */
export type ServiceType = 'LEDGER' | 'DUTY' | 'GOAL' | 'ROUTINE' | 'PERSONAL' | 'DIARY';

/** [모아데이 패널 위치] 상세/일기 패널 레이아웃 배치 위치 */
export type PanelPosition = 'LEFT' | 'RIGHT' | 'BOTTOM' | 'COLLAPSED';

/** [모아데이 표시 설정] 캘린더 2계층 투영·회고·PWA 수집·패널 설정 계약 */
export interface DisplaySettings {
  /** [가계부 마스터 토글] 1계층 가계부 일정 투영 */
  masterLedger: boolean;
  /** [당번 마스터 토글] 1계층 모아당번 일정 투영 */
  masterDuty: boolean;
  /** [목표 마스터 토글] 1계층 모아목표 일정 투영 */
  masterGoal: boolean;
  /** [루틴 마스터 토글] 1계층 모아루틴 일정 투영 */
  masterRoutine: boolean;
  /** [일기 마스터 토글] 1계층 스마트 다이어리 표시 */
  masterDiary: boolean;
  /** [카드청구 표시] 2계층 결제 예정일 표시 */
  itemBilling: boolean;
  /** [고정지출 표시] 2계층 고정지출 표시 */
  itemFixedExpense: boolean;
  /** [정기급여 표시] 2계층 급여일 표시 */
  itemSalary: boolean;
  /** [내 당번 표시] 2계층 내 담당 당번 표시 */
  itemMyDuty: boolean;
  /** [전체 당번 표시] 2계층 모임 전체 당번 표시 */
  itemAllDuty: boolean;
  /** [대신수행 표시] 2계층 대타 요청/수행 표시 */
  itemSubstitute: boolean;
  /** [목표 마감일 표시] 2계층 목표 만기일 표시 */
  itemGoalDeadline: boolean;
  /** [목표 마일스톤 표시] 2계층 중간 점검일 표시 */
  itemGoalMilestone: boolean;
  /** [복약 루틴 표시] 2계층 복약 알림 표시 */
  itemRoutineMedicine: boolean;
  /** [세금계산서 표시] 2계층 매월 10일 세금계산서 마감 표시 */
  itemRoutineTax: boolean;
  /** [과거의 오늘 년수] 회고 뷰어 표시 년도 수 (0~5년) */
  pastYearsCount: number;
  /** [사진 수집 허용] PWA 사진 리소스 자동 수집 */
  collectImages: boolean;
  /** [오디오 수집 허용] PWA 통화/음성 메모 리소스 수집 */
  collectAudio: boolean;
  /** [문서 수집 허용] PWA 영수증/PDF 문서 수집 */
  collectDocs: boolean;
  /** [패널 배치 위치] LEFT | RIGHT | BOTTOM | COLLAPSED */
  panelPosition: PanelPosition;
  /** [회고 패널 표시 여부] 과거의 오늘 영역 노출 여부 */
  isHistoryVisible: boolean;
  /** [회고 본문 접힘 여부] 과거의 오늘 내용 접힘 상태 */
  isHistoryContentCollapsed: boolean;
}

/** [모아루틴 운영 세부 설정] 브리핑 시각·스트릭 유예·알뜰폰·세금 리마인더 기본값 */
export interface RoutineExtendedPreferences {
  /** [기본 브리핑 시각] 일일 루틴 리마인더 시각 (HH:mm) */
  defaultBriefingTime: string;
  /** [스트릭 유예 일수] 연속 기록 유지 유예 일수 (0 | 1 | 2) */
  streakGraceDays: 0 | 1 | 2;
  /** [알뜰폰 차수 최대 회선] 기본 차수별 회선 정원 */
  mvnoDefaultMaxLines: number;
  /** [세금계산서 사전 알림] 마감일 N일 전 알림 (1 | 3 | 5 | 7) */
  taxReminderDaysBefore: 1 | 3 | 5 | 7;
}

/** [오프라인 동기화 설정] 자동 동기화 주기 및 LWW 충돌 해결 정책 */
export interface OfflineSyncPreferences {
  /** [자동 동기화 주기] 초 단위 주기 (0은 수동 동기화) */
  autoSyncIntervalSec: 0 | 30 | 60 | 300;
  /** [기본 충돌 정책] MANUAL_CONFIRM(수동 확인) | AUTO_OVERWRITE(자동 덮어쓰기) */
  defaultConflictPolicy: 'MANUAL_CONFIRM' | 'AUTO_OVERWRITE';
}

/** [전 서비스 공통 사용자 설정] 기본 가계부·카테고리 순서·프로필 공개·개인 알림 설정 */
export interface CommonServicePreferences {
  /** [기본 가계부 식별자] 빠른 입력 시 기본 선택 가계부 ID */
  defaultLedgerId: string;
  /** [지출 카테고리 정렬 순서] 빠른 입력 우선순위 카테고리 목록 */
  expenseCategoryOrder: string[];
  /** [마이페이지 퀵복사 노출] 대표 계좌 원클릭 복사 카드 노출 여부 */
  mypageQuickAccountCopy: boolean;
  /** [프로필 공개 범위] PUBLIC_GROUP | SUMMARY_ONLY | PRIVATE */
  mypageProfileVisibility: 'PUBLIC_GROUP' | 'SUMMARY_ONLY' | 'PRIVATE';
  /** [가계부 알림 수신] 가계부 메뉴 단위 알림 활성 여부 */
  notifyLedger?: boolean;
  /** [모아당번 알림 수신] 당번 메뉴 단위 알림 활성 여부 */
  notifyDuty?: boolean;
  /** [모아목표 알림 수신] 목표 메뉴 단위 알림 활성 여부 */
  notifyGoal?: boolean;
  /** [모아머니 알림 수신] 머니/정산 메뉴 단위 알림 활성 여부 */
  notifyMoney?: boolean;
  /** [모아부릉 알림 수신] 자동차 만기/소모품 개인 알림 여부 */
  notifyCar: boolean;
  /** [모아데이 알림 수신] 일정/과거의 오늘 개인 알림 여부 */
  notifyDay: boolean;
  /** [모아루틴 알림 수신] 복약/알뜰폰/세금/정산 개인 알림 여부 */
  notifyRoutine: boolean;
  /** [일일 브리핑 알림 시간] HH:mm 형식 */
  notifyTime?: string;
}

/** [서비스 메뉴 알림 키] 사용자설정 메뉴단위 알림 제어 대상 서비스 */
export type ServiceNotificationMenuKey =
  | 'LEDGER'
  | 'DUTY'
  | 'GOAL'
  | 'MONEY'
  | 'CAR'
  | 'DAY'
  | 'ROUTINE';

/**
 * [알림 우선순위 판정 헬퍼]
 * 사용자설정의 메뉴단위 알림이 꺼진 경우 해당 서비스의 컨텐츠 알림 기능도 비활성화합니다.
 */
export function isServiceNotificationEnabled(
  commonPrefs: CommonServicePreferences,
  menuKey: ServiceNotificationMenuKey
): boolean {
  switch (menuKey) {
    case 'LEDGER':
      return commonPrefs.notifyLedger ?? true;
    case 'DUTY':
      return commonPrefs.notifyDuty ?? true;
    case 'GOAL':
      return commonPrefs.notifyGoal ?? true;
    case 'MONEY':
      return commonPrefs.notifyMoney ?? true;
    case 'CAR':
      return commonPrefs.notifyCar;
    case 'DAY':
      return commonPrefs.notifyDay;
    case 'ROUTINE':
      return commonPrefs.notifyRoutine;
  }
}

/** [계좌 서비스 용도] 사용자 계좌의 서비스별 목적 태그 */
export type AccountServicePurpose =
  | 'GOAL_ALLOWANCE'
  | 'LEDGER_LIVING'
  | 'SETTLE_MONEY'
  | 'GENERAL';

/** [사용자 은행 계좌] 송금 수신·지출용 등록 계좌 계약 */
export interface UserBankAccount {
  /** [계좌 식별자] 계좌 항목 ID */
  id: string;
  /** [사용자 식별자] 계좌 소유자 ID */
  userId: string;
  /** [은행 명칭] 금융기관명 */
  bankName: string;
  /** [계좌번호] 마스킹 또는 입력 계좌번호 */
  accountNo: string;
  /** [예금주 명칭] 계좌 예금주 이름 */
  accountHolder: string;
  /** [계좌 별칭] 사용자 지정 계좌 별명 */
  alias: string;
  /** [대표 계좌 여부] 기본 수신 계좌 여부 */
  isDefault: boolean;
  /** [할당 용도 목록] 목표용돈·생활비·모아머니 정산 등 */
  assignedPurposes: AccountServicePurpose[];
  /** [생성일시] 등록 일자 */
  createdAt: string;
}

/** [대표 계좌 정보] 송금 딥링크·퀵복사용 축약 계좌 정보 */
export interface RepresentativeAccountInfo {
  /** [은행 명칭] 금융기관명 */
  bankName: string;
  /** [계좌번호] 표시용 계좌번호 */
  accountNo: string;
  /** [예금주 명칭] 예금주 이름 */
  accountHolder: string;
  /** [회원 계좌 연동 여부] 등록 계좌 직접 연결 여부 */
  isUserLinked?: boolean;
  /** [연동 계좌 ID] UserBankAccount ID */
  userAccountId?: string;
}

/** [장부 용돈 대상 구성원] 가계부 내 용돈 지급 대상자 및 지급 방식 설정 */
export interface LedgerAllowanceMember {
  /** [가계부 식별자] 소속 가계부 ID */
  ledgerId: string;
  /** [구성원 식별자] 대상 구성원 ID */
  memberId: string;
  /** [구성원 명칭] 대상자 이름 */
  memberName: string;
  /** [용돈 대상 여부] 정기/수시 용돈 지급 대상 여부 */
  isAllowanceTarget: boolean;
  /** [지급 수단] ACCOUNT(계좌송금) | CASH(현금수기지급) */
  paymentMethod: 'ACCOUNT' | 'CASH';
  /** [대표 수신 계좌] 계좌송금 시 수신 계좌 정보 */
  representativeAccount?: RepresentativeAccountInfo;
  /** [비고] 관리 메모 */
  memo?: string;
}

/** [시스템 인증 보안 설정] 소셜 로그인·2FA·이메일 인증·비밀번호 정책 계약 */
export interface SystemAuthSecurityConfig {
  /** [간편로그인 허용] 전역 소셜 로그인 사용 여부 */
  enableSocialLogin: boolean;
  /** [채널별 활성화] 카카오/네이버/구글 개별 사용 여부 */
  providers: {
    kakao: boolean;
    naver: boolean;
    google: boolean;
  };
  /** [2단계 인증 활성화] 로그인 2FA 필수 여부 */
  enable2FA: boolean;
  /** [이메일 인증 필수 여부] 미인증 계정 제한 여부 */
  requireEmailVerification: boolean;
  /** [비밀번호 정책] 최소 길이·대소문자·허용 특수문자·만료 주기 */
  passwordPolicy: {
    minLength: number;
    requireSpecialChar: boolean;
    requireUppercase?: boolean;
    requireLowercase?: boolean;
    allowedSpecialChars?: string;
    expireDays: number;
  };
}

/** [시스템 알림 매트릭스] 전 서비스 22종 알림 전역 제어 계약 */
export interface SystemNotificationMatrix {
  /** [인증 이메일 한정 발송] 미인증 이메일 발송 차단 여부 */
  requireVerifiedEmailOnly: boolean;
  /** [가계부 구성원 등록 알림] */
  ledgerMemberRegistered: boolean;
  /** [가계부 정기지출 도래 알림] */
  ledgerRecurringExpense: boolean;
  /** [모아당번 관람당번 이벤트 알림] */
  dutyWatchEvent: boolean;
  /** [모아당번 담당일정 알림] */
  dutyScheduleReminder: boolean;
  /** [모아당번 수행요청 알림] */
  dutyActionRequest: boolean;
  /** [모아당번 초대요청/수용 알림] */
  dutyInviteAccepted: boolean;
  /** [모아목표 관람목표 이벤트 알림] */
  goalWatchEvent: boolean;
  /** [모아목표 수행일정 알림] */
  goalScheduleReminder: boolean;
  /** [모아목표 수행응원 알림] */
  goalCheerMessage: boolean;
  /** [모아목표 초대요청/수용 알림] */
  goalInviteAccepted: boolean;
  /** [모아머니 정산요청/승인 알림] */
  moneySettleProcessed: boolean;
  /** [모아머니 지원요청/승인 알림] */
  moneySupportProcessed: boolean;
  /** [모아머니 보상요청/승인 알림] */
  moneyRewardProcessed: boolean;
  /** [모아부릉 자동차보험 만기 알림] */
  carInsuranceExpiry: boolean;
  /** [모아부릉 정기종합검사 알림] */
  carLegalInspection: boolean;
  /** [모아부릉 소모품 교체 임박 알림] */
  carConsumableDue: boolean;
  /** [모아데이 일정 리마인더] */
  dayScheduleReminder: boolean;
  /** [모아데이 과거의 오늘 회고 브리핑] */
  dayPastYearBriefing: boolean;
  /** [모아루틴 복약 시점·소진 알림] */
  routineMedicineReminder: boolean;
  /** [모아루틴 알뜰폰 D-Day 알림] */
  routineMvnoDue: boolean;
  /** [모아루틴 세금계산서 매월 10일 마감 알림] */
  routineTaxDeadline: boolean;
  /** [모아루틴 급여·카드 일괄 정산 알림] */
  routineCardSettlement: boolean;
}

/** [시스템 수명주기 정책] 미아 데이터 TTL·아카이브·스트림 캐시 보존 정책 계약 */
export interface SystemRetentionPolicy {
  /** [미아 데이터 보존 일수] UNALLOCATED 미아 데이터 TTL (기본 90일) */
  orphanTtlDays: number;
  /** [아카이브 전환 일수] ACTIVE -> ARCHIVED tarball 전환 일수 (기본 30일) */
  archiveTierDays: number;
  /** [자동 GC 여부] 만료 미아 데이터 야간 배치 자동 정리 여부 */
  autoPurgeOrphan: boolean;
  /** [스트림 캐시 정책] INSTANT | 1_DAY | 30_DAYS */
  streamCachePolicy: 'INSTANT' | '1_DAY' | '30_DAYS';
}

/** [대시보드 위젯 식별자] SCR-DSH-01 벤토 위젯 ID 구분 */
export type DashboardModuleId =
  | 'bookshelf'
  | 'inbound_radar'
  | 'financial_brief'
  | 'duty_widget'
  | 'goal_widget'
  | 'day_widget'
  | 'routine_widget'
  | 'car_widget'
  | 'money_balance_widget'
  | 'mypage_widget'
  | 'quick_game'
  | 'activity_feed';

/** [대시보드 배치 프리셋] 추천 위젯 정렬 프리셋 키 */
export type DashboardPreset = 'DEFAULT' | 'FINANCE_FIRST' | 'LIFE_FIRST' | 'QUICK_GAME';

/** [대시보드 위젯 설정] 대시보드 개별 모듈 노출·정렬 계약 */
export interface DashboardModuleConfig {
  /** [위젯 식별자] 모듈 고유 ID */
  id: DashboardModuleId;
  /** [활성 여부] 대시보드 노출 On/Off */
  enabled: boolean;
  /** [위젯 제목] 표시 명칭 */
  title: string;
  /** [위젯 분류] 가계부 · 요청머니 · 일상 · 라이프 · 프로필 · 게임 · 활동이력 */
  category: '가계부' | '요청머니' | '일상' | '라이프' | '프로필' | '게임' | '활동이력';
  /** [위젯 설명] 기능 요약 설명 */
  description: string;
  /** [미리보기 썸네일] 선택적 프리뷰 경로 */
  previewThumbnail?: string;
  /** [세부 기능 목록] 주요 지원 기능 요약 */
  detailFeatures?: string[];
}

/** [대시보드 모듈 별칭] 기존 화면 호환용 타입 별칭 */
export type ModuleConfig = DashboardModuleConfig;

/** [거래계좌 서비스 용도] 외부 거래계좌의 서비스별 적용 목적 */
export type AccountServiceType =
  | 'DEFAULT'
  | 'ALLOWANCE'
  | 'GOAL_CHEER'
  | 'LIVING'
  | 'MEETING';

/** [외부 거래계좌 트리 노드] 계층형 폴더 트리 구조 계약 */
export interface ExternalAccountTreeNode {
  /** [노드 식별자] 폴더 고유 ID (root 포함) */
  id: string;
  /** [노드 명칭] 폴더 표시명 */
  name: string;
  /** [아이콘] 이모지 또는 아이콘 문자열 */
  icon?: string;
  /** [상위 노드 식별자] 부모 폴더 ID (루트는 null) */
  parentId?: string | null;
  /** [하위 노드 목록] 재귀 자식 폴더 목록 */
  children?: ExternalAccountTreeNode[];
  /** [소속 계좌 수] 하위 포함 집계 건수 */
  count?: number;
}

/** [외부 거래계좌] 실생활 수취인/거래처 슬림 계좌 계약 */
export interface ExternalTransactionAccount {
  /** [거래계좌 식별자] 고유 ID */
  id: string;
  /** [폴더 식별자] 소속 트리 노드 ID */
  folderId: string;
  /** [예금주/상호] 표시용 수취인 또는 상호명 */
  accountHolder: string;
  /** [은행 명칭] 금융기관명 */
  bankName: string;
  /** [계좌번호] 송금 계좌번호 */
  accountNo: string;
  /** [실예금주명] 상호와 상이한 경우 실 예금주 */
  depositor?: string;
  /** [기본 계좌 여부] 기본 상속 계좌 여부 */
  isDefault: boolean;
  /** [적용 용도 목록] 지정된 서비스 용도 목록 */
  assignedPurposes: AccountServiceType[];
  /** [미사용 서비스 목록] Kill-Switch 차단 서비스 목록 */
  disabledServices: AccountServiceType[];
  /** [메모] 자동이체일 등 관리 메모 */
  memo?: string;
  /** [사용 빈도] 자동완성 우선순위 카운트 */
  usageCount: number;
  /** [최근 사용일시] 마지막 사용 일자 */
  lastUsedAt?: string;
  /** [생성일시] 등록 일자 */
  createdAt: string;
}
