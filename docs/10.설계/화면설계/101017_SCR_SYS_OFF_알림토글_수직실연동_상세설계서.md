# [101017] SCR-SYS-01 · SCR-OFF-01 및 컨텐츠별 알림 토글 수직 실연동 상세설계서

> **대상 태스크**: `[0109-01]` 6P-03 잔여 화면(`SCR-SYS-01`, `SCR-OFF-01`) 및 컨텐츠별 알림 토글 수직 실연동  
> **상위 설계**: `docs/10.설계/화면설계/101016_6P03_잔여수직실연동_통합설계서.md`  
> **작성일**: 2026-12-17

---

## 1. 개요
본 문서는 6차 계획 `6P-03` 잔여 과업 중 시스템 운영 거버넌스(`SCR-SYS-01`), 오프라인 동기화(`SCR-OFF-01`), 그리고 도메인 컨텐츠별 알림 토글(`SystemNotificationMatrix`)을 백엔드 실 DB API와 수직 연동하기 위한 상세 설계를 정의합니다.

---

## 2. API 및 리포지토리 수직 연동 구조

### 2.1 `SCR-SYS-01` (`governanceRepository.ts`)
- **조회 (`fetchGovernanceConfigsFromServer`)**:
  - 엔드포인트: `GET /api/v1/system/governance?categoryCode={categoryCode}`
  - 오프라인(`ctx?.isOffline === true`) 시 빈 배열 `[]`을 반환하여 정책 6.2를 준수합니다.
- **알림 매트릭스 동기화 (`fetchNotificationMatrixFromServer`, `saveNotificationMatrixToServer`)**:
  - `NOTIFICATION` 카테고리의 `NOTIFICATION_MATRIX` 키코드로 `system_governance_configs` 테이블과 1:1 동기화합니다.
  - 저장 시 `PUT /api/v1/system/governance/NOTIFICATION_MATRIX`를 호출하며, 오프라인 상태에서는 조용히 성공 처리하지 않고 명시적 예외를 발생시킵니다.

### 2.2 컨텐츠별 알림 토글 (`preferencesRepository.ts`)
- **사용자 설정 저장 (`saveNotificationMatrixToUserSettings`)**:
  - 엔드포인트: `PUT /api/v1/user/settings` (`notifyPreferencesJson` 필드)
  - 오프라인 상태에서는 서버 저장을 차단하고 예외를 반환합니다.

### 2.3 `SCR-OFF-01` (`offlineRepository.ts` · `syncEngine.ts`)
- **배치 동기화 (`runOfflineSync`)**:
  - 엔드포인트: `POST /api/v1/sync/batch`
  - 멱등키(`idempotencyKey`) 기반으로 대기열(`PENDING`) 항목을 전송하며, `STALE_CONFLICT` 응답 시 `CONFLICT` 상태로 전환하여 사용자 선택(`OVERWRITE` / `DISCARD`)을 유도합니다.

---

## 3. 검증 계획 및 결과
- **단위 테스트 (`tests/service/sysOffNotifSync.test.ts`)**:
  - `fetchGovernanceConfigsFromServer` 온라인/오프라인 분기 검증
  - `fetchNotificationMatrixFromServer` / `saveNotificationMatrixToServer` 실 API 호출 검증
  - `saveNotificationMatrixToUserSettings` 오프라인 예외 및 온라인 저장 검증
- **프로덕션 빌드**: `npm run build` (`vite build`) 0 에러 확인
