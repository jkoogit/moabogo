// ============================================================================
// src/services/repositories/preferencesRepository.ts
// 사용자 설정·계좌·대시보드·외부거래계좌·시스템 거버넌스 통합 Repository 추상화 (DI 포트 경유)
// - WP-02: src/sample/data/* 및 src/sample/screen/* 직접 import 0건 달성
// ============================================================================

import type {
  CarPreferencesState,
  CommonServicePreferences,
  DashboardModuleConfig,
  DashboardPreset,
  DisplaySettings,
  ExternalAccountTreeNode,
  ExternalTransactionAccount,
  LedgerAllowanceMember,
  OfflineSyncPreferences,
  RepresentativeAccountInfo,
  RoutineExtendedPreferences,
  SystemAuthSecurityConfig,
  SystemNotificationMatrix,
  SystemRetentionPolicy,
  UserBankAccount,
} from '../../contracts';
import {
  CAR_PREFS_UPDATED_EVENT,
  COMMON_PREFS_UPDATED_EVENT,
  DASHBOARD_DEFAULT_MODULES,
  DASHBOARD_UPDATED_EVENT,
  DAY_SETTINGS_UPDATED_EVENT,
  DEFAULT_CAR_MAINTENANCE_PRESETS,
  DEFAULT_EXPENSE_CATEGORY_ORDER,
  OFFLINE_PREFS_UPDATED_EVENT,
  ROUTINE_EXTENDED_UPDATED_EVENT,
} from '../../shared/lib/preferencesDefaults';
import type { IPreferencesPort, IPreferencesRepository, PreferenceUpdateChannel } from '../ports';
import { apiClient } from '../apiClient';
import { RepositoryContext, shouldUseOfflineFallback } from './repositoryContract';

export interface UserSettingsDto {
  settingId: string;
  themeModeCode: string;
  quickPriorityCode: string;
  dashboardPresetCode: string;
  dashboardLayoutJson: DashboardModuleConfig[];
  notifyPreferencesJson: Record<string, unknown>;
  favoriteStoresJson: unknown[];
  version: number;
}

export interface ServicePreferenceDto {
  preferenceId: string;
  serviceCode: string;
  preferenceJson: Record<string, unknown>;
  version: number;
}

export interface PersistedUserAccountDto {
  accountId: string;
  bankCode: string;
  bankName: string;
  accountNoMasked: string;
  accountHolderName: string;
  aliasName?: string;
  isDefault: boolean;
  assignedPurposes: string[];
  version: number;
}

const CHANNEL_EVENT_MAP: Record<PreferenceUpdateChannel, string> = {
  CAR: CAR_PREFS_UPDATED_EVENT,
  DAY: DAY_SETTINGS_UPDATED_EVENT,
  ROUTINE: ROUTINE_EXTENDED_UPDATED_EVENT,
  OFFLINE: OFFLINE_PREFS_UPDATED_EVENT,
  COMMON: COMMON_PREFS_UPDATED_EVENT,
  DASHBOARD: DASHBOARD_UPDATED_EVENT,
};

