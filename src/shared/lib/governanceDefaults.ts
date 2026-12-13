// ============================================================================
// src/shared/lib/governanceDefaults.ts
// 순수 시스템 기준 정책 기본값 및 마스터 코드 그룹 체계 (Mock/PII 비포함)
// - API_ONLY 또는 어댑터 미등록 시 안전 폴백 정책 및 기준코드 분류표 제공
// ============================================================================

import type {
  MasterGroupCode,
  SystemAuthSecurityConfig,
  SystemFinancialCompliance,
  SystemNotificationMatrix,
  SystemRetentionPolicy,
} from '../../contracts';

/** [인증·보안 기본 정책] 소셜 로그인·2FA·비밀번호 기본 기준선 */
export const DEFAULT_AUTH_SECURITY_CONFIG: SystemAuthSecurityConfig = {
  enableSocialLogin: true,
  providers: {
    kakao: true,
    naver: true,
    google: true,
  },
  enable2FA: false,
  requireEmailVerification: true,
  passwordPolicy: {
    minLength: 8,
    requireSpecialChar: false,
    requireUppercase: false,
    requireLowercase: false,
    allowedSpecialChars: '!@#$%^&*_-',
    expireDays: 90,
  },
};

/** [알림 매트릭스 기본 정책] 22종 서비스 알림 기본 활성화 상태 */
export const DEFAULT_NOTIFICATION_MATRIX: SystemNotificationMatrix = {
  requireVerifiedEmailOnly: true,
  ledgerMemberRegistered: true,
  ledgerRecurringExpense: true,
  dutyWatchEvent: true,
  dutyScheduleReminder: true,
  dutyActionRequest: true,
  dutyInviteAccepted: true,
  goalWatchEvent: true,
  goalScheduleReminder: true,
  goalCheerMessage: true,
  goalInviteAccepted: true,
  moneySettleProcessed: true,
  moneySupportProcessed: true,
  moneyRewardProcessed: true,
  carInsuranceExpiry: true,
  carLegalInspection: true,
  carConsumableDue: true,
  dayScheduleReminder: true,
  dayPastYearBriefing: true,
  routineMedicineReminder: true,
  routineMvnoDue: true,
  routineTaxDeadline: true,
  routineCardSettlement: true,
};

/** [수명주기 기본 정책] 미아 데이터 TTL · 2-Tier 압축 전환 · 스트림 캐시 기준선 */
export const DEFAULT_RETENTION_POLICY: SystemRetentionPolicy = {
  orphanTtlDays: 90,
  archiveTierDays: 30,
  autoPurgeOrphan: true,
  streamCachePolicy: 'INSTANT',
};

/** [금융 컴플라이언스 기본 정책] 송금 링크·한도·해외 IP 차단 기준선 */
export const DEFAULT_FINANCIAL_COMPLIANCE: SystemFinancialCompliance = {
  enableRemitUrlGeneration: true,
  allowGoalCheerRemit: true,
  allowMoaMoneyRemit: true,
  maxDailyRemitLimit: 2000000,
  blockForeignIpRemit: true,
  complianceNotice:
    '전자금융거래법 가이드라인에 따라 인증된 본인 명의 계좌 간 송금 링크만 생성됩니다.',
};

