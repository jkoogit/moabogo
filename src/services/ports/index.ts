// ============================================================================
// src/services/ports/index.ts
// Repository·세션·오프라인 큐·설정 저장소 순수 포트 인터페이스 (WP-02 DI 경계)
// - 오직 src/contracts 및 repositoryContract에만 의존 (src/sample/* 의존 0건)
// ============================================================================

import type {
  CarInsurancePreset,
  CarPreferencesState,
  CommonServicePreferences,
  DashboardModuleConfig,
  DashboardPreset,
  DisplaySettings,
  DuplicateExpenseCandidate,
  DutyCategory,
  DutyExecutionLog,
  DutyInvitation,
  ExternalAccountTreeNode,
  ExternalTransactionAccount,
  GoalItem,
  LadderGoalPreset,
  Ledger,
  LedgerAllowanceMember,
  ManagedUser,
  MasterDetailCode,
  MenuItem,
  MoaDayScheduleCandidate,
  MoaDuty,
  OfflineAuthProvider,
  OfflineAuthSession,
  OfflineQueueItem,
  OfflineSyncPreferences,
  RepresentativeAccountInfo,
  RoleGroupItem,
  RoulettePreset,
  RoutineExtendedPreferences,
  RoutineItem,
  ScreenItem,
  StorePreset,
  SubstituteSettlementItem,
  SystemAuthSecurityConfig,
  SystemFinancialCompliance,
  SystemNoticeItem,
  SystemNotificationMatrix,
  SystemRetentionPolicy,
  TermsDocument,
  Transaction,
  UserBankAccount,
  UserLadderPreset,
  UserRoulettePreset,
  UserStorePreference,
  VehicleLog,
  VehicleMaintenanceRule,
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

/** [설정 변경 구독 채널] 화면 간 실시간 설정 동기화 채널 식별자 */
export type PreferenceUpdateChannel =
  | 'CAR'
  | 'DAY'
  | 'ROUTINE'
  | 'OFFLINE'
  | 'COMMON'
  | 'DASHBOARD';

/** [전 서비스 설정 저장소 포트] 사용자 설정·계좌·대시보드·거버넌스 조회/저장 포트 */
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
  getCurrentUserDefaultAccount(userId?: string): UserBankAccount | null;
  getLedgerAllowanceMembers(ledgerId?: string): LedgerAllowanceMember[];
  saveLedgerAllowanceMembers(ledgerId: string, members: LedgerAllowanceMember[]): void;
  getMemberAllowanceAccount(
    ledgerId: string,
    memberIdOrName: string
  ): {
    hasAccount: boolean;
    account?: RepresentativeAccountInfo;
    paymentMethod: 'ACCOUNT' | 'CASH';
    isAllowanceTarget: boolean;
  };
  getDashboardModules(): DashboardModuleConfig[];
  saveDashboardModules(modules: DashboardModuleConfig[]): void;
  getDashboardPreset(): DashboardPreset;
  saveDashboardPreset(preset: DashboardPreset): void;
  resetDashboardConfig(): DashboardModuleConfig[];
  getExternalAccountTreeNodes(): ExternalAccountTreeNode[];
  getExternalAccounts(): ExternalTransactionAccount[];
  searchExternalAccounts(query: string, folderId?: string): ExternalTransactionAccount[];
  addExternalTreeNode(parentId: string, name: string, icon?: string): ExternalAccountTreeNode[];
  updateExternalTreeNode(nodeId: string, newName: string): ExternalAccountTreeNode[];
  deleteExternalTreeNode(nodeId: string): { success: boolean; reason?: string };
  moveExternalTreeNode(
    draggedId: string,
    targetId: string,
    position: 'inside' | 'before' | 'after'
  ): ExternalAccountTreeNode[];
  addExternalAccount(
    data: Omit<ExternalTransactionAccount, 'id' | 'createdAt' | 'usageCount'>
  ): ExternalTransactionAccount;
  updateExternalAccount(updatedAcc: ExternalTransactionAccount): void;
  deleteExternalAccount(id: string): void;
  subscribePreferencesUpdated(
    channel: PreferenceUpdateChannel,
    listener: () => void
  ): () => void;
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

/** [모아목표 로컬 Mock 어댑터 포트] LOCAL_ONLY / 폴백 모드 전용 목표 조회 계약 */
export interface IGoalLocalAdapter {
  listGoals(): GoalItem[];
  getGoalById(id: string): GoalItem | null;
}

/** [모아부릉 로컬 Mock 어댑터 포트] 차량 운행이력·정비규칙·중복지출·모아데이 일정 풀 계약 */
export interface ICarLocalAdapter {
  listVehicleLogs(): VehicleLog[];
  listMaintenanceRules(): VehicleMaintenanceRule[];
  listDuplicateCandidates(): DuplicateExpenseCandidate[];
  listDaySchedulePool(): MoaDayScheduleCandidate[];
  getInsurancePreset(): CarInsurancePreset;
  getPaymentTargetDetails(): Record<string, string[]>;
}

/** [모아루틴 로컬 Mock 어댑터 포트] 4대 루틴 초기 목록 계약 */
export interface IRoutineLocalAdapter {
  listRoutines(): RoutineItem[];
}

/** [모아당번 로컬 Mock 어댑터 포트] 당번·카테고리·이력·정산·초대 조회 계약 */
export interface IDutyLocalAdapter {
  listDuties(): MoaDuty[];
  listDutyCategories(): DutyCategory[];
  listDutyLogs(): DutyExecutionLog[];
  listSubstituteSettlements(): SubstituteSettlementItem[];
  listInvitations(): DutyInvitation[];
}

/** [게임·매장 프리셋 포트] 시스템 매장 풀 및 사용자 개인화 프리셋 CRUD 계약 */
export interface IGamePresetPort {
  getSystemStorePool(): StorePreset[];
  getUserStorePreference(): UserStorePreference;
  saveUserStorePreference(pref: UserStorePreference): void;
  getUserCustomStores(): StorePreset[];
  saveUserCustomStores(stores: StorePreset[]): void;
  getAllAvailableStorePool(): StorePreset[];
  getUserPersonalLadderPresets(): UserLadderPreset[];
  saveUserPersonalLadderPresets(presets: UserLadderPreset[]): void;
  getUserPersonalRoulettePresets(): UserRoulettePreset[];
  saveUserPersonalRoulettePresets(presets: UserRoulettePreset[]): void;
  copySystemLadderPresetsToUser(
    systemPresets: LadderGoalPreset[],
    targetSystemIds: string[]
  ): UserLadderPreset[];
  copySystemRoulettePresetsToUser(
    systemPresets: RoulettePreset[],
    targetSystemIds: string[]
  ): UserRoulettePreset[];
}

/** [시스템 거버넌스 포트] 인증·알림·보존·컴플라이언스·RBAC·약관·마스터코드·공지·게임풀 R/W 계약 */
export interface IGovernancePort {
  getAuthSecurityConfig(): SystemAuthSecurityConfig;
  saveAuthSecurityConfig(config: SystemAuthSecurityConfig): void;
  getNotificationMatrix(): SystemNotificationMatrix;
  saveNotificationMatrix(matrix: SystemNotificationMatrix): void;
  getRetentionPolicy(): SystemRetentionPolicy;
  saveRetentionPolicy(policy: SystemRetentionPolicy): void;
  getFinancialCompliance(): SystemFinancialCompliance;
  saveFinancialCompliance(config: SystemFinancialCompliance): void;
  listManagedMenus(): MenuItem[];
  saveManagedMenus(menus: MenuItem[]): void;
  listManagedScreens(): ScreenItem[];
  saveManagedScreens(screens: ScreenItem[]): void;
  listManagedRoles(): RoleGroupItem[];
  saveManagedRoles(roles: RoleGroupItem[]): void;
  listManagedUsers(): ManagedUser[];
  saveManagedUsers(users: ManagedUser[]): void;
  listManagedTerms(): TermsDocument[];
  saveManagedTerms(terms: TermsDocument[]): void;
  listMasterDetailCodes(): MasterDetailCode[];
  saveMasterDetailCodes(codes: MasterDetailCode[]): void;
  getSystemStorePool(): StorePreset[];
  saveSystemStorePool(stores: StorePreset[]): void;
  listSystemLadderPresets(): LadderGoalPreset[];
  saveSystemLadderPresets(presets: LadderGoalPreset[]): void;
  listSystemRoulettePresets(): RoulettePreset[];
  saveSystemRoulettePresets(presets: RoulettePreset[]): void;
  listSystemNotices(): SystemNoticeItem[];
  saveSystemNotices(notices: SystemNoticeItem[]): void;
}
