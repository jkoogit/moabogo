import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  offlineRepository,
} from '../../src/services/repositories/offlineRepository';
import {
  preferencesRepository,
} from '../../src/services/repositories/preferencesRepository';
import {
  registerRuntimeAdapters,
  runtimeOfflineQueueStorage,
  runtimeOfflineSessionStorage,
} from '../../src/adapters/runtime/runtimeStorageAdapter';

function installMemoryBrowserEnv() {
  const store = new Map<string, string>();
  const listeners = new Map<string, Set<() => void>>();

  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => store.set(k, String(v)),
    removeItem: (k: string) => store.delete(k),
    clear: () => store.clear(),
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
}

describe('WP-03 순수 런타임 어댑터 적합성 테스트 (Dummy Seed 0건)', () => {
  beforeEach(() => {
    installMemoryBrowserEnv();
    registerRuntimeAdapters();
  });

  it('초기 오프라인 큐와 세션은 더미 시드 없이 빈 상태([] / null)로 시작한다', () => {
    assert.deepEqual(runtimeOfflineQueueStorage.getQueue(), []);
    assert.equal(offlineRepository.getPendingCount(), 0);
    assert.equal(runtimeOfflineSessionStorage.getSession(), null);
    assert.equal(offlineRepository.getSession(), null);
  });

  it('실제 오프라인 큐 적재 · 멱등 중복 차단 · 동기화 · 초기화가 더미 시드 없이 동작한다', () => {
    const first = offlineRepository.enqueueItem({
      idempotencyKey: 'prod-idem-001',
      type: 'LEDGER_EXPENSE',
      title: '실제 운영 지출 기록',
      amount: 8500,
    });
    const duplicate = offlineRepository.enqueueItem({
      idempotencyKey: 'prod-idem-001',
      type: 'LEDGER_EXPENSE',
      title: '중복 요청 차단 확인',
      amount: 8500,
    });
    assert.equal(duplicate.id, first.id);
    assert.equal(offlineRepository.getPendingCount(), 1);

    const summary = runtimeOfflineQueueStorage.syncQueueFallback();
    assert.equal(summary.syncedCount, 1);
    assert.equal(summary.conflictCount, 0);
    assert.equal(offlineRepository.getPendingCount(), 0);

    offlineRepository.clearQueue();
    assert.deepEqual(offlineRepository.getQueue(), []);
  });

  it('세션 발급 · 연장 · 폐기가 디코이 식별자 없이 호출자 정보로 동작한다', () => {
    const issued = offlineRepository.issueSession({
      email: 'user@example.com',
      nickname: '실사용자',
      provider: 'EMAIL',
    });
    assert.equal(issued.email, 'user@example.com');
    assert.equal(issued.nickname, '실사용자');
    assert.notEqual(issued.userId, 'u-decoy-01');
    assert.equal(issued.isActive, true);

    const extended = offlineRepository.extendSession();
    assert.ok(extended && extended.sessionId === issued.sessionId);

    offlineRepository.revokeSession();
    assert.equal(offlineRepository.getSession(), null);
  });

  it('런타임 설정 어댑터는 더미 계좌·차량 없이 사용자 저장값만 보존한다', () => {
    assert.deepEqual(preferencesRepository.getUserBankAccounts('u-real-1'), []);
    preferencesRepository.saveOfflineSyncPreferences({
      autoSyncIntervalSec: 60,
      defaultConflictPolicy: 'AUTO_OVERWRITE',
    });
    assert.equal(preferencesRepository.getOfflineSyncPreferences().autoSyncIntervalSec, 60);
  });
});
