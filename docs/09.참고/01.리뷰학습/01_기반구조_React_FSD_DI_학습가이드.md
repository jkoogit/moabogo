# [참고자료(학습자료)] 01. 기반 구조 · React · FSD · 공유 계약 · DI 학습 가이드

- **문서 유형**: 참고자료(학습자료) — 선행 리뷰 세션(`0001`, `0055`) 및 반영 구현(`0056`, `0057`) 개념 보완
- **대상 독자**: 프로젝트 구조를 처음 파악하고 향후 손코딩으로 직접 운영·확장하려는 초급 개발자
- **상위 인덱스**: [01.리뷰학습 README](./README.md)
- **연관 리뷰 및 계획 문서**:
  - 초기 아키텍처 리뷰: [0001-02 아키텍처 및 코드리뷰](../../08.리뷰/02.코드리뷰/세션0001-0025/0001-02_이슈리뷰-아키텍처및코드리뷰.md) · [0001-03 사각지대 및 예방자료](../../08.리뷰/02.코드리뷰/세션0001-0025/0001-03_이슈리뷰-사각지대및예방자료.md)
  - 1단계 기반 구조 집중 리뷰: [0055-01 React/FSD 기반 구조 코드리뷰](../../08.리뷰/02.코드리뷰/세션0051-0075/0055-01_코드리뷰-React_FSD_기반구조.md)
  - 1단계 React 핵심 개념: [0055-02 React 핵심 개념과 프로젝트 적용](../../08.리뷰/02.코드리뷰/세션0051-0075/0055-02_참고자료-React핵심개념과프로젝트적용.md)
  - 파생 작업계획 및 마스터 계획: [0055-03 작업계획](../../08.리뷰/02.코드리뷰/세션0051-0075/0055-03_작업계획-FSD기반구조_계약단일화_및_DI격리.md) · [261128 3차 우선작업계획](../../05.계획/261128_3차계획_리뷰후속_아키텍처정비_및_백엔드선행기반_로드맵.md)
  - 실제 구현 결과 기록: [0056-01 작업리뷰](../../08.리뷰/01.작업리뷰/세션0051-0075/0056-01_작업리뷰-3차계획수립_및_WP01_WP05_선행아키텍처정비.md) · [0057-01 작업리뷰](../../08.리뷰/01.작업리뷰/세션0051-0075/0057-01_작업리뷰-WP02_잔여화면DI전환_및_WP03번들격리.md)

---

## 1. 이 문서가 보완하는 범위 (선행 리뷰 연결 지도)

기존 [0055-02 참고자료](../../08.리뷰/02.코드리뷰/세션0051-0075/0055-02_참고자료-React핵심개념과프로젝트적용.md)가 React 5대 핵심 원리(조합, `props`/`state`, 렌더·커밋, `useEffect` 정리, 단방향 데이터 흐름)를 설명했다면, 본 학습자료는 **선행 리뷰(`0001`·`0055`)에서 제기된 설계 개념과 `[0056]`·`[0057]`에서 실제 코드로 반영된 구조**를 초급 개발자 눈높이에서 보완 설명합니다.

