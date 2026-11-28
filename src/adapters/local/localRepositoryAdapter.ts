// ============================================================================
// src/adapters/local/localRepositoryAdapter.ts
// 로컬 Mock/IndexedDB 풀을 services 순수 포트 인터페이스에 연결하는 어댑터 구현체
// - WP-02 DI 경계: 오직 이 어댑터 파일만 src/sample/data/*를 참조하여 services를 격리
// ============================================================================

import type { Ledger, Transaction } from '../../contracts';
import {
  addOfflineQueueItem,
  clearOfflineQueue,
  getOfflineQueue,
  getPendingCount,
  hydrateOfflineQueueFromIDB,
  OFFLINE_QUEUE_CHANGED_EVENT,
  replaceOfflineQueue,
  resolveOfflineConflict,
  syncOfflineQueue,
} from '../../sample/data/offlineQueueStore';
import {
  extendOfflineSession,
  getCachedOfflineSession,
  hydrateOfflineSessionFromIDB,
  issueOfflineSession,
  OFFLINE_SESSION_CHANGED_EVENT,
  revokeOfflineSession,
} from '../../sample/data/offlineSessionStore';
import {
  CAR_PREFS_UPDATED_EVENT,
  COMMON_PREFS_UPDATED_EVENT,
  DAY_SETTINGS_UPDATED_EVENT,
  loadCarPreferences,
  loadCommonServicePreferences,
  loadDayDisplaySettings,
  loadOfflineSyncPreferences,
  loadRoutineExtendedPreferences,
  OFFLINE_PREFS_UPDATED_EVENT,
  ROUTINE_EXTENDED_UPDATED_EVENT,
  saveCarPreferences,
  saveCommonServicePreferences,
  saveDayDisplaySettings,
  saveOfflineSyncPreferences,
  saveRoutineExtendedPreferences,
} from '../../sample/data/servicePreferencesPool';
import {
  getCurrentUserDefaultAccount,
  getMemberAllowanceAccount,
  loadLedgerAllowanceMembers,
  loadUserBankAccounts,
  saveLedgerAllowanceMembers,
  saveUserBankAccounts,
} from '../../sample/data/accountStorePool';
import {
  DEFAULT_MODULES as DASHBOARD_DEFAULT_MODULES,
  loadDashboardModules,
  loadDashboardPreset,
  saveDashboardModules,
  saveDashboardPreset,
  STORAGE_KEY as DASHBOARD_STORAGE_KEY,
} from '../../sample/data/dashboardConfigPool';
import {
  addExternalAccount,
  addTreeNode,
  deleteExternalAccount,
  deleteTreeNode,
  loadAccountTreeNodes,
  loadExternalAccounts,
  moveTreeNode,
  searchExternalAccounts,
  updateExternalAccount,
  updateTreeNode,
} from '../../sample/data/externalAccountStorePool';
import {
  loadAuthSecurityConfig,
  loadFinancialCompliance,
  loadManagedMenus,
  loadManagedRoles,
  loadManagedScreens,
  loadManagedTerms,
  loadManagedUsers,
  loadMasterDetailCodes,
  loadNotificationMatrix,
  loadRetentionPolicy,
  loadSystemLadderPresets,
  loadSystemNotices,
  loadSystemRoulettePresets,
  loadSystemStorePool,
  saveAuthSecurityConfig,
  saveFinancialCompliance,
  saveManagedMenus,
  saveManagedRoles,
  saveManagedScreens,
  saveManagedTerms,
  saveManagedUsers,
  saveMasterDetailCodes,
  saveNotificationMatrix,
  saveRetentionPolicy,
  saveSystemLadderPresets,
  saveSystemNotices,
  saveSystemRoulettePresets,
  saveSystemStorePool,
} from '../../sample/data/systemGovernancePool';
import { getGoalById, INITIAL_GOAL_LIST } from '../../sample/data/goal-mock-data';
import {
  DB_INSURANCE_PRESET,
  INITIAL_DUPLICATE_CANDIDATES,
  INITIAL_MAINTENANCE_RULES,
  INITIAL_VEHICLE_LOGS,
  MOA_DAY_SCHEDULE_POOL,
  PAYMENT_TARGET_DETAILS,
} from '../../sample/screen/car/carMockData';
import { INITIAL_ROUTINES } from '../../sample/screen/routine/routineMockData';
import {
  INITIAL_DUTIES,
  INITIAL_DUTY_CATEGORIES,
  INITIAL_DUTY_LOGS,
  INITIAL_INVITATIONS,
  INITIAL_SUBSTITUTE_SETTLEMENTS,
} from '../../sample/dutyStore';
import {
  copySystemLadderPresetsToUser,
  copySystemRoulettePresetsToUser,
  getAllAvailableStorePool,
  getSystemStorePool,
  loadUserCustomStores,
  loadUserPersonalLadderPresets,
  loadUserPersonalRoulettePresets,
  loadUserStorePreference,
  saveUserCustomStores,
  saveUserPersonalLadderPresets,
  saveUserPersonalRoulettePresets,
  saveUserStorePreference,
} from '../../sample/data/systemStorePool';
import {
  configureCarPort,
  configureDutyPort,
  configureGamePresetPort,
  configureGoalPort,
  configureGovernancePort,
  configureOfflineRepositoryPorts,
  configurePreferencesPort,
  configureRoutinePort,
  configureSyncEnginePorts,
  registerLedgerLocalAdapter,
  registerSessionTokenProvider,
  type ICarLocalAdapter,
  type IDutyLocalAdapter,
  type IGamePresetPort,
  type IGoalLocalAdapter,
  type IGovernancePort,
  type ILedgerLocalAdapter,
  type IRoutineLocalAdapter,
  type IOfflineQueueStorage,
  type IOfflineSessionStorage,
  type IOfflineSyncPreferencesProvider,
  type IPreferencesPort,
  type ISessionTokenProvider,
  type PreferenceUpdateChannel,
} from '../../services';

