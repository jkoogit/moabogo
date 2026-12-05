# [작업리뷰] 0072-01: `agentwork/db-ops` 마이그레이터 및 `V0001` `public`/`db_ops` Baseline 구축

- **세션 / 태스크**: `[0072-01]` (이슈 `#201`)
- **작업 일자**: 2026-12-05
- **작업 브랜치**: `task/0072_01_db_ops_migrate_baseline`

---

## 1. 작업 요약

5차 우선작업계획(`050005`)의 `5P-01` 완결 및 `5P-02` Baseline 구축을 수행했습니다. `agentwork/db-ops`에 `db-migrate`, `db-validate`, `db-history`를 구현하고, 우분투 `moabogo_dev`에 `public`(59개 업무 테이블 + `서비스코드-번호 테이블명 [v4.0]` 코멘트 태깅 + 기준데이터 멱등 Upsert)과 `db_ops`(5개 관리 테이블 + `ddl_command_end` 이벤트 트리거)를 분리 구축하여 실 DB 검증까지 완료했습니다.

---

## 2. 변경 및 신규 산출물

| 구분 | 파일 경로 | 핵심 내용 |
| :---: | :--- | :--- |
| **신규** | [db-migrate.ts](/agentwork/db-ops/db-migrate.ts) | `V`/`U`/`B` 파싱·정렬, CRLF/LF 정규화 `SHA-256` 불변성 검증, `prd`/`stg` Undo 차단 및 `prd` `DROP`/`TRUNCATE` 가드 |
| **신규** | [db-validate.ts](/agentwork/db-ops/db-validate.ts) | `SHA-256` 무결성 대조, `public`(59)/`db_ops`(5) 테이블 수 검증, `trg_moabogo_ddl_audit` 및 수동 DDL 탐지, `runDbHistory` 이력 조회 |
| **수정** | [cli.ts](/agentwork/db-ops/cli.ts) · [db-check.ts](/agentwork/db-ops/db-check.ts) · [package.json](/package.json) | `migrate`, `rollback`, `validate`, `history` 서브커맨드 및 `db:migrate`/`db:validate`/`db:history` 스크립트 추가 |
| **신규** | [V0001__baseline_public_data_rbac.sql](/db/migrations/V0001__baseline_public_data_rbac.sql) | `db_ops` 5개 관리 테이블 + `ddl_command_end` 트리거 + `public` 59개 테이블 이관/`COMMENT` 태깅 + 멱등 Upsert 시드 |
| **신규** | [U0001__baseline_public_data_rbac.sql](/db/migrations/U0001__baseline_public_data_rbac.sql) | `dev` 환경 전용 Baseline 역연산 스크립트 |
| **신규** | [261205_01_bootstrap_roles.sql](/db/scripts/261205_01_bootstrap_roles.sql) | 환경별(`dev`/`stg`/`prd`) `ops_migrator_{env}` / `app_user_{env}` 역할 분리 및 권한 부여 템플릿 |
| **신규** | [db-migrate.test.ts](/tests/db-ops/db-migrate.test.ts) | `V`/`U`/`B` 파싱, `SHA-256` 정규화, `prd` 파괴적 SQL 탐지, `stg`/`prd` Undo 차단 단위 테스트 5건 |
| **수정** | [03-데이터_시스템_운영_및_백업복구_전략.md](/docs/04.데이터/03-데이터_시스템_운영_및_백업복구_전략.md) · [01.PostgreSQL정책.md](/docs/00.인프라/05.PostgreSQL/01.PostgreSQL정책.md) | `db_ops` 스키마 체계, `서비스코드-번호 테이블명 [버전]` 코멘트 규칙, 이력 확인 방안 및 RBAC 가이드 반영 |
| **수정** | [docs/06.백로그/README.md](/docs/06.백로그/README.md) · [02-backlog-spec.md](/docs/01.프로젝트/02-backlog-spec.md) | `BKL-DATA-01` 상태 `등록` ➔ `처리중` (`0072` 1차 Baseline 완료) 현행화 |

---

## 3. 검증 결과

- `npm run db:migrate` (`dev`): `V0001__baseline_public_data_rbac.sql` 적용 완료 (`565ms`, `SHA-256: 526cfc27bb30`)
- `npm run db:validate` (`dev`): `public` `59/59`, `db_ops` `5/5`, `trg_moabogo_ddl_audit` 활성(`mode=O`), `ddl_audit_logs` `797`건(`non_db_ops=0`) 전체 `pass`
- `npm run db:check` / `npm run db:history`: `schemas = db_ops, public`, `db_ops.migration_history = initialized` 확인
- `npm run lint` (`tsc --noEmit`): 통과 (exit 0)
- `npm test`: **89개 테스트 / 20개 스위트 전체 통과** (`fail: 0`, `skipped: 0`)
