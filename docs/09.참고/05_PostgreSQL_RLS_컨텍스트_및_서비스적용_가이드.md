# PostgreSQL RLS 컨텍스트(`app.current_user_id`) 개념 및 서비스 적용 가이드

- **작성 일자**: 2026-12-07 (세션 `[0088-02]`)
- **관련 스키마/코드**: `V0003` RLS 마이그레이션, [server/db/repository.ts](/server/db/repository.ts), [server/routes/routeHelpers.ts](/server/routes/routeHelpers.ts)
- **연계 작업**: `6P-01` (전 리포지토리 RLS 컨텍스트 전수 점검)

---

## 1. RLS(Row-Level Security) 컨텍스트 개념과 기능

### 1.1 개념
- **PostgreSQL Row-Level Security(RLS)**는 테이블 단위의 권한(`GRANT SELECT/INSERT/UPDATE/DELETE`)을 넘어, **행(Row) 단위로 접근 가능 여부를 DB 엔진 수준에서 강제**하는 보안 기능입니다.
- 모아보고는 단일 애플리케이션 DB Role(`app_user`)이 커넥션 풀(`pg.Pool`)을 공유하므로, 각 HTTP 요청을 처리할 때 **"현재 요청의 주인이 누구인가"**를 PostgreSQL 트랜잭션 로컬 세션 변수(`app.current_user_id`)로 전달해야 합니다.

### 1.2 핵심 기능 및 보안 효과
1. **다중 방어(Defense-in-Depth)**: 애플리케이션 SQL에서 실수로 `WHERE user_id = $1` 조건을 누락하더라도, DB RLS 정책이 타인의 행 조회·수정·삭제를 자동 차단합니다.
2. **커넥션 풀 격리 안전성**: `set_config('app.current_user_id', $1, true)`의 3번째 인자 `true`(`is_local`)를 통해 **현재 트랜잭션 내에서만** 사용자 ID가 유효하며, `COMMIT`/`ROLLBACK` 시 자동 초기화되어 풀 재사용 시 타 사용자 컨텍스트 오염을 방지합니다.
3. **Fail-Closed 원칙**: `app.current_user_id`가 설정되지 않았거나 잘못된 값이면 RLS 정책에 따라 소유자 스코프 테이블 조회 결과가 `0건`으로 격리됩니다.

---

## 2. 모아보고 구현 방법 (`server/db/repository.ts`)

모아보고 백엔드는 [server/db/repository.ts](/server/db/repository.ts)에 3가지 표준 RLS 유틸리티를 제공합니다.

### 2.1 `setRlsUserContext(executor, userId)`
- `UUID_REGEX`로 유효한 UUID인지 검증한 뒤, `SELECT set_config('app.current_user_id', $1, true)`를 실행합니다.
- **주의**: 반드시 트랜잭션(`BEGIN ... COMMIT`) 내부의 동일 `PoolClient`에서 호출해야 합니다. `Pool`에 직접 단발성으로 호출하면 다음 쿼리가 다른 커넥션에 할당되어 설정이 유실됩니다.

### 2.2 `withTransaction(pool, fn, rlsUserId)`
```ts
return withTransaction(pool, async (client) => {
  // BEGIN 직후 setRlsUserContext(client, rlsUserId)가 자동 실행된 상태
  const res = await client.query('SELECT ...');
  return res.rows;
}, userId);
```
- `BEGIN` 직후 `rlsUserId`가 전달되면 자동으로 `setRlsUserContext(client, rlsUserId)`를 실행합니다.
- `fn` 내부에서 추가 중첩 쿼리를 수행할 때도 동일 `client`를 사용하므로 RLS 컨텍스트가 유지됩니다.

### 2.3 `runWithRls(executor, userId, fn)`
- `userId`가 유효한 UUID가 아니면 즉시 `UnauthorizedError`를 발생시킵니다.
- `executor`가 `Pool`이면 자동으로 `withTransaction(pool, (client) => fn(client), userId)`로 승격하여 트랜잭션 + RLS 컨텍스트를 함께 보장합니다.
- `executor`가 이미 트랜잭션 중인 `PoolClient`이면 해당 `client`에 `setRlsUserContext`를 설정한 뒤 `fn(executor)`를 실행합니다.

---

## 3. 서비스 적용 방안 및 구현 규칙

### 3.1 계층별 책임 분리
| 계층 | 책임 | 표준 패턴 |
| :--- | :--- | :--- |
| **라우트 계층** (`server/routes/*`) | JWT 검증 후 변조 불가능한 사용자 ID 추출 | `const userId = resolveRequestUserId(req, res);` (`res.locals.authUser.userId`만 신뢰, `x-user-id` 헤더/쿼리 신뢰 금지) |
| **리포지토리 조회** (`server/repositories/*`) | 단일·복수 `SELECT` 시 사용자 격리 | `runWithRls(executor, userId, (exec) => exec.query(...))` |
| **리포지토리 쓰기/트랜잭션** | 다중 DML 트랜잭션 + RLS 동시 적용 | `withTransaction(pool, async (client) => { ... }, userId)` (3번째 인자 `rlsUserId` 필수 전달) |

### 3.2 예외 케이스 및 주의사항
1. **인증 전 회원가입/로그인 (`userRepository.ts`)**: 로그인 전에는 `userId`가 확정되지 않으므로, `public.users`의 인증 조회·생성 흐름은 `V0003` RLS 정책에서 허용된 범위 내에서만 동작해야 합니다.
2. **비회원/공용 테이블 (`game_live_rooms`, `system_codes`)**: 게스트가 참여하는 게임방이나 공용 마스터 코드는 개인 `user_id` RLS 대상이 아니므로, `V0003` 정책과 리포지토리 접근 방식이 일치하는지 확인합니다.
3. **트랜잭션 내 `rlsUserId` 누락 방지**: `withTransaction(pool, fn)` 호출 시 3번째 인자 `rlsUserId`를 생략하면 내부에서 수동으로 `setRlsUserContext`를 호출하지 않는 한 RLS 컨텍스트가 비어 있게 됩니다. 코드 리뷰 시 `withTransaction`의 3번째 인자 또는 `runWithRls` 사용 여부를 필수 점검합니다.
4. **배치/Cron 작업 (`recurringRuleRepository.ts` 등)**: 백그라운드 스케줄러처럼 HTTP 요청 컨텍스트가 없는 경우에도 각 대상 규칙/레코드의 소유자 `userId`를 기준으로 트랜잭션 단위 `setRlsUserContext`를 설정합니다.