const localLedgersStore: Ledger[] = [
  {
    ledger_id: 'led-1',
    owner_id: 'u-decoy-01',
    ledger_name: '우리집 가계부 (가족 공유)',
    ledger_type: 'GROUP',
    is_instance: false,
    role: 'OWNER',
    created_at: '2026-01-01',
  },
  {
    ledger_id: 'led-2',
    owner_id: 'u-decoy-01',
    ledger_name: '내 개인 가계부 (기본)',
    ledger_type: 'PERSONAL',
    is_instance: false,
    role: 'OWNER',
    created_at: '2026-01-01',
  },
  {
    ledger_id: 'led-3',
    owner_id: 'u-decoy-02',
    ledger_name: '2026 동창회 모임 (인스턴스)',
    ledger_type: 'GROUP',
    is_instance: true,
    role: 'MEMBER',
    created_at: '2026-03-01',
  },
];

const localTransactionsStore: Transaction[] = [];

const CHANNEL_EVENT_MAP: Record<PreferenceUpdateChannel, string> = {
  CAR: CAR_PREFS_UPDATED_EVENT,
  DAY: DAY_SETTINGS_UPDATED_EVENT,
  ROUTINE: ROUTINE_EXTENDED_UPDATED_EVENT,
  OFFLINE: OFFLINE_PREFS_UPDATED_EVENT,
  COMMON: COMMON_PREFS_UPDATED_EVENT,
  DASHBOARD: 'moabogo_dashboard_config_updated',
};

export const localSessionTokenProvider: ISessionTokenProvider = {
  getActiveSession: () => {
    const s = getCachedOfflineSession();
    return s ? { sessionId: s.sessionId, userId: s.userId, isActive: s.isActive } : null;
  },
};

