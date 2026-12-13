# [작업리뷰] 0071-02: `agentwork/db-ops` 기본 모듈 구축 및 우분투 `dev` 실접속 검증

- **세션 / 태스크**: `[0071-02]` (이슈 `#197`)
- **작업 일자**: 2026-12-05
- **작업 브랜치**: `task/0071_02_agentwork_db_ops_check`

---

## 1. 작업 요약

`jkoogit/jkadh`의 `packages/harness-cli/src/db` 패턴을 참고하여 프론트엔드(`/src/`)와 완전히 격리된 `agentwork/db-ops/` 기본 모듈(`db-config`, `db-client`, `db-check`, `cli`)을 구현하고, 우분투 `moabogo_dev` 실DB 접속 검증 및 사용방법 문서 현행화를 완료했습니다.

---

## 2. 변경 및 신규 산출물

| 구분 | 파일 경로 | 핵심 내용 |
| :---: | :--- | :--- |
| **신규** | [db-config.ts](/agentwork/db-ops/db-config.ts) | `.env` / `process.env` 기반 `dev`/`stg`/`prd` URL 파싱 및 누락·오류 시 `blocked` 안전 차단 |
| **신규** | [db-client.ts](/agentwork/db-ops/db-client.ts) | `pg` 드라이버(`Client`) 기반 연결 래퍼 (`connectionTimeoutMillis: 5000`, `application_name: 'moabogo-db-ops'`) |
| **신규** | [db-check.ts](/agentwork/db-ops/db-check.ts) | DB 접속·버전·스키마·`public` 테이블 수·`data.migration_history` 상태 점검 리포트 |
| **신규** | [cli.ts](/agentwork/db-ops/cli.ts) | `check [--env dev\|stg\|prd]` CLI 엔트리포인트 |
| **신규** | [db-config.test.ts](/tests/db-ops/db-config.test.ts) | URL 파싱, 누락 차단, 비밀번호 비노출 단위 테스트 3건 |
| **수정** | [package.json](/package.json) / [package-lock.json](/package-lock.json) | `pg`, `@types/pg` 의존성 추가 및 `db:check` 스크립트 등록 |
| **수정** | [03-데이터_시스템_운영_및_백업복구_전략.md](/docs/04.데이터/03-데이터_시스템_운영_및_백업복구_전략.md) | `agentwork/db-ops` 사용방법, `.env` URL 인코딩 규칙 및 `PostgreSQL 17.12` 실측 결과 반영 |
| **수정** | [01.PostgreSQL정책.md](/docs/00.인프라/05.PostgreSQL/01.PostgreSQL정책.md) | 엔진 버전 실측(`PostgreSQL 17.12`) 및 `npm run db:check` 검증 절차 반영 |

---

## 3. 검증 결과

- `npm run lint` (`tsc --noEmit`): 통과 (exit 0)
- `npm test`: **84개 테스트 / 20개 스위트 전체 통과** (`fail: 0`, `skipped: 0`)
- `npm run db:check`: 우분투 `moabogo_dev` (`192.168.219.125:35432`, `devdbusr`) 접속 `pass` / **`PostgreSQL 17.12 (Debian 17.12-1.pgdg12+1)`** 확인
