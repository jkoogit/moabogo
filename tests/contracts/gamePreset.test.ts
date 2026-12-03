import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  gamePresetRepository,
  configureGamePresetPort,
} from '../../src/services/repositories/gamePresetRepository';
import { localGamePresetPort } from '../../src/adapters/local/localRepositoryAdapter';
import { runtimeGamePresetPort } from '../../src/adapters/runtime/runtimeStorageAdapter';
import {
  checkPresetSourceSyncStatus,
  parseStoreCsvData,
} from '../../src/shared/lib/storePresetUtils';
import type { GoalItem, MoaDuty, UserLadderPreset } from '../../src/contracts';

function installMemoryStorage() {
  const store = new Map<string, string>();
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => store.set(k, String(v)),
    removeItem: (k: string) => store.delete(k),
    clear: () => store.clear(),
  };
}

describe('포트 계약 적합성 테스트: GamePresetRepository & CSV/동기화 순수 유틸', () => {
  beforeEach(() => {
    installMemoryStorage();
    configureGamePresetPort(null);
  });

  it('어댑터 미등록 시 []을 반환하고, 런타임 어댑터 등록 시 API_ONLY(배포환경)에서도 공용 매장 카탈로그를 반환한다', () => {
    assert.deepEqual(gamePresetRepository.getSystemStorePool({ mode: 'API_ONLY' }), []);

    configureGamePresetPort(runtimeGamePresetPort);
    const prodStores = gamePresetRepository.getSystemStorePool({ mode: 'API_ONLY' });
    assert.ok(prodStores.length >= 4);
    assert.ok(prodStores.some((s) => s.id === 'sys_store_pluscafe_45f'));

    const allStores = gamePresetRepository.getAllAvailableStorePool({ mode: 'API_ONLY' });
    assert.ok(allStores.length >= prodStores.length);
  });

  it('LOCAL_ONLY 모드에서는 매장 풀과 개인 프리셋 복제/저장이 동작한다', () => {
    configureGamePresetPort(localGamePresetPort);
    const pool = gamePresetRepository.getSystemStorePool({ mode: 'LOCAL_ONLY' });
    assert.ok(pool.length >= 1);

    const pref = gamePresetRepository.getUserStorePreference({ mode: 'LOCAL_ONLY' });
    assert.ok(pref.myStoreIds.length >= 1);

    const copied = gamePresetRepository.copySystemLadderPresetsToUser(
      [
        {
          id: 'sys-lad-test',
          category: 'COFFEE',
          title: '테스트 사다리',
          description: '설명',
          playerCount: 2,
          winnerCount: 1,
          roles: [{ label: '결제', type: 'PAY', color: 'rose' }],
        },
      ],
      ['sys-lad-test'],
      { mode: 'LOCAL_ONLY' }
    );
    assert.equal(copied.length, 1);
    assert.equal(copied[0].importedFromSystemId, 'sys-lad-test');
    assert.equal(
      gamePresetRepository.getUserPersonalLadderPresets({ mode: 'LOCAL_ONLY' }).length,
      1
    );
  });

  it('storePresetUtils: parseStoreCsvData 와 checkPresetSourceSyncStatus 불변식을 지킨다', () => {
    const emptyRes = parseStoreCsvData('매장명,브랜드,카테고리,위치');
    assert.equal(emptyRes.success, false);

    const validCsv =
      '매장명,브랜드,카테고리,위치,색상,메뉴목록\n테스트카페,모아,CAFE,1층,#112233,아메리카노:4500:커피:Y';
    const okRes = parseStoreCsvData(validCsv);
    assert.equal(okRes.success, true);
    assert.equal(okRes.stores.length, 1);
    assert.equal(okRes.stores[0].menus[0].name, '아메리카노');

    const preset: UserLadderPreset = {
      id: 'ul-1',
      category: 'COFFEE',
      title: '목표 연동',
      description: '',
      playerCount: 2,
      winnerCount: 1,
      roles: [],
      createdAt: '2026-11-29',
      sourceType: 'GOAL',
      sourceId: 'g-1',
      sourceName: '목표1',
      originalMemberCount: 1,
      originalMembers: ['홍길동'],
    };
    const goals = [
      {
        id: 'g-1',
        title: '목표1',
        companions: [{ name: '홍길동' }, { name: '김철수' }],
      } as unknown as GoalItem,
    ];
    const status = checkPresetSourceSyncStatus(preset, goals, [] as MoaDuty[]);
    assert.equal(status.hasChanged, true);
    assert.equal(status.currentCount, 2);
  });
});
