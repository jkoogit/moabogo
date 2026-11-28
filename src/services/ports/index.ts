// ============================================================================
// src/services/ports/index.ts
// Repository·세션·오프라인 큐·설정 저장소 순수 포트 인터페이스 (WP-02 DI 경계)
// - 오직 src/contracts 및 repositoryContract에만 의존 (src/sample/* 의존 0건)
// ============================================================================

import type {
  CarPreferencesState,
  CommonServicePreferences,
  DisplaySettings,
  Ledger,
  OfflineAuthProvider,
  OfflineAuthSession,
  OfflineQueueItem,
  OfflineSyncPreferences,
  RoutineExtendedPreferences,
  SystemAuthSecurityConfig,
  SystemNotificationMatrix,
  SystemRetentionPolicy,
  Transaction,
  UserBankAccount,
} from '../../contracts';
import type { RepositoryContext } from '../repositories/repositoryContract';

/** [세션 토큰 공급자 포트] ApiClient가 인증 헤더를 주입받기 위한 포트 */
export interface ISessionTokenProvider {
  /** 현재 활성 오프라인/로컬 세션 토큰 요약 반환 */
  getActiveSession(): Pick<OfflineAuthSession, 'sessionId' | 'userId' | 'isActive'> | null;
}

/** [오프라인 큐 저장소 포트] IndexedDB/LocalStorage 기반 대기열 어댑터 계약 */
export interface IOfflineQueueStorage {
  getQueue(): OfflineQueueItem[];
  hydrateQueue(): Promise<OfflineQueueItem[]>;
  replaceQueue(items: OfflineQueueItem[]): OfflineQueueItem[];
  enqueueItem(
    data: Omit<OfflineQueueItem, 'id' | 'timestamp' | 'status' | 'retryCount'>
  ): OfflineQueueItem;
  clearQueue(): void;
  getPendingCount(): number;
  syncQueueFallback(): { syncedCount: number; conflictCount: number; items: OfflineQueueItem[] };
  resolveConflictLocal(itemId: string, action: 'OVERWRITE' | 'DISCARD'): void;
  subscribeQueueChange(listener: () => void): () => void;
}

/** [오프라인 인증 세션 저장소 포트] 로컬 자동로그인 세션 어댑터 계약 */
export interface IOfflineSessionStorage {
  getSession(): OfflineAuthSession | null;
  hydrateSession(): Promise<OfflineAuthSession | null>;
  issueSession(params: {
    email: string;
    nickname?: string;
    provider: OfflineAuthProvider;
  }): OfflineAuthSession;
  extendSession(): OfflineAuthSession | null;
  revokeSession(): void;
  subscribeSessionChange(listener: () => void): () => void;
}

/** [오프라인 동기화 설정 공급자 포트] SyncEngine 주기·충돌 정책 조회 포트 */
export interface IOfflineSyncPreferencesProvider {
  getPreferences(): OfflineSyncPreferences;
  subscribePreferencesChange(listener: () => void): () => void;
}

/** [전 서비스 설정 저장소 포트] 사용자 설정·계좌·거버넌스 조회/저장 포트 */
export interface IPreferencesPort {
  getCarPreferences(): CarPreferencesState;
  saveCarPreferences(next: CarPreferencesState): void;
  getDayDisplaySettings(): DisplaySettings;
  saveDayDisplaySettings(next: DisplaySettings): void;
  getRoutineExtendedPreferences(): RoutineExtendedPreferences;
  saveRoutineExtendedPreferences(next: RoutineExtendedPreferences): void;
  getOfflineSyncPreferences(): OfflineSyncPreferences;
  saveOfflineSyncPreferences(next: OfflineSyncPreferences): void;
  getCommonServicePreferences(): CommonServicePreferences;
  saveCommonServicePreferences(next: CommonServicePreferences): void;
  getUserBankAccounts(userId?: string): UserBankAccount[];
  saveUserBankAccounts(accounts: UserBankAccount[], userId?: string): void;
  getAuthSecurityConfig(): SystemAuthSecurityConfig;
  getNotificationMatrix(): SystemNotificationMatrix;
  getRetentionPolicy(): SystemRetentionPolicy;
}

/** [가계부 로컬 Mock 어댑터 포트] LOCAL_ONLY 모드 전용 모크 저장소 */
export interface ILedgerLocalAdapter {
  listLedgers(): Ledger[];
  createLedger(input: { ledgerName: string; ledgerType: 'PERSONAL' | 'GROUP'; isInstance?: boolean }): Ledger;
  listTransactions(ledgerId: string): Transaction[];
}

/** [가계부 Repository 포트] 화면/훅이 의존하는 가계부 추상 계약 */
export interface ILedgerRepository {
  listLedgers(ctx?: RepositoryContext): Promise<unknown[]>;
  createLedger(input: unknown, ctx?: RepositoryContext): Promise<unknown>;
  listTransactions(ledgerId: string, ctx?: RepositoryContext): Promise<unknown[]>;
  createTransaction(ledgerId: string, input: unknown, ctx?: RepositoryContext): Promise<unknown>;
  deleteTransaction(transactionId: string, ctx?: RepositoryContext): Promise<{ success: boolean; deletedId: string }>;
}
