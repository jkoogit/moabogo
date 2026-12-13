# 모아보고(MoaBogo) 백로그 현황 관리 인덱스 (`docs/06.백로그/`)

- **문서 ID**: `060000` (`/docs/06.백로그/README.md`)
- **버전**: v1.0
- **최종 수정일**: 2026-12-06 (세션 `[0083]`)
- **총괄 명세 연계**: [02-backlog-spec.md](/docs/01.프로젝트/02-backlog-spec.md) · [문서관리정책](/docs/00.인프라/00.문서관리/01.문서관리정책.md)

본 문서는 `docs/06.백로그/` 하위 상세 스펙 문서와 [백로그 총괄 명세서](/docs/01.프로젝트/02-backlog-spec.md)에 등록된 모든 백로그 과제의 **상태(`등록` / `처리중` / `완료`), 등록세션, 등록일시, 처리세션, 관련 문서**를 1:1로 통합 추적하는 단일 진실 공급원(SSOT) 인덱스입니다.

---

## 📋 1. 백로그 상태 정의 및 거버넌스

- **상태 구분**:
  - `등록`: 과제 도출 및 명세 등록 완료, 구현/조치 착수 대기 상태
  - `처리중`: 일부 선행 Phase(프론트엔드/계약/모의 구현 등) 완료 후 후속 백엔드·운영 연계 진행 중
  - `완료`: 인수 기준(Acceptance Criteria) 및 검증을 모두 충족하여 종결된 상태
- **관리 원칙**:
  - 모든 링크는 프로젝트 루트 기준 상대경로(`/docs/...`, `/src/...`)로 표기합니다.
  - 세션 중 백로그가 등록되거나 상태가 변경될 때 본 파일과 [02-backlog-spec.md](/docs/01.프로젝트/02-backlog-spec.md)를 함께 현행화합니다.

---

## 📊 2. 백로그 전체 현황판 (상세 스펙 & 총괄 명세 통합)

