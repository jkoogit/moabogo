import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canSendEmailNotification,
  isServiceNotificationEnabled,
  SERVICE_CONTENT_NOTIFICATION_KEYS,
} from '../../src/services/notificationPolicyService';

test('notificationPolicyService: 긴급/보안 알림은 전역·사용자 OFF와 무관하게 항상 활성이다', () => {
  const result = isServiceNotificationEnabled(
    'ledger',
    { ledgerRecurringExpense: false },
    { notifyLedger: false, contentNotificationOverrides: { ledgerRecurringExpense: false } },
    'ledgerRecurringExpense',
    { isUrgentOrSecurity: true },
  );
  assert.equal(result, true);
  assert.equal(
    canSendEmailNotification({ requireVerifiedEmailOnly: true }, false, {
      isUrgentOrSecurity: true,
    }),
    true,
  );
});

test('notificationPolicyService: 관리자 전역 매트릭스 OFF는 사용자 설정보다 우선한다 (Hard Gate)', () => {
  const result = isServiceNotificationEnabled(
    'goal',
    { goalCheerMessage: false },
    { notifyGoal: true, contentNotificationOverrides: { goalCheerMessage: true } },
    'goalCheerMessage',
  );
  assert.equal(result, false);
});

test('notificationPolicyService: 개인 세부 오버라이드는 서비스 단위 토글보다 우선한다', () => {
  const result = isServiceNotificationEnabled(
    'duty',
    { dutyActionRequest: true },
    { notifyDuty: true, contentNotificationOverrides: { dutyActionRequest: false } },
    'dutyActionRequest',
  );
  assert.equal(result, false);

  const enabledOverride = isServiceNotificationEnabled(
    'duty',
    { dutyActionRequest: true },
    { notifyDuty: false, contentNotificationOverrides: { dutyActionRequest: true } },
    'dutyActionRequest',
  );
  assert.equal(enabledOverride, true);
});

test('notificationPolicyService: 세부 오버라이드 미설정 시 서비스 단위 토글을 따른다', () => {
  assert.equal(
    isServiceNotificationEnabled(
      'money',
      { moneySettleProcessed: true },
      { notifyMoney: false },
      'moneySettleProcessed',
    ),
    false,
  );
  assert.equal(
    isServiceNotificationEnabled(
      'money',
      { moneySettleProcessed: true },
      { notifyMoney: true },
      'moneySettleProcessed',
    ),
    true,
  );
  assert.ok(SERVICE_CONTENT_NOTIFICATION_KEYS.ledger.length >= 2);
});

test('notificationPolicyService: requireVerifiedEmailOnly 활성 시 미인증 이메일 발송을 차단한다', () => {
  assert.equal(canSendEmailNotification({ requireVerifiedEmailOnly: true }, false), false);
  assert.equal(canSendEmailNotification({ requireVerifiedEmailOnly: true }, true), true);
  assert.equal(canSendEmailNotification({ requireVerifiedEmailOnly: false }, false), true);
});
