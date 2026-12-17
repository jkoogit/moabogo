import type { CommonServicePreferences, ServiceNotificationMenuKey } from '../../contracts/preferences';

/**
 * [알림 우선순위 판정 헬퍼]
 * 사용자설정의 메뉴단위 알림이 꺼진 경우 해당 서비스의 컨텐츠 알림 기능도 비활성화합니다.
 */
export function isServiceNotificationEnabled(
  commonPrefs: CommonServicePreferences,
  menuKey: ServiceNotificationMenuKey
): boolean {
  switch (menuKey) {
    case 'LEDGER':
      return commonPrefs.notifyLedger ?? true;
    case 'DUTY':
      return commonPrefs.notifyDuty ?? true;
    case 'GOAL':
      return commonPrefs.notifyGoal ?? true;
    case 'MONEY':
      return commonPrefs.notifyMoney ?? true;
    case 'CAR':
      return commonPrefs.notifyCar;
    case 'DAY':
      return commonPrefs.notifyDay;
    case 'ROUTINE':
      return commonPrefs.notifyRoutine;
  }
}