| 백로그 ID | 우선순위 | 영역 | 과제명 | 상태 | 등록세션 | 등록일시 | 처리세션 | 상세 스펙 / 관련 문서 |
| :---: | :---: | :---: | :--- | :---: | :---: | :---: | :---: | :--- |
| **`BKL-DATA-01`** | **P0** | 데이터/백엔드 | PostgreSQL 16 실제 원장 테이블 마이그레이션 & ORM 연동 | **완료** | `0009` | 2026-10-17 | `0072` · `0083` | [01.데이터설계.md](/docs/04.데이터/01.데이터설계.md) · [V0001](/db/migrations/V0001__baseline_public_data_rbac.sql) (운영 반영은 `BKL-OPS-01` 이관) |
| **`BKL-SYNC-02`** | **P0** | 오프라인/FSD | 오프라인 우선 IndexedDB 동기화 큐 및 멱등키 일괄 동기화 | **완료** | `0009` | 2026-10-17 | `0053` · `0083` | [syncEngine.ts](/src/services/syncEngine.ts) · [syncRepository.ts](/server/repositories/syncRepository.ts) · [stage2V1Routes.ts](/server/routes/stage2V1Routes.ts) |
| **`BKL-OCR-03`** | **P1** | 인프라/ML/보안 | PDFit·PDFgpu 기반 하이브리드 PDF OCR 및 증빙처리 백엔드 고도화 | **완료** | `0009` | 2026-10-17 | `0077` | [BKL-OCR-03 스펙](/docs/06.백로그/BKL-OCR-03_PDFit_PDFgpu_기반_PDF_OCR_및_증빙처리_백엔드_고도화_스펙.md) · [ocrHybridEngine.ts](/server/services/ocrHybridEngine.ts) |
| **`BKL-FIX-04`** | **P1** | 스케줄러/자동화 | 고정수입 자동 스케줄러(Cron) 및 6대 카드사 명세서 파서 확장 | **완료** | `0009` | 2026-10-17 | `0077` | [cardStatementParser.ts](/server/services/cardStatementParser.ts) · [recurringRuleRepository.ts](/server/repositories/recurringRuleRepository.ts) |
| **`BKL-UX-05`** | **P1** | 프론트엔드/UX | 모바일 뷰포트 터치 타겟(44px) 및 레이어 팝업 반응형 최적화 | **완료** | `0010` | 2026-10-17 | `0013` · `0068` | [02-UI디자인정책-이미지.md](/docs/03.디자인/02-UI디자인정책-이미지.md) |
| **`BKL-EXP-06`** | **P2** | 배치/데이터 | 통장 거래내역서 다중 파일 드롭존 및 대용량 배치 처리 | **완료** | `0010` | 2026-10-17 | `0077` | [bankImportRepository.ts](/server/repositories/bankImportRepository.ts) · [p05V1Routes.ts](/server/routes/p05V1Routes.ts) |
| **`BKL-UX-07`** | **P2** | 프론트엔드/UX | 가계부 책꽂이 상단 여백 전역 토큰화 및 컴팩트 모드 스위치 | **완료** | `0011` | 2026-10-20 | `0068` | [LedgerBookshelfSection.tsx](/src/sample/screen/ledger/LedgerBookshelfSection.tsx) · [index.css](/src/index.css) |
| **`BKL-UX-08`** | **P2** | 프론트엔드/UX | 플랫 레이아웃(Flat Peer Sections) 기반 전역 컴포넌트 구조 리팩토링 | **완료** | `0012` | 2026-10-22 | `0013` | [04-소스코드 및 UIUX 리팩토링 표준지침](/docs/02.아키텍처/04-소스코드_및_UIUX_리팩토링_표준지침.md) |
| **`BKL-UX-09`** | **P2** | 프론트엔드/UX | ELM-RNG-01 증감드래그휠 햅틱 피드백 및 키보드 접근성 강화 | **완료** | `0012` | 2026-10-22 | `0068` | [ElmRng01.tsx](/src/shared/ui/controls/ElmRng01.tsx) · [04-공통요소정의서.md](/docs/03.디자인/04-공통요소정의서.md) |
| **`BKL-DUT-01`** | **P1** | 백엔드/인프라 | 모아당번 단축 URL(`/i/:shortCode`) 백엔드 리다이렉트 API 및 QR코드 생성 | **완료** | `0029` | 2026-11-14 | `0083` | [shortUrlService.ts](/server/services/shortUrlService.ts) · [p05V1Routes.ts](/server/routes/p05V1Routes.ts) |
| **`BKL-LAD-01`** | **P1** | 모아게임/실시간 | 사다리·룰렛 실시간 다자간 방 공유 및 크로스 디바이스 동기화 | **완료** | `0029` | 2026-11-14 | `0030` | [03-실시간동기화-기술검토서.md](/docs/02.아키텍처/03-실시간동기화-기술검토서.md) |
| **`BKL-LAD-02`** | **P1** | 모아게임/실시간 | 사다리·룰렛 참가자 권한(RBAC) 제약 및 접속자 수 세션 카운팅 정밀화 | **완료** | `0030` | 2026-11-15 | `0031` | [03-실시간동기화-기술검토서.md](/docs/02.아키텍처/03-실시간동기화-기술검토서.md) |
| **`BKL-LAD-03`** | **P1** | 백엔드/보안 | 사다리·룰렛 게임공유 백엔드 보안 강화 (RDBMS 세션/분산락/CSPRNG) | **완료** | `0031` | 2026-11-15 | `0083` | [BKL-LAD-03 스펙](/docs/06.백로그/BKL-LAD-03_사다리_룰렛_게임공유_백엔드_보안강화.md) · [gameSecurityEngine.ts](/server/services/gameSecurityEngine.ts) |
| **`BKL-LAD-04`** | **P2** | 프론트엔드/HMR | Vite HMR Fast Refresh 호환성을 위한 게임 컴포넌트-유틸리티 분리 | **완료** | `0034` | 2026-11-16 | `0034` | [ladderEngine.ts](/src/widgets/game/ladder/ladderEngine.ts) |
| **`BKL-GAM-04`** | **P1** | 모아게임/프론트엔드 | 로그인 회원 전용 통합 게임/정산 허브 및 사용자·매장 프리셋 관리 플랫폼 | **완료** | `0037` | 2026-11-17 | `0041` | [BKL-GAM-04 스펙](/docs/06.백로그/BKL-GAM-04_로그인_전용_게임정산_허브_및_회원_매장_컨텐츠_프리셋_연동.md) |
| **`BKL-SYS-01`** | **P1** | 인프라/보안 | 시스템 운영 관리 독립 접근 경로(`/system`) 및 8대 거버넌스 백오피스 | **완료** | `0037` | 2026-11-17 | `0039` | [BKL-SYS-01 스펙](/docs/06.백로그/BKL-SYS-01_시스템_운영관리_독립_접근경로_system_및_백오피스_아키텍처_설계.md) |
| **`BKL-ROU-01`** | **P1** | 라이프/재무루틴 | 모아루틴: 4대 라이프케어·금융재무 루틴 구축 및 가계부 자산이동 연동 | **완료** | `0043` | 2026-11-22 | `0046` · `0083` | [BKL-ROU-01 스펙](/docs/06.백로그/BKL-ROU-01_모아루틴_4대_라이프케어_금융재무_루틴_및_가계부_연동_스펙.md) · [stage3V1Routes.ts](/server/routes/stage3V1Routes.ts) |
| **`BKL-CAL-01`** | **P1** | 라이프/일정다이어리 | 모아캘린더: 전역 일정관리 허브 및 스마트 라이프 다이어리(일기) 연동 | **완료** | `0044` | 2026-11-22 | `0045` · `0083` | [BKL-CAL-01 스펙](/docs/06.백로그/BKL-CAL-01_모아캘린더_전역일정관리_및_스마트라이프_다이어리_스펙.md) · [calendarRepository.ts](/server/repositories/calendarRepository.ts) |
| **`BKL-CAR-01`** | **P1** | 라이프/자산이력 | 모아부릉(MoaVroom): 자동차 6대 일상관리 이력 원장 및 가계부·루틴 연동 | **완료** | `0046` | 2026-11-24 | `0049` · `0083` | [BKL-CAR-01 스펙](/docs/06.백로그/BKL-CAR-01_모아부릉_자동차관리_6대이력_및_가계부_루틴_연동_스펙.md) · [stage3V1Routes.ts](/server/routes/stage3V1Routes.ts) |
| **`BKL-ARCH-01`** | **P1** | 아키텍처/보안 | 모아당번·모아목표 서비스 독립성 확보, 플러그인 전환 및 보안 통합 리팩토링 | **완료** | `0046` | 2026-11-24 | `0052` | [BKL-ARCH-01 스펙](/docs/06.백로그/BKL-ARCH-01_당번_목표_서비스독립성_플러그인_및_보안_통합리팩토링.md) |
| **`BKL-UI-01`** | **P2** | 프론트엔드/UI토큰 | 미구현 공통 UI 토큰 확장 후보 (5종) | **완료** | `0059` | 2026-11-29 | `0068` (통합 대체 확정) | [BKL-UI-01 스펙](/docs/06.백로그/BKL-UI-01_미구현_공통UI토큰_확장후보.md) |
| **`BKL-REF-01`** | **P1** | 아키텍처/백엔드연동 | 백엔드 설계·실연동을 위한 화면 코드 리팩토링 보완 (초비대 화면 분할 및 9대 미연동 리포지토리 API·DI 통합) | **완료** | `0067` | 2026-12-04 | `0067` · `0068` | [0068-01 작업리뷰](/docs/08.리뷰/01.작업리뷰/세션0051-0075/0068-01_작업리뷰-화면리팩토링_및_스토리지일원화.md) · [0064-02 작업계획](/docs/08.리뷰/02.코드리뷰/세션0051-0075/0064-02_작업계획-4단계_21개화면_FSD_및_SSR안전성심층개선.md) |
| **`BKL-OPS-01`** | **P1** | 데이터/운영리허설 | 5차계획 운영DB(`moabogo_prd`) `V0002`~`V0003` 반영(`0087` 완료) 및 `pgBackRest` PITR 운영 리허설 (데이터 축적 후 검증) | **등록** | `0079` | 2026-12-05 | - | [261205_06_pgbackrest_ops.sh](/db/scripts/261205_06_pgbackrest_ops.sh) · [0078-01 세션회고](/docs/07.회고/0078-01_세션회고-5차계획_실DB_V0002_반영_및_운영배포_최종점검.md) |
| **`BKL-OPS-02`** | **P0** | 인프라/보안설정 | 운영 환경 보안 변수(`AUTH_JWT_SECRET` 32B+, `ADMIN_USER_EMAILS`/`OPS_USER_EMAILS`, `CORS_ALLOWED_ORIGINS`) 및 리버스 프록시(`trust proxy`) 배포 설정 | **완료** | `0080` | 2026-12-06 | `0084` | [envPreflight.ts](/server/config/envPreflight.ts) · [.env.production.example](/.env.production.example) · [docker-compose.yml](/docker-compose.yml) |
| **`BKL-OPS-03`** | **P1** | 백엔드/확장성 | 차기 백엔드 고도화: 인메모리 상태(Rate Limit·단축URL·게임방 SSE) 영속/분산 전환, 게임방 라우트 통합 및 구조화 관측성 구축 | **완료** | `0087` | 2026-12-07 | `0088` · `0089` | [0087-02 작업리뷰](/docs/08.리뷰/01.작업리뷰/세션0076-0100/0087-02_작업리뷰-차기백엔드_보완점_및_P0_안정화.md) · [V0004](/db/migrations/V0004__p06_short_urls_persistence.sql) · [accessLogger.ts](/server/middleware/accessLogger.ts) · [vite.config.ts](/vite.config.ts) |
| **`BKL-SEC-01`** | **P0** | 보안/아키텍처 | AI 크롤러·스캐너 방어: 허니뷰 유인 격리(`Sinkhole`)·디코이 API·다중 식별 실서비스 차단 시스템 | **완료** | `0091` | 2026-12-08 | `0091` ~ `0092` | [7차 우선작업계획(050007)](/docs/05.계획/261208_7차계획_보안시스템_허니뷰_디코이API_로드맵.md) · [decoyFixtures.ts](/server/decoy/decoyFixtures.ts) · [securityMiddleware.ts](/server/auth/securityMiddleware.ts) · [V0005](/db/migrations/V0005__p07_decoy_audit_and_quarantines.sql) |

