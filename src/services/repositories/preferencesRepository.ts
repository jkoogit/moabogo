// ============================================================================
// src/services/repositories/preferencesRepository.ts
// 사용자 설정·계좌·시스템 거버넌스 통합 Repository 추상화 (DI 포트 경유)
// - WP-02: src/sample/data/* 및 src/sample/screen/* 직접 import 0건 달성
// ============================================================================

import type {
  CarPreferencesState,
  CommonServicePreferences,
  DisplaySettings,
  OfflineSyncPreferences,
  RoutineExtendedPreferences,
  SystemAuthSecurityConfig,
  SystemNotificationMatrix,
  SystemRetentionPolicy,
  UserBankAccount,
} from '../../contracts';
import type { IPreferencesPort } from '../ports';

const DEFAULT_PREFERENCES_FALLBACK: IPreferencesPort = {
  getCarPreferences: () => ({
    vehicles: [],
    settings: {
      sync_to_day_targets: ['INSURANCE', 'LEGAL_INSPECTION'],
      auto_reconcile_duplicates: true,
      privacy_mask_plate_number: true,
    },
    maintenancePresets: [],
  }),
  saveCarPreferences: () => {},
  getDayDisplaySettings: () => ({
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
  }),
  saveDayDisplaySettings: () => {},
  getRoutineExtendedPreferences: () => ({
    defaultBriefingTime: '08:30',
    streakGraceDays: 0,
    mvnoDefaultMaxLines: 5,
    taxReminderDaysBefore: 3,
  }),
  saveRoutineExtendedPreferences: () => {},
  getOfflineSyncPreferences: () => ({
    autoSyncIntervalSec: 30,
    defaultConflictPolicy: 'MANUAL_CONFIRM',
  }),
  saveOfflineSyncPreferences: () => {},
  getCommonServicePreferences: () => ({
    defaultLedgerId: 'led-1',
    expenseCategoryOrder: [],
    mypageQuickAccountCopy: true,
    mypageProfileVisibility: 'PUBLIC_GROUP',
    notifyCar: true,
    notifyDay: true,
    notifyRoutine: true,
  }),
  saveCommonServicePreferences: () => {},
  getUserBankAccounts: () => [],
  saveUserBankAccounts: () => {},
  getAuthSecurityConfig: () => ({
    enableSocialLogin: true,
    providers: { kakao: true, naver: true, google: true },
    enable2FA: false,
    requireEmailVerification: true,
    passwordPolicy: { minLength: 8, requireSpecialChar: true, expireDays: 90 },
  }),
  getNotificationMatrix: () => ({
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
  }),
  getRetentionPolicy: () => ({
    orphanTtlDays: 90,
    archiveTierDays: 30,
    autoPurgeOrphan: true,
    streamCachePolicy: 'INSTANT',
  }),
};

let activePreferencesPort: IPreferencesPort = DEFAULT_PREFERENCES_FALLBACK;

/** [DI 포트 등록] 설정·계좌·거버넌스 저장소 어댑터 주입 */
export function configurePreferencesPort(port: IPreferencesPort): void {
  activePreferencesPort = port;
}

export const preferencesRepository = {
  getCarPreferences: (): CarPreferencesState => activePreferencesPort.getCarPreferences(),
  saveCarPreferences: (next: CarPreferencesState): void =>
    activePreferencesPort.saveCarPreferences(next),

  getDayDisplaySettings: (): DisplaySettings => activePreferencesPort.getDayDisplaySettings(),
  saveDayDisplaySettings: (next: DisplaySettings): void =>
    activePreferencesPort.saveDayDisplaySettings(next),

  getRoutineExtendedPreferences: (): RoutineExtendedPreferences =>
    activePreferencesPort.getRoutineExtendedPreferences(),
  saveRoutineExtendedPreferences: (next: RoutineExtendedPreferences): void =>
    activePreferencesPort.saveRoutineExtendedPreferences(next),

  getOfflineSyncPreferences: (): OfflineSyncPreferences =>
    activePreferencesPort.getOfflineSyncPreferences(),
  saveOfflineSyncPreferences: (next: OfflineSyncPreferences): void =>
    activePreferencesPort.saveOfflineSyncPreferences(next),

  getCommonServicePreferences: (): CommonServicePreferences =>
    activePreferencesPort.getCommonServicePreferences(),
  saveCommonServicePreferences: (next: CommonServicePreferences): void =>
    activePreferencesPort.saveCommonServicePreferences(next),

  getUserBankAccounts: (userId?: string): UserBankAccount[] =>
    activePreferencesPort.getUserBankAccounts(userId),
  saveUserBankAccounts: (accounts: UserBankAccount[], userId?: string): void =>
    activePreferencesPort.saveUserBankAccounts(accounts, userId),

  getAuthSecurityConfig: (): SystemAuthSecurityConfig =>
    activePreferencesPort.getAuthSecurityConfig(),
  getNotificationMatrix: (): SystemNotificationMatrix =>
    activePreferencesPort.getNotificationMatrix(),
  getRetentionPolicy: (): SystemRetentionPolicy => activePreferencesPort.getRetentionPolicy(),
};
