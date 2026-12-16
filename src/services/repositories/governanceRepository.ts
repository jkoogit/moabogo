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
import { apiClient } from '../apiClient';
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

export interface PublicSystemCatalogDto {
  ladderPresets: LadderGoalPreset[];
  roulettePresets: RoulettePreset[];
  stores: StorePreset[];
  terms: TermsDocument[];
  serviceBanners: MenuItem[];
  passwordPolicy: SystemAuthSecurityConfig['passwordPolicy'];
}

/**
 * [공용 시스템 카탈로그 DB 조회]
 * - GET /api/v1/system/public-catalog 호출로 사다리/룰렛 프리셋, 매장 풀, 약관, 서비스 배너, 비밀번호 정책을 DB에서 조회
 * - 미등록 항목은 빈 배열([])로 반환되며, LOCAL_ONLY/오프라인일 때만 로컬 포트 폴백
 */
export async function fetchPublicSystemCatalog(
  ctx?: RepositoryContext,
): Promise<PublicSystemCatalogDto> {
  if (ctx?.mode === 'LOCAL_ONLY' || ctx?.isOffline) {
    return {
      ladderPresets: governanceRepository.listSystemLadderPresets(ctx),
      roulettePresets: governanceRepository.listSystemRoulettePresets(ctx),
      stores: governanceRepository.getSystemStorePool(ctx),
      terms: governanceRepository.listManagedTerms(ctx),
      serviceBanners: governanceRepository
        .listManagedMenus(ctx)
        .filter((m) => m.isEnabled && m.isBannerVisible),
      passwordPolicy: governanceRepository.getAuthSecurityConfig(ctx).passwordPolicy,
    };
  }
  const res = await apiClient.get<{
    ladderPresets?: LadderGoalPreset[];
    roulettePresets?: RoulettePreset[];
    stores?: StorePreset[];
    terms?: TermsDocument[];
    serviceBanners?: MenuItem[];
    passwordPolicy?: SystemAuthSecurityConfig['passwordPolicy'];
  }>('/api/v1/system/public-catalog', { skipAuth: true, signal: ctx?.signal });
  return {
    ladderPresets: Array.isArray(res.ladderPresets) ? res.ladderPresets : [],
    roulettePresets: Array.isArray(res.roulettePresets) ? res.roulettePresets : [],
    stores: Array.isArray(res.stores) ? res.stores : [],
    terms: Array.isArray(res.terms) ? res.terms : [],
    serviceBanners: Array.isArray(res.serviceBanners) ? res.serviceBanners : [],
    passwordPolicy: res.passwordPolicy ?? { ...DEFAULT_AUTH_SECURITY_CONFIG.passwordPolicy },
  };
}

/** [시스템 거버넌스 설정 DB 저장] */
export async function saveGovernanceConfigToServer(
  keyCode: string,
  categoryCode: string,
  payload: Record<string, unknown>,
  description?: string,
): Promise<void> {
  await apiClient.put(`/api/v1/system/governance/${encodeURIComponent(keyCode)}`, {
    categoryCode,
    payload,
    description,
  });
}

export interface GovernanceConfigItemDto {
  keyCode: string;
  categoryCode: string;
  payloadJson: Record<string, unknown>;
  version?: number;
}

/** [시스템 거버넌스 설정 DB 조회] */
export async function fetchGovernanceConfigsFromServer(
  categoryCode?: string,
  ctx?: RepositoryContext,
): Promise<GovernanceConfigItemDto[]> {
  if (ctx?.isOffline) return [];
  const query = categoryCode ? `?categoryCode=${encodeURIComponent(categoryCode)}` : '';
  const res = await apiClient.get<{ items?: GovernanceConfigItemDto[] }>(
    `/api/v1/system/governance${query}`,
    { signal: ctx?.signal },
  );
  return Array.isArray(res?.items) ? res.items : [];
}

/** [알림 매트릭스 DB 조회] */
export async function fetchNotificationMatrixFromServer(
  ctx?: RepositoryContext,
): Promise<SystemNotificationMatrix> {
  if (ctx?.isOffline) return { ...DEFAULT_NOTIFICATION_MATRIX };
  const items = await fetchGovernanceConfigsFromServer('NOTIFICATION', ctx);
  const found = items.find((item) => item.keyCode === 'NOTIFICATION_MATRIX');
  if (!found?.payloadJson) return { ...DEFAULT_NOTIFICATION_MATRIX };
  return {
    ...DEFAULT_NOTIFICATION_MATRIX,
    ...(found.payloadJson as Partial<SystemNotificationMatrix>),
  };
}

/** [알림 매트릭스 DB 저장] */
export async function saveNotificationMatrixToServer(
  matrix: SystemNotificationMatrix,
  ctx?: RepositoryContext,
): Promise<void> {
  if (ctx?.isOffline) {
    throw new Error('오프라인 상태에서는 시스템 알림 매트릭스를 저장할 수 없습니다.');
  }
  await saveGovernanceConfigToServer(
    'NOTIFICATION_MATRIX',
    'NOTIFICATION',
    matrix as unknown as Record<string, unknown>,
    '시스템 컨텐츠별 알림 매트릭스',
  );
}
