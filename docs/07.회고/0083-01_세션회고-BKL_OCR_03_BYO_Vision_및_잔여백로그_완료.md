# [세션회고] 0083: `BKL-OCR-03` Phase 4 BYO Vision 보안 어댑터 및 잔여 백로그 완료

- **세션명**: `[0083]BKL_OCR_03_BYO_Vision_보안어댑터_및_잔여백로그_구현`
- **이슈 번호**: `#236`
- **작업 일자**: 2026-12-06
- **완료 PR**: `#237` (`[0083-01]` BYO Vision 보안 어댑터 & PG16 검색 보완), `#238` (`[0083-02]` `BKL-LAD-03` & `BKL-DUT-01`), `#239` (`[0083-03]` `BKL-CAL-01` & 처리중 백로그 4종 현행화), `#240` (`[0083-04]` `BKL-DATA-01` 완료 현행화)
- **대상 브랜치**: `dev` / `stg` / `main`

---

## 1. 세션 목표 및 달성 현황

`BKL-OCR-03` Phase 4(실 BYO Vision HTTP 어댑터 + SSRF `redirect: 'error'` + PG16 검색 보완) 구현을 시작으로, 잔여 코드성 백로그(`BKL-LAD-03`, `BKL-DUT-01`, `BKL-CAL-01`)를 모두 구현·검증하고 백로그 현황표([docs/06.백로그/README.md](/docs/06.백로그/README.md))를 현행화했습니다.

| 구분 | 주요 성과 | 관련 산출물 |
| :--- | :--- | :--- |
| **`[0083-01]` `BKL-OCR-03` Phase 4** (PR `#237`) | • `byoVisionAdapter.ts`: `validateByoVisionEndpoint` + `fetch(..., { redirect: 'error', signal: AbortSignal.timeout })` 실 HTTP 어댑터 구현, 엔드포인트 origin별 동시성 큐(`createByoVisionQueue`), 전/후 PII 마스킹, `cleanOcrOutput` 코드펜스 정제, `isSupportedVisionImageMime` 비이미지 첨부 차단<br>• `p05V1Routes.ts`: `byo_opt_in: true` 강제(`400 BYO_OPT_IN_REQUIRED`), `SSRF_BLOCKED` 시 `failOcrTask` 고아 태스크 방지, HTTP/타임아웃 오류 시 로컬 EasyOCR `202` 안전 폴백<br>• `ocrRepository.ts`: `extractChoseong(q)` 공백 시 `ILIKE '%%'` 전체 매칭 버그 수정 | [byoVisionAdapter.ts](/server/services/byoVisionAdapter.ts) · [p05V1Routes.ts](/server/routes/p05V1Routes.ts) · [ocrRepository.ts](/server/repositories/ocrRepository.ts) · [p05BacklogAndE2E.test.ts](/tests/server/p05BacklogAndE2E.test.ts) |
| **`[0083-02]` `BKL-LAD-03` · `BKL-DUT-01`** (PR `#238`) | • `gameSecurityEngine.ts`: `crypto.randomInt` CSPRNG 사다리/룰렛 결과 생성 + `HMAC-SHA256` 서명/검증(`timingSafeEqual`), `pg_advisory_xact_lock` + `FOR UPDATE` 원자적 좌석 점유(`409 SEAT_ALREADY_CLAIMED`), 방장 토큰 검증 및 중복 `resolve` `409 GAME_ROOM_CLOSED` 차단<br>• `shortUrlService.ts`: Open Redirect 화이트리스트 차단(`400`), CSPRNG 단축 코드, 경량 QR SVG 데이터 URI 생성 및 `GET /i/:shortCode` `302`/`404` 라우트 구현 | [gameSecurityEngine.ts](/server/services/gameSecurityEngine.ts) · [shortUrlService.ts](/server/services/shortUrlService.ts) · [bklLad03AndDut01.test.ts](/tests/server/bklLad03AndDut01.test.ts) |
| **`[0083-03]` `BKL-CAL-01` & 처리중 백로그 현행화** (PR `#239`) | • `calendarRepository.ts`: `public.day_schedules` + `public.day_diaries` RLS 통합 조회(`listUnifiedCalendarEvents`, 최대 93일 범위 제한) 및 일정 등록(`createDaySchedule`) 구현<br>• `BKL-SYNC-02`, `BKL-ROU-01`, `BKL-CAR-01` 기존 2차 백엔드 연동 확인 및 `BKL-CAL-01` 포함 4종 `완료` 현행화 | [calendarRepository.ts](/server/repositories/calendarRepository.ts) · [bklCal01.test.ts](/tests/server/bklCal01.test.ts) · [README.md](/docs/06.백로그/README.md) |
| **`[0083-04]` `BKL-DATA-01` 현행화** (PR `#240`) | • 전 도메인(17개 리포지토리, `V0001`~`V0003` 마이그레이션) 코드·스키마 연동 완료 반영 (`prd` 운영 반영은 `BKL-OPS-01`로 분리 유지) | [README.md](/docs/06.백로그/README.md) |

---

## 2. 검증 결과

- `npm run lint` (`tsc --noEmit`): **0 error** 통과
- `npm test` (`node --import tsx --test "tests/**/*.test.ts"`): **23개 스위트, 139개 테스트 전체 통과** (`pass: 139, fail: 0, skipped: 0`)
- `npm run build` (`vite build`): **성공** (`5.51s`, `dist/` 빌드 완료)

---

## 3. 잘된 점 (Keep) & 다음 세션 인계 (Try / Next)

- **Keep**: 각 태스크마다 `보완검토`에서 지적한 경계 조건(`isSupportedVisionImageMime`, `SSRF_BLOCKED` 시 `failOcrTask`, 중복 `resolve` `409 GAME_ROOM_CLOSED`, `searchOcrResults` `'%%'` 방지)을 즉시 코드와 테스트에 반영해 품질을 높였습니다.
- **Next**:
  - 코드·스키마·테스트 레벨의 백로그는 모두 완료되었으며, [docs/06.백로그/README.md](/docs/06.백로그/README.md)에 남은 미완료 항목은 운영 배포·인프라 과제인 **`BKL-OPS-01`**(운영 DB `moabogo_prd` `V0002`/`V0003` 반영 및 `pgBackRest` PITR 리허설)과 **`BKL-OPS-02`**(운영 환경 보안 변수 및 `trust proxy` 배포 설정) 2건입니다.
