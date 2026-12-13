import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDashboardPreset,
  DASHBOARD_DEFAULT_MODULES,
  DASHBOARD_PRESET_ORDER_MAP,
  attachCountsToTree,
  filterAndSortExternalAccounts,
  maskPlateNumber,
} from '../../src/shared/lib/preferencesDefaults';
import { sanitizeForLocalStorage } from '../../src/shared/lib/securityGuards';
import { preferencesRepository, configurePreferencesPort } from '../../src/services/repositories/preferencesRepository';
import { localPreferencesPort } from '../../src/adapters/local/localRepositoryAdapter';
import type { DashboardPreset, ExternalAccountTreeNode, ExternalTransactionAccount } from '../../src/contracts';

function installMemoryBrowserEnv() {
  const store = new Map<string, string>();
  const listeners = new Map<string, Set<() => void>>();

  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
  };

  (globalThis as Record<string, unknown>).CustomEvent = class MockCustomEvent {
    type: string;
    detail: unknown;
    constructor(type: string, init?: { detail?: unknown }) {
      this.type = type;
      this.detail = init?.detail;
    }
  };

  (globalThis as Record<string, unknown>).Event = class MockEvent {
    type: string;
    constructor(type: string) {
      this.type = type;
    }
  };

  (globalThis as Record<string, unknown>).window = {
    addEventListener: (type: string, fn: () => void) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener: (type: string, fn: () => void) => {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent: (ev: { type: string }) => {
      listeners.get(ev.type)?.forEach((fn) => fn());
      return true;
    },
  };

  return { store };
}

describe('포트 계약 적합성 테스트: IPreferencesPort & 대시보드/계좌 불변식', () => {
  beforeEach(() => {
    installMemoryBrowserEnv();
    configurePreferencesPort(localPreferencesPort);
  });

  it('applyDashboardPreset 은 4종 프리셋 모두에서 12개 모듈 ID를 유실 없이 재정렬한다', () => {
    const presets: DashboardPreset[] = ['DEFAULT', 'FINANCE_FIRST', 'LIFE_FIRST', 'QUICK_GAME'];
    for (const preset of presets) {
      const result = applyDashboardPreset(preset, DASHBOARD_DEFAULT_MODULES);
      assert.equal(result.length, DASHBOARD_DEFAULT_MODULES.length);
      assert.deepEqual(
        result.map((m) => m.id),
        DASHBOARD_PRESET_ORDER_MAP[preset]
      );
      assert.ok(result.every((m) => m.enabled === true));
    }
  });

  it('saveUserBankAccounts 는 타 userId 계좌를 보존하고 저장 페이로드 계좌번호를 마스킹한다', () => {
    const kooAccounts = preferencesRepository.getUserBankAccounts('u-1001-koo');
    assert.ok(kooAccounts.length >= 1);

    const added = [
      ...kooAccounts,
      {
        id: 'acc-test-99',
        userId: 'u-1001-koo',
        bankName: '국민은행',
        accountNo: '123456-01-987654',
        accountHolder: '테스터',
        alias: '테스트 통장',
        isDefault: false,
        assignedPurposes: ['GENERAL' as const],
        createdAt: '2026-11-29',
      },
    ];
    preferencesRepository.saveUserBankAccounts(added, 'u-1001-koo');

    const otherUserAccounts = preferencesRepository.getUserBankAccounts('u-1002-lee');
    assert.ok(otherUserAccounts.length >= 1, '다른 userId 계좌가 보존되어야 함');

    const reloadedKoo = preferencesRepository.getUserBankAccounts('u-1001-koo');
    const savedNew = reloadedKoo.find((a) => a.id === 'acc-test-99');
    assert.ok(savedNew);
    assert.ok(savedNew.accountNo.includes('****'), 'localStorage 저장 시 계좌번호가 마스킹되어야 함');
  });

  it('설정 저장 시 subscribePreferencesUpdated 구독 리스너가 즉시 통지받는다', () => {
    let dashboardFired = 0;
    let carFired = 0;
    const unsubDash = preferencesRepository.subscribePreferencesUpdated('DASHBOARD', () => {
      dashboardFired += 1;
    });
    const unsubCar = preferencesRepository.subscribePreferencesUpdated('CAR', () => {
      carFired += 1;
    });

    const mods = preferencesRepository.getDashboardModules();
    preferencesRepository.saveDashboardModules(mods);
    const car = preferencesRepository.getCarPreferences();
    preferencesRepository.saveCarPreferences(car);

    assert.equal(dashboardFired, 1);
    assert.equal(carFired, 1);
    unsubDash();
    unsubCar();
  });

  it('순수 헬퍼(attachCountsToTree, filterAndSortExternalAccounts, maskPlateNumber, sanitizeForLocalStorage)가 불변식을 지킨다', () => {
    const tree: ExternalAccountTreeNode[] = [
      {
        id: 'root',
        name: '전체',
        parentId: null,
        children: [{ id: 'f-1', name: '생활', parentId: 'root' }],
      },
    ];
    const accounts: ExternalTransactionAccount[] = [
      {
        id: 'e-1',
        folderId: 'f-1',
        accountHolder: '미래마트',
        bankName: '신한은행',
        accountNo: '110-123-456789',
        isDefault: true,
        assignedPurposes: ['LIVING'],
        disabledServices: [],
        usageCount: 10,
        createdAt: '2026-11-01',
      },
    ];
    const counted = attachCountsToTree(tree, accounts);
    assert.equal(counted[0].count, 1);
    assert.equal(counted[0].children?.[0].count, 1);

    const filtered = filterAndSortExternalAccounts(accounts, tree, '미래', 'f-1');
    assert.equal(filtered.length, 1);
    assert.equal(maskPlateNumber('12가 3456', true), '12가 34**');

    const sanitized = sanitizeForLocalStorage({ accountNo: '3333-01-9988776' });
    assert.equal(sanitized.accountNo, '3333-****-8776');
  });
});
