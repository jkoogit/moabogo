import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { apiClient } from '../../src/services/apiClient';
import {
  fetchGovernanceConfigsFromServer,
  fetchNotificationMatrixFromServer,
  saveNotificationMatrixToServer,
} from '../../src/services/repositories/governanceRepository';
import { saveNotificationMatrixToUserSettings } from '../../src/services/repositories/preferencesRepository';
import { DEFAULT_NOTIFICATION_MATRIX } from '../../src/shared/lib/governanceDefaults';

describe('SCR-SYS-01 & 컨텐츠별 알림 토글 수직 실연동 (6P-03)', () => {
  it('fetchGovernanceConfigsFromServer는 오프라인 시 빈 배열을 반환하고 온라인 시 /api/v1/system/governance를 호출한다', async () => {
    const offlineRes = await fetchGovernanceConfigsFromServer('NOTIFICATION', { isOffline: true });
    assert.deepEqual(offlineRes, []);

    const getMock = mock.method(apiClient, 'get', async (url: string) => {
      assert.equal(url, '/api/v1/system/governance?categoryCode=NOTIFICATION');
      return { items: [{ keyCode: 'NOTIFICATION_MATRIX', categoryCode: 'NOTIFICATION', payloadJson: { dutyWatchEvent: false } }] };
    });

    try {
      const onlineRes = await fetchGovernanceConfigsFromServer('NOTIFICATION');
      assert.equal(onlineRes.length, 1);
      assert.equal(onlineRes[0].keyCode, 'NOTIFICATION_MATRIX');
    } finally {
      getMock.mock.restore();
    }
  });

  it('fetchNotificationMatrixFromServer와 saveNotificationMatrixToServer는 실 DB API와 동기화한다', async () => {
    const getMock = mock.method(apiClient, 'get', async () => ({
      items: [{ keyCode: 'NOTIFICATION_MATRIX', categoryCode: 'NOTIFICATION', payloadJson: { dutyWatchEvent: false } }],
    }));
    const putMock = mock.method(apiClient, 'put', async (url: string, body: Record<string, unknown>) => {
      assert.equal(url, '/api/v1/system/governance/NOTIFICATION_MATRIX');
      assert.equal(body.categoryCode, 'NOTIFICATION');
      return { ok: true };
    });

    try {
      const loaded = await fetchNotificationMatrixFromServer();
      assert.equal(loaded.dutyWatchEvent, false);

      await saveNotificationMatrixToServer({ ...DEFAULT_NOTIFICATION_MATRIX, dutyWatchEvent: false });
      assert.equal(putMock.mock.callCount(), 1);
    } finally {
      getMock.mock.restore();
      putMock.mock.restore();
    }
  });

  it('saveNotificationMatrixToUserSettings는 오프라인 시 예외를 발생시키고 온라인 시 /api/v1/user/settings를 호출한다', async () => {
    await assert.rejects(
      () => saveNotificationMatrixToUserSettings(DEFAULT_NOTIFICATION_MATRIX, { isOffline: true }),
      /오프라인 상태/,
    );

    const putMock = mock.method(apiClient, 'put', async (url: string) => {
      assert.equal(url, '/api/v1/user/settings');
      return {
        settingId: 's1',
        themeModeCode: 'SYSTEM',
        quickPriorityCode: 'TOP_ONE',
        dashboardPresetCode: 'BASIC',
        dashboardLayoutJson: [],
        notifyPreferencesJson: { dutyWatchEvent: true },
        favoriteStoresJson: [],
        version: 2,
      };
    });

    try {
      const updated = await saveNotificationMatrixToUserSettings(DEFAULT_NOTIFICATION_MATRIX);
      assert.equal(updated.version, 2);
      assert.equal(putMock.mock.callCount(), 1);
    } finally {
      putMock.mock.restore();
    }
  });
});