/** [플랫폼 28대 마스터 그룹코드 정의] 도메인 분류용 순수 기준표 */
export const MASTER_GROUP_CODES: MasterGroupCode[] = [
  { groupCode: 'LEDGER_TYPE', groupName: '장부.장부유형', category: '장부', description: '개인형, 그룹공유형, 인스턴스 단기형 장부 구분', isSystemReadOnly: true },
  { groupCode: 'FISCAL_PERIOD', groupName: '장부.회계기간유형', category: '장부', description: '월간, 주간, 연간, 프로젝트 회계 주기', isSystemReadOnly: true },
  { groupCode: 'LEDGER_CHARACTER', groupName: '장부.세부성격', category: '장부', description: '가족생활비, 동아리회비, 데이트통장, 회사부서, 스터디', isSystemReadOnly: false },
  { groupCode: 'SPINE_DESIGN', groupName: '장부.책등디자인', category: '장부', description: '가계부 서재 책꽂이 책등 컬러 및 텍스처 스타일', isSystemReadOnly: false },
  { groupCode: 'LEDGER_STATUS', groupName: '장부.상태', category: '장부', description: '정상활성, 임시동결, 만기종료, 아카이브', isSystemReadOnly: true },
  { groupCode: 'LEDGER_ROLE', groupName: '장부.권한', category: '장부', description: '소유자(OWNER), 운영관리자(MANAGER), 일반멤버(MEMBER), 뷰어(VIEWER)', isSystemReadOnly: true },

  { groupCode: 'BANK_CODE', groupName: '은행사', category: '금융', description: '국내 주요 시중/인터넷 은행 및 금융기관 코드', isSystemReadOnly: false },
  { groupCode: 'CARD_CODE', groupName: '카드사', category: '금융', description: '국내 주요 신용/체크카드 발급사 코드', isSystemReadOnly: false },
  { groupCode: 'INSTALLMENT_PERIOD', groupName: '할부기간', category: '금융', description: '일시불, 2개월~36개월 할부납부 기간 풀', isSystemReadOnly: true },
  { groupCode: 'PAY_METHOD', groupName: '결제수단', category: '금융', description: '현금, 체크카드, 신용카드, 계좌이체, 모바일페이, 지역화폐', isSystemReadOnly: false },
  { groupCode: 'INCOME_CHANNEL', groupName: '수입채널', category: '금융', description: '근로급여, 상여금, 금융수익, 당근마켓/부수입, 용돈/지원', isSystemReadOnly: false },

  { groupCode: 'BASE_EXP_CATEGORY', groupName: '기초지출카테고리', category: '지출이동', description: '사용자별 카테고리 구성 기본 마스터 (식비, 카페, 교통, 주거 등)', isSystemReadOnly: false },
  { groupCode: 'BASE_TRANSFER_REASON', groupName: '기초이동사유', category: '지출이동', description: '가계부/자산 간 TRANSFER 이동 사유 마스터', isSystemReadOnly: false },

  { groupCode: 'DUTY_BASE_CATEGORY', groupName: '모아당번.기초카테고리', category: '모아당번', description: '청소, 분리수거, 탕비실, 설거지, 회의준비 등 기초 당번 업무', isSystemReadOnly: false },
  { groupCode: 'DUTY_ROTATION_POLICY', groupName: '모아당번.순환정책', category: '모아당번', description: '순차순환(SEQUENTIAL), 무작위추첨(RANDOM), 자원선착순(VOLUNTEER)', isSystemReadOnly: true },
  { groupCode: 'DUTY_SETTLE_PERIOD', groupName: '모아당번.정산주기', category: '모아당번', description: '건별즉시, 주간합산, 월간정기, 분기정산', isSystemReadOnly: true },
  { groupCode: 'DUTY_COMPLETION_TYPE', groupName: '모아당번.완료방식', category: '모아당번', description: '사진인증, 체크확인, 상호상인, 자동승인', isSystemReadOnly: true },

  { groupCode: 'GOAL_INITIAL_TYPE', groupName: '모아목표.초기목표유형', category: '모아목표', description: '저축모으기, 소비줄이기, 운동습관, 독서스터디, 자격증도전', isSystemReadOnly: false },
  { groupCode: 'GOAL_DURATION', groupName: '모아목표.목표실천기간', category: '모아목표', description: '7일 단기, 14일 챌린지, 30일 습관, 66일 체질화, 100일 완주, 1년 장기', isSystemReadOnly: false },

  { groupCode: 'SETTLE_INITIAL_CATEGORY', groupName: '정산.초기카테고리', category: '정산', description: '식사/모임N빵, 펜션여행, 경조사비, 장보기, 공동구매정산', isSystemReadOnly: false },

  { groupCode: 'DAY_SOURCE_TYPE', groupName: '모아데이.출처서비스', category: '모아데이', description: '가계부, 당번, 목표, 루틴, 모아부릉, 개인일정, 스마트일기', isSystemReadOnly: true },

  { groupCode: 'ROUTINE_CATEGORY', groupName: '모아루틴.4대카테고리', category: '모아루틴', description: '약복용, 알뜰폰환승, 세금계산서, 급여·카드정산', isSystemReadOnly: true },
  { groupCode: 'MVNO_NETWORK', groupName: '모아루틴.알뜰폰통신망', category: '모아루틴', description: 'SKT망, KT망, LGU+망 통신망 구분', isSystemReadOnly: true },

  { groupCode: 'CAR_FUEL_TYPE', groupName: '모아부릉.유종구분', category: '모아부릉', description: '휘발유, 경유, 하이브리드, 전기, LPG', isSystemReadOnly: true },
  { groupCode: 'CAR_LOG_TYPE', groupName: '모아부릉.6대관리포인트', category: '모아부릉', description: '주유·충전, 점검, 수리, 세차, 보험, 주차', isSystemReadOnly: true },
  { groupCode: 'CAR_MAINTENANCE_TYPE', groupName: '모아부릉.소모품규칙', category: '모아부릉', description: '엔진오일, 에어컨필터, 타이어위치교환, 종합검사, 보험갱신, 정기주차권', isSystemReadOnly: false },
  { groupCode: 'CAR_INSURANCE_CO', groupName: '모아부릉.자동차보험사', category: '모아부릉', description: '삼성화재, DB손해보험, 현대해상, KB손해보험 등 주요 보험사', isSystemReadOnly: false },
  { groupCode: 'CAR_INSPECT_CAT', groupName: '모아부릉.점검항목분류', category: '모아부릉', description: '동력·오일, 제동·타이어, 배터리·등화, 외관·와이퍼', isSystemReadOnly: false },
];
