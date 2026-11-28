// ============================================================================
// src/contracts/duty.ts
// 모아당번(MoaDuty)·직교 3상태머신·모아용돈(MoaAllowance)·모아대여(MoaLoan) 공유 계약 (SSOT)
// ============================================================================

/** [당번 순환 정책] 담당자 자동 배정 순환 규칙 */
export type DutyRotationPolicy = 'RANDOM' | 'NAME_ASC' | 'BIRTH_DATE' | 'AGE_WEIGHTED';

/** [당번 반복 주기 유형] 당번 실행 주기 단위 */
export type DutyCycleType = 'DAILY' | 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'BIMONTHLY';

/** [요일 코드] 주간 반복 요일 열거형 */
export type DayOfWeek = 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT' | 'SUN';

/** [월간 기준 옵션] 월간/격월 반복 기준일 유형 */
export type MonthlyOption = 'FIRST_DAY' | 'LAST_DAY' | 'SPECIFIC_DAY';

/** [당번 주기 설정] 모아당번/목표 반복 스케줄 상세 설정 */
export interface DutyCycleConfig {
  /** [반복 주기 유형] 일간/주간/격주/월간/격월 */
  cycle_type: DutyCycleType;
  /** [반복 요일 목록] 주간/격주 반복 시 실행 요일 목록 */
  days_of_week?: DayOfWeek[];
  /** [월간 기준 옵션] 초일/말일/특정일 구분 */
  monthly_option?: MonthlyOption;
  /** [지정 일자] SPECIFIC_DAY 선택 시 일자(1~31) */
  specific_day?: number;
  /** [주기별 목표 횟수] 해당 주기 내 완수해야 할 목표 횟수 */
  target_count_per_cycle: number;
}

/** [당번 승인 정책] 수행 인증 완료 검증 방식 */
export type DutyApprovalPolicy =
  | 'ADMIN_APPROVAL'
  | 'PEER_3_APPROVAL'
  | 'SELF_CONFIRM'
  | 'NO_APPROVAL';

/** [당번 기한 유형] 미션 종료 조건 유형 */
export type DutyDurationType = 'INDEFINITE' | 'UNTIL_DATE' | 'TARGET_COUNT';

/** [당번 참여자 역할] 수행 담당자(ASSIGNEE) 또는 관람자(VIEWER) */
export type DutyParticipantRole = 'ASSIGNEE' | 'VIEWER';

/** [당번 진행 상태] 직교 3상태머신 축 1: 수행 진행 상태 */
export type DutyProgressStatus =
  | 'PENDING'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'SUBMITTED'
  | 'COMPLETED';

/** [당번 정산 상태] 직교 3상태머신 축 2: 대납/보상 정산 상태 */
export type DutySettlementStatus = 'UNSETTLED' | 'SETTLED';

/** [당번 검증 상태] 직교 3상태머신 축 3: 인증 평가 상태 */
export type DutyEvaluationStatus = 'UNVERIFIED' | 'AUTO_APPROVED' | 'MANUAL_CONFIRMED';

/** [당번 레거시 상태] 구형 API 하위 호환용 단순 상태 */
export type DutyLegacyStatus = 'ASSIGNED' | 'ENDED' | 'COMPLETED';

/** [당번 참여자] 당번 또는 목표에 참여하는 구성원·게스트 정보 */
export interface DutyParticipant {
  /** [참여자 식별자] 당번 내 참여자 고유 ID */
  participant_id: string;
  /** [사용자 식별자] 정식 회원인 경우 사용자 ID */
  user_id?: string;
  /** [참여자 명칭] 표시 이름 */
  name: string;
  /** [참여자 역할] 담당자 또는 관람자 */
  role: DutyParticipantRole;
  /** [게스트 여부] 비가입 임시 참여자 여부 */
  is_guest: boolean;
  /** [순번 인덱스] 순환 배정 순서 */
  order_index: number;
  /** [초대 수락 상태] ACCEPTED | PENDING | REJECTED */
  invitation_status: 'ACCEPTED' | 'PENDING' | 'REJECTED';
  /** [생년월일] 연령 가중치/생일순 배정 기준일 (YYYY-MM-DD) */
  birth_date?: string;
  /** [가중치] 나이/기여도 가중치 값 */
  weight?: number;
}

