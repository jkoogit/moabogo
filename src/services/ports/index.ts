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
  LedgerBindingOption,
  LedgerRole,
  LedgerType,
  ManagedUser,
  MasterDetailCode,
  MenuItem,
  MoaDayScheduleCandidate,
  MoaDuty,
  OcrEngineType,
  OcrLineItem,
  OcrTaskStatus,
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
  StandaloneEvent,
  StandaloneEventType,
  StorePreset,
  SubstituteSettlementItem,
  SystemAuthSecurityConfig,
  SystemFinancialCompliance,
  SystemNoticeItem,
  SystemNotificationMatrix,
  SystemRetentionPolicy,
  TermsDocument,
  Transaction,
  TransactionType,
  UserBankAccount,
  UserLadderPreset,
  UserRoulettePreset,
  UserStorePreference,
  VehicleLog,
  VehicleMaintenanceRule,
} from '../../contracts';
import type { RepositoryContext } from '../repositories/repositoryContract';
import type { SyncExecutionSummary } from '../syncEngine';

/** [가계부 DTO] 프론트엔드 camelCase 직렬화 가계부 데이터 전송 객체 (FND-03-01) */
export interface LedgerDto {
  ledgerId: string;
  ownerId: string;
  ledgerName: string;
  ledgerType: LedgerType;
  isInstance?: boolean;
  role?: LedgerRole;
  createdAt: string;
}

/** [가계부 생성 입력] 신규 가계부 개설 요청 DTO (FND-03-01) */
export interface CreateLedgerInput {
  ledgerName: string;
  ledgerType: LedgerType;
  isInstance?: boolean;
}

/** [거래 DTO] 프론트엔드 camelCase 직렬화 거래 원장 데이터 전송 객체 (FND-03-01) */
export interface TransactionDto {
  transactionId: string;
  ledgerId: string;
  userId: string;
  transactionType: TransactionType;
  amount: number;
  merchantName: string;
  categoryName: string;
  transactionDate: string;
  isAssetTransfer: boolean;
  createdAt: string;
  note?: string;
}

/** [거래 생성 입력] 신규 거래 기장 요청 DTO (FND-03-01) */
export interface CreateTransactionInput {
  transactionType: TransactionType;
  amount: number;
  merchantName: string;
  categoryName: string;
  transactionDate: string;
  isAssetTransfer: boolean;
  note?: string;
  force?: boolean;
}

/** [정산 이벤트 참여자 입력 DTO] */
export interface SettleEventParticipantInput {
  name: string;
  isGuest: boolean;
  userId?: string;
}

/** [정산 이벤트 생성 입력 DTO] */
export interface SettleEventInput {
  eventType: StandaloneEventType;
  eventTitle: string;
  totalAmount: number;
  participants: SettleEventParticipantInput[];
  bindingOption: LedgerBindingOption;
}

/** [모아게임(독립 이벤트) 참여자 camelCase DTO] */
export interface StandaloneEventParticipantDto {
  participantId: string;
  userId?: string;
  name: string;
  isGuest: boolean;
  amountDue: number;
  isSettled: boolean;
  isMapped: boolean;
}

/** [모아게임(독립 이벤트) camelCase DTO] */
export interface StandaloneEventDto {
  eventId: string;
  createdBy: string;
  eventType: StandaloneEventType;
  eventTitle: string;
  totalAmount: number;
  bindingOption: LedgerBindingOption;
  hasGuests: boolean;
  createdAt: string;
  participants: StandaloneEventParticipantDto[];
}

/** [OCR 업로드 입력 DTO] */
export interface OcrUploadInput {
  imageName: string;
  imageBase64?: string;
  userOcrKey?: string;
}

/** [OCR 업로드 응답 DTO] */
export interface OcrUploadResponseDto {
  taskId: string;
  status: string;
  message?: string;
}

/** [OCR 추출 결과 camelCase DTO] */
export interface OcrResultDto {
  merchantName: string;
  amount: number;
  transactionDate: string;
  items?: OcrLineItem[];
  isValidated: boolean;
  flaggedFields: string[];
  engineUsed: OcrEngineType;
}

/** [OCR 작업 camelCase DTO] */
export interface OcrTaskDto {
  taskId: string;
  userId: string;
  imageHash: string;
  status: OcrTaskStatus;
  ocrResult?: OcrResultDto;
  retryCount: number;
  createdAt: string;
  updatedAt: string;
}

