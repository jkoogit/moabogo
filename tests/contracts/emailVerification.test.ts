import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  __resetEmailVerificationStoreForTests,
  EmailVerificationError,
  sendEmailVerificationCode,
  verifyEmailVerificationCode,
} from '../../server/services/emailVerificationService';

describe('emailVerificationService', () => {
  beforeEach(() => {
    __resetEmailVerificationStoreForTests();
    delete process.env.SMTP_HOST;
  });

  it('유효하지 않은 이메일 형식은 400 INVALID_EMAIL을 반환한다', async () => {
    await assert.rejects(
      () => sendEmailVerificationCode('not-an-email'),
      (err: unknown) =>
        err instanceof EmailVerificationError &&
        err.statusCode === 400 &&
        err.code === 'INVALID_EMAIL',
    );
  });

  it('개발 환경(SMTP_HOST 미설정)에서는 DEV_CONSOLE 모드로 180초 TTL을 발급하고 응답에 코드를 노출하지 않는다', async () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    try {
      const res = await sendEmailVerificationCode('tester@moabogo.app');
      assert.equal(res.success, true);
      assert.equal(res.expiresInSeconds, 180);
      assert.equal(res.deliveryMode, 'DEV_CONSOLE');
      assert.equal('code' in (res as unknown as Record<string, unknown>), false);
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });

  it('운영 환경(production)에서 SMTP_HOST 미설정 시 503 EMAIL_SMTP_NOT_CONFIGURED를 반환한다', async () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      await assert.rejects(
        () => sendEmailVerificationCode('prod@moabogo.app'),
        (err: unknown) =>
          err instanceof EmailVerificationError &&
          err.statusCode === 503 &&
          err.code === 'EMAIL_SMTP_NOT_CONFIGURED',
      );
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });

  it('발송 이력이 없는 이메일 검증 시 400 VERIFICATION_NOT_FOUND를 반환한다', () => {
    assert.throws(
      () => verifyEmailVerificationCode('none@moabogo.app', '123456'),
      (err: unknown) =>
        err instanceof EmailVerificationError &&
        err.statusCode === 400 &&
        err.code === 'VERIFICATION_NOT_FOUND',
    );
  });
});