/** [대신수행 요청] 당번 대타 수행 및 보상 연계 요청 정보 */
export interface DutySubstituteRequest {
  /** [요청 식별자] 대신수행 요청 고유 ID */
  request_id: string;
  /** [당번 식별자] 대상 당번 ID */
  duty_id: string;
  /** [요청자 식별자] 대타 요청자 ID */
  requester_id: string;
  /** [요청자 명칭] 대타 요청자 이름 */
  requester_name: string;
  /** [대상 지정 유형] 특정인(SPECIFIC) 또는 공개모집(OPEN) */
  target_type: 'SPECIFIC' | 'OPEN';
  /** [대상 사용자 식별자] 특정인 지정 시 수락 대상 ID */
  target_user_id?: string;
  /** [대상 사용자 명칭] 특정인 지정 시 수락 대상 이름 */
  target_user_name?: string;
  /** [요청 상태] PENDING | ACCEPTED | REJECTED | CANCELLED */
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED';
  /** [보상 유형] 용돈 이체 / 대타 쿠폰 / 무보상 */
  benefit_type: 'ALLOWANCE_MONEY' | 'SUBSTITUTE_COUPON' | 'NONE';
  /** [보상 금액] ALLOWANCE_MONEY 선택 시 지급 금액 */
  allowance_amount?: number;
  /** [지출 자동 생성 여부] 정산 시 가계부 지출/이체 자동 기장 여부 */
  auto_create_expense?: boolean;
  /** [송금 딥링크 URL] 토스/카카오 1초 송금 연계 URL */
  payment_link_url?: string;
  /** [요청 메모] 요청 사유 및 전달 사항 */
  memo?: string;
  /** [생성일시] ISO 8601 타임스탬프 */
  created_at: string;
  /** [수락자 명칭] 요청 수락자 이름 */
  accepted_by?: string;
  /** [수락일시] ISO 8601 타임스탬프 */
  accepted_at?: string;
}

/** [당번 카테고리] 당번·목표 공용 분류 마스터 */
export interface DutyCategory {
  /** [카테고리 식별자] 분류 고유 ID */
  category_id: string;
  /** [카테고리 명칭] 분류 이름 */
  name: string;
  /** [아이콘] 이모지 또는 아이콘 키 */
  icon?: string;
  /** [시스템 기본 여부] 기본 제공 카테고리 여부 */
  is_system: boolean;
  /** [미션 유형] DUTY | GOAL | ALL */
  mission_type: 'DUTY' | 'GOAL' | 'ALL';
}

/** [당번 수행 이력] 1회 수행 인증·승인 기록 로그 */
export interface DutyExecutionLog {
  /** [로그 식별자] 수행 기록 고유 ID */
  log_id: string;
  /** [당번 식별자] 대상 당번 ID */
  duty_id: string;
  /** [당번 제목] 수행 당시 당번 명칭 스냅샷 */
  duty_title: string;
  /** [수행자 명칭] 실제 수행한 사용자 이름 */
  executed_by_name: string;
  /** [수행자 식별자] 실제 수행자 사용자 ID */
  executed_by_id?: string;
  /** [대신수행 여부] 대타 수행 건 여부 */
  is_substitute: boolean;
  /** [원래 담당자 명칭] 대신수행 시 원 담당자 이름 */
  substitute_for_name?: string;
  /** [증빙 이미지 URL] 수행 인증 사진 URL */
  proof_image_url?: string;
  /** [수행 메모] 완료 소감 및 특이사항 */
  memo?: string;
  /** [제출일시] 인증 제출 시각 (ISO 8601) */
  submitted_at: string;
  /** [검증 상태] UNVERIFIED | AUTO_APPROVED | MANUAL_CONFIRMED */
  evaluation_status: DutyEvaluationStatus;
  /** [승인자 명칭] 수동 승인 처리자 이름 */
  approved_by_name?: string;
  /** [승인일시] 승인 완료 시각 (ISO 8601) */
  approved_at?: string;
  /** [승인 득표수] 동료 승인 정책 시 현재 승인 수 */
  approvals_count: number;
  /** [필요 승인수] 완료 인정에 필요한 최소 승인 수 */
  approvals_required: number;
  /** [승인자 목록] 승인 완료한 참여자 이름 목록 */
  approved_by_list?: string[];
}

