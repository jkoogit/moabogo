# [작업리뷰] 0076-01: `5P-04` `pgBackRest` 백업·GFS·복구 리허설 및 `SCR-SYS-01` 연동

- **세션 / 태스크**: `[0076-01]` (이슈 `#214`)
- **작업 일자**: 2026-12-05
- **작업 브랜치**: `task/0076_01_pgbackrest_sys_api` ➔ `dev`
- **근거 문서**:
  - [261205_5차계획_데이터플랫폼_구축_및_백엔드_실DB_영속화_로드맵.md](/docs/05.계획/261205_5차계획_데이터플랫폼_구축_및_백엔드_실DB_영속화_로드맵.md) (`050005`, `5P-04`)
  - [03-데이터_시스템_운영_및_백업복구_전략.md](/docs/04.데이터/03-데이터_시스템_운영_및_백업복구_전략.md) (`040005` v1.1)

---

## 1. 구현 내역 요약

### 1.1 `pgBackRest` 설정 템플릿 및 우분투 운영 스크립트
- [261205_05_pgbackrest.conf.template](/db/scripts/261205_05_pgbackrest.conf.template): `/var/svc-backups/moabogo/pgbackrest`, `aes-256-cbc` 암호화, WAL 연속 아카이빙, `--db-include=moabogo_prd` 격리 PITR 복구 설정 템플릿 추가
- [261205_06_pgbackrest_ops.sh](/db/scripts/261205_06_pgbackrest_ops.sh): `init`, `backup-full`, `backup-diff`, `milestone-dump`, `restore-drill` 실행 스크립트 추가

### 1.2 `agentwork/db-ops` CLI 백업·GFS·PII 마스킹·PITR 리허설 확장
- [db-backup.ts](/agentwork/db-ops/db-backup.ts):
  - `runBackupRecord`: `db_ops.backup_catalog` 등록 및 GFS 보관 만료일(`DAILY` 14일, `WEEKLY` 56일, `MONTHLY` 365일, `QUARTERLY` 1095일, `YEARLY` 1825일) 자동 산정
  - `runGfsPrune`: 만료된 비잠금 백업 정리(`retention_lock_yn = TRUE` 보호)
  - `runPiiMask`: `prd` 환경 차단 가드 + `information_schema.columns` 기반 `*_enc` 컬럼 멱등 가명화(`MASKED_`)
  - `runRestoreDrill`: `public` 59개 / `db_ops` 5개 / 마이그레이션 무결성 검증 후 `db_ops.restore_drill_logs`에 `PASS`/`FAIL` 기록
- [cli.ts](/agentwork/db-ops/cli.ts) 및 [package.json](/package.json): `db:backup-record`, `db:gfs-prune`, `db:pii-mask`, `db:restore-drill` 명령 추가

### 1.3 `opsPool` 격리 및 `SCR-SYS-01` `db_ops.*` 조회 API·UI 연동
- [pool.ts](/server/db/pool.ts): `app_user` RBAC 격리를 유지하면서 `DB_OPS_URL` / `DB_OPS_URL_DEV` / `DATABASE_URL_DEV` 기반 `initOpsDbPool` / `getOpsDbPool` (`max: 3`) 신설
- [dbOpsRepository.ts](/server/repositories/dbOpsRepository.ts) & [sysOpsV1Routes.ts](/server/routes/sysOpsV1Routes.ts): `/api/v1/system/db-ops/overview`, `/backups`, `/restore-drills`, `/migrations`, `/ddl-audits` 구현 및 [server.ts](/server.ts) 등록
- [DbOpsMonitoringPanel.tsx](/src/sample/screen/system/DbOpsMonitoringPanel.tsx), [InfraAuthFinanceTabs.tsx](/src/sample/screen/system/InfraAuthFinanceTabs.tsx), [SCR_SYS_01_시스템운영관리.tsx](/src/sample/screen/SCR_SYS_01_시스템운영관리.tsx): `SCR-SYS-01` 인프라 관제 탭 실시간 API 연동 및 `503 DB_OPS_UNAVAILABLE` 안전 폴백 구현

---

## 2. 검증 결과
- `npm run lint` (`tsc --noEmit`): 통과 (`exit code 0`)
- `npm test` (`tests/**/*.test.ts`): 전체 스위트 통과 (`exit code 0`)
- `node --import tsx --test tests/server/dbOpsRepository.test.ts`: **6 tests / 6 pass / 0 fail** (모의 `DbClient` / `QueryExecutor` 기반)
- `npm run build` (`vite build`): 통과 (`exit code 0`, `5.34s`)