const DEFAULT_PREFERENCES_FALLBACK: IPreferencesPort = {
  getCarPreferences: () => ({
    vehicles: [],
    settings: {
      sync_to_day_targets: ['INSURANCE', 'LEGAL_INSPECTION'],
      auto_reconcile_duplicates: true,
      privacy_mask_plate_number: true,
    },
    maintenancePresets: [...DEFAULT_CAR_MAINTENANCE_PRESETS],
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
    expenseCategoryOrder: [...DEFAULT_EXPENSE_CATEGORY_ORDER],
    mypageQuickAccountCopy: true,
    mypageProfileVisibility: 'PUBLIC_GROUP',
    notifyCar: true,
    notifyDay: true,
    notifyRoutine: true,
  }),
  saveCommonServicePreferences: () => {},
  getUserBankAccounts: () => [],
  saveUserBankAccounts: () => {},
  getCurrentUserDefaultAccount: () => null,
  getLedgerAllowanceMembers: () => [],
  saveLedgerAllowanceMembers: () => {},
  getMemberAllowanceAccount: () => ({
    hasAccount: false,
    paymentMethod: 'CASH',
    isAllowanceTarget: false,
  }),
  getDashboardModules: () => [...DASHBOARD_DEFAULT_MODULES],
  saveDashboardModules: () => {},
  getDashboardPreset: () => 'DEFAULT',
  saveDashboardPreset: () => {},
  resetDashboardConfig: () => [...DASHBOARD_DEFAULT_MODULES],
  getExternalAccountTreeNodes: () => [{ id: 'root', name: '전체', icon: '📁', parentId: null, children: [] }],
  getExternalAccounts: () => [],
  searchExternalAccounts: () => [],
  addExternalTreeNode: () => [{ id: 'root', name: '전체', icon: '📁', parentId: null, children: [] }],
  updateExternalTreeNode: () => [{ id: 'root', name: '전체', icon: '📁', parentId: null, children: [] }],
  deleteExternalTreeNode: () => ({ success: false, reason: '초기화되지 않은 저장소입니다.' }),
  moveExternalTreeNode: () => [{ id: 'root', name: '전체', icon: '📁', parentId: null, children: [] }],
  addExternalAccount: (data) => ({
    ...data,
    id: `ext-noop-${Date.now()}`,
    usageCount: 1,
    createdAt: new Date().toISOString().slice(0, 10),
  }),
  updateExternalAccount: () => {},
  deleteExternalAccount: () => {},
  subscribePreferencesUpdated: (channel, listener) => {
    if (typeof window === 'undefined') return () => {};
    const eventName = CHANNEL_EVENT_MAP[channel];
    window.addEventListener(eventName, listener);
    return () => window.removeEventListener(eventName, listener);
  },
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

export const preferencesRepository: IPreferencesRepository = {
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
  getCurrentUserDefaultAccount: (userId?: string): UserBankAccount | null =>
    activePreferencesPort.getCurrentUserDefaultAccount(userId),
  getLedgerAllowanceMembers: (ledgerId?: string): LedgerAllowanceMember[] =>
    activePreferencesPort.getLedgerAllowanceMembers(ledgerId),
  saveLedgerAllowanceMembers: (ledgerId: string, members: LedgerAllowanceMember[]): void =>
    activePreferencesPort.saveLedgerAllowanceMembers(ledgerId, members),
  getMemberAllowanceAccount: (
    ledgerId: string,
    memberIdOrName: string
  ): {
    hasAccount: boolean;
    account?: RepresentativeAccountInfo;
    paymentMethod: 'ACCOUNT' | 'CASH';
    isAllowanceTarget: boolean;
  } => activePreferencesPort.getMemberAllowanceAccount(ledgerId, memberIdOrName),

  getDashboardModules: (): DashboardModuleConfig[] => activePreferencesPort.getDashboardModules(),
  saveDashboardModules: (modules: DashboardModuleConfig[]): void =>
    activePreferencesPort.saveDashboardModules(modules),
  getDashboardPreset: (): DashboardPreset => activePreferencesPort.getDashboardPreset(),
  saveDashboardPreset: (preset: DashboardPreset): void =>
    activePreferencesPort.saveDashboardPreset(preset),
  resetDashboardConfig: (): DashboardModuleConfig[] => activePreferencesPort.resetDashboardConfig(),

  getExternalAccountTreeNodes: (): ExternalAccountTreeNode[] =>
    activePreferencesPort.getExternalAccountTreeNodes(),
  getExternalAccounts: (): ExternalTransactionAccount[] =>
    activePreferencesPort.getExternalAccounts(),
  searchExternalAccounts: (query: string, folderId?: string): ExternalTransactionAccount[] =>
    activePreferencesPort.searchExternalAccounts(query, folderId),
  addExternalTreeNode: (parentId: string, name: string, icon?: string): ExternalAccountTreeNode[] =>
    activePreferencesPort.addExternalTreeNode(parentId, name, icon),
  updateExternalTreeNode: (nodeId: string, newName: string): ExternalAccountTreeNode[] =>
    activePreferencesPort.updateExternalTreeNode(nodeId, newName),
  deleteExternalTreeNode: (nodeId: string): { success: boolean; reason?: string } =>
    activePreferencesPort.deleteExternalTreeNode(nodeId),
  moveExternalTreeNode: (
    draggedId: string,
    targetId: string,
    position: 'inside' | 'before' | 'after'
  ): ExternalAccountTreeNode[] =>
    activePreferencesPort.moveExternalTreeNode(draggedId, targetId, position),
  addExternalAccount: (
    data: Omit<ExternalTransactionAccount, 'id' | 'createdAt' | 'usageCount'>
  ): ExternalTransactionAccount => activePreferencesPort.addExternalAccount(data),
  updateExternalAccount: (updatedAcc: ExternalTransactionAccount): void =>
    activePreferencesPort.updateExternalAccount(updatedAcc),
  deleteExternalAccount: (id: string): void => activePreferencesPort.deleteExternalAccount(id),

  subscribePreferencesUpdated: (
    channel: PreferenceUpdateChannel,
    listener: () => void
  ): (() => void) => activePreferencesPort.subscribePreferencesUpdated(channel, listener),

  getAuthSecurityConfig: (): SystemAuthSecurityConfig =>
    activePreferencesPort.getAuthSecurityConfig(),
  getNotificationMatrix: (): SystemNotificationMatrix =>
    activePreferencesPort.getNotificationMatrix(),
  getRetentionPolicy: (): SystemRetentionPolicy => activePreferencesPort.getRetentionPolicy(),

  // --------------------------------------------------------------------------
  // Wave 1 실 DB API 연동 메서드 (API_ONLY 시 localRepositoryAdapter 폴백 차단)
  // --------------------------------------------------------------------------
  async fetchUserSettings(ctx?: RepositoryContext): Promise<UserSettingsDto | null> {
    if (ctx?.mode === 'LOCAL_ONLY') {
      return {
        settingId: 'local',
        themeModeCode: 'SYSTEM',
        quickPriorityCode: 'TOP_ONE',
        dashboardPresetCode: activePreferencesPort.getDashboardPreset(),
        dashboardLayoutJson: activePreferencesPort.getDashboardModules(),
        notifyPreferencesJson: {},
        favoriteStoresJson: [],
        version: 1,
      };
    }
    try {
      return await apiClient.get<UserSettingsDto>('/api/v1/user/settings', { signal: ctx?.signal });
    } catch (err) {
      if (shouldUseOfflineFallback(err, ctx)) {
        return {
          settingId: 'local-fallback',
          themeModeCode: 'SYSTEM',
          quickPriorityCode: 'TOP_ONE',
          dashboardPresetCode: activePreferencesPort.getDashboardPreset(),
          dashboardLayoutJson: activePreferencesPort.getDashboardModules(),
          notifyPreferencesJson: {},
          favoriteStoresJson: [],
          version: 1,
        };
      }
      throw err;
    }
  },

  async updateUserSettings(
    patch: Partial<Omit<UserSettingsDto, 'settingId'>>,
    ctx?: RepositoryContext,
  ): Promise<UserSettingsDto> {
    if (ctx?.mode === 'LOCAL_ONLY') {
      if (patch.dashboardPresetCode) {
        activePreferencesPort.saveDashboardPreset(patch.dashboardPresetCode as DashboardPreset);
      }
      if (patch.dashboardLayoutJson) {
        activePreferencesPort.saveDashboardModules(patch.dashboardLayoutJson);
      }
      return {
        settingId: 'local',
        themeModeCode: patch.themeModeCode ?? 'SYSTEM',
        quickPriorityCode: patch.quickPriorityCode ?? 'TOP_ONE',
        dashboardPresetCode: patch.dashboardPresetCode ?? activePreferencesPort.getDashboardPreset(),
        dashboardLayoutJson: patch.dashboardLayoutJson ?? activePreferencesPort.getDashboardModules(),
        notifyPreferencesJson: patch.notifyPreferencesJson ?? {},
        favoriteStoresJson: patch.favoriteStoresJson ?? [],
        version: (patch.version ?? 1) + 1,
      };
    }
    try {
      const updated = await apiClient.put<UserSettingsDto>('/api/v1/user/settings', patch, {
        signal: ctx?.signal,
      });
      if (updated.dashboardPresetCode) {
        activePreferencesPort.saveDashboardPreset(updated.dashboardPresetCode as DashboardPreset);
      }
      if (Array.isArray(updated.dashboardLayoutJson) && updated.dashboardLayoutJson.length > 0) {
        activePreferencesPort.saveDashboardModules(updated.dashboardLayoutJson);
      }
      return updated;
    } catch (err) {
      if (shouldUseOfflineFallback(err, ctx)) {
        if (patch.dashboardPresetCode) {
          activePreferencesPort.saveDashboardPreset(patch.dashboardPresetCode as DashboardPreset);
        }
        if (patch.dashboardLayoutJson) {
          activePreferencesPort.saveDashboardModules(patch.dashboardLayoutJson);
        }
        return {
          settingId: 'local-fallback',
          themeModeCode: patch.themeModeCode ?? 'SYSTEM',
          quickPriorityCode: patch.quickPriorityCode ?? 'TOP_ONE',
          dashboardPresetCode: patch.dashboardPresetCode ?? activePreferencesPort.getDashboardPreset(),
          dashboardLayoutJson: patch.dashboardLayoutJson ?? activePreferencesPort.getDashboardModules(),
          notifyPreferencesJson: patch.notifyPreferencesJson ?? {},
          favoriteStoresJson: patch.favoriteStoresJson ?? [],
          version: patch.version ?? 1,
        };
      }
      throw err;
    }
  },

  async fetchServicePreferences(
    serviceCode?: string,
    ctx?: RepositoryContext,
  ): Promise<ServicePreferenceDto[]> {
    if (ctx?.mode === 'LOCAL_ONLY') return [];
    try {
      const res = await apiClient.get<{ items: ServicePreferenceDto[] }>(
        '/api/v1/user/service-preferences',
        { params: serviceCode ? { serviceCode } : undefined, signal: ctx?.signal },
      );
      return res.items ?? [];
    } catch (err) {
      if (shouldUseOfflineFallback(err, ctx)) return [];
      throw err;
    }
  },

  async saveServicePreference(
    serviceCode: string,
    preferenceJson: Record<string, unknown>,
    version?: number,
    ctx?: RepositoryContext,
  ): Promise<ServicePreferenceDto | null> {
    if (ctx?.mode === 'LOCAL_ONLY') return null;
    try {
      return await apiClient.put<ServicePreferenceDto>(
        `/api/v1/user/service-preferences/${encodeURIComponent(serviceCode)}`,
        { preferenceJson, version },
        { signal: ctx?.signal },
      );
    } catch (err) {
      if (shouldUseOfflineFallback(err, ctx)) return null;
      throw err;
    }
  },

  async fetchUserAccounts(ctx?: RepositoryContext): Promise<PersistedUserAccountDto[]> {
    if (ctx?.mode === 'LOCAL_ONLY') {
      return activePreferencesPort.getUserBankAccounts().map((a) => ({
        accountId: a.id,
        bankCode: a.bankName,
        bankName: a.bankName,
        accountNoMasked: a.accountNo,
        accountHolderName: a.accountHolder,
        aliasName: a.alias,
        isDefault: a.isDefault,
        assignedPurposes: [],
        version: 1,
      }));
    }
    try {
      const res = await apiClient.get<{ items: PersistedUserAccountDto[] }>('/api/v1/user/accounts', {
        signal: ctx?.signal,
      });
      return res.items ?? [];
    } catch (err) {
      if (shouldUseOfflineFallback(err, ctx)) {
        return activePreferencesPort.getUserBankAccounts().map((a) => ({
          accountId: a.id,
          bankCode: a.bankName,
          bankName: a.bankName,
          accountNoMasked: a.accountNo,
          accountHolderName: a.accountHolder,
          aliasName: a.alias,
          isDefault: a.isDefault,
          assignedPurposes: [],
          version: 1,
        }));
      }
      throw err;
    }
  },

  async createUserAccount(
    input: {
      bankCode: string;
      bankName: string;
      accountNo: string;
      accountHolderName: string;
      aliasName?: string;
      isDefault?: boolean;
      assignedPurposes?: string[];
    },
    ctx?: RepositoryContext,
  ): Promise<PersistedUserAccountDto> {
    return apiClient.post<PersistedUserAccountDto>('/api/v1/user/accounts', input, {
      signal: ctx?.signal,
    });
  },

  async setDefaultUserAccount(accountId: string, ctx?: RepositoryContext): Promise<void> {
    await apiClient.patch(`/api/v1/user/accounts/${encodeURIComponent(accountId)}/default`, {}, {
      signal: ctx?.signal,
    });
  },

  async revealUserAccount(
    accountId: string,
    ctx?: RepositoryContext,
  ): Promise<{ accountId: string; accountNo: string; expiresInSec: number }> {
    return apiClient.post<{ accountId: string; accountNo: string; expiresInSec: number }>(
      `/api/v1/user/accounts/${encodeURIComponent(accountId)}/reveal`,
      {},
      { signal: ctx?.signal },
    );
  },

  async deleteUserAccount(accountId: string, ctx?: RepositoryContext): Promise<void> {
    await apiClient.delete(`/api/v1/user/accounts/${encodeURIComponent(accountId)}`, {
      signal: ctx?.signal,
    });
  },
};

/** [컨텐츠별 알림 토글 실연동] SystemNotificationMatrix 변경 시 실 DB(/api/v1/user/settings) 저장 */
export async function saveNotificationMatrixToUserSettings(
  matrix: SystemNotificationMatrix,
  ctx?: RepositoryContext,
): Promise<UserSettingsDto> {
  if (ctx?.isOffline) {
    throw new Error('오프라인 상태에서는 알림 설정을 서버에 저장할 수 없습니다.');
  }
  return preferencesRepository.updateUserSettings(
    { notifyPreferencesJson: matrix as unknown as Record<string, unknown> },
    ctx,
  );
}
