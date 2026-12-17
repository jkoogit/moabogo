/**
 * [알림 정책 판별 서비스]
 * - 관리자 전역 매트릭스(SystemNotificationMatrix)와 사용자 설정(CommonServicePreferences)을
 *   결합하여 서비스·컨텐츠별 알림 활성 여부를 판별합니다.
 * - 긴급/보안/운영 공지(isUrgentOrSecurity)는 사용자 및 전역 차단 예외로 처리합니다.
 */
import type {
  CommonServicePreferences,
  SystemNotificationMatrix,
} from '../contracts/preferences';

export type NotificationServiceKey =
  | 'ledger'
  | 'duty'
  | 'goal'
  | 'money'
  | 'car'
  | 'day'
  | 'routine';

export type ContentNotificationKey = Exclude<
  keyof SystemNotificationMatrix,
  'requireVerifiedEmailOnly'
>;

export interface ContentNotificationMeta {
  key: ContentNotificationKey;
  label: string;
}

/** 서비스별 컨텐츠 세부 알림 키 매핑 */
export const SERVICE_CONTENT_NOTIFICATION_KEYS: Record<
  NotificationServiceKey,
  ContentNotificationMeta[]
> = {
  ledger: [
    { key: 'ledgerMemberRegistered', label: '가계부 구성원 등록 알림' },
    { key: 'ledgerRecurringExpense', label: '가계부 정기지출 도래 알림' },
  ],
  duty: [
    { key: 'dutyWatchEvent', label: '관람당번 이벤트 알림' },
    { key: 'dutyScheduleReminder', label: '담당일정 알림' },
    { key: 'dutyActionRequest', label: '당번 수행요청 알림' },
    { key: 'dutyInviteAccepted', label: '당번 초대요청/수용 알림' },
  ],
  goal: [
    { key: 'goalWatchEvent', label: '관람목표 이벤트 알림' },
    { key: 'goalScheduleReminder', label: '목표 수행일정 알림' },
    { key: 'goalCheerMessage', label: '목표 수행응원 알림' },
    { key: 'goalInviteAccepted', label: '목표 초대요청/수용 알림' },
  ],
  money: [
    { key: 'moneySettleProcessed', label: '정산요청/승인 알림' },
    { key: 'moneySupportProcessed', label: '지원요청/승인 알림' },
    { key: 'moneyRewardProcessed', label: '보상요청/승인 알림' },
  ],
  car: [
    { key: 'carInsuranceExpiry', label: '자동차보험 만기 알림' },
    { key: 'carLegalInspection', label: '정기종합검사 알림' },
    { key: 'carConsumableDue', label: '소모품 교체 임박 알림' },
  ],
  day: [{ key: 'dayScheduleReminder', label: '모아데이 일정 리마인더' }],
  routine: [],
};

const SERVICE_PREF_KEY_MAP: Record<
  NotificationServiceKey,
  keyof Pick<
    CommonServicePreferences,
    | 'notifyLedger'
    | 'notifyDuty'
    | 'notifyGoal'
    | 'notifyMoney'
    | 'notifyCar'
    | 'notifyDay'
    | 'notifyRoutine'
  >
> = {
  ledger: 'notifyLedger',
  duty: 'notifyDuty',
  goal: 'notifyGoal',
  money: 'notifyMoney',
  car: 'notifyCar',
  day: 'notifyDay',
  routine: 'notifyRoutine',
};

export interface NotificationCheckOptions {
  /** 긴급/보안/운영 공지 여부 (true 시 전역·사용자 차단 예외로 항상 발송) */
  isUrgentOrSecurity?: boolean;
}

/**
 * 서비스 및 컨텐츠 세부 알림 활성 여부를 판별합니다.
 * 우선순위: 긴급/보안 예외 > 관리자 전역 매트릭스(Hard Gate) > 개인 세부 오버라이드 > 서비스 단위 토글
 */
export function isServiceNotificationEnabled(
  service: NotificationServiceKey,
  matrix: Partial<SystemNotificationMatrix> | null | undefined,
  userPrefs: Partial<CommonServicePreferences> | null | undefined,
  contentKey?: ContentNotificationKey,
  options?: NotificationCheckOptions,
): boolean {
  if (options?.isUrgentOrSecurity) {
    return true;
  }

  if (contentKey && matrix && matrix[contentKey] === false) {
    return false;
  }

  if (
    contentKey &&
    userPrefs?.contentNotificationOverrides &&
    typeof userPrefs.contentNotificationOverrides[contentKey] === 'boolean'
  ) {
    return userPrefs.contentNotificationOverrides[contentKey] as boolean;
  }

  const prefKey = SERVICE_PREF_KEY_MAP[service];
  const serviceEnabled = userPrefs?.[prefKey];
  return serviceEnabled !== false;
}

/**
 * 이메일 채널 발송 가능 여부를 판별합니다.
 * requireVerifiedEmailOnly가 true이면 인증 완료된 이메일에만 발송합니다. (긴급/보안 제외)
 */
export function canSendEmailNotification(
  matrix: Partial<SystemNotificationMatrix> | null | undefined,
  emailVerified: boolean,
  options?: NotificationCheckOptions,
): boolean {
  if (options?.isUrgentOrSecurity) {
    return true;
  }
  if (matrix?.requireVerifiedEmailOnly) {
    return emailVerified === true;
  }
  return true;
}