---

## 📜 3. 문서 개정 이력 (Document History)

| 작업일자 | 이슈ID | 태스크 | 작업자 | 작업내용 | 사용 AI 모델명 | 에이전트 | 참고링크 |
| :---: | :---: | :---: | :---: | :--- | :--- | :---: | :--- |
| 2026-12-04 | `#182` | `[0067-01]` | MoaBogo Engineering Agent | `docs/06.백로그/README.md` 총괄 현황 관리 인덱스 신설 (상태/등록세션/등록일시/처리세션/상대경로 링크 통합) | Gemini 4 Hydrogen | Antigravity | [02-backlog-spec.md](/docs/01.프로젝트/02-backlog-spec.md) |
| 2026-12-04 | `#186` | `[0068-02]` | MoaBogo Engineering Agent | `BKL-REF-01`, `BKL-UX-05`, `BKL-UX-07`, `BKL-UX-09`, `BKL-UI-01` 5건 완료 상태 현행화 | Gemini 4 Hydrogen | Antigravity | [BKL-UI-01 스펙](/docs/06.백로그/BKL-UI-01_미구현_공통UI토큰_확장후보.md) |
| 2026-12-05 | `#219` | `[0077-01]` | MoaBogo Engineering Agent | `BKL-OCR-03`, `BKL-FIX-04`, `BKL-EXP-06` 3건 백엔드 파이프라인 통합 및 E2E 검증 완료 현행화 | Gemini 4 Hydrogen | Antigravity | [p05V1Routes.ts](/server/routes/p05V1Routes.ts) |
| 2026-12-05 | `#224` | `[0079]` | MoaBogo Engineering Agent | `BKL-OPS-01` (`5차계획_운영DB_prd_V0002_반영_및_pgBackRest_운영리허설`) 신규 백로그 등록 | Gemini 4 Hydrogen | Antigravity | [261205_06_pgbackrest_ops.sh](/db/scripts/261205_06_pgbackrest_ops.sh) |
| 2026-12-06 | `#226` | `[0080-01]` | MoaBogo Engineering Agent | `BKL-OPS-02` (`운영 환경 보안 변수 및 리버스 프록시 trust proxy 배포 설정`) 신규 백로그 등록 | Gemini 4 Hydrogen | Antigravity | [tokenService.ts](/server/auth/tokenService.ts) |
| 2026-12-06 | `#236` | `[0083-02]` | MoaBogo Engineering Agent | `BKL-LAD-03`(CSPRNG/HMAC/PG좌석락) 및 `BKL-DUT-01`(단축URL `/i/:shortCode`/QR/OpenRedirect차단) 백엔드 구현 완료 현행화 | Gemini 4 Hydrogen | Antigravity | [gameSecurityEngine.ts](/server/services/gameSecurityEngine.ts) |
| 2026-12-06 | `#236` | `[0083-03]` | MoaBogo Engineering Agent | `BKL-CAL-01` 전역 일정 허브 API(`calendarRepository.ts`) 구현 및 `BKL-SYNC-02`·`BKL-ROU-01`·`BKL-CAR-01` 2차 백엔드 연동 완료 현행화 | Gemini 4 Hydrogen | Antigravity | [calendarRepository.ts](/server/repositories/calendarRepository.ts) |
| 2026-12-06 | `#236` | `[0083-04]` | MoaBogo Engineering Agent | `BKL-DATA-01` 전 도메인(17개 리포지토리·V0001~V0003) 코드/스키마 연동 완료 현행화 (`prd` 실행은 `BKL-OPS-01` 분리) | Gemini 4 Hydrogen | Antigravity | [README.md](/docs/06.백로그/README.md) |
| 2026-12-06 | `#241` | `[0084-01]` | MoaBogo Engineering Agent | `BKL-OPS-02` `envPreflight.ts` Pre-flight 검증·`trust proxy` 연동·`.env.production.example`·`docker-compose.yml` 및 단위 테스트 완료 현행화 | Gemini 4 Hydrogen | Antigravity | [envPreflight.ts](/server/config/envPreflight.ts) |
| 2026-12-07 | `#253` | `[0087-02]` | MoaBogo Engineering Agent | 차기 백엔드 보완점 분석 기반 `BKL-OPS-03` 신규 백로그 등록 (인메모리 상태 영속·분산, 게임방 라우트 통합, 구조화 로깅) | Gemini 4 Hydrogen | Antigravity | [0087-02 작업리뷰](/docs/08.리뷰/01.작업리뷰/세션0076-0100/0087-02_작업리뷰-차기백엔드_보완점_및_P0_안정화.md) |
| 2026-12-07 | `#257` | `[0088-02]` | MoaBogo Engineering Agent | `BKL-OPS-03` 1차(`6P-01` 게임방 라우트 통합·`asyncHandler` 일괄 적용·RLS 전수 점검) 완료 및 상태 `처리중` 현행화 | Gemini 4 Hydrogen | Antigravity | [gameRoomV1Routes.ts](/server/routes/gameRoomV1Routes.ts) |
| 2026-12-08 | `#260` | `[0089-02]` | MoaBogo Engineering Agent | `BKL-OPS-03` 완결(`6P-02` 단축URL V0004 영속화·Rate Limit LRU/분리·JSON 구조화 액세스 로거·Vite `manualChunks` 청크 분리) 및 상태 `완료` 현행화 | Gemini 4 Hydrogen | Antigravity | [accessLogger.ts](/server/middleware/accessLogger.ts) |
| 2026-12-08 | `#266` | `[0091-01]` | MoaBogo Engineering Agent | 7차계획(`050007`) 기반 `BKL-SEC-01` (허니뷰 유인 격리·디코이 API·다중 식별 실서비스 차단) 신규 등록 및 `처리중` 현행화 | Gemini 4 Hydrogen | Antigravity | [7차 우선작업계획(050007)](/docs/05.계획/261208_7차계획_보안시스템_허니뷰_디코이API_로드맵.md) |
| 2026-12-08 | `#269` | `[0092-04]` | MoaBogo Engineering Agent | `BKL-SEC-01` (`7P-01`~`7P-04`) 전 항목 구현·E2E 검증 완료 및 `완료` 승급 | Gemini 4 Hydrogen | Antigravity | [7차 우선작업계획(050007)](/docs/05.계획/261208_7차계획_보안시스템_허니뷰_디코이API_로드맵.md) |
