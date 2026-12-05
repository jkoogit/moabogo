# [작업리뷰] 0072-02: `dev` 환경 RBAC 역할 분리 실증 및 CI 빈 DB 검증 게이트 구축

- **세션 / 태스크**: `[0072-02]` (이슈 `#201`)
- **작업 일자**: 2026-12-05
- **작업 브랜치**: `task/0072_02_rbac_ci_gate`

---

## 1. 작업 요약

우분투 `moabogo_dev`에 `ops_migrator_dev` / `app_user_dev` 역할을 생성해 `.env` 양 계정 실접속 및 `npm run db:verify-rbac` 권한 경계를 실증하고, PR 단계에서 빈 PostgreSQL 17 컨테이너에 `V0001`부터 끝까지 자동 검증하는 GitHub Actions CI 게이트와 `dev`/`stg`/`prd` 환경별 RBAC 스크립트를 구축했습니다.

---

## 2. 변경 및 신규 산출물

| 구분 | 파일 경로 | 핵심 내용 |
| :---: | :--- | :--- |
| **수정** | [db-validate.ts](/agentwork/db-ops/db-validate.ts) · [cli.ts](/agentwork/db-ops/cli.ts) · [package.json](/package.json) | `runDbVerifyRbac` (`db:verify-rbac`) 구현 및 비슈퍼유저(`ops_migrator_dev`) 실행 시 `DATABASE_URL`(`app_user_dev`) 직접 접속 fallback 지원 |
| **신규** | [db-migration-ci.yml](/.github/workflows/db-migration-ci.yml) | `pgvector/pgvector:pg17` 빈 DB 위에서 `lint` · `test` · `db:migrate` · `db:validate` · `db:history` · `db:verify-rbac` 자동 검증 워크플로우 |
| **수정/신규** | [261205_01_bootstrap_roles.sql](/db/scripts/261205_01_bootstrap_roles.sql) · [261205_02_bootstrap_roles_dev.sql](/db/scripts/261205_02_bootstrap_roles_dev.sql) · [261205_03_bootstrap_roles_stg.sql](/db/scripts/261205_03_bootstrap_roles_stg.sql) · [261205_04_bootstrap_roles_prd.sql](/db/scripts/261205_04_bootstrap_roles_prd.sql) | `db_ops` 권한, `PUBLIC` 회수, `public` 함수 실행권한, 기존 테이블 `OWNER` 이관 포함 환경별 RBAC 스크립트 |
| **수정** | [03-데이터_시스템_운영_및_백업복구_전략.md](/docs/04.데이터/03-데이터_시스템_운영_및_백업복구_전략.md) · [5차 우선작업계획](/docs/05.계획/261205_5차계획_데이터플랫폼_구축_및_백엔드_실DB_영속화_로드맵.md) | `db:verify-rbac` 사용법 및 `5P-01` · `5P-02` 완료 상태 현행화 |

---

## 3. 검증 결과

- `npm run db:verify-rbac` (`dev`): `ops_migrator_dev` · `app_user_dev` 존재, `public` SELECT 허용(`26`건), `db_ops` 조회 차단, `public` DDL 차단, `ops_migrator_dev` `db_ops` 조회 허용 등 6개 항목 전체 `pass`
- `npm run lint` (`tsc --noEmit`): 통과 (exit 0)
- `npm test`: **89개 테스트 / 20개 스위트 전체 통과** (`fail: 0`, `skipped: 0`)