export const localOfflineQueueStorage: IOfflineQueueStorage = {
  getQueue: () => getOfflineQueue(),
  hydrateQueue: () => hydrateOfflineQueueFromIDB(),
  replaceQueue: (items) => replaceOfflineQueue(items),
  enqueueItem: (data) => addOfflineQueueItem(data),
  clearQueue: () => clearOfflineQueue(),
  getPendingCount: () => getPendingCount(),
  syncQueueFallback: () => syncOfflineQueue(),
  resolveConflictLocal: (itemId, action) => resolveOfflineConflict(itemId, action),
  subscribeQueueChange: (listener) => {
    if (typeof window === 'undefined') return () => {};
    window.addEventListener(OFFLINE_QUEUE_CHANGED_EVENT, listener);
    return () => window.removeEventListener(OFFLINE_QUEUE_CHANGED_EVENT, listener);
  },
};

export const localOfflineSessionStorage: IOfflineSessionStorage = {
  getSession: () => getCachedOfflineSession(),
  hydrateSession: () => hydrateOfflineSessionFromIDB(),
  issueSession: (params) => issueOfflineSession(params),
  extendSession: () => extendOfflineSession(),
  revokeSession: () => revokeOfflineSession(),
  subscribeSessionChange: (listener) => {
    if (typeof window === 'undefined') return () => {};
    window.addEventListener(OFFLINE_SESSION_CHANGED_EVENT, listener);
    return () => window.removeEventListener(OFFLINE_SESSION_CHANGED_EVENT, listener);
  },
};

export const localOfflineSyncPreferencesProvider: IOfflineSyncPreferencesProvider = {
  getPreferences: () => loadOfflineSyncPreferences(),
  subscribePreferencesChange: (listener) => {
    if (typeof window === 'undefined') return () => {};
    window.addEventListener(OFFLINE_PREFS_UPDATED_EVENT, listener);
    return () => window.removeEventListener(OFFLINE_PREFS_UPDATED_EVENT, listener);
  },
};

export const localPreferencesPort: IPreferencesPort = {
  getCarPreferences: () => loadCarPreferences(),
  saveCarPreferences: (next) => saveCarPreferences(next),
  getDayDisplaySettings: () => loadDayDisplaySettings(),
  saveDayDisplaySettings: (next) => saveDayDisplaySettings(next),
  getRoutineExtendedPreferences: () => loadRoutineExtendedPreferences(),
  saveRoutineExtendedPreferences: (next) => saveRoutineExtendedPreferences(next),
  getOfflineSyncPreferences: () => loadOfflineSyncPreferences(),
  saveOfflineSyncPreferences: (next) => saveOfflineSyncPreferences(next),
  getCommonServicePreferences: () => loadCommonServicePreferences(),
  saveCommonServicePreferences: (next) => saveCommonServicePreferences(next),
  getUserBankAccounts: (userId) => loadUserBankAccounts(userId),
  saveUserBankAccounts: (accounts, userId) => saveUserBankAccounts(accounts, userId),
  getCurrentUserDefaultAccount: (userId) => getCurrentUserDefaultAccount(userId),
  getLedgerAllowanceMembers: (ledgerId) => loadLedgerAllowanceMembers(ledgerId),
  saveLedgerAllowanceMembers: (ledgerId, members) => saveLedgerAllowanceMembers(ledgerId, members),
  getMemberAllowanceAccount: (ledgerId, memberIdOrName) =>
    getMemberAllowanceAccount(ledgerId, memberIdOrName),
  getDashboardModules: () => loadDashboardModules(),
  saveDashboardModules: (modules) => saveDashboardModules(modules),
  getDashboardPreset: () => loadDashboardPreset(),
  saveDashboardPreset: (preset) => saveDashboardPreset(preset),
  resetDashboardConfig: () => {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(DASHBOARD_STORAGE_KEY);
    }
    saveDashboardPreset('DEFAULT');
    saveDashboardModules(DASHBOARD_DEFAULT_MODULES);
    return [...DASHBOARD_DEFAULT_MODULES];
  },
  getExternalAccountTreeNodes: () => loadAccountTreeNodes(),
  getExternalAccounts: () => loadExternalAccounts(),
  searchExternalAccounts: (query, folderId) => searchExternalAccounts(query, folderId),
  addExternalTreeNode: (parentId, name, icon) => addTreeNode(parentId, name, icon),
  updateExternalTreeNode: (nodeId, newName) => updateTreeNode(nodeId, newName),
  deleteExternalTreeNode: (nodeId) => deleteTreeNode(nodeId),
  moveExternalTreeNode: (draggedId, targetId, position) =>
    moveTreeNode(draggedId, targetId, position),
  addExternalAccount: (data) => addExternalAccount(data),
  updateExternalAccount: (updatedAcc) => updateExternalAccount(updatedAcc),
  deleteExternalAccount: (id) => deleteExternalAccount(id),
  subscribePreferencesUpdated: (channel, listener) => {
    if (typeof window === 'undefined') return () => {};
    const eventName = CHANNEL_EVENT_MAP[channel];
    window.addEventListener(eventName, listener);
    return () => window.removeEventListener(eventName, listener);
  },
  getAuthSecurityConfig: () => loadAuthSecurityConfig(),
  getNotificationMatrix: () => loadNotificationMatrix(),
  getRetentionPolicy: () => loadRetentionPolicy(),
};

