// ============================================================================
// src/adapters/runtime/runtimeStorageAdapter.ts
// 프로덕션/API_ONLY 전용 순수 런타임 IndexedDB + LocalStorage 어댑터 (WP-03)
// - 더미 시드·가명 계정·Mock 풀 0건: 빈 초기 상태([] / null) 기반 순수 기기 영속화
// ============================================================================

import type {
  CarPreferencesState,
  CommonServicePreferences,
  DashboardModuleConfig,
  DashboardPreset,
  DisplaySettings,
  ExternalAccountTreeNode,
  ExternalTransactionAccount,
  LadderGoalPreset,
  ManagedUser,
  MasterDetailCode,
  MenuItem,
  OfflineAuthProvider,
  OfflineAuthSession,
  OfflineQueueItem,
  OfflineSyncPreferences,
  RoleGroupItem,
  RoulettePreset,
  RoutineExtendedPreferences,
  ScreenItem,
  StorePreset,
  SystemAuthSecurityConfig,
  SystemFinancialCompliance,
  SystemNoticeItem,
  SystemNotificationMatrix,
  SystemRetentionPolicy,
  TermsDocument,
  UserBankAccount,
  UserLadderPreset,
  UserRoulettePreset,
  UserStorePreference,
} from '../../contracts';
import {
  configureGamePresetPort,
  configureGovernancePort,
  configureOfflineRepositoryPorts,
  configurePreferencesPort,
  configureSyncEnginePorts,
  registerSessionTokenProvider,
  type IGamePresetPort,
  type IGovernancePort,
  type IOfflineQueueStorage,
  type IOfflineSessionStorage,
  type IOfflineSyncPreferencesProvider,
  type IPreferencesPort,
  type ISessionTokenProvider,
  type PreferenceUpdateChannel,
} from '../../services';
import {
  DEFAULT_AUTH_SECURITY_CONFIG,
  DEFAULT_FINANCIAL_COMPLIANCE,
  DEFAULT_NOTIFICATION_MATRIX,
  DEFAULT_RETENTION_POLICY,
} from '../../shared/lib/governanceDefaults';
import {
  PUBLIC_DEFAULT_LADDER_PRESETS,
  PUBLIC_DEFAULT_ROULETTE_PRESETS,
  PUBLIC_DEFAULT_STORE_CATALOG,
} from '../../shared/lib/gameStoreCatalog';
import {
  CAR_PREFS_UPDATED_EVENT,
  COMMON_PREFS_UPDATED_EVENT,
  DASHBOARD_DEFAULT_MODULES,
  DASHBOARD_PRESET_STORAGE_KEY,
  DASHBOARD_STORAGE_KEY,
  DASHBOARD_UPDATED_EVENT,
  DAY_SETTINGS_UPDATED_EVENT,
  DEFAULT_CAR_MAINTENANCE_PRESETS,
  DEFAULT_EXPENSE_CATEGORY_ORDER,
  OFFLINE_PREFS_UPDATED_EVENT,
  ROUTINE_EXTENDED_UPDATED_EVENT,
  applyDashboardPreset,
} from '../../shared/lib/preferencesDefaults';
import { maskAccountNumber } from '../../shared/lib/securityGuards';

const QUEUE_IDB_NAME = 'moabogo_sync_db';
const QUEUE_IDB_VERSION = 1;
const QUEUE_IDB_STORE = 'offline_sync_queue';
const QUEUE_IDB_KEY = 'queue_items';
const QUEUE_STORAGE_KEY = 'moabogo_offline_queue';
export const RUNTIME_QUEUE_CHANGED_EVENT = 'moabogo:offline-queue-changed';

const SESSION_IDB_NAME = 'moabogo_auth_db';
const SESSION_IDB_VERSION = 1;
const SESSION_IDB_STORE = 'offline_sessions';
const SESSION_IDB_KEY = 'current_session';
const SESSION_STORAGE_KEY = 'moabogo_offline_session_v1';
const SESSION_REVOKED_MARKER = '__REVOKED__';
export const RUNTIME_SESSION_CHANGED_EVENT = 'moabogo:offline-session-changed';

const PREF_KEYS = {
  CAR: 'moabogo_car_preferences_v1',
  DAY: 'moabogo_day_display_settings_v1',
  ROUTINE: 'moabogo_routine_extended_prefs_v1',
  OFFLINE: 'moabogo_offline_sync_prefs_v1',
  COMMON: 'moabogo_common_service_prefs_v1',
  BANK_ACCOUNTS: 'moabogo_user_bank_accounts_v1',
  ALLOWANCE_MEMBERS: 'moabogo_ledger_allowance_members_v1',
  EXT_TREE: 'moabogo_ext_account_tree_v1',
  EXT_ACCOUNTS: 'moabogo_ext_accounts_v1',
} as const;

