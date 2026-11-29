// ============================================================================
// src/services/repositories/offlineRepository.ts
// 오프라인 동기화 큐(IndexedDB) 및 오프라인 인증 세션 Repository 추상화 (DI 포트 경유)
// - WP-02: src/sample/data/* 직접 import 0건 달성
// ============================================================================

import type {
  OfflineAuthProvider,
  OfflineAuthSession,
  OfflineQueueItem,
  OfflineSyncPreferences,
} from '../../contracts';
import type { IOfflineQueueStorage, IOfflineRepository, IOfflineSessionStorage } from '../ports';
import { resolveSyncConflict, runOfflineSync, SyncExecutionSummary } from '../syncEngine';

const noopQueuePort: IOfflineQueueStorage = {
  getQueue: () => [],
  hydrateQueue: async () => [],
  replaceQueue: (items) => items,
  enqueueItem: (data) => ({
    ...data,
    id: `q-noop-${Date.now()}`,
    timestamp: new Date().toISOString(),
    status: 'PENDING',
    retryCount: 0,
  }),
  clearQueue: () => {},
  getPendingCount: () => 0,
  syncQueueFallback: () => ({ syncedCount: 0, conflictCount: 0, items: [] }),
  resolveConflictLocal: () => {},
  subscribeQueueChange: () => () => {},
};

const noopSessionPort: IOfflineSessionStorage = {
  getSession: () => null,
  hydrateSession: async () => null,
  issueSession: (params) => ({
    sessionId: `sess-noop-${Date.now()}`,
    userId: 'guest',
    email: params.email,
    nickname: params.nickname || '게스트',
    provider: params.provider,
    maskedToken: '****',
    issuedAt: new Date().toISOString(),
    expiresAt: new Date().toISOString(),
    isActive: false,
  }),
  extendSession: () => null,
  revokeSession: () => {},
  subscribeSessionChange: () => () => {},
};

let queuePort: IOfflineQueueStorage = noopQueuePort;
let sessionPort: IOfflineSessionStorage = noopSessionPort;

/** [DI 포트 등록] 오프라인 큐·세션 어댑터 주입 */
export function configureOfflineRepositoryPorts(ports: {
  queueStorage?: IOfflineQueueStorage;
  sessionStorage?: IOfflineSessionStorage;
}): void {
  if (ports.queueStorage) queuePort = ports.queueStorage;
  if (ports.sessionStorage) sessionPort = ports.sessionStorage;
}

export const offlineRepository: IOfflineRepository = {
  getQueue: (): OfflineQueueItem[] => queuePort.getQueue(),
  hydrateQueue: (): Promise<OfflineQueueItem[]> => queuePort.hydrateQueue(),
  enqueueItem: (
    data: Omit<OfflineQueueItem, 'id' | 'timestamp' | 'status' | 'retryCount'>
  ): OfflineQueueItem => queuePort.enqueueItem(data),
  clearQueue: (): void => queuePort.clearQueue(),
  getPendingCount: (): number => queuePort.getPendingCount(),
  subscribeQueueChange: (listener: () => void): (() => void) =>
    queuePort.subscribeQueueChange(listener),

  syncNow: (options?: {
    conflictPolicy?: OfflineSyncPreferences['defaultConflictPolicy'];
    forceOfflineFallback?: boolean;
  }): Promise<SyncExecutionSummary> => runOfflineSync(options),

  resolveConflict: (itemId: string, action: 'OVERWRITE' | 'DISCARD'): Promise<OfflineQueueItem[]> =>
    resolveSyncConflict(itemId, action),

  getSession: (): OfflineAuthSession | null => sessionPort.getSession(),
  hydrateSession: (): Promise<OfflineAuthSession | null> => sessionPort.hydrateSession(),
  issueSession: (params: {
    email: string;
    nickname?: string;
    provider: OfflineAuthProvider;
  }): OfflineAuthSession => sessionPort.issueSession(params),
  extendSession: (): OfflineAuthSession | null => sessionPort.extendSession(),
  revokeSession: (): void => sessionPort.revokeSession(),
  subscribeSessionChange: (listener: () => void): (() => void) =>
    sessionPort.subscribeSessionChange(listener),
};