export const localLedgerAdapter: ILedgerLocalAdapter = {
  listLedgers: () => [...localLedgersStore],
  createLedger: (input) => {
    const created: Ledger = {
      ledger_id: `led-local-${Date.now()}`,
      owner_id: 'u-decoy-01',
      ledger_name: input.ledgerName.trim(),
      ledger_type: input.ledgerType,
      is_instance: Boolean(input.isInstance),
      role: 'OWNER',
      created_at: new Date().toISOString().split('T')[0],
    };
    localLedgersStore.push(created);
    return created;
  },
  listTransactions: (ledgerId) =>
    localTransactionsStore.filter((t) => t.ledger_id === ledgerId),
};

export const localGoalPort: IGoalLocalAdapter = {
  listGoals: () => INITIAL_GOAL_LIST.map((g) => ({ ...g })),
  getGoalById: (id) => getGoalById(id) ?? null,
};

export const localCarPort: ICarLocalAdapter = {
  listVehicleLogs: () => INITIAL_VEHICLE_LOGS.map((l) => ({ ...l })),
  listMaintenanceRules: () => INITIAL_MAINTENANCE_RULES.map((r) => ({ ...r })),
  listDuplicateCandidates: () => INITIAL_DUPLICATE_CANDIDATES.map((d) => ({ ...d })),
  listDaySchedulePool: () => MOA_DAY_SCHEDULE_POOL.map((s) => ({ ...s })),
  getInsurancePreset: () => ({ ...DB_INSURANCE_PRESET }),
  getPaymentTargetDetails: () => ({ ...PAYMENT_TARGET_DETAILS }),
};

export const localRoutinePort: IRoutineLocalAdapter = {
  listRoutines: () => INITIAL_ROUTINES.map((r) => ({ ...r })),
};

export const localDutyPort: IDutyLocalAdapter = {
  listDuties: () => INITIAL_DUTIES.map((d) => ({ ...d })),
  listDutyCategories: () => INITIAL_DUTY_CATEGORIES.map((c) => ({ ...c })),
  listDutyLogs: () => INITIAL_DUTY_LOGS.map((l) => ({ ...l })),
  listSubstituteSettlements: () => INITIAL_SUBSTITUTE_SETTLEMENTS.map((s) => ({ ...s })),
  listInvitations: () => INITIAL_INVITATIONS.map((i) => ({ ...i })),
};

