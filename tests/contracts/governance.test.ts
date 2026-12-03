import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  governanceRepository,
  configureGovernancePort,
} from '../../src/services/repositories/governanceRepository';
import { localGovernancePort } from '../../src/adapters/local/localRepositoryAdapter';
import { runtimeGovernancePort } from '../../src/adapters/runtime/runtimeStorageAdapter';
import {
  DEFAULT_AUTH_SECURITY_CONFIG,
  DEFAULT_FINANCIAL_COMPLIANCE,
  DEFAULT_NOTIFICATION_MATRIX,
  DEFAULT_RETENTION_POLICY,
  MASTER_GROUP_CODES,
} from '../../src/shared/lib/governanceDefaults';

function installMemoryStorage() {
  const store = new Map<string, string>();
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => store.set(k, String(v)),
    removeItem: (k: string) => store.delete(k),
    clear: () => store.clear(),
  };
}

describe('포트 계약 적합성 테스트: GovernanceRepository & 마스터 그룹코드 불변식', () => {
  beforeEach(() => {
    installMemoryStorage();
    configureGovernancePort(null);
  });

  it('정책 6.2: 어댑터 미등록 또는 API_ONLY/오프라인 상태에서는 목록 조회 시 더미 대신 []을 반환하고 정책 기본값을 유지한다', () => {
    assert.deepEqual(governanceRepository.listManagedUsers(), []);
    assert.deepEqual(governanceRepository.listSystemNotices(), []);
    assert.deepEqual(governanceRepository.getAuthSecurityConfig(), DEFAULT_AUTH_SECURITY_CONFIG);

    configureGovernancePort(localGovernancePort);
    assert.deepEqual(governanceRepository.listManagedMenus({ mode: 'API_ONLY' }), []);
    assert.deepEqual(governanceRepository.listManagedScreens({ isOffline: true }), []);
    assert.deepEqual(governanceRepository.listManagedRoles({ mode: 'API_ONLY' }), []);
    assert.deepEqual(governanceRepository.listManagedUsers({ mode: 'API_ONLY' }), []);
    assert.deepEqual(governanceRepository.listManagedTerms({ mode: 'API_ONLY' }), []);
    assert.deepEqual(governanceRepository.listMasterDetailCodes({ mode: 'API_ONLY' }), []);
    assert.deepEqual(governanceRepository.listSystemLadderPresets({ isOffline: true }), []);
    assert.deepEqual(governanceRepository.listSystemNotices({ mode: 'API_ONLY' }), []);

    configureGovernancePort(runtimeGovernancePort);
    assert.ok(governanceRepository.getSystemStorePool({ mode: 'API_ONLY' }).length >= 4);
    assert.ok(governanceRepository.listSystemLadderPresets({ mode: 'API_ONLY' }).length >= 1);
    assert.ok(governanceRepository.listSystemRoulettePresets({ mode: 'API_ONLY' }).length >= 1);
    assert.deepEqual(governanceRepository.listManagedUsers({ mode: 'API_ONLY' }), []);
    assert.deepEqual(governanceRepository.listSystemNotices({ mode: 'API_ONLY' }), []);

    assert.deepEqual(
      governanceRepository.getNotificationMatrix({ mode: 'API_ONLY' }),
      DEFAULT_NOTIFICATION_MATRIX
    );
    assert.deepEqual(
      governanceRepository.getRetentionPolicy({ mode: 'API_ONLY' }),
      DEFAULT_RETENTION_POLICY
    );
    assert.deepEqual(
      governanceRepository.getFinancialCompliance({ mode: 'API_ONLY' }),
      DEFAULT_FINANCIAL_COMPLIANCE
    );
  });

  it('LOCAL_ONLY 모드에서는 거버넌스 정책·RBAC·마스터코드·공지·게임풀 조회와 저장이 라운드트립으로 동작한다', () => {
    configureGovernancePort(localGovernancePort);

    assert.ok(governanceRepository.listManagedMenus({ mode: 'LOCAL_ONLY' }).length >= 1);
    assert.ok(governanceRepository.listManagedUsers({ mode: 'LOCAL_ONLY' }).length >= 1);
    assert.ok(governanceRepository.listSystemLadderPresets({ mode: 'LOCAL_ONLY' }).length >= 1);
    assert.ok(governanceRepository.listSystemRoulettePresets({ mode: 'LOCAL_ONLY' }).length >= 1);

    const updatedNotice = [
      {
        id: 'notice-test-01',
        title: '테스트 긴급 공지',
        isEnabled: true,
        mode: 'TEXT' as const,
        content: '단위 테스트 공지 본문',
        hasButton: false,
        createdAt: '2026-11-29',
      },
    ];
    governanceRepository.saveSystemNotices(updatedNotice);
    const reloaded = governanceRepository.listSystemNotices({ mode: 'LOCAL_ONLY' });
    assert.equal(reloaded.length, 1);
    assert.equal(reloaded[0].id, 'notice-test-01');

    const nextAuth = {
      ...governanceRepository.getAuthSecurityConfig({ mode: 'LOCAL_ONLY' }),
      enable2FA: true,
    };
    governanceRepository.saveAuthSecurityConfig(nextAuth);
    assert.equal(
      governanceRepository.getAuthSecurityConfig({ mode: 'LOCAL_ONLY' }).enable2FA,
      true
    );
  });

  it('MASTER_GROUP_CODES 는 중복 groupCode 없이 모든 마스터 그룹 정의를 제공한다', () => {
    assert.ok(MASTER_GROUP_CODES.length >= 20);
    const uniqueCodes = new Set(MASTER_GROUP_CODES.map((g) => g.groupCode));
    assert.equal(uniqueCodes.size, MASTER_GROUP_CODES.length);
  });
});
