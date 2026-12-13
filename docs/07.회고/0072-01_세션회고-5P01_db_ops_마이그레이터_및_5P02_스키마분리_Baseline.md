# [세션회고] 0072: `5P-01` `db-ops` 마이그레이터 완결 및 `5P-02` `public`/`db_ops` 스키마 분리 Baseline 구축

- **세션명**: `[0072]5P01_db_ops_마이그레이터_및_5P02_스키마분리_Baseline`
- **이슈 번호**: `#201` (종결)
- **PR 번호**: `#202` (`[0072-01]`), `#203` (`[0072-02]`)
- **작업 일자**: 2026-12-05
- **대상 브랜치**: `dev` / `stg` / `main`

---

## 1. 세션 목표 및 달성 현황

5차 우선작업계획(`050005`)의 **`5P-01`(`agentwork/db-ops` 마이그레이터·검증기) 및 `5P-02`(`public`/`db_ops` 스키마 분리 Baseline·RBAC·CI 빈 DB 게이트)를 100% 완결**했습니다.

| 태스크 | 주요 성과 | 관련 산출물 / PR |
| :--- | :--- | :--- |
| **`[0072-01]`** | • [db-migrate.ts](/agentwork/db-ops/db-migrate.ts) · [db-validate.ts](/agentwork/db-ops/db-validate.ts) · [cli.ts](/agentwork/db-ops/cli.ts) 구현 (`migrate`, `rollback`, `validate`, `history`, `SHA-256` 불변성 검증, `prd` 파괴적 SQL·Undo 차단 가드)<br>• [V0001__baseline_public_data_rbac.sql](/db/migrations/V0001__baseline_public_data_rbac.sql) 및 [U0001__baseline_public_data_rbac.sql](/db/migrations/U0001__baseline_public_data_rbac.sql) 작성 (`public` 59개 업무 테이블 + `서비스코드-번호 테이블명 [v4.0]` 코멘트 + 멱등 Upsert 시드, `db_ops` 5개 관리 테이블 + `ddl_command_end` 이벤트 트리거 `trg_moabogo_ddl_audit`)<br>• 우분투 `moabogo_dev` 실DB 적용(`565ms`, `SHA-256: 526cfc27bb30`), `ddl_audit_logs` `797`건 포착 확인<br>• [03-데이터_시스템_운영_및_백업복구_전략.md](/docs/04.데이터/03-데이터_시스템_운영_및_백업복구_전략.md) 이력 확인 방안 반영, `BKL-DATA-01` `처리중` 전환 | [0072-01 작업리뷰](/docs/08.리뷰/01.작업리뷰/세션0051-0075/0072-01_작업리뷰-db_ops_마이그레이터_및_V0001_Baseline_구축.md)<br>PR `#202` |
| **`[0072-02]`** | • `npm run db:verify-rbac` 구현 및 `.env` 양 계정(`DATABASE_URL`=`app_user_dev`, `DATABASE_URL_DEV`=`ops_migrator_dev`) 우분투 `moabogo_dev` 실접속·권한 경계 실증(6/6 `pass`)<br>• `db_ops` 권한·`PUBLIC` 회수·`public` 함수 실행권한·기존 테이블 `OWNER` 이관을 포함한 [261205_02_bootstrap_roles_dev.sql](/db/scripts/261205_02_bootstrap_roles_dev.sql) · [261205_03_bootstrap_roles_stg.sql](/db/scripts/261205_03_bootstrap_roles_stg.sql) · [261205_04_bootstrap_roles_prd.sql](/db/scripts/261205_04_bootstrap_roles_prd.sql) 생성<br>• PR 빈 DB 검증 게이트([db-migration-ci.yml](/.github/workflows/db-migration-ci.yml)) 구축 및 `050005` `5P-01`·`5P-02` 완료 반영 | [0072-02 작업리뷰](/docs/08.리뷰/01.작업리뷰/세션0051-0075/0072-02_작업리뷰-dev_RBAC_실증_및_CI_빈DB_검증게이트_구축.md)<br>PR `#203` |

---

## 2. 잘된 점 (Keep)

1. **관리 스키마명 `db_ops` 정합화 및 `서비스코드-번호 테이블명 [버전]` 표준화**: `data` 대신 `db_ops`를 채택해 `agentwork/db-ops` CLI와 의미를 1:1 일치시켰고, `public` 59개 + `db_ops` 5개 전 테이블에 `SYS-01 ... [v4.0]` / `OPS-01 ... [v4.0]` 코멘트를 일관 적용했습니다.
2. **비슈퍼유저(`ops_migrator_dev`) 실환경 검증으로 엣지 케이스 조기 해결**: `.env` 전환 직후 `db:verify-rbac`를 재실행해 `SET LOCAL ROLE` 권한 제약을 즉시 발견하고 `DATABASE_URL`(`app_user_dev`) 직접 접속 fallback으로 보완했습니다.

---

## 3. 개선 및 다음 세션 인계 (Try / Next)

- **사용자 수동 1회 실행 안내 (`devdbusr` 권한)**: `moabogo_dev`의 기존 64개 테이블(`public` 59 + `db_ops` 5) `tableowner`가 `devdbusr`이므로, 향후 `V0002`+ 마이그레이션을 `ops_migrator_dev`로 실행하기 전에 `devdbusr` 계정으로 [261205_02_bootstrap_roles_dev.sql](/db/scripts/261205_02_bootstrap_roles_dev.sql)의 `OWNER TO ops_migrator_dev` 블록을 1회 실행해 두어야 합니다.
- **차기 세션(`[0073]`)**: 5차 우선작업계획(`050005`) **`5P-03`: Express 백엔드 실 DB 영속화 & 핵심 도메인 API** 착수 (`server.ts` 인메모리 저장소를 `app_user_dev` 기반 PostgreSQL `pg` Pool · Repository 계층으로 단계적 전환).