export const localGamePresetPort: IGamePresetPort = {
  getSystemStorePool: () => getSystemStorePool(),
  getUserStorePreference: () => loadUserStorePreference(),
  saveUserStorePreference: (pref) => saveUserStorePreference(pref),
  getUserCustomStores: () => loadUserCustomStores(),
  saveUserCustomStores: (stores) => saveUserCustomStores(stores),
  getAllAvailableStorePool: () => getAllAvailableStorePool(),
  getUserPersonalLadderPresets: () => loadUserPersonalLadderPresets(),
  saveUserPersonalLadderPresets: (presets) => saveUserPersonalLadderPresets(presets),
  getUserPersonalRoulettePresets: () => loadUserPersonalRoulettePresets(),
  saveUserPersonalRoulettePresets: (presets) => saveUserPersonalRoulettePresets(presets),
  copySystemLadderPresetsToUser: (systemPresets, targetSystemIds) =>
    copySystemLadderPresetsToUser(systemPresets, targetSystemIds),
  copySystemRoulettePresetsToUser: (systemPresets, targetSystemIds) =>
    copySystemRoulettePresetsToUser(systemPresets, targetSystemIds),
};

export const localGovernancePort: IGovernancePort = {
  getAuthSecurityConfig: () => loadAuthSecurityConfig(),
  saveAuthSecurityConfig: (config) => saveAuthSecurityConfig(config),
  getNotificationMatrix: () => loadNotificationMatrix(),
  saveNotificationMatrix: (matrix) => saveNotificationMatrix(matrix),
  getRetentionPolicy: () => loadRetentionPolicy(),
  saveRetentionPolicy: (policy) => saveRetentionPolicy(policy),
  getFinancialCompliance: () => loadFinancialCompliance(),
  saveFinancialCompliance: (config) => saveFinancialCompliance(config),
  listManagedMenus: () => loadManagedMenus(),
  saveManagedMenus: (menus) => saveManagedMenus(menus),
  listManagedScreens: () => loadManagedScreens(),
  saveManagedScreens: (screens) => saveManagedScreens(screens),
  listManagedRoles: () => loadManagedRoles(),
  saveManagedRoles: (roles) => saveManagedRoles(roles),
  listManagedUsers: () => loadManagedUsers(),
  saveManagedUsers: (users) => saveManagedUsers(users),
  listManagedTerms: () => loadManagedTerms(),
  saveManagedTerms: (terms) => saveManagedTerms(terms),
  listMasterDetailCodes: () => loadMasterDetailCodes(),
  saveMasterDetailCodes: (codes) => saveMasterDetailCodes(codes),
  getSystemStorePool: () => loadSystemStorePool(),
  saveSystemStorePool: (stores) => saveSystemStorePool(stores),
  listSystemLadderPresets: () => loadSystemLadderPresets(),
  saveSystemLadderPresets: (presets) => saveSystemLadderPresets(presets),
  listSystemRoulettePresets: () => loadSystemRoulettePresets(),
  saveSystemRoulettePresets: (presets) => saveSystemRoulettePresets(presets),
  listSystemNotices: () => loadSystemNotices(),
  saveSystemNotices: (notices) => saveSystemNotices(notices),
};

let adaptersRegistered = false;

/**
 * 로컬 저장소/Mock 어댑터를 services DI 포트에 일괄 주입
 */
export function registerLocalAdapters(enableMockLedgerFallback: boolean = true): void {
  if (!adaptersRegistered) {
    registerSessionTokenProvider(localSessionTokenProvider);
    configureSyncEnginePorts({
      queueStorage: localOfflineQueueStorage,
      preferencesProvider: localOfflineSyncPreferencesProvider,
    });
    configureOfflineRepositoryPorts({
      queueStorage: localOfflineQueueStorage,
      sessionStorage: localOfflineSessionStorage,
    });
    configurePreferencesPort(localPreferencesPort);
    adaptersRegistered = true;
  }
  registerLedgerLocalAdapter(enableMockLedgerFallback ? localLedgerAdapter : null);
  configureGoalPort(enableMockLedgerFallback ? localGoalPort : null);
  configureCarPort(enableMockLedgerFallback ? localCarPort : null);
  configureRoutinePort(enableMockLedgerFallback ? localRoutinePort : null);
  configureDutyPort(enableMockLedgerFallback ? localDutyPort : null);
  configureGamePresetPort(enableMockLedgerFallback ? localGamePresetPort : null);
  configureGovernancePort(enableMockLedgerFallback ? localGovernancePort : null);
}