/** [모아당번] 순환 과업·목표 통합 및 직교 3상태머신 계약 (duties 테이블 대응) */
export interface MoaDuty {
  /** [당번 식별자] 과업 고유 ID */
  duty_id: string;
  /** [가계부 식별자] 소속 가계부 ID */
  ledger_id: string;
  /** [카테고리 식별자] 당번 카테고리 ID */
  category_id: string;
  /** [카테고리 명칭] 당번 카테고리 이름 */
  category_name: string;
  /** [미션 유형] 당번(DUTY) 또는 목표(GOAL) */
  mission_type: 'DUTY' | 'GOAL';
  /** [당번 제목] 과업 명칭 */
  duty_title: string;
  /** [당번 설명] 상세 수행 가이드 */
  duty_description?: string;
  /** [세부 분류] 하위 카테고리 명칭 */
  sub_category: string;
  /** [순환 정책] 담당자 배정 방식 */
  rotation_policy: DutyRotationPolicy;
  /** [반복 주기 설정] 반복 스케줄 상세 */
  cycle_config: DutyCycleConfig;
  /** [승인 정책] 수행 완료 검증 방식 */
  approval_policy: DutyApprovalPolicy;
  /** [기한 유형] 종료 조건 구분 */
  duration_type: DutyDurationType;
  /** [종료 예정일] UNTIL_DATE 선택 시 마감일 (YYYY-MM-DD) */
  duration_end_date?: string;
  /** [목표 횟수] TARGET_COUNT 선택 시 총 목표 횟수 */
  duration_target_count?: number;
  /** [누적 완료 횟수] 현재까지 완수한 횟수 */
  completed_count: number;
  /** [대신수행 허용 여부] 대타 요청 가능 여부 */
  can_substitute: boolean;
  /** [참여자 목록] 당번 구성원 목록 */
  participants: DutyParticipant[];

  /** [현재 담당 참여자 ID] 금회 배정된 참여자 식별자 */
  current_assigned_participant_id?: string;
  /** [현재 담당자 명칭] 금회 배정된 담당자 이름 */
  current_assigned_name: string;
  /** [다음 마감일] 차기 수행 기한 (YYYY-MM-DD) */
  next_due_date?: string;
  /** [진행 상태] 직교 3상태머신 축 1: PENDING | ASSIGNED | IN_PROGRESS | SUBMITTED | COMPLETED */
  progress_status: DutyProgressStatus;
  /** [정산 상태] 직교 3상태머신 축 2: UNSETTLED | SETTLED */
  settlement_status: DutySettlementStatus;
  /** [검증 상태] 직교 3상태머신 축 3: UNVERIFIED | AUTO_APPROVED | MANUAL_CONFIRMED */
  evaluation_status: DutyEvaluationStatus;
  /** [활성 대신수행 요청] 진행 중인 대타 요청 객체 */
  active_substitute_request?: DutySubstituteRequest;

  /** [하위 호환 담당 사용자 ID] 구형 API 호환용 담당자 ID */
  assigned_user_id?: string;
  /** [하위 호환 담당자 명칭] 구형 API 호환용 담당자 이름 */
  assigned_name: string;
  /** [게스트 여부] 현재 담당자의 게스트 여부 */
  is_guest: boolean;
  /** [승인 필요 여부] 관리자/동료 승인 필요 여부 */
  approval_required: boolean;
  /** [하위 호환 상태] 구형 API 호환용 단일 상태 */
  status: DutyLegacyStatus;
  /** [증빙 이미지 URL] 최근 제출된 인증 사진 URL */
  proof_image_url?: string;
  /** [제출일시] 인증 사진 제출 시각 */
  submitted_at?: string;
  /** [승인자 ID] 승인 처리자 ID */
  approved_by?: string;
  /** [승인일시] 승인 완료 시각 */
  approved_at?: string;
  /** [생성일시] ISO 8601 UTC 타임스탬프 */
  created_at: string;
}

/** [당번 생성 입력] 신규 당번 생성 시 최소 필수 정보 + 선택 확장 속성 */
export interface CreateCompatibleMoaDutyInput {
  /** [당번 식별자] */
  duty_id: string;
  /** [가계부 식별자] */
  ledger_id: string;
  /** [당번 제목] */
  duty_title: string;
  /** [담당자 명칭] */
  assigned_name: string;
  /** [담당 사용자 ID] */
  assigned_user_id?: string;
  /** [게스트 여부] */
  is_guest: boolean;
  /** [승인 필요 여부] */
  approval_required: boolean;
  /** [하위 호환 상태] */
  status?: DutyLegacyStatus;
  /** [진행 상태] */
  progress_status?: DutyProgressStatus;
  /** [정산 상태] */
  settlement_status?: DutySettlementStatus;
  /** [검증 상태] */
  evaluation_status?: DutyEvaluationStatus;
  /** [카테고리 ID] */
  category_id?: string;
  /** [카테고리 명칭] */
  category_name?: string;
  /** [증빙 이미지 URL] */
  proof_image_url?: string;
  /** [제출일시] */
  submitted_at?: string;
  /** [승인자 ID] */
  approved_by?: string;
  /** [승인일시] */
  approved_at?: string;
  /** [생성일시] */
  created_at?: string;
}

