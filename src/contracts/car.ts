// ============================================================================
// src/contracts/car.ts
// 모아부릉(MoaCar) 운행·정비·중복지출 대사·모아데이 투영 공유 계약 (SSOT)
// ============================================================================

/** [차량 이력 유형] 주유·점검·수리·세차·보험·주차 구분 */
export type VehicleLogType =
  | 'FUEL'
  | 'INSPECTION'
  | 'REPAIR'
  | 'WASH'
  | 'INSURANCE'
  | 'PARKING';

/** [차량 결제수단] 신용카드·체크카드·현금·계좌이체·지역화폐·기타 */
export type PaymentMethodType =
  | 'CREDIT_CARD'
  | 'CHECK_CARD'
  | 'CASH'
  | 'TRANSFER'
  | 'LOCAL_PAY'
  | 'OTHER';

/** [차량 이력 메타] 주유·정비·세차·보험·주차 상세 부가정보 */
export interface VehicleLogMeta {
  /** [결제수단 상세] 카드사/계좌명/지역화폐 상세 라벨 */
  payment_target_detail?: string;
  /** [단가] 리터/kWh당 단가 */
  unit_price?: number;
  /** [주유/충전량] 리터 또는 kWh */
  volume_liters?: number;
  /** [만땅 여부] 가득 주유 여부 */
  is_full_tank?: boolean;
  /** [계산 연비] km/L 또는 km/kWh */
  calc_efficiency_km_per_l?: number;
  /** [세차 병행 여부] 주유 시 세차 포함 여부 */
  add_wash_included?: boolean;
  /** [세차 금액] 추가 세차 금액 */
  add_wash_amount?: number;
  /** [연계 세차 이력 ID] 연동된 세차 로그 ID */
  linked_wash_log_id?: string;
  /** [교체 부품 목록] 정비/수리 시 교체 부품명 */
  parts_replaced?: string[];
  /** [보증 만료일] 부품 보증 기한 */
  warranty_until?: string;
  /** [경고등 목록] 점검 중 감지된 경고등 */
  warning_lights_detected?: string[];
  /** [점검 항목 목록] 카테고리별 점검 항목 */
  inspection_items?: string[];
  /** [연계 수리 일정명] 모아데이 등록 수리 계획명 */
  repair_plan_schedule_title?: string;
  /** [연계 수리 이력 ID] 점검->수리 후속 이력 ID */
  linked_repair_log_id?: string;
  /** [세차 유형] SELF | AUTOMATIC | HAND | DETAILING */
  wash_type?: 'SELF' | 'AUTOMATIC' | 'HAND' | 'DETAILING';
  /** [연계 주유 이력 ID] 세차와 연결된 주유 이력 ID */
  linked_fuel_log_id?: string;
  /** [보험사 명칭] 자동차보험 가입 회사 */
  insurance_company?: string;
  /** [증권 번호] 보험 증권 번호 */
  insurance_policy_no?: string;
  /** [피보험자] 보험 가입 피보험자 */
  insurance_insured_name?: string;
  /** [운전자 범위] 운전자 연령/범위 특약 */
  insurance_driver_limit?: string;
  /** [담당 부서] 보험사 담당 부서 */
  insurance_department?: string;
  /** [보험 개시일] 보장 시작일 */
  policy_start_date?: string;
  /** [보험 만기일] 보장 종료일 */
  policy_end_date?: string;
  /** [긴급출동 연락처] 보험사 SOS 번호 */
  emergency_tel?: string;
  /** [만기 1개월 전 알림] 모아데이 사전 알림 등록 여부 */
  sync_month_before_alarm?: boolean;
  /** [주차 위치] 주차 구역 메모 */
  parking_zone?: string;
  /** [정기권 여부] 월 정기주차 여부 */
  is_monthly_pass?: boolean;
  /** [입차 시각] HH:mm */
  entry_time?: string;
  /** [출차 시각] HH:mm */
  exit_time?: string;
  /** [첨부 사진 목록] 다중 증빙 이미지 URL */
  photo_urls?: string[];
  /** [대표 증빙 사진] 단일 증빙 이미지 URL */
  photo_proof_url?: string;
}

/** [차량 운행·지출 이력] 차량별 지출/정비 원장 이력 계약 */
export interface VehicleLog {
  /** [이력 식별자] 로그 고유 ID */
  log_id: string;
  /** [차량 식별자] 대상 차량 ID */
  vehicle_id: string;
  /** [사용자 식별자] 등록 사용자 ID */
  user_id: string;
  /** [이력 유형] FUEL | INSPECTION | REPAIR | WASH | INSURANCE | PARKING */
  log_type: VehicleLogType;
  /** [발생 일자] YYYY-MM-DD */
  occurred_at: string;
  /** [주행거리] 기록 당시 누적 km */
  odometer_km?: number;
  /** [지출 금액] 원화 금액 */
  amount: number;
  /** [결제수단] 결제 구분 */
  payment_method: PaymentMethodType;
  /** [가맹점 명칭] 주유소/정비소/보험사 등 */
  vendor_name: string;
  /** [요약 제목] 이력 한줄 요약 */
  summary: string;
  /** [상세 메모] 추가 메모 */
  detail_memo?: string;
  /** [부가 메타] 이력 유형별 상세 필드 */
  meta: VehicleLogMeta;
  /** [연동 가계부 지출 ID] SCR-LED-01 1:1 매핑 ID */
  linked_expense_id?: string;
  /** [모아데이 투영 여부] 캘린더 등록 여부 */
  sync_to_day?: boolean;
  /** [연결 모아데이 일정 ID] 상호 연결된 일정 ID */
  linked_day_schedule_id?: string;
  /** [연결 모아데이 일정명] 상호 연결된 일정 제목 */
  linked_day_schedule_title?: string;
  /** [중복지출 의심 여부] 동일 일자·수단·금액 중복 플래그 */
  is_duplicate_suspected?: boolean;
  /** [원본 지출 ID] 사본인 경우 원본 소스 ID */
  linked_primary_source_id?: string;
  /** [연결 사본 목록] 동일 건으로 묶인 타 출처 지출 목록 */
  linked_replica_entries?: {
    source_type: 'LEDGER_EXPENSE' | 'CARD_STATEMENT' | 'CAR_LOG';
    source_id: string;
    source_title: string;
    description: string;
  }[];
  /** [생성일시] ISO 8601 타임스탬프 */
  created_at: string;
}

