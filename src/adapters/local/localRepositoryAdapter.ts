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
  loadCarPreferences,
  loadCommonServicePreferences,
  loadDayDisplaySettings,
  loadOfflineSyncPreferences,
  loadRoutineExtendedPreferences,
  OFFLINE_PREFS_UPDATED_EVENT,
  saveCarPreferences,
  saveCommonServicePreferences,
  saveDayDisplaySettings,
  saveOfflineSyncPreferences,
  saveRoutineExtendedPreferences,
} from '../../sample/data/servicePreferencesPool';
import { loadUserBankAccounts, saveUserBankAccounts } from '../../sample/data/accountStorePool';
import {
  loadAuthSecurityConfig,
  loadNotificationMatrix,
  loadRetentionPolicy,
} from '../../sample/data/systemGovernancePool';
import {
  configureOfflineRepositoryPorts,
  configurePreferencesPort,
  configureSyncEnginePorts,
  registerLedgerLocalAdapter,
  registerSessionTokenProvider,
  type ILedgerLocalAdapter,
  type IOfflineQueueStorage,
  type IOfflineSessionStorage,
  type IOfflineSyncPreferencesProvider,
  type IPreferencesPort,
  type ISessionTokenProvider,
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
}