/**
 * [MoaDuty 계약 정규화 헬퍼] 구형 단일 status와 직교 3상태머신 필드를 상호 동기화하여 드리프트를 차단
 */
export function createCompatibleMoaDuty(input: CreateCompatibleMoaDutyInput): MoaDuty {
  const legacyStatus: DutyLegacyStatus = input.status ?? 'ASSIGNED';
  const progressStatus: DutyProgressStatus =
    input.progress_status ??
    (legacyStatus === 'COMPLETED'
      ? 'COMPLETED'
      : legacyStatus === 'ENDED'
      ? 'SUBMITTED'
      : 'ASSIGNED');
  const evaluationStatus: DutyEvaluationStatus =
    input.evaluation_status ??
    (legacyStatus === 'COMPLETED'
      ? input.approval_required
        ? 'MANUAL_CONFIRMED'
        : 'AUTO_APPROVED'
      : 'UNVERIFIED');
  const settlementStatus: DutySettlementStatus = input.settlement_status ?? 'UNSETTLED';

  return {
    duty_id: input.duty_id,
    ledger_id: input.ledger_id,
    category_id: input.category_id ?? 'cat-general',
    category_name: input.category_name ?? '생활/가사',
    mission_type: 'DUTY',
    duty_title: input.duty_title,
    sub_category: '일반 당번',
    rotation_policy: 'NAME_ASC',
    cycle_config: {
      cycle_type: 'WEEKLY',
      target_count_per_cycle: 1,
    },
    approval_policy: input.approval_required ? 'ADMIN_APPROVAL' : 'NO_APPROVAL',
    duration_type: 'INDEFINITE',
    completed_count: legacyStatus === 'COMPLETED' ? 1 : 0,
    can_substitute: true,
    participants: [
      {
        participant_id: `dp-${input.duty_id}-1`,
        user_id: input.assigned_user_id,
        name: input.assigned_name,
        role: 'ASSIGNEE',
        is_guest: input.is_guest,
        order_index: 0,
        invitation_status: 'ACCEPTED',
      },
    ],
    current_assigned_participant_id: `dp-${input.duty_id}-1`,
    current_assigned_name: input.assigned_name,
    progress_status: progressStatus,
    settlement_status: settlementStatus,
    evaluation_status: evaluationStatus,
    assigned_user_id: input.assigned_user_id,
    assigned_name: input.assigned_name,
    is_guest: input.is_guest,
    approval_required: input.approval_required,
    status: legacyStatus,
    proof_image_url: input.proof_image_url,
    submitted_at: input.submitted_at,
    approved_by: input.approved_by,
    approved_at: input.approved_at,
    created_at: input.created_at ?? new Date().toISOString(),
  };
}

/** [모아용돈] 가족/자녀 간 용돈 요청·승인·지급 계약 (allowances 테이블 대응) */
export interface MoaAllowance {
  /** [용돈 식별자] 용돈 요청 고유 ID */
  allowance_id: string;
  /** [요청자 식별자] 용돈 요청자 ID */
  requester_id: string;
  /** [요청자 명칭] 요청자 표시 이름 */
  requester_name: string;
  /** [승인자 식별자] 지급/승인자 ID */
  approver_id?: string;
  /** [승인자 명칭] 지급/승인자 이름 */
  approver_name?: string;
  /** [요청 금액] 원화 금액 */
  amount: number;
  /** [요청 사유] 사용 목적 설명 */
  reason: string;
  /** [진행 상태] REQUESTED | APPROVED | PAID | REJECTED */
  status: 'REQUESTED' | 'APPROVED' | 'PAID' | 'REJECTED';
  /** [생성일시] ISO 8601 UTC 타임스탬프 */
  created_at: string;
  /** [지급일시] 송금/지급 완료 시각 */
  paid_at?: string;
  /** [결제 수단] KAKAO_PAY | TOSS | NAVER_PAY */
  payment_method?: 'KAKAO_PAY' | 'TOSS' | 'NAVER_PAY';
}