/** [모아데이 연계 일정 후보] 차량 이력과 연결 가능한 캘린더 일정 후보 */
export interface MoaDayScheduleCandidate {
  /** [일정 식별자] 모아데이 일정 ID */
  schedule_id: string;
  /** [예정 일자] YYYY-MM-DD */
  date: string;
  /** [일정 제목] 일정 명칭 */
  title: string;
  /** [일정 분류] CAR | LIFESTYLE | FINANCE */
  category: 'CAR' | 'LIFESTYLE' | 'FINANCE';
  /** [완료 여부] 일정 완료 상태 */
  is_completed: boolean;
}

/** [소모품 긴급도 상태] 차량 정비 FSM 5단계 상태 */
export type MaintenanceFsmStatus = 'SAFE' | 'CHECK_SOON' | 'IMMINENT' | 'URGENT' | 'OVERDUE';

/** [차량 소모품 정비 규칙] 차량별 소모품/법정검사 주기 추적 규칙 */
export interface VehicleMaintenanceRule {
  /** [규칙 식별자] 정비 규칙 ID */
  rule_id: string;
  /** [차량 식별자] 대상 차량 ID */
  vehicle_id: string;
  /** [규칙 유형] ENGINE_OIL | AIR_FILTER | TIRE_ROTATION | LEGAL_INSPECTION | INSURANCE_RENEWAL | PARKING_PASS */
  rule_type:
    | 'ENGINE_OIL'
    | 'AIR_FILTER'
    | 'TIRE_ROTATION'
    | 'LEGAL_INSPECTION'
    | 'INSURANCE_RENEWAL'
    | 'PARKING_PASS';
  /** [규칙 제목] 정비 항목명 */
  title: string;
  /** [점검 주기 월수] 개월 단위 주기 */
  interval_months?: number;
  /** [점검 주기 거리] km 단위 주기 */
  interval_km?: number;
  /** [최근 완료일] YYYY-MM-DD */
  last_done_date?: string;
  /** [최근 완료 주행거리] km */
  last_done_odometer_km?: number;
  /** [차기 예정일] YYYY-MM-DD */
  next_due_date?: string;
  /** [차기 예정 주행거리] km */
  next_due_odometer_km?: number;
  /** [루틴 연동 여부] 모아루틴 동기화 여부 */
  sync_to_routine: boolean;
  /** [모아데이 투영 여부] 캘린더 투영 여부 */
  sync_to_day: boolean;
  /** [활성 여부] 규칙 활성화 상태 */
  is_active: boolean;
}

/** [차량 이력 필터 탭] SCR-CAR-01 필터 구분 */
export type CarFilterTab =
  | 'ALL'
  | 'FUEL'
  | 'INSPECTION'
  | 'REPAIR'
  | 'WASH'
  | 'INSURANCE'
  | 'PARKING';

/** [중복지출 정리 후보] 가계부·카드·차량 로그 간 중복 의심 대사 후보 */
export interface DuplicateExpenseCandidate {
  /** [후보 식별자] 중복 후보 ID */
  candidate_id: string;
  /** [발생 일자] YYYY-MM-DD */
  occurred_date: string;
  /** [결제수단] 결제 구분 */
  payment_method: PaymentMethodType;
  /** [금액] 원화 금액 */
  amount: number;
  /** [중복 의심 항목 목록] 출처별 지출 항목 */
  entries: {
    source_type: 'LEDGER_EXPENSE' | 'CARD_STATEMENT' | 'CAR_LOG';
    source_id: string;
    source_title: string;
    description: string;
    created_at: string;
    is_primary?: boolean;
    primary_source_id?: string;
  }[];
  /** [해결 여부] 정리 완료 상태 */
  is_resolved: boolean;
  /** [해결 방식] MERGE_TO_CAR | KEEP_SEPARATE | DISMISS */
  resolution_type?: 'MERGE_TO_CAR' | 'KEEP_SEPARATE' | 'DISMISS';
  /** [원본 항목 ID] 선택된 원본 source_id */
  primary_entry_id?: string;
}

/** [차량 보험 OCR 프리셋] 보험 증권 스캔 자동완성 프리셋 계약 */
export interface CarInsurancePreset {
  /** [보험사 명칭] */
  insurance_company: string;
  /** [증권 번호] */
  insurance_policy_no: string;
  /** [피보험자] */
  insurance_insured_name: string;
  /** [보험 개시일] */
  policy_start_date: string;
  /** [보험 만기일] */
  policy_end_date: string;
  /** [보험료] */
  amount: number;
  /** [긴급출동 번호] */
  emergency_tel: string;
  /** [운전자 범위] */
  insurance_driver_limit: string;
  /** [담당 부서] */
  insurance_department: string;
  /** [가맹점/기관명] */
  vendor_name: string;
  /** [요약 제목] */
  summary: string;
}
