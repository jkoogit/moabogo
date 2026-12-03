// ============================================================================
// src/services/repositories/governanceRepository.ts
// 시스템 운영 거버넌스·RBAC·약관·마스터코드·공지·게임 기초풀 Repository (DI 포트 경유)
// - 정책 6.2: API_ONLY 또는 오프라인 상태에서는 Mock 목록 대신 [] 반환,
//   싱글톤 정책은 안전한 기본 기준선(DEFAULT_*) 반환
// ============================================================================

import type {
  LadderGoalPreset,
  ManagedUser,
  MasterDetailCode,
  MenuItem,
  RoleGroupItem,
  RoulettePreset,
  ScreenItem,
  StorePreset,
  SystemAuthSecurityConfig,
  SystemFinancialCompliance,
  SystemNoticeItem,
  SystemNotificationMatrix,
  SystemRetentionPolicy,
  TermsDocument,
} from '../../contracts';
import {
  DEFAULT_AUTH_SECURITY_CONFIG,
  DEFAULT_FINANCIAL_COMPLIANCE,
  DEFAULT_NOTIFICATION_MATRIX,
  DEFAULT_RETENTION_POLICY,
} from '../../shared/lib/governanceDefaults';
import type { IGovernancePort, IGovernanceRepository } from '../ports';
import type { RepositoryContext } from './repositoryContract';

let activeGovernancePort: IGovernancePort | null = null;

/** [DI 포트 등록] 시스템 거버넌스 어댑터 주입 */
export function configureGovernancePort(port: IGovernancePort | null): void {
  activeGovernancePort = port;
}

function canUsePort(ctx?: RepositoryContext): boolean {
  if (!activeGovernancePort) return false;
  if (ctx?.mode === 'API_ONLY' || ctx?.isOffline) return false;
  return true;
}

function canUsePublicCatalogPort(ctx?: RepositoryContext): boolean {
  if (!activeGovernancePort || ctx?.isOffline) return false;
  return true;
}

export const governanceRepository: IGovernanceRepository = {
  getAuthSecurityConfig(ctx?: RepositoryContext): SystemAuthSecurityConfig {
    if (!canUsePort(ctx)) return { ...DEFAULT_AUTH_SECURITY_CONFIG };
    return activeGovernancePort!.getAuthSecurityConfig();
  },

  saveAuthSecurityConfig(config: SystemAuthSecurityConfig): void {
    activeGovernancePort?.saveAuthSecurityConfig(config);
  },

  getNotificationMatrix(ctx?: RepositoryContext): SystemNotificationMatrix {
    if (!canUsePort(ctx)) return { ...DEFAULT_NOTIFICATION_MATRIX };
    return activeGovernancePort!.getNotificationMatrix();
  },

  saveNotificationMatrix(matrix: SystemNotificationMatrix): void {
    activeGovernancePort?.saveNotificationMatrix(matrix);
  },

  getRetentionPolicy(ctx?: RepositoryContext): SystemRetentionPolicy {
    if (!canUsePort(ctx)) return { ...DEFAULT_RETENTION_POLICY };
    return activeGovernancePort!.getRetentionPolicy();
  },

  saveRetentionPolicy(policy: SystemRetentionPolicy): void {
    activeGovernancePort?.saveRetentionPolicy(policy);
  },

  getFinancialCompliance(ctx?: RepositoryContext): SystemFinancialCompliance {
    if (!canUsePort(ctx)) return { ...DEFAULT_FINANCIAL_COMPLIANCE };
    return activeGovernancePort!.getFinancialCompliance();
  },

  saveFinancialCompliance(config: SystemFinancialCompliance): void {
    activeGovernancePort?.saveFinancialCompliance(config);
  },

  listManagedMenus(ctx?: RepositoryContext): MenuItem[] {
    if (!canUsePort(ctx)) return [];
    return activeGovernancePort!.listManagedMenus();
  },

  saveManagedMenus(menus: MenuItem[]): void {
    activeGovernancePort?.saveManagedMenus(menus);
  },

  listManagedScreens(ctx?: RepositoryContext): ScreenItem[] {
    if (!canUsePort(ctx)) return [];
    return activeGovernancePort!.listManagedScreens();
  },

  saveManagedScreens(screens: ScreenItem[]): void {
    activeGovernancePort?.saveManagedScreens(screens);
  },

  listManagedRoles(ctx?: RepositoryContext): RoleGroupItem[] {
    if (!canUsePort(ctx)) return [];
    return activeGovernancePort!.listManagedRoles();
  },

  saveManagedRoles(roles: RoleGroupItem[]): void {
    activeGovernancePort?.saveManagedRoles(roles);
  },

  listManagedUsers(ctx?: RepositoryContext): ManagedUser[] {
    if (!canUsePort(ctx)) return [];
    return activeGovernancePort!.listManagedUsers();
  },

  saveManagedUsers(users: ManagedUser[]): void {
    activeGovernancePort?.saveManagedUsers(users);
  },

  listManagedTerms(ctx?: RepositoryContext): TermsDocument[] {
    if (!canUsePort(ctx)) return [];
    return activeGovernancePort!.listManagedTerms();
  },

  saveManagedTerms(terms: TermsDocument[]): void {
    activeGovernancePort?.saveManagedTerms(terms);
  },

  listMasterDetailCodes(ctx?: RepositoryContext): MasterDetailCode[] {
    if (!canUsePort(ctx)) return [];
    return activeGovernancePort!.listMasterDetailCodes();
  },

  saveMasterDetailCodes(codes: MasterDetailCode[]): void {
    activeGovernancePort?.saveMasterDetailCodes(codes);
  },

  getSystemStorePool(ctx?: RepositoryContext): StorePreset[] {
    if (!canUsePublicCatalogPort(ctx)) return [];
    return activeGovernancePort!.getSystemStorePool();
  },

  saveSystemStorePool(stores: StorePreset[]): void {
    activeGovernancePort?.saveSystemStorePool(stores);
  },

  listSystemLadderPresets(ctx?: RepositoryContext): LadderGoalPreset[] {
    if (!canUsePublicCatalogPort(ctx)) return [];
    return activeGovernancePort!.listSystemLadderPresets();
  },

  saveSystemLadderPresets(presets: LadderGoalPreset[]): void {
    activeGovernancePort?.saveSystemLadderPresets(presets);
  },

  listSystemRoulettePresets(ctx?: RepositoryContext): RoulettePreset[] {
    if (!canUsePublicCatalogPort(ctx)) return [];
    return activeGovernancePort!.listSystemRoulettePresets();
  },

  saveSystemRoulettePresets(presets: RoulettePreset[]): void {
    activeGovernancePort?.saveSystemRoulettePresets(presets);
  },

  listSystemNotices(ctx?: RepositoryContext): SystemNoticeItem[] {
    if (!canUsePort(ctx)) return [];
    return activeGovernancePort!.listSystemNotices();
  },

  saveSystemNotices(notices: SystemNoticeItem[]): void {
    activeGovernancePort?.saveSystemNotices(notices);
  },
};