/** [대여 상환 내역] 개별 분할 상환 이력 항목 */
export interface LoanRepaymentItem {
  /** [상환 일자] YYYY-MM-DD */
  date: string;
  /** [상환 금액] 금회 상환액 */
  amount: number;
  /** [상환 메모] 이체 메모 */
  note: string;
}

/** [모아대여] 개인·가족 간 사적 대여 및 분할 상환 채권 계약 (loans 테이블 대응) */
export interface MoaLoan {
  /** [대여 식별자] 채권 고유 ID */
  loan_id: string;
  /** [채권자 식별자] 빌려준 사람 사용자 ID */
  lender_id: string;
  /** [채권자 명칭] 빌려준 사람 이름 */
  lender_name: string;
  /** [채무자 식별자] 빌린 사람 사용자 ID */
  borrower_id: string;
  /** [채무자 명칭] 빌린 사람 이름 */
  borrower_name: string;
  /** [원금] 최초 대여 원금 */
  amount: number;
  /** [잔여 금액] 미상환 잔액 */
  remaining_amount: number;
  /** [만기일] 약정 상환 기한 (YYYY-MM-DD) */
  due_date: string;
  /** [채권 상태] ACTIVE | PARTIAL_PAID | FULLY_PAID | OVERDUE */
  status: 'ACTIVE' | 'PARTIAL_PAID' | 'FULLY_PAID' | 'OVERDUE';
  /** [생성일시] ISO 8601 UTC 타임스탬프 */
  created_at: string;
  /** [상환 내역 목록] 누적 상환 이력 */
  repayments: LoanRepaymentItem[];
}

/** [당번 통계 기간] 집계 단위 기간 */
export type DutyStatsPeriod = 'DAILY' | 'WEEKLY' | 'MONTHLY';

/** [당번 통계 데이터 포인트] 기간별 수행/대타/미완료 집계 포인트 */
export interface DutyStatsDataPoint {
  /** [구간 라벨] 차트 X축 표시 명칭 */
  label: string;
  /** [시작 일자] 구간 시작일 (YYYY-MM-DD) */
  date_start?: string;
  /** [예정 총건수] 해당 기간 예정 당번 수 */
  total_scheduled: number;
  /** [완료 건수] 기간 내 완료 건수 */
  completed_count: number;
  /** [대신수행 건수] 대타 수행 건수 */
  substitute_count: number;
  /** [미완료 건수] 미수행 건수 */
  uncompleted_count: number;
  /** [달성률] 완료율 (%) */
  completion_rate: number;
}

/** [구성원 기여도 순위] 당번 참여자별 달성률·연속일·배지 집계 */
export interface MemberContributionRank {
  /** [참여자 식별자] 참여자 고유 ID */
  participant_id: string;
  /** [참여자 명칭] 이름 */
  name: string;
  /** [참여자 역할] ASSIGNEE | VIEWER */
  role: DutyParticipantRole;
  /** [게스트 여부] 비가입 참여자 여부 */
  is_guest: boolean;
  /** [완료 건수] 누적 완료 횟수 */
  completed_count: number;
  /** [달성률] 개인 수행률 (%) */
  completion_rate: number;
  /** [도움 제공 횟수] 타인 당번 대신수행 횟수 */
  help_given_count: number;
  /** [도움 요청 횟수] 타인에게 대타 요청해 완료된 횟수 */
  help_received_count: number;
  /** [연속 수행 일수] 현재 스트릭 일수 */
  streak_days: number;
  /** [기여 점수] 종합 랭킹 점수 */
  score: number;
  /** [순위] 1부터 시작하는 기여 순위 */
  rank: number;
  /** [등급 배지] GOLD | SILVER | BRONZE | MEMBER */
  badge: 'GOLD' | 'SILVER' | 'BRONZE' | 'MEMBER';
}

