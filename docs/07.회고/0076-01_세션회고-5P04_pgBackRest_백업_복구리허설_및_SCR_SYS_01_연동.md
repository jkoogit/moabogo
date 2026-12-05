# [세션회고] 0076: `5P-04` `pgBackRest` 백업·복구 리허설 및 `SCR-SYS-01` 연동

- **세션명**: `[0076]5P04_pgBackRest_백업_복구리허설_및_SCR_SYS_01_연동`
- **이슈 번호**: `#214` (종결)
- **PR 번호**: `#215` (`[0076-01]`), `#216` (`[0076-02]`), `#217` (`[0076-03]`), `#218` (`[0076] 세션정리`)
- **작업 일자**: 2026-12-05
- **대상 브랜치**: `dev` / `stg` / `main`

---

## 1. 세션 목표 및 달성 현황

5차 우선작업계획(`050005`)의 **`5P-04` (`pgBackRest` WAL PITR · GFS · PII 마스킹 · 복구 리허설 & `SCR-SYS-01` 연동)**를 3단계 태스크로 구현·검증·실 DB 실증까지 완결했습니다.

| 구분 | 주요 성과 | 관련 산출물 / PR |
| :--- | :--- | :--- |
| **`[0076-01]`** | • [261205_05_pgbackrest.conf.template](/db/scripts/261205_05_pgbackrest.conf.template) 및 [261205_06_pgbackrest_ops.sh](/db/scripts/261205_06_pgbackrest_ops.sh) 신설 (WAL 아카이빙, AES-256, `--db-include=moabogo_prd` PITR)<br>• [db-backup.ts](/agentwork/db-ops/db-backup.ts), [cli.ts](/agentwork/db-ops/cli.ts), [package.json](/package.json): `db:backup-record`, `db:gfs-prune`, `db:pii-mask`, `db:restore-drill` 구현<br>• [pool.ts](/server/db/pool.ts) `opsPool` (`max: 3`) 격리, [dbOpsRepository.ts](/server/repositories/dbOpsRepository.ts) & [sysOpsV1Routes.ts](/server/routes/sysOpsV1Routes.ts) 구축, [DbOpsMonitoringPanel.tsx](/src/sample/screen/system/DbOpsMonitoringPanel.tsx) 신설<br>• [261205_5차계획_데이터플랫폼_구축_및_백엔드_실DB_영속화_로드맵.md](/docs/05.계획/261205_5차계획_데이터플랫폼_구축_및_백엔드_실DB_영속화_로드맵.md) `5P-04` 완료 현행화 | [0076-01 작업리뷰](/docs/08.리뷰/01.작업리뷰/세션0076-0100/0076-01_작업리뷰-5P04_pgBackRest_백업_복구리허설_및_SCR_SYS_01_연동.md)<br>[dbOpsRepository.test.ts](/tests/server/dbOpsRepository.test.ts)<br>PR `#215` |
| **`[0076-02]`** | • `db_ops.checkpoint_snapshots` 조회(`listCheckpointSnapshots`, `GET /api/v1/system/db-ops/checkpoints`) 추가<br>• [DbOpsMonitoringPanel.tsx](/src/sample/screen/system/DbOpsMonitoringPanel.tsx) 6개 서브탭(`통합 요약`/`백업 카탈로그`/`복구 리허설`/`마이그레이션`/`DDL 감사로그`/`체크포인트`) 및 환경 필터(`ALL`/`dev`/`stg`/`prd`) 구현<br>• [sysOpsV1Routes.test.ts](/tests/server/sysOpsV1Routes.test.ts) 무의존성 HTTP 라우트 통합 테스트(`503` 및 6개 엔드포인트 `200`) 검증 | [0076-02 작업리뷰](/docs/08.리뷰/01.작업리뷰/세션0076-0100/0076-02_작업리뷰-5P04_db_ops_세부테이블뷰_및_라우트통합검증.md)<br>PR `#216` |
| **`[0076-03]`** | • 우분투 실 DB(`192.168.219.125:35432/moabogo_dev`, PostgreSQL 17.12) 대상 `db:check`, `db:validate`, `db:pii-mask`(8개 `*_enc` 컬럼 탐지), `db:backup-record`(id=1), `db:restore-drill`(PASS, 59 tables, 51ms), `db:verify-rbac` 및 `initOpsDbPool()`+`getDbOpsOverview()` 실증 통과 | [0076-03 작업리뷰](/docs/08.리뷰/01.작업리뷰/세션0076-0100/0076-03_작업리뷰-5P04_우분투_실DB_pgBackRest_db_ops_실증검증.md)<br>PR `#217` |

---

## 2. 잘된 점 (Keep)

1. **`app_user` RBAC 경계와 `SCR-SYS-01` 관제의 완벽한 양립**: `app_user`의 `db_ops` 접근 차단을 100% 유지하면서, `max: 3` 소규모 `opsPool`(`DB_OPS_URL*`)을 별도 격리해 `SCR-SYS-01` 운영 모니터링 API를 안전하게 연결했습니다.
2. **우분투 실 DB(`moabogo_dev`) 엔드투엔드 실증**: 단위/모의 테스트에 그치지 않고 `moabogo_dev` 실 DB에 `backup_catalog` 및 `restore_drill_logs`를 직접 적재·조회하며 RBAC 경계까지 재검증했습니다.

---

## 3. 개선 및 다음 세션 인계 (Try / Next)

- **`5P-05` 착수 (`[0077]`)**: 5차 우선작업계획(`050005`)의 마지막 단계인 **`5P-05` (잔여 고도화 백로그 통합 `BKL-OCR-03` 하이브리드 PDF OCR · `BKL-FIX-04` 고정수입 Cron/카드사 파서 · `BKL-EXP-06` 통장 배치 처리 및 `dev` ➔ `stg` ➔ `prd` 통합 E2E 검증)**를 진행합니다.
