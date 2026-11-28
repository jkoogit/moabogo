import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  offlineRepository,
  configureOfflineRepositoryPorts,
} from '../../src/services/repositories/offlineRepository';
import { ledgerRepository, registerLedgerLocalAdapter } from '../../src/services/repositories/ledgerRepository';
import {
  localOfflineQueueStorage,
  localOfflineSessionStorage,
  localLedgerAdapter,
} from '../../src/adapters/local/localRepositoryAdapter';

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

describe('포트 계약 적합성 테스트: OfflineRepository & 정책 6.2/6.3', () => {
  beforeEach(() => {
    installMemoryBrowserEnv();
    configureOfflineRepositoryPorts({
      queueStorage: localOfflineQueueStorage,
      sessionStorage: localOfflineSessionStorage,
    });
    offlineRepository.clearQueue();
  });

  it('enqueueItem 은 대기열에 PENDING 항목을 추가하고 subscribeQueueChange 리스너를 호출한다', () => {
    let notified = 0;
    const unsub = offlineRepository.subscribeQueueChange(() => {
      notified += 1;
    });

    const beforeCount = offlineRepository.getPendingCount();
    const item = offlineRepository.enqueueItem({
      idempotencyKey: 'idem-test-001',
      type: 'LEDGER_EXPENSE',
      title: '오프라인 테스트 지출',
      amount: 12000,
    });

    assert.equal(item.status, 'PENDING');
    assert.equal(offlineRepository.getPendingCount(), beforeCount + 1);
    assert.ok(notified >= 1);

    offlineRepository.clearQueue();
    assert.equal(offlineRepository.getPendingCount(), 0);
    unsub();
  });

  it('정책 6.2: API_ONLY + 오프라인 상태에서는 더미 폴백 대신 빈 배열([])을 반환한다', async () => {
    registerLedgerLocalAdapter(localLedgerAdapter);
    const offlineList = await ledgerRepository.listLedgers({ mode: 'API_ONLY', isOffline: true });
    assert.deepEqual(offlineList, []);

    const localList = await ledgerRepository.listLedgers({ mode: 'LOCAL_ONLY' });
    assert.ok(localList.length >= 1);
  });
});
