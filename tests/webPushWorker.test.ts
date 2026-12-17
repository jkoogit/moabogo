import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  WebPushWorker,
  loadVapidConfigFromEnv,
  type WebPushSender,
} from '../server/services/webPushWorker';

function createMockSender(
  sendImpl?: (endpoint: string) => Promise<{ statusCode?: number }>,
): WebPushSender {
  return {
    setVapidDetails: () => {},
    sendNotification: async (sub) => {
      if (sendImpl) {
        return sendImpl(sub.endpoint);
      }
      return { statusCode: 201 };
    },
    generateVAPIDKeys: () => ({
      publicKey: 'mock-public-key',
      privateKey: 'mock-private-key',
    }),
  };
}

describe('WebPushWorker', () => {
  it('VAPID 키 미설정 시 안전하게 초기화되고 발송을 스킵한다 (Graceful Degradation)', async () => {
    const config = loadVapidConfigFromEnv({});
    assert.equal(config.configured, false);

    const worker = new WebPushWorker({ vapidConfig: config, sender: createMockSender() });
    worker.saveSubscription('user-1', { endpoint: 'https://push.example.com/sub-1' });
    worker.enqueue('user-1', { title: '테스트', body: '본문' });

    const res = await worker.flushQueue();
    assert.deepEqual(res, { sent: 0, failed: 0, expiredRemoved: 0, skipped: 1 });
    assert.equal(worker.getUserSubscriptions('user-1').length, 1);
  });

  it('VAPID 키 설정 시 큐를 통해 푸시 알림을 정상 발송한다', async () => {
    const config = loadVapidConfigFromEnv({
      VAPID_PUBLIC_KEY: 'test-public',
      VAPID_PRIVATE_KEY: 'test-private',
      VAPID_SUBJECT: 'mailto:test@moabogo.app',
    });
    assert.equal(config.configured, true);

    const worker = new WebPushWorker({ vapidConfig: config, sender: createMockSender() });
    worker.saveSubscription('user-1', { endpoint: 'https://push.example.com/sub-1' });
    worker.enqueue('user-1', { title: '알림', body: '도착했습니다' });

    const res = await worker.flushQueue();
    assert.deepEqual(res, { sent: 1, failed: 0, expiredRemoved: 0, skipped: 0 });
    assert.equal(worker.getStatus().stats.sent, 1);
  });

  it('410 Gone 또는 404 응답 시 만료된 구독을 자동 정리한다', async () => {
    const config = loadVapidConfigFromEnv({
      VAPID_PUBLIC_KEY: 'test-public',
      VAPID_PRIVATE_KEY: 'test-private',
    });

    const sender = createMockSender(async (endpoint) => {
      if (endpoint.endsWith('expired')) {
        const err = new Error('Gone') as Error & { statusCode: number };
        err.statusCode = 410;
        throw err;
      }
      return { statusCode: 201 };
    });

    const worker = new WebPushWorker({ vapidConfig: config, sender });
    worker.saveSubscription('user-1', { endpoint: 'https://push.example.com/expired' });
    worker.saveSubscription('user-1', { endpoint: 'https://push.example.com/active' });

    const res = await worker.sendToUser('user-1', { title: '테스트', body: '만료 정리' });
    assert.deepEqual(res, { sent: 1, failed: 0, expiredRemoved: 1, skipped: 0 });

    const remaining = worker.getUserSubscriptions('user-1');
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0].endpoint, 'https://push.example.com/active');
  });

  it('500 등 일시적 오류 시 구독을 유지하고 failed 카운트를 증가시킨다', async () => {
    const config = loadVapidConfigFromEnv({
      VAPID_PUBLIC_KEY: 'test-public',
      VAPID_PRIVATE_KEY: 'test-private',
    });

    const sender = createMockSender(async () => {
      const err = new Error('Server Error') as Error & { statusCode: number };
      err.statusCode = 500;
      throw err;
    });

    const worker = new WebPushWorker({ vapidConfig: config, sender });
    worker.saveSubscription('user-1', { endpoint: 'https://push.example.com/sub-1' });

    const res = await worker.sendToUser('user-1', { title: '테스트', body: '일시 오류' });
    assert.deepEqual(res, { sent: 0, failed: 1, expiredRemoved: 0, skipped: 0 });
    assert.equal(worker.getUserSubscriptions('user-1').length, 1);
  });
});
