import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { apiClient } from '../../src/services/apiClient';
import {
  configureGamePresetPort,
  fetchSystemStorePoolFromApi,
  saveUserStorePreferenceToApi,
} from '../../src/services/repositories/gamePresetRepository';
import type { IGamePresetPort } from '../../src/services/ports';
import type { StorePreset, UserStorePreference } from '../../src/contracts';

function createMockPort(stores: StorePreset[] = []): {
  port: IGamePresetPort;
  savedPrefs: UserStorePreference[];
} {
  const savedPrefs: UserStorePreference[] = [];
  const port: IGamePresetPort = {
    getSystemStorePool: () => stores,
    getUserStorePreference: () => ({ selectedStoreId: '', myStoreIds: [] }),
    saveUserStorePreference: (pref) => {
      savedPrefs.push(pref);
    },
    getUserCustomStores: () => [],
    saveUserCustomStores: () => {},
    getAllAvailableStorePool: () => stores,
    getUserPersonalLadderPresets: () => [],
    saveUserPersonalLadderPresets: () => {},
    getUserPersonalRoulettePresets: () => [],
    saveUserPersonalRoulettePresets: () => {},
    copySystemLadderPresetsToUser: () => [],
    copySystemRoulettePresetsToUser: () => [],
  };
  return { port, savedPrefs };
}

describe('gamePresetRepository 6P-03 API 수직 연동', () => {
  it('fetchSystemStorePoolFromApi: API 성공 시 서버 매장 목록을 반환한다', async () => {
    const apiStores = [{ id: 's-api-1', name: '서버매장' }] as unknown as StorePreset[];
    const getMock = mock.method(apiClient, 'get', async () => ({ items: apiStores }));
    const { port } = createMockPort([{ id: 's-local-1', name: '로컬매장' }] as unknown as StorePreset[]);
    configureGamePresetPort(port);

    try {
      const result = await fetchSystemStorePoolFromApi();
      assert.equal(result.length, 1);
      assert.equal(result[0].id, 's-api-1');
    } finally {
      getMock.mock.restore();
      configureGamePresetPort(null);
    }
  });

  it('fetchSystemStorePoolFromApi: API 실패 시 로컬 포트로 폴백한다', async () => {
    const getMock = mock.method(apiClient, 'get', async () => {
      throw new Error('network error');
    });
    const { port } = createMockPort([{ id: 's-local-1', name: '로컬매장' }] as unknown as StorePreset[]);
    configureGamePresetPort(port);

    try {
      const result = await fetchSystemStorePoolFromApi();
      assert.equal(result.length, 1);
      assert.equal(result[0].id, 's-local-1');
    } finally {
      getMock.mock.restore();
      configureGamePresetPort(null);
    }
  });

  it('saveUserStorePreferenceToApi: 로컬 저장 후 서버 API PUT을 호출한다', async () => {
    const putMock = mock.method(apiClient, 'put', async () => ({ ok: true }));
    const { port, savedPrefs } = createMockPort();
    configureGamePresetPort(port);
    const pref: UserStorePreference = { selectedStoreId: 's-1', myStoreIds: ['s-1'] };

    try {
      await saveUserStorePreferenceToApi(pref);
      assert.equal(savedPrefs.length, 1);
      assert.equal(savedPrefs[0].selectedStoreId, 's-1');
      assert.equal(putMock.mock.callCount(), 1);
    } finally {
      putMock.mock.restore();
      configureGamePresetPort(null);
    }
  });
});