const CHANNEL_EVENT_MAP: Record<PreferenceUpdateChannel, string> = {
  CAR: CAR_PREFS_UPDATED_EVENT,
  DAY: DAY_SETTINGS_UPDATED_EVENT,
  ROUTINE: ROUTINE_EXTENDED_UPDATED_EVENT,
  OFFLINE: OFFLINE_PREFS_UPDATED_EVENT,
  COMMON: COMMON_PREFS_UPDATED_EVENT,
  DASHBOARD: DASHBOARD_UPDATED_EVENT,
};

const DEFAULT_EXT_TREE: ExternalAccountTreeNode[] = [
  { id: 'root', name: '전체', icon: '📁', parentId: null, children: [] },
];

function getStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof localStorage !== 'undefined') {
      return localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function readJson<T>(key: string, fallback: T): T {
  const storage = getStorage();
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

function dispatchRuntimeEvent(eventName: string): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new Event(eventName));
  }
}

function formatNowTimestamp(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;
}

function formatDateTime(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mi = String(date.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}`;
}

function openIndexedDb(dbName: string, version: number, storeName: string): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(dbName, version);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function putIndexedDbRecord(
  dbName: string,
  version: number,
  storeName: string,
  key: string,
  value: unknown | null
): Promise<void> {
  const db = await openIndexedDb(dbName, version, storeName);
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      if (value === null) {
        store.delete(key);
      } else {
        store.put(value, key);
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    db.close();
  }
}

function normalizeQueueItem(raw: Partial<OfflineQueueItem>): OfflineQueueItem {
  return {
    id: raw.id || `q-${Date.now()}`,
    idempotencyKey: raw.idempotencyKey || `idemp_${Date.now()}`,
    type: raw.type || 'GENERAL',
    operationType: raw.operationType || 'CREATE',
    entityId: raw.entityId,
    title: raw.title || '오프라인 대기 작업',
    amount: typeof raw.amount === 'number' ? raw.amount : 0,
    ledgerName: raw.ledgerName,
    payerName: raw.payerName,
    category: raw.category,
    memo: raw.memo,
    timestamp: raw.timestamp || formatNowTimestamp(),
    clientVersion: typeof raw.clientVersion === 'number' ? raw.clientVersion : 1,
    clientUpdatedAtMs:
      typeof raw.clientUpdatedAtMs === 'number' ? raw.clientUpdatedAtMs : Date.now(),
    serverVersion: raw.serverVersion,
    serverUpdatedAtMs: raw.serverUpdatedAtMs,
    conflictReason: raw.conflictReason,
    conflictResolution: raw.conflictResolution,
    requestUrl: raw.requestUrl,
    requestMethod: raw.requestMethod,
    payload: raw.payload,
    status: raw.status || 'PENDING',
    retryCount: typeof raw.retryCount === 'number' ? raw.retryCount : 0,
  };
}

export const runtimeOfflineQueueStorage: IOfflineQueueStorage = {
  getQueue(): OfflineQueueItem[] {
    const parsed = readJson<unknown>(QUEUE_STORAGE_KEY, []);
    return Array.isArray(parsed) ? parsed.map((item) => normalizeQueueItem(item)) : [];
  },

  async hydrateQueue(): Promise<OfflineQueueItem[]> {
    const db = await openIndexedDb(QUEUE_IDB_NAME, QUEUE_IDB_VERSION, QUEUE_IDB_STORE);
    if (!db) return this.getQueue();
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(QUEUE_IDB_STORE, 'readonly');
        const store = tx.objectStore(QUEUE_IDB_STORE);
        const req = store.get(QUEUE_IDB_KEY);
        req.onsuccess = () => {
          db.close();
          const result = req.result as OfflineQueueItem[] | undefined;
          if (Array.isArray(result)) {
            const normalized = result.map((item) => normalizeQueueItem(item));
            writeJson(QUEUE_STORAGE_KEY, normalized);
            resolve(normalized);
          } else {
            resolve(this.getQueue());
          }
        };
        req.onerror = () => {
          db.close();
          resolve(this.getQueue());
        };
      } catch {
        db.close();
        resolve(this.getQueue());
      }
    });
  },

  replaceQueue(items: OfflineQueueItem[]): OfflineQueueItem[] {
    const normalized = items.map((item) => normalizeQueueItem(item));
    writeJson(QUEUE_STORAGE_KEY, normalized);
    void putIndexedDbRecord(
      QUEUE_IDB_NAME,
      QUEUE_IDB_VERSION,
      QUEUE_IDB_STORE,
      QUEUE_IDB_KEY,
      normalized
    );
    dispatchRuntimeEvent(RUNTIME_QUEUE_CHANGED_EVENT);
    return normalized;
  },

  enqueueItem(
    data: Omit<OfflineQueueItem, 'id' | 'timestamp' | 'status' | 'retryCount'>
  ): OfflineQueueItem {
    const current = this.getQueue();
    const existing = current.find((item) => item.idempotencyKey === data.idempotencyKey);
    if (existing) return existing;

    const created = normalizeQueueItem({
      ...data,
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: formatNowTimestamp(),
      clientVersion: data.clientVersion ?? 1,
      clientUpdatedAtMs: data.clientUpdatedAtMs ?? Date.now(),
      status: 'PENDING',
      retryCount: 0,
    });
    this.replaceQueue([created, ...current]);
    return created;
  },

  clearQueue(): void {
    writeJson(QUEUE_STORAGE_KEY, []);
    void putIndexedDbRecord(QUEUE_IDB_NAME, QUEUE_IDB_VERSION, QUEUE_IDB_STORE, QUEUE_IDB_KEY, []);
    dispatchRuntimeEvent(RUNTIME_QUEUE_CHANGED_EVENT);
  },

  getPendingCount(): number {
    return this.getQueue().filter((item) => item.status === 'PENDING').length;
  },

  syncQueueFallback(): { syncedCount: number; conflictCount: number; items: OfflineQueueItem[] } {
    const current = this.getQueue();
    let syncedCount = 0;
    const next = current.map((item) => {
      if (item.status === 'PENDING') {
        syncedCount += 1;
        return { ...item, status: 'SYNCED' as const };
      }
      return item;
    });
    this.replaceQueue(next);
    return { syncedCount, conflictCount: 0, items: next };
  },

  resolveConflictLocal(itemId: string, action: 'OVERWRITE' | 'DISCARD'): void {
    const current = this.getQueue();
    const next =
      action === 'DISCARD'
        ? current.filter((item) => item.id !== itemId)
        : current.map((item) =>
            item.id === itemId
              ? {
                  ...item,
                  status: 'SYNCED' as const,
                  clientVersion: Math.max((item.clientVersion || 1) + 1, (item.serverVersion || 1) + 1),
                  conflictResolution: 'MANUAL_OVERWRITE' as const,
                }
              : item
          );
    this.replaceQueue(next);
  },

  subscribeQueueChange(listener: () => void): () => void {
    if (typeof window === 'undefined') return () => {};
    window.addEventListener(RUNTIME_QUEUE_CHANGED_EVENT, listener);
    return () => window.removeEventListener(RUNTIME_QUEUE_CHANGED_EVENT, listener);
  },
};

export const runtimeOfflineSessionStorage: IOfflineSessionStorage = {
  getSession(): OfflineAuthSession | null {
    const storage = getStorage();
    if (!storage) return null;
    try {
      const raw = storage.getItem(SESSION_STORAGE_KEY);
      if (!raw || raw === SESSION_REVOKED_MARKER) return null;
      return JSON.parse(raw) as OfflineAuthSession;
    } catch {
      return null;
    }
  },

  async hydrateSession(): Promise<OfflineAuthSession | null> {
    const db = await openIndexedDb(SESSION_IDB_NAME, SESSION_IDB_VERSION, SESSION_IDB_STORE);
    if (!db) return this.getSession();
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(SESSION_IDB_STORE, 'readonly');
        const store = tx.objectStore(SESSION_IDB_STORE);
        const req = store.get(SESSION_IDB_KEY);
        req.onsuccess = () => {
          db.close();
          const result = (req.result as OfflineAuthSession | undefined) || null;
          if (result) {
            writeJson(SESSION_STORAGE_KEY, result);
            resolve(result);
          } else {
            resolve(this.getSession());
          }
        };
        req.onerror = () => {
          db.close();
          resolve(this.getSession());
        };
      } catch {
        db.close();
        resolve(this.getSession());
      }
    });
  },

  issueSession(params: {
    email: string;
    nickname?: string;
    provider: OfflineAuthProvider;
  }): OfflineAuthSession {
    const now = new Date();
    const exp = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const randHead = Math.random().toString(16).slice(2, 6);
    const randTail = Math.random().toString(16).slice(2, 6);
    const cleanEmail = params.email.trim();
    const derivedUid = cleanEmail
      ? `usr_${cleanEmail.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 24)}`
      : `usr_${Date.now().toString(36)}`;

    const session: OfflineAuthSession = {
      sessionId: `sess_${Date.now().toString(36)}`,
      userId: derivedUid,
      email: cleanEmail,
      nickname: params.nickname || cleanEmail.split('@')[0] || '사용자',
      provider: params.provider,
      maskedToken: `moa_rt_${randHead}****${randTail}`,
      issuedAt: formatDateTime(now),
      expiresAt: formatDateTime(exp),
      isActive: true,
    };

    writeJson(SESSION_STORAGE_KEY, session);
    void putIndexedDbRecord(
      SESSION_IDB_NAME,
      SESSION_IDB_VERSION,
      SESSION_IDB_STORE,
      SESSION_IDB_KEY,
      session
    );
    dispatchRuntimeEvent(RUNTIME_SESSION_CHANGED_EVENT);
    return session;
  },

  extendSession(): OfflineAuthSession | null {
    const current = this.getSession();
    if (!current) return null;
    const now = new Date();
    const exp = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const updated: OfflineAuthSession = {
      ...current,
      expiresAt: formatDateTime(exp),
      isActive: true,
    };
    writeJson(SESSION_STORAGE_KEY, updated);
    void putIndexedDbRecord(
      SESSION_IDB_NAME,
      SESSION_IDB_VERSION,
      SESSION_IDB_STORE,
      SESSION_IDB_KEY,
      updated
    );
    dispatchRuntimeEvent(RUNTIME_SESSION_CHANGED_EVENT);
    return updated;
  },

  revokeSession(): void {
    const storage = getStorage();
    if (storage) {
      try {
        storage.setItem(SESSION_STORAGE_KEY, SESSION_REVOKED_MARKER);
      } catch {
        // ignore
      }
    }
    void putIndexedDbRecord(
      SESSION_IDB_NAME,
      SESSION_IDB_VERSION,
      SESSION_IDB_STORE,
      SESSION_IDB_KEY,
      null
    );
    dispatchRuntimeEvent(RUNTIME_SESSION_CHANGED_EVENT);
  },

  subscribeSessionChange(listener: () => void): () => void {
    if (typeof window === 'undefined') return () => {};
    window.addEventListener(RUNTIME_SESSION_CHANGED_EVENT, listener);
    return () => window.removeEventListener(RUNTIME_SESSION_CHANGED_EVENT, listener);
  },
};

export const runtimeSessionTokenProvider: ISessionTokenProvider = {
  getActiveSession: () => {
    const session = runtimeOfflineSessionStorage.getSession();
    if (!session || !session.isActive) return null;
    return {
      sessionId: session.sessionId,
      userId: session.userId,
      isActive: session.isActive,
    };
  },
};

function defaultCarPreferences(): CarPreferencesState {
  return {
    vehicles: [],
    settings: {
      sync_to_day_targets: ['INSURANCE', 'LEGAL_INSPECTION'],
      auto_reconcile_duplicates: true,
      privacy_mask_plate_number: true,
    },
    maintenancePresets: [...DEFAULT_CAR_MAINTENANCE_PRESETS],
  };
}

function defaultDaySettings(): DisplaySettings {
  return {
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
  };
}

function defaultRoutinePrefs(): RoutineExtendedPreferences {
  return {
    defaultBriefingTime: '08:30',
    streakGraceDays: 0,
    mvnoDefaultMaxLines: 5,
    taxReminderDaysBefore: 3,
  };
}

function defaultOfflinePrefs(): OfflineSyncPreferences {
  return {
    autoSyncIntervalSec: 30,
    defaultConflictPolicy: 'MANUAL_CONFIRM',
  };
}

function defaultCommonPrefs(): CommonServicePreferences {
  return {
    defaultLedgerId: '',
    expenseCategoryOrder: [...DEFAULT_EXPENSE_CATEGORY_ORDER],
    mypageQuickAccountCopy: true,
    mypageProfileVisibility: 'PUBLIC_GROUP',
    notifyCar: true,
    notifyDay: true,
    notifyRoutine: true,
  };
}

function updateTreeNodesRecursively(
  nodes: ExternalAccountTreeNode[],
  updater: (node: ExternalAccountTreeNode) => ExternalAccountTreeNode | null
): ExternalAccountTreeNode[] {
  const result: ExternalAccountTreeNode[] = [];
  for (const node of nodes) {
    const nextNode = updater(node);
    if (!nextNode) continue;
    const nextChildren = nextNode.children
      ? updateTreeNodesRecursively(nextNode.children, updater)
      : undefined;
    result.push({ ...nextNode, children: nextChildren });
  }
  return result;
}

export const runtimePreferencesPort: IPreferencesPort = {
  getCarPreferences: () => readJson(PREF_KEYS.CAR, defaultCarPreferences()),
  saveCarPreferences: (next) => {
    writeJson(PREF_KEYS.CAR, next);
    dispatchRuntimeEvent(CAR_PREFS_UPDATED_EVENT);
  },

  getDayDisplaySettings: () => readJson(PREF_KEYS.DAY, defaultDaySettings()),
  saveDayDisplaySettings: (next) => {
    writeJson(PREF_KEYS.DAY, next);
    dispatchRuntimeEvent(DAY_SETTINGS_UPDATED_EVENT);
  },

  getRoutineExtendedPreferences: () => readJson(PREF_KEYS.ROUTINE, defaultRoutinePrefs()),
  saveRoutineExtendedPreferences: (next) => {
    writeJson(PREF_KEYS.ROUTINE, next);
    dispatchRuntimeEvent(ROUTINE_EXTENDED_UPDATED_EVENT);
  },

  getOfflineSyncPreferences: () => readJson(PREF_KEYS.OFFLINE, defaultOfflinePrefs()),
  saveOfflineSyncPreferences: (next) => {
    writeJson(PREF_KEYS.OFFLINE, next);
    dispatchRuntimeEvent(OFFLINE_PREFS_UPDATED_EVENT);
  },

  getCommonServicePreferences: () => readJson(PREF_KEYS.COMMON, defaultCommonPrefs()),
  saveCommonServicePreferences: (next) => {
    writeJson(PREF_KEYS.COMMON, next);
    dispatchRuntimeEvent(COMMON_PREFS_UPDATED_EVENT);
  },

  getUserBankAccounts: (userId) => {
    const all = readJson<UserBankAccount[]>(PREF_KEYS.BANK_ACCOUNTS, []);
    if (!userId) return all;
    return all.filter((acc) => acc.userId === userId);
  },
  saveUserBankAccounts: (accounts, userId) => {
    const maskedIncoming = accounts.map((acc) => ({
      ...acc,
      accountNo: maskAccountNumber(acc.accountNo),
    }));
    if (!userId) {
      writeJson(PREF_KEYS.BANK_ACCOUNTS, maskedIncoming);
      return;
    }
    const existingOther = readJson<UserBankAccount[]>(PREF_KEYS.BANK_ACCOUNTS, []).filter(
      (acc) => acc.userId !== userId
    );
    writeJson(PREF_KEYS.BANK_ACCOUNTS, [...existingOther, ...maskedIncoming]);
  },
  getCurrentUserDefaultAccount: (userId) => {
    const list = runtimePreferencesPort.getUserBankAccounts(userId);
    return list.find((a) => a.isDefault) || list[0] || null;
  },

  getLedgerAllowanceMembers: (ledgerId) => {
    const map = readJson<Record<string, ReturnType<IPreferencesPort['getLedgerAllowanceMembers']>>>(
      PREF_KEYS.ALLOWANCE_MEMBERS,
      {}
    );
    if (!ledgerId) return Object.values(map).flat();
    return map[ledgerId] || [];
  },
  saveLedgerAllowanceMembers: (ledgerId, members) => {
    const map = readJson<Record<string, typeof members>>(PREF_KEYS.ALLOWANCE_MEMBERS, {});
    writeJson(PREF_KEYS.ALLOWANCE_MEMBERS, { ...map, [ledgerId]: members });
  },
  getMemberAllowanceAccount: (ledgerId, memberIdOrName) => {
    const members = runtimePreferencesPort.getLedgerAllowanceMembers(ledgerId);
    const found = members.find(
      (m) => m.memberId === memberIdOrName || m.memberName === memberIdOrName
    );
    if (!found) {
      return { hasAccount: false, paymentMethod: 'CASH', isAllowanceTarget: false };
    }
    return {
      hasAccount: Boolean(found.representativeAccount),
      account: found.representativeAccount,
      paymentMethod: found.paymentMethod,
      isAllowanceTarget: found.isAllowanceTarget,
    };
  },

  getDashboardModules: (): DashboardModuleConfig[] =>
    readJson<DashboardModuleConfig[]>(DASHBOARD_STORAGE_KEY, [...DASHBOARD_DEFAULT_MODULES]),
  saveDashboardModules: (modules) => {
    writeJson(DASHBOARD_STORAGE_KEY, modules);
    dispatchRuntimeEvent(DASHBOARD_UPDATED_EVENT);
  },
  getDashboardPreset: (): DashboardPreset =>
    readJson<DashboardPreset>(DASHBOARD_PRESET_STORAGE_KEY, 'DEFAULT'),
  saveDashboardPreset: (preset) => {
    writeJson(DASHBOARD_PRESET_STORAGE_KEY, preset);
    const reordered = applyDashboardPreset(preset, runtimePreferencesPort.getDashboardModules());
    runtimePreferencesPort.saveDashboardModules(reordered);
  },
  resetDashboardConfig: () => {
    const resetModules = [...DASHBOARD_DEFAULT_MODULES];
    writeJson(DASHBOARD_PRESET_STORAGE_KEY, 'DEFAULT');
    runtimePreferencesPort.saveDashboardModules(resetModules);
    return resetModules;
  },

  getExternalAccountTreeNodes: () =>
    readJson<ExternalAccountTreeNode[]>(PREF_KEYS.EXT_TREE, DEFAULT_EXT_TREE),
  getExternalAccounts: () => readJson<ExternalTransactionAccount[]>(PREF_KEYS.EXT_ACCOUNTS, []),
  searchExternalAccounts: (query, folderId = 'root') => {
    const q = query.trim().toLowerCase();
    const list = runtimePreferencesPort
      .getExternalAccounts()
      .filter((acc) => folderId === 'root' || acc.folderId === folderId);
    if (!q) return list;
    return list.filter(
      (acc) =>
        acc.accountHolder.toLowerCase().includes(q) ||
        acc.bankName.toLowerCase().includes(q) ||
        acc.accountNo.includes(q)
    );
  },
  addExternalTreeNode: (parentId, name, icon = '📁') => {
    const tree = runtimePreferencesPort.getExternalAccountTreeNodes();
    const newNode: ExternalAccountTreeNode = {
      id: `folder-${Date.now()}`,
      name,
      icon,
      parentId,
      children: [],
    };
    const next = updateTreeNodesRecursively(tree, (node) =>
      node.id === parentId
        ? { ...node, children: [...(node.children || []), newNode] }
        : node
    );
    writeJson(PREF_KEYS.EXT_TREE, next);
    return next;
  },
  updateExternalTreeNode: (nodeId, newName) => {
    const next = updateTreeNodesRecursively(
      runtimePreferencesPort.getExternalAccountTreeNodes(),
      (node) => (node.id === nodeId ? { ...node, name: newName } : node)
    );
    writeJson(PREF_KEYS.EXT_TREE, next);
    return next;
  },
  deleteExternalTreeNode: (nodeId) => {
    if (nodeId === 'root') {
      return { success: false, reason: '루트 폴더는 삭제할 수 없습니다.' };
    }
    const next = updateTreeNodesRecursively(
      runtimePreferencesPort.getExternalAccountTreeNodes(),
      (node) => (node.id === nodeId ? null : node)
    );
    writeJson(PREF_KEYS.EXT_TREE, next);
    return { success: true };
  },
  moveExternalTreeNode: () => runtimePreferencesPort.getExternalAccountTreeNodes(),
  addExternalAccount: (data) => {
    const created: ExternalTransactionAccount = {
      ...data,
      id: `ext-${Date.now()}`,
      usageCount: 1,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    const next = [created, ...runtimePreferencesPort.getExternalAccounts()];
    writeJson(PREF_KEYS.EXT_ACCOUNTS, next);
    return created;
  },
  updateExternalAccount: (updatedAcc) => {
    const next = runtimePreferencesPort
      .getExternalAccounts()
      .map((acc) => (acc.id === updatedAcc.id ? updatedAcc : acc));
    writeJson(PREF_KEYS.EXT_ACCOUNTS, next);
  },
  deleteExternalAccount: (id) => {
    const next = runtimePreferencesPort.getExternalAccounts().filter((acc) => acc.id !== id);
    writeJson(PREF_KEYS.EXT_ACCOUNTS, next);
  },

  subscribePreferencesUpdated: (channel, listener) => {
    if (typeof window === 'undefined') return () => {};
    const eventName = CHANNEL_EVENT_MAP[channel];
    window.addEventListener(eventName, listener);
    return () => window.removeEventListener(eventName, listener);
  },

  getAuthSecurityConfig: () => ({ ...DEFAULT_AUTH_SECURITY_CONFIG }),
  getNotificationMatrix: () => ({ ...DEFAULT_NOTIFICATION_MATRIX }),
  getRetentionPolicy: () => ({ ...DEFAULT_RETENTION_POLICY }),
};

export const runtimeOfflineSyncPreferencesProvider: IOfflineSyncPreferencesProvider = {
  getPreferences: () => runtimePreferencesPort.getOfflineSyncPreferences(),
  subscribePreferencesChange: (listener) =>
    runtimePreferencesPort.subscribePreferencesUpdated('OFFLINE', listener),
};

const GAME_KEYS = {
  SYSTEM_STORES: 'moabogo_system_stores_pool',
  USER_STORES: 'moabogo_user_stores_v1',
  USER_CUSTOM_STORES: 'moabogo_user_custom_stores_v1',
  USER_LADDER_PRESETS: 'moabogo_user_personal_ladder_presets_v1',
  USER_ROULETTE_PRESETS: 'moabogo_user_personal_roulette_presets_v1',
} as const;

export const runtimeGamePresetPort: IGamePresetPort = {
  getSystemStorePool: () => {
    const stored = readJson<StorePreset[]>(GAME_KEYS.SYSTEM_STORES, []);
    if (Array.isArray(stored) && stored.length > 0) {
      return stored;
    }
    return PUBLIC_DEFAULT_STORE_CATALOG;
  },
  getUserStorePreference: () =>
    readJson<UserStorePreference>(GAME_KEYS.USER_STORES, {
      selectedStoreId: 'sys_store_pluscafe_45f',
      myStoreIds: ['sys_store_pluscafe_45f', 'sys_store_yeouido_jinjin'],
    }),
  saveUserStorePreference: (pref) => {
    writeJson(GAME_KEYS.USER_STORES, pref);
  },
  getUserCustomStores: () => readJson<StorePreset[]>(GAME_KEYS.USER_CUSTOM_STORES, []),
  saveUserCustomStores: (stores) => {
    writeJson(GAME_KEYS.USER_CUSTOM_STORES, stores);
  },
  getAllAvailableStorePool: () => [
    ...runtimeGamePresetPort.getSystemStorePool(),
    ...runtimeGamePresetPort.getUserCustomStores(),
  ],
  getUserPersonalLadderPresets: () =>
    readJson<UserLadderPreset[]>(GAME_KEYS.USER_LADDER_PRESETS, []),
  saveUserPersonalLadderPresets: (presets) => {
    writeJson(GAME_KEYS.USER_LADDER_PRESETS, presets);
  },
  getUserPersonalRoulettePresets: () =>
    readJson<UserRoulettePreset[]>(GAME_KEYS.USER_ROULETTE_PRESETS, []),
  saveUserPersonalRoulettePresets: (presets) => {
    writeJson(GAME_KEYS.USER_ROULETTE_PRESETS, presets);
  },
  copySystemLadderPresetsToUser: (systemPresets: LadderGoalPreset[], targetSystemIds: string[]) => {
    const current = runtimeGamePresetPort.getUserPersonalLadderPresets();
    const now = new Date().toISOString().slice(0, 10);
    const additions: UserLadderPreset[] = systemPresets
      .filter((p) => targetSystemIds.includes(p.id))
      .map((p) => ({
        ...p,
        id: `user_ladder_${p.id}_${Date.now()}`,
        isCustomCreated: false,
        importedFromSystemId: p.id,
        createdAt: now,
      }));
    const next = [...additions, ...current];
    runtimeGamePresetPort.saveUserPersonalLadderPresets(next);
    return next;
  },
  copySystemRoulettePresetsToUser: (systemPresets: RoulettePreset[], targetSystemIds: string[]) => {
    const current = runtimeGamePresetPort.getUserPersonalRoulettePresets();
    const now = new Date().toISOString().slice(0, 10);
    const additions: UserRoulettePreset[] = systemPresets
      .filter((p) => targetSystemIds.includes(p.id))
      .map((p) => ({
        ...p,
        id: `user_roulette_${p.id}_${Date.now()}`,
        isCustomCreated: false,
        importedFromSystemId: p.id,
        createdAt: now,
      }));
    const next = [...additions, ...current];
    runtimeGamePresetPort.saveUserPersonalRoulettePresets(next);
    return next;
  },
};

const GOV_KEYS = {
  AUTH_SECURITY: 'moabogo_gov_auth_security_v1',
  NOTIFICATION_MATRIX: 'moabogo_gov_notification_matrix_v1',
  RETENTION_POLICY: 'moabogo_gov_retention_policy_v1',
  FINANCIAL_COMPLIANCE: 'moabogo_gov_financial_compliance_v1',
  MANAGED_MENUS: 'moabogo_gov_managed_menus_v1',
  MANAGED_SCREENS: 'moabogo_gov_managed_screens_v1',
  MANAGED_ROLES: 'moabogo_gov_managed_roles_v1',
  MANAGED_TERMS: 'moabogo_gov_managed_terms_v1',
  MASTER_DETAIL_CODES: 'moabogo_gov_master_detail_codes_v1',
  LADDER_PRESETS: 'moabogo_system_ladder_presets_pool',
  ROULETTE_PRESETS: 'moabogo_system_roulette_presets_pool',
} as const;

export const runtimeGovernancePort: IGovernancePort = {
  getAuthSecurityConfig: () =>
    readJson<SystemAuthSecurityConfig>(GOV_KEYS.AUTH_SECURITY, { ...DEFAULT_AUTH_SECURITY_CONFIG }),
  saveAuthSecurityConfig: (config) => {
    writeJson(GOV_KEYS.AUTH_SECURITY, config);
  },
  getNotificationMatrix: () =>
    readJson<SystemNotificationMatrix>(GOV_KEYS.NOTIFICATION_MATRIX, {
      ...DEFAULT_NOTIFICATION_MATRIX,
    }),
  saveNotificationMatrix: (matrix) => {
    writeJson(GOV_KEYS.NOTIFICATION_MATRIX, matrix);
  },
  getRetentionPolicy: () =>
    readJson<SystemRetentionPolicy>(GOV_KEYS.RETENTION_POLICY, { ...DEFAULT_RETENTION_POLICY }),
  saveRetentionPolicy: (policy) => {
    writeJson(GOV_KEYS.RETENTION_POLICY, policy);
  },
  getFinancialCompliance: () =>
    readJson<SystemFinancialCompliance>(GOV_KEYS.FINANCIAL_COMPLIANCE, {
      ...DEFAULT_FINANCIAL_COMPLIANCE,
    }),
  saveFinancialCompliance: (config) => {
    writeJson(GOV_KEYS.FINANCIAL_COMPLIANCE, config);
  },
  listManagedMenus: () => readJson<MenuItem[]>(GOV_KEYS.MANAGED_MENUS, []),
  saveManagedMenus: (menus) => {
    writeJson(GOV_KEYS.MANAGED_MENUS, menus);
  },
  listManagedScreens: () => readJson<ScreenItem[]>(GOV_KEYS.MANAGED_SCREENS, []),
  saveManagedScreens: (screens) => {
    writeJson(GOV_KEYS.MANAGED_SCREENS, screens);
  },
  listManagedRoles: () => readJson<RoleGroupItem[]>(GOV_KEYS.MANAGED_ROLES, []),
  saveManagedRoles: (roles) => {
    writeJson(GOV_KEYS.MANAGED_ROLES, roles);
  },
  listManagedUsers: () => [],
  saveManagedUsers: () => {},
  listManagedTerms: () => readJson<TermsDocument[]>(GOV_KEYS.MANAGED_TERMS, []),
  saveManagedTerms: (terms) => {
    writeJson(GOV_KEYS.MANAGED_TERMS, terms);
  },
  listMasterDetailCodes: () => readJson<MasterDetailCode[]>(GOV_KEYS.MASTER_DETAIL_CODES, []),
  saveMasterDetailCodes: (codes) => {
    writeJson(GOV_KEYS.MASTER_DETAIL_CODES, codes);
  },
  getSystemStorePool: () => runtimeGamePresetPort.getSystemStorePool(),
  saveSystemStorePool: (stores) => {
    writeJson(GAME_KEYS.SYSTEM_STORES, stores);
  },
  listSystemLadderPresets: () => {
    const stored = readJson<LadderGoalPreset[]>(GOV_KEYS.LADDER_PRESETS, []);
    return Array.isArray(stored) && stored.length > 0 ? stored : PUBLIC_DEFAULT_LADDER_PRESETS;
  },
  saveSystemLadderPresets: (presets) => {
    writeJson(GOV_KEYS.LADDER_PRESETS, presets);
  },
  listSystemRoulettePresets: () => {
    const stored = readJson<RoulettePreset[]>(GOV_KEYS.ROULETTE_PRESETS, []);
    return Array.isArray(stored) && stored.length > 0 ? stored : PUBLIC_DEFAULT_ROULETTE_PRESETS;
  },
  saveSystemRoulettePresets: (presets) => {
    writeJson(GOV_KEYS.ROULETTE_PRESETS, presets);
  },
  listSystemNotices: () => [],
  saveSystemNotices: () => {},
};

/**
 * 프로덕션 및 API_ONLY 전용 순수 런타임 저장소 어댑터를 services DI 포트에 등록
 */
export function registerRuntimeAdapters(): void {
  registerSessionTokenProvider(runtimeSessionTokenProvider);
  configureSyncEnginePorts({
    queueStorage: runtimeOfflineQueueStorage,
    preferencesProvider: runtimeOfflineSyncPreferencesProvider,
  });
  configureOfflineRepositoryPorts({
    queueStorage: runtimeOfflineQueueStorage,
    sessionStorage: runtimeOfflineSessionStorage,
  });
  configurePreferencesPort(runtimePreferencesPort);
  configureGamePresetPort(runtimeGamePresetPort);
  configureGovernancePort(runtimeGovernancePort);
}