/** [대신수행 정산 항목] 대타 수행 보상 정산 원장 항목 */
export interface SubstituteSettlementItem {
  /** [정산 식별자] 정산 항목 ID */
  settlement_id: string;
  /** [당번 식별자] 대상 당번 ID */
  duty_id: string;
  /** [당번 제목] 과업 명칭 */
  duty_title: string;
  /** [요청자 명칭] 정산 지급자 이름 */
  requester_name: string;
  /** [대신수행자 명칭] 정산 수취자 이름 */
  substitute_name: string;
  /** [보상 유형] ALLOWANCE_MONEY | SUBSTITUTE_COUPON | NONE */
  benefit_type: 'ALLOWANCE_MONEY' | 'SUBSTITUTE_COUPON' | 'NONE';
  /** [정산 금액] 원화 금액 */
  amount: number;
  /** [정산 상태] UNSETTLED | SETTLED */
  settlement_status: DutySettlementStatus;
  /** [정산 완료일시] 정산 처리 시각 */
  settled_at?: string;
  /** [송금 딥링크 URL] 1초 송금 링크 */
  payment_link_url?: string;
  /** [가계부 자동 기장 여부] 가계부 지출/이체 자동 반영 여부 */
  auto_created_expense?: boolean;
  /** [발생 일자] YYYY-MM-DD */
  date: string;
  /** [정산 메모] 상세 비고 */
  memo?: string;
}

/** [대신수행 상계 쌍] 양방향 대타 채권/채무 상계 결과 요약 */
export interface SubstituteNettingPair {
  /** [지급자 명칭] 상계 후 순지급 주체 */
  from_name: string;
  /** [수취자 명칭] 상계 후 순수취 주체 */
  to_name: string;
  /** [총 발생 금액] 상계 전 총액 */
  gross_amount: number;
  /** [순 상계 금액] 상계 후 실 송금 필요액 */
  netted_amount: number;
  /** [상호 도움 횟수] 포함된 대타 건수 */
  help_count: number;
  /** [상계 완료 여부] 잔액 0원 청산 여부 */
  is_cleared: boolean;
  /** [송금 딥링크 URL] 순액 송금 링크 */
  payment_link_url?: string;
}

/** [당번 종합 리포트] 기간별 당번·대신수행·상계 정산 통합 보고서 */
export interface DutyComprehensiveReport {
  /** [리포트 식별자] 보고서 ID */
  report_id: string;
  /** [생성일시] 보고서 생성 시각 */
  generated_at: string;
  /** [대상 기간 라벨] 예: 2026년 10월 */
  period_label: string;
  /** [전체 당번 수] 활성 당번 총건수 */
  total_duties_count: number;
  /** [전체 완료율] 평균 수행률 (%) */
  overall_completion_rate: number;
  /** [누적 완료 로그 수] 총 인증 기록 수 */
  total_completed_logs: number;
  /** [동료 승인 비율] 동료 확인 통과율 (%) */
  peer_approval_rate: number;
  /** [총 대신수행 건수] 대타 수행 합계 */
  total_substitute_count: number;
  /** [기정산 총액] 정산 완료 금액 합계 */
  total_settled_amount: number;
  /** [미정산 총액] 잔여 미정산 금액 합계 */
  unsettled_amount: number;
  /** [최고 기여자 명칭] 기간 1위 참여자 이름 */
  top_contributor_name: string;
  /** [최장 연속 일수] 최고 스트릭 일수 */
  longest_streak_days: number;
  /** [요약 메모] 자동 생성된 리포트 코멘트 */
  summary_memo: string;
  /** [상계 쌍 목록] 1:1 상계 정산 결과 목록 */
  netting_pairs: SubstituteNettingPair[];
}

/** [당번 초대 항목] 다른 사용자가 보낸 당번·목표 참여 초대 계약 */
export interface DutyInvitation {
  /** [초대 식별자] 초대 고유 ID */
  invitation_id: string;
  /** [당번 제목] 초대 대상 과업/목표 명칭 */
  duty_title: string;
  /** [카테고리 명칭] 분류 이름 */
  category_name: string;
  /** [초대자 명칭] 초대한 사용자 이름 */
  inviter_name: string;
  /** [초대 역할] ASSIGNEE | VIEWER */
  role: DutyParticipantRole;
  /** [미션 유형] DUTY | GOAL */
  mission_type: 'DUTY' | 'GOAL';
  /** [주기 라벨] 반복 주기 요약 설명 */
  cycle_label: string;
  /** [초대 일시] 초대 생성 시각 */
  invited_at: string;
  /** [초대 링크] 안전 도메인 검증 대상 초대 URL */
  invite_link: string;
  /** [초대 상태] PENDING | ACCEPTED | REJECTED */
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED';
}