| 학습 주제 | 핵심 질문 (왜 필요한가?) | 연결된 리뷰 발견 / 계획 | 현재 저장소 확인 코드 |
| :--- | :--- | :--- | :--- |
| **1. OOP·DDD·SOLID와 초기 사각지대** | 왜 코드에 도메인 용어(가계부·모아당번)를 그대로 쓰고, 역할을 쪼개야 할까? | [0001-02 아키텍처 리뷰](../../08.리뷰/02.코드리뷰/세션0001-0025/0001-02_이슈리뷰-아키텍처및코드리뷰.md)<br>[0001-03 사각지대 가이드](../../08.리뷰/02.코드리뷰/세션0001-0025/0001-03_이슈리뷰-사각지대및예방자료.md) | [ThemeContext.tsx](../../../src/context/ThemeContext.tsx)<br>[MoaLogo.tsx](../../../src/components/MoaLogo.tsx)<br>[screenRegistry.tsx](../../../src/app/screenRegistry.tsx) |
| **2. FSD 계층과 단방향 의존성** | 왜 아래 계층(`services`, `components`)이 위 계층(`sample/screen`)을 `import`하면 안 될까? | [FND-01](../../08.리뷰/02.코드리뷰/세션0051-0075/0055-01_코드리뷰-React_FSD_기반구조.md#fnd-01) · [FND-04](../../08.리뷰/02.코드리뷰/세션0051-0075/0055-01_코드리뷰-React_FSD_기반구조.md#fnd-04) · [FND-05](../../08.리뷰/02.코드리뷰/세션0051-0075/0055-01_코드리뷰-React_FSD_기반구조.md#fnd-05) · [FND-06](../../08.리뷰/02.코드리뷰/세션0051-0075/0055-01_코드리뷰-React_FSD_기반구조.md#fnd-06) | [src/shared/lib/](../../../src/shared/lib/)<br>[CartoonBookObject.tsx](../../../src/components/ledger/CartoonBookObject.tsx) |
| **3. 공유 계약(Shared Contracts) & 한글 JSDoc** | 프론트와 백엔드가 같은 타입을 쓰지 않으면 어떤 사고가 날까? | [FND-02](../../08.리뷰/02.코드리뷰/세션0051-0075/0055-01_코드리뷰-React_FSD_기반구조.md#fnd-02) · [WP-01](../../08.리뷰/02.코드리뷰/세션0051-0075/0055-03_작업계획-FSD기반구조_계약단일화_및_DI격리.md#wp-01) | [src/contracts/index.ts](../../../src/contracts/index.ts)<br>[src/contracts/duty.ts](../../../src/contracts/duty.ts)<br>[src/types.ts](../../../src/types.ts) |
| **4. 의존성 주입(DI)과 Port/Adapter** | 화면 JSX를 한 줄도 고치지 않고 Mock에서 실제 DB API로 바꾸는 원리는? | [FND-01](../../08.리뷰/02.코드리뷰/세션0051-0075/0055-01_코드리뷰-React_FSD_기반구조.md#fnd-01) · [FND-03](../../08.리뷰/02.코드리뷰/세션0051-0075/0055-01_코드리뷰-React_FSD_기반구조.md#fnd-03) · [WP-02](../../08.리뷰/02.코드리뷰/세션0051-0075/0055-03_작업계획-FSD기반구조_계약단일화_및_DI격리.md#wp-02) | [src/services/ports/index.ts](../../../src/services/ports/index.ts)<br>[RepositoryContext.tsx](../../../src/app/RepositoryContext.tsx)<br>[localRepositoryAdapter.ts](../../../src/adapters/local/localRepositoryAdapter.ts)<br>[runtimeStorageAdapter.ts](../../../src/adapters/runtime/runtimeStorageAdapter.ts) |
| **5. 프로덕션 번들 격리 & AI 허니팟** | 개발용 더미데이터가 운영 빌드에 들어가면 왜 위험하며 어떻게 막았을까? | [FND-03](../../08.리뷰/02.코드리뷰/세션0051-0075/0055-01_코드리뷰-React_FSD_기반구조.md#fnd-03) · [WP-03](../../08.리뷰/02.코드리뷰/세션0051-0075/0055-03_작업계획-FSD기반구조_계약단일화_및_DI격리.md#wp-03) | [server/decoy/decoyFixtures.ts](../../../server/decoy/decoyFixtures.ts)<br>[0057-01 작업리뷰](../../08.리뷰/01.작업리뷰/세션0051-0075/0057-01_작업리뷰-WP02_잔여화면DI전환_및_WP03번들격리.md) |
| **6. 코드 분할(`React.lazy`) & 셸 분리** | 21개 화면을 한꺼번에 불러오지 않고 필요할 때만 내려받는 방법은? | [0001-03 사각지대 3](../../08.리뷰/02.코드리뷰/세션0001-0025/0001-03_이슈리뷰-사각지대및예방자료.md) · [FND-07](../../08.리뷰/02.코드리뷰/세션0051-0075/0055-01_코드리뷰-React_FSD_기반구조.md#fnd-07) · [WP-05](../../08.리뷰/02.코드리뷰/세션0051-0075/0055-03_작업계획-FSD기반구조_계약단일화_및_DI격리.md#wp-05) | [src/App.tsx](../../../src/App.tsx)<br>[screenRegistry.tsx](../../../src/app/screenRegistry.tsx)<br>[AppHeader.tsx](../../../src/app/AppHeader.tsx)<br>[QuickActionHost.tsx](../../../src/app/QuickActionHost.tsx) |

---

## 2. 핵심 개념 상세 해설 (초급자용)

### 2.1 초기 리뷰(`0001-02`, `0001-03`)가 짚은 기본기: DDD 유비쿼터스 언어 & SRP/OCP

1. **유비쿼터스 언어 (Ubiquitous Language)**:
   - 기획서([01-prd-spec.md](../../01.프로젝트/01-prd-spec.md))와 데이터 설계([00.데이터표준정의서.md](../../04.데이터/00.데이터표준정의서.md))에서 쓰는 용어(`Ledger`, `MoaDuty`, `MoaAllowance`, `MoaLoan`)를 코드의 타입명·파일명에 그대로 맞추면 "기획 용어 ↔ 코드 변수명" 번역 비용이 0이 됩니다.
2. **단일 책임 원칙(SRP)과 개방-폐쇄 원칙(OCP)**:
   - 한 파일이 "데이터 계산 + 화면 그리기 + 서버 통신"을 동시에 하면 작은 수정에도 엉뚱한 곳이 깨집니다. 예를 들어 [MoaLogo.tsx](../../../src/components/MoaLogo.tsx)는 로고 렌더링만, [ThemeContext.tsx](../../../src/context/ThemeContext.tsx)는 테마 상태 관리만 담당합니다.
   - [screenRegistry.tsx](../../../src/app/screenRegistry.tsx)처럼 화면 목록을 레지스트리 배열로 관리하면 새 화면이 추가될 때 헤더·드로어 로직을 뜯어고치지 않아도 됩니다(OCP).
3. **초기 사각지대(`0001-03`)에서 아직 남은 숙제 vs 해결된 숙제**:
   - **해결됨**: [사각지대 3(코드 스플리팅)](../../08.리뷰/02.코드리뷰/세션0001-0025/0001-03_이슈리뷰-사각지대및예방자료.md)은 `[0056]` `WP-05`([screenRegistry.tsx](../../../src/app/screenRegistry.tsx))의 `React.lazy`로 해소되었습니다.
   - **계속 점검 대상**: 사각지대 1(키보드 접근성·`focus-visible`·`aria-*`) 및 사각지대 2(360px/모바일 뷰포트)는 **2단계 공통 기반 리뷰([0058-01](../../08.리뷰/02.코드리뷰/세션0051-0075/0058-01_코드리뷰-공통기반_토큰_컴포넌트.md))**에서 정밀 점검합니다.

---

### 2.2 FSD(Feature-Sliced Design) 계층과 단방향 의존성

FSD는 프론트엔드 코드를 **변하는 속도와 책임 범위**에 따라 층(Layer)으로 나누고, **위층은 아래층을 `import`할 수 있지만 아래층은 위층을 절대 `import`하지 않는다**는 규칙입니다.

```text
[위층] app        (src/App.tsx, src/app/*)        ─▶ 앱 전체 조립, Provider, 라우팅
         │
         ▼ (아래 방향으로만 import 허용)
       pages      (src/sample/screen/SCR_*.tsx)   ─▶ 개별 화면 21종
         │
         ▼
       widgets    (src/components/game, ledger)   ─▶ 여러 기능을 묶은 화면 블록/모달
         │
         ▼
       services   (src/services/*)                ─▶ API 통신, 동기화, 저장소 포트
         │
         ▼
[아래층] shared    (src/contracts/*, src/shared/*, Tokens.tsx) ─▶ 공용 계약, 유틸, UI 부품
```

- **왜 역방향 참조가 위험한가?**:
  - [0055-01 FND-01](../../08.리뷰/02.코드리뷰/세션0051-0075/0055-01_코드리뷰-React_FSD_기반구조.md#fnd-01)에서 `src/services/repositories/preferencesRepository.ts`가 상위 화면 폴더 `sample/screen/day/types.ts`를 거꾸로 `import`하고 있었습니다. 이렇게 되면 화면 폴더 이름을 바꾸거나 리팩토링할 때 백엔드 통신 계층까지 함께 깨집니다.
  - [0055-01 FND-06](../../08.리뷰/02.코드리뷰/세션0051-0075/0055-01_코드리뷰-React_FSD_기반구조.md#fnd-06)처럼 대시보드 화면(`SCR_DSH_01`)이 가계부 화면(`SCR_LED_01`, 5,581줄)을 직접 `import`하면, 대시보드만 고치려 해도 5,581줄짜리 가계부 모듈이 통째로 끌려옵니다. `[0056]`에서 공용 책 오브젝트를 [CartoonBookObject.tsx](../../../src/components/ledger/CartoonBookObject.tsx)로 분리한 이유가 바로 이 결합을 끊기 위해서입니다.

---

### 2.3 공유 계약(Shared Contracts)과 `satisfies` + 한글 JSDoc

1. **계약(Contract)이란?**:
   - TypeScript의 `interface`와 `type`은 **"프론트엔드와 백엔드가 주고받을 데이터의 정확한 모양(약속)"**입니다.
   - 과거([FND-02](../../08.리뷰/02.코드리뷰/세션0051-0075/0055-01_코드리뷰-React_FSD_기반구조.md#fnd-02))에는 [server.ts](../../../server.ts)와 [src/types.ts](../../../src/types.ts)가 각자 `MoaDuty` 인터페이스를 따로 선언해 백엔드(`status`)와 프론트엔드(`progress_status`·`settlement_status`·`evaluation_status`)의 구조가 서로 어긋나 있었습니다(스키마 드리프트).
   - `[0056]` `WP-01`에서 [src/contracts/](../../../src/contracts/index.ts)를 **단일 진실 공급원(SSOT)**으로 분리하여 프론트·서버·미끼 데이터가 모두 같은 타입을 `import`하도록 통일했습니다.
2. **한글명 JSDoc(`/** [한글명] 설명 */`)의 역할**:
   - 영문 필드명(`settlement_status`)만 보면 초급 개발자가 기획 문서의 어떤 컬럼인지 바로 알기 어렵습니다. `[한글명]`이 붙은 JSDoc을 적으면 에디터 마우스 오버(IntelliSense)만으로 도메인 의미를 즉시 읽을 수 있습니다.

---

### 2.4 의존성 주입(DI)과 Port / Adapter 패턴

초급 개발자가 가장 헷갈리기 쉬운 개념이 **DI(Dependency Injection)**입니다. 일상 비유로 이해하면 쉽습니다.

- **전원 콘센트 비유**:
  - **Port(포트, [src/services/ports/index.ts](../../../src/services/ports/index.ts))**: 벽에 박힌 **220V 표준 콘센트 규격**("가계부 목록을 읽어오는 함수 `getLedgers()`를 제공해야 한다"는 약속만 정의).
  - **Adapter(어댑터)**: 콘센트에 꽂는 실제 기기.
    - 개발/테스트용: [localRepositoryAdapter.ts](../../../src/adapters/local/localRepositoryAdapter.ts) (메모리·Mock 데이터로 동작)
    - 운영 브라우저 오프라인/실 캐시용: [runtimeStorageAdapter.ts](../../../src/adapters/runtime/runtimeStorageAdapter.ts) (IndexedDB·LocalStorage만 사용, 더미 시드 없음)
    - 향후 실 백엔드용(`BKL-DATA-01`): PostgreSQL 16 REST API를 호출하는 `RestApiAdapter`
  - **Composition Root([RepositoryContext.tsx](../../../src/app/RepositoryContext.tsx))**: 앱이 켜질 때 환경(`MODE`)에 맞는 어댑터를 골라 콘센트에 꽂아주는 조립실.
- **이 구조의 장점**: 화면(`SCR_*`)은 오직 `RepositoryContext`가 건네주는 Port 인터페이스만 바라봅니다. 따라서 나중에 `BKL-DATA-01` 실 DB API가 붙더라도 화면 코드를 수정하지 않고 어댑터만 교체하면 됩니다.

---

### 2.5 프로덕션 번들 격리와 AI 허니팟(`DecoyFixture`)

1. **왜 더미데이터를 프로덕션 번들(`dist/`)에서 빼야 하는가?**:
   - [0057-01 작업리뷰](../../08.리뷰/01.작업리뷰/세션0051-0075/0057-01_작업리뷰-WP02_잔여화면DI전환_및_WP03번들격리.md)에서 `MODE !== 'production'` 조건부 동적 `import()`를 적용해, `npm run build:prod` 결과물 안에 테스트용 시드/가명 데이터가 한 줄도 들어가지 않도록 격리했습니다.
   - 만약 더미데이터가 운영 JS 번들에 섞여 있으면 ① 네트워크 장애 시 실제 데이터 대신 가짜 숫자가 사용자에게 잘못 노출될 수 있고([AGENTS.md](../../../AGENTS.md) 정책 6.2 위반), ② 브라우저 개발자 도구로 번들을 뜯어보는 공격자에게 내부 구조와 테스트 데이터가 노출됩니다.
2. **서버 측 AI 허니팟(`DecoyFixture`, [decoyFixtures.ts](../../../server/decoy/decoyFixtures.ts))**:
   - 공격성/비정상 크롤링 요청을 탐지했을 때 실제 DB를 보여주지 않고 가짜 샌드박스 데이터를 응답하되, TypeScript `satisfies` 키워드로 [src/contracts/](../../../src/contracts/index.ts)와 형식을 강제해 계약이 바뀌면 컴파일 시점에 즉시 함께 갱신되도록 설계했습니다.

---

## 3. 손코딩 학습용 코드 읽기 루틴 (추천 순서)

1. **1단계(데이터 모양 파악)**: [src/contracts/duty.ts](../../../src/contracts/duty.ts) 또는 [src/contracts/ledger.ts](../../../src/contracts/ledger.ts)를 열어 도메인 객체 필드와 한글 JSDoc을 먼저 읽습니다.
2. **2단계(약속과 조립 파악)**: [src/services/ports/index.ts](../../../src/services/ports/index.ts)에서 어떤 기능을 제공하는지 보고, [RepositoryContext.tsx](../../../src/app/RepositoryContext.tsx)가 개발 모드와 프로덕션 모드에서 어떤 어댑터를 꽂는지 확인합니다.
3. **3단계(화면 연결 파악)**: [src/App.tsx](../../../src/App.tsx)와 [screenRegistry.tsx](../../../src/app/screenRegistry.tsx)가 21개 화면을 어떻게 지연 로딩(`React.lazy`)하고 [AppErrorBoundary.tsx](../../../src/components/AppErrorBoundary.tsx)로 감싸는지 따라갑니다.
4. **4단계(자동 검증 확인)**: `tests/arch/architecture.test.ts`와 `npm test`가 FSD 역방향 의존 0건을 어떻게 자동으로 감시하는지 확인합니다.

---

## 4. 수정이력 (History)

| 버전 | 일자 | 세션 ID | 작성자 | 주요 변경 내용 | 연관 리뷰 |
| :---: | :---: | :---: | :--- | :--- | :--- |
| v1.0 | 2026-11-29 | `[0058]` | MoaBogo Review Agent | 선행 리뷰(`0001-02`, `0001-03`, `0055-01`, `0055-02`, `0055-03`) 및 `[0056]`·`[0057]` 반영 결과(공유 계약·Port/Adapter DI·번들 격리·`React.lazy`)를 통합한 초급자용 개념 학습자료 신규 작성 | [0055-01](../../08.리뷰/02.코드리뷰/세션0051-0075/0055-01_코드리뷰-React_FSD_기반구조.md)<br>[0058-01](../../08.리뷰/02.코드리뷰/세션0051-0075/0058-01_코드리뷰-공통기반_토큰_컴포넌트.md) |