/** [세션 토큰 공급자 포트] ApiClient가 인증 헤더를 주입받기 위한 포트 */
export interface ISessionTokenProvider {
  /** 현재 활성 오프라인/로컬 세션 토큰 요약 반환 */
  getActiveSession(): Pick<OfflineAuthSession, 'sessionId' | 'userId' | 'isActive'> | null;
  /** 실 DB JWT 액세스 토큰 반환 (존재 시 Bearer 우선 사용) */
  getAccessToken?(): string | null;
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

/** [가계부 Repository 포트] 화면/훅이 의존하는 가계부 추상 계약 (FND-03-01) */
export interface ILedgerRepository {
  listLedgers(ctx?: RepositoryContext): Promise<LedgerDto[]>;
  createLedger(input: CreateLedgerInput, ctx?: RepositoryContext): Promise<LedgerDto>;
  listTransactions(ledgerId: string, ctx?: RepositoryContext): Promise<TransactionDto[]>;
  createTransaction(ledgerId: string, input: CreateTransactionInput, ctx?: RepositoryContext): Promise<TransactionDto>;
  deleteTransaction(transactionId: string, ctx?: RepositoryContext): Promise<{ success: boolean; deletedId: string }>;
}

/** [모아부릉 Repository 포트] 차량 운행·정비·중복지출·모아데이 일정 조회 추상 계약 (FND-03-02 / WP-07) */
export interface ICarRepository {
  listVehicleLogs(ctx?: RepositoryContext): VehicleLog[];
  fetchVehicleLogs(ctx?: RepositoryContext): Promise<VehicleLog[]>;
  listMaintenanceRules(ctx?: RepositoryContext): VehicleMaintenanceRule[];
  listDuplicateCandidates(ctx?: RepositoryContext): DuplicateExpenseCandidate[];
  listDaySchedulePool(ctx?: RepositoryContext): MoaDayScheduleCandidate[];
  getInsurancePreset(ctx?: RepositoryContext): CarInsurancePreset | null;
  getPaymentTargetDetails(ctx?: RepositoryContext): Record<string, string[]>;
}

/** [모아당번 Repository 포트] 당번·카테고리·로그·상계정산·초대 조회 및 인증 제출 추상 계약 (FND-03-02 / WP-07) */
export interface IDutyRepository {
  listDuties(ctx?: RepositoryContext): MoaDuty[];
  fetchDuties(ctx?: RepositoryContext): Promise<MoaDuty[]>;
  submitDutyProof(
    dutyId: string,
    input: { memo?: string; photoUrl?: string; executedAt?: string },
    ctx?: RepositoryContext
  ): Promise<Record<string, unknown>>;
  listDutyCategories(ctx?: RepositoryContext): DutyCategory[];
  listDutyLogs(ctx?: RepositoryContext): DutyExecutionLog[];
  listSubstituteSettlements(ctx?: RepositoryContext): SubstituteSettlementItem[];
  listInvitations(ctx?: RepositoryContext): DutyInvitation[];
}

/** [모아루틴 Repository 포트] 4대 루틴 목록 조회 추상 계약 (FND-03-02 / WP-07) */
export interface IRoutineRepository {
  listRoutines(ctx?: RepositoryContext): RoutineItem[];
  fetchRoutines(ctx?: RepositoryContext): Promise<RoutineItem[]>;
}

export interface CreateGoalInput {
  title: string;
  category: string;
  startDate?: string;
  endDate?: string;
  targetValue: number;
  unit?: string;
  fixedRule?: string;
  memberName?: string;
}

export interface AddGoalLogInput {
  goalMemberId?: string;
  recordedValue: number;
  executedDate?: string;
  memo?: string;
}

/** [모아목표 Repository 포트] 목표 목록·생성·실천기록 추상 계약 (FND-03-02 / WP-07) */
export interface IGoalRepository {
  listGoals(ctx?: RepositoryContext): GoalItem[];
  fetchGoals(ctx?: RepositoryContext): Promise<GoalItem[]>;
  getGoalById(id: string, ctx?: RepositoryContext): GoalItem | null;
  createGoal(input: CreateGoalInput, ctx?: RepositoryContext): Promise<GoalItem>;
  addGoalLog(
    goalId: string,
    input: AddGoalLogInput,
    ctx?: RepositoryContext
  ): Promise<Record<string, unknown>>;
}

export interface RequestAllowanceInput {
  amount: number;
  reason: string;
  requesterName?: string;
  requesterUserId?: string;
}

export interface CreateLoanInput {
  borrowerName: string;
  amount: number;
  dueDate: string;
  note?: string;
  ledgerId?: string;
}

/** [금융/정산·OCR Repository 포트] 정산 이벤트, OCR 2단계 파이프라인, 당번·용돈·대여 원격 조회/처리 추상 계약 (FND-03-02) */
export interface IFinanceRepository {
  listEvents(ctx?: RepositoryContext): Promise<StandaloneEventDto[]>;
  settleEvent(input: SettleEventInput, ctx?: RepositoryContext): Promise<StandaloneEventDto>;
  linkEventToLedger(
    eventId: string,
    ledgerId?: string,
    ctx?: RepositoryContext
  ): Promise<Record<string, unknown>>;
  uploadOcrReceipt(
    input: OcrUploadInput,
    ctx?: RepositoryContext
  ): Promise<OcrUploadResponseDto>;
  getOcrTask(taskId: string, ctx?: RepositoryContext): Promise<OcrTaskDto>;
  updateUserOcrKey(
    personalOcrKey: string,
    ctx?: RepositoryContext
  ): Promise<{ success: boolean; personalOcrKey: string }>;
  listDuties<T = Record<string, unknown>>(ctx?: RepositoryContext): Promise<T[]>;
  listAllowances<T = Record<string, unknown>>(ctx?: RepositoryContext): Promise<T[]>;
  requestAllowance<T = Record<string, unknown>>(
    input: RequestAllowanceInput,
    ctx?: RepositoryContext
  ): Promise<T>;
  payAllowance<T = Record<string, unknown>>(
    allowanceId: string,
    paymentMethod: string,
    ctx?: RepositoryContext
  ): Promise<T>;
  listLoans<T = Record<string, unknown>>(ctx?: RepositoryContext): Promise<T[]>;
  createLoan<T = Record<string, unknown>>(
    input: CreateLoanInput,
    ctx?: RepositoryContext
  ): Promise<T>;
  repayLoan<T = Record<string, unknown>>(
    loanId: string,
    input: { amount: number; note?: string },
    ctx?: RepositoryContext
  ): Promise<T>;
}

/** [오프라인 동기화/인증 Repository 포트] 대기열 관리, 충돌 해결, 즉시 동기화, 세션 관리 추상 계약 (FND-03-02) */
export interface IOfflineRepository {
  getQueue(): OfflineQueueItem[];
  hydrateQueue(): Promise<OfflineQueueItem[]>;
  enqueueItem(
    data: Omit<OfflineQueueItem, 'id' | 'timestamp' | 'status' | 'retryCount'>
  ): OfflineQueueItem;
  clearQueue(): void;
  getPendingCount(): number;
  subscribeQueueChange(listener: () => void): () => void;
  syncNow(options?: {
    conflictPolicy?: OfflineSyncPreferences['defaultConflictPolicy'];
    forceOfflineFallback?: boolean;
  }): Promise<SyncExecutionSummary>;
  resolveConflict(itemId: string, action: 'OVERWRITE' | 'DISCARD'): Promise<OfflineQueueItem[]>;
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

/** [사용자 설정 Repository 포트] 차량·루틴·오프라인·공통 설정 및 계좌·대시보드 CRUD 추상 계약 (FND-03-02) */
export interface IPreferencesRepository extends IPreferencesPort {
  fetchUserSettings(ctx?: RepositoryContext): Promise<{
    settingId: string;
    themeModeCode: string;
    quickPriorityCode: string;
    dashboardPresetCode: string;
    dashboardLayoutJson: DashboardModuleConfig[];
    notifyPreferencesJson: Record<string, unknown>;
    favoriteStoresJson: unknown[];
    version: number;
  } | null>;
  updateUserSettings(
    patch: Partial<{
      themeModeCode: string;
      quickPriorityCode: string;
      dashboardPresetCode: string;
      dashboardLayoutJson: DashboardModuleConfig[];
      notifyPreferencesJson: Record<string, unknown>;
      favoriteStoresJson: unknown[];
      version: number;
    }>,
    ctx?: RepositoryContext,
  ): Promise<{
    settingId: string;
    themeModeCode: string;
    quickPriorityCode: string;
    dashboardPresetCode: string;
    dashboardLayoutJson: DashboardModuleConfig[];
    notifyPreferencesJson: Record<string, unknown>;
    favoriteStoresJson: unknown[];
    version: number;
  }>;
  fetchServicePreferences(
    serviceCode?: string,
    ctx?: RepositoryContext,
  ): Promise<Array<{
    preferenceId: string;
    serviceCode: string;
    preferenceJson: Record<string, unknown>;
    version: number;
  }>>;
  saveServicePreference(
    serviceCode: string,
    preferenceJson: Record<string, unknown>,
    version?: number,
    ctx?: RepositoryContext,
  ): Promise<{
    preferenceId: string;
    serviceCode: string;
    preferenceJson: Record<string, unknown>;
    version: number;
  } | null>;
  fetchUserAccounts(ctx?: RepositoryContext): Promise<Array<{
    accountId: string;
    bankCode: string;
    bankName: string;
    accountNoMasked: string;
    accountHolderName: string;
    aliasName?: string;
    isDefault: boolean;
    assignedPurposes: string[];
    version: number;
  }>>;
  createUserAccount(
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
  ): Promise<{
    accountId: string;
    bankCode: string;
    bankName: string;
    accountNoMasked: string;
    accountHolderName: string;
    aliasName?: string;
    isDefault: boolean;
    assignedPurposes: string[];
    version: number;
  }>;
  setDefaultUserAccount(accountId: string, ctx?: RepositoryContext): Promise<void>;
  revealUserAccount(
    accountId: string,
    ctx?: RepositoryContext,
  ): Promise<{ accountId: string; accountNo: string; expiresInSec: number }>;
  deleteUserAccount(accountId: string, ctx?: RepositoryContext): Promise<void>;
}

/** [게임/매장 프리셋 Repository 포트] 시스템 매장 풀 및 사다리·룰렛 프리셋 복제/조회 추상 계약 (FND-03-02) */
export interface IGamePresetRepository {
  getSystemStorePool(ctx?: RepositoryContext): StorePreset[];
  getUserStorePreference(ctx?: RepositoryContext): UserStorePreference;
  saveUserStorePreference(pref: UserStorePreference): void;
  getUserCustomStores(ctx?: RepositoryContext): StorePreset[];
  saveUserCustomStores(stores: StorePreset[]): void;
  getAllAvailableStorePool(ctx?: RepositoryContext): StorePreset[];
  getUserPersonalLadderPresets(ctx?: RepositoryContext): UserLadderPreset[];
  saveUserPersonalLadderPresets(presets: UserLadderPreset[]): void;
  getUserPersonalRoulettePresets(ctx?: RepositoryContext): UserRoulettePreset[];
  saveUserPersonalRoulettePresets(presets: UserRoulettePreset[]): void;
  copySystemLadderPresetsToUser(
    systemPresets: LadderGoalPreset[],
    targetSystemIds: string[],
    ctx?: RepositoryContext
  ): UserLadderPreset[];
  copySystemRoulettePresetsToUser(
    systemPresets: RoulettePreset[],
    targetSystemIds: string[],
    ctx?: RepositoryContext
  ): UserRoulettePreset[];
}

/** [시스템 거버넌스 Repository 포트] 인증·알림·보존·컴플라이언스·RBAC·약관·마스터코드·공지 R/W 추상 계약 (FND-03-02) */
export interface IGovernanceRepository {
  getAuthSecurityConfig(ctx?: RepositoryContext): SystemAuthSecurityConfig;
  saveAuthSecurityConfig(config: SystemAuthSecurityConfig): void;
  getNotificationMatrix(ctx?: RepositoryContext): SystemNotificationMatrix;
  saveNotificationMatrix(matrix: SystemNotificationMatrix): void;
  getRetentionPolicy(ctx?: RepositoryContext): SystemRetentionPolicy;
  saveRetentionPolicy(policy: SystemRetentionPolicy): void;
  getFinancialCompliance(ctx?: RepositoryContext): SystemFinancialCompliance;
  saveFinancialCompliance(config: SystemFinancialCompliance): void;
  listManagedMenus(ctx?: RepositoryContext): MenuItem[];
  saveManagedMenus(menus: MenuItem[]): void;
  listManagedScreens(ctx?: RepositoryContext): ScreenItem[];
  saveManagedScreens(screens: ScreenItem[]): void;
  listManagedRoles(ctx?: RepositoryContext): RoleGroupItem[];
  saveManagedRoles(roles: RoleGroupItem[]): void;
  listManagedUsers(ctx?: RepositoryContext): ManagedUser[];
  saveManagedUsers(users: ManagedUser[]): void;
  listManagedTerms(ctx?: RepositoryContext): TermsDocument[];
  saveManagedTerms(terms: TermsDocument[]): void;
  listMasterDetailCodes(ctx?: RepositoryContext): MasterDetailCode[];
  saveMasterDetailCodes(codes: MasterDetailCode[]): void;
  getSystemStorePool(ctx?: RepositoryContext): StorePreset[];
  saveSystemStorePool(stores: StorePreset[]): void;
  listSystemLadderPresets(ctx?: RepositoryContext): LadderGoalPreset[];
  saveSystemLadderPresets(presets: LadderGoalPreset[]): void;
  listSystemRoulettePresets(ctx?: RepositoryContext): RoulettePreset[];
  saveSystemRoulettePresets(presets: RoulettePreset[]): void;
  listSystemNotices(ctx?: RepositoryContext): SystemNoticeItem[];
  saveSystemNotices(notices: SystemNoticeItem[]): void;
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
