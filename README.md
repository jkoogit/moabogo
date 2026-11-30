# 모아보고 (MoaBogo) - 스마트 가계부 & 모임 생활 지원 플랫폼

> **공식 도메인**: `moabogo.com`  
> **핵심 가치**: "모아서 분석하고 한눈에 보고!" - 1인 다중 가계부, 독립 모임 이벤트, 확장 라이프(당번/용돈/대여) 서비스

---

## 📌 프로젝트 개요

**모아보고(MoaBogo)**는 개인과 모임/가족의 금융 및 생활 과업을 유연하게 통합 관리하는 스마트 PWA 플랫폼입니다.
구글 AI 스튜디오(Google AI Studio), Cursor, Claude Code 등의 AI 바이브 코딩(Vibe Coding) 도구가 이 저장소를 직접 참조하여 오차 없이 정확한 코드를 생성할 수 있도록 요구사항 정의서(PRD), 아키텍처 사양, DDL 스크립트를 완전히 내장하고 있습니다.

---

## 서비스실행

```
npm run dev
```

---

## 🚀 주요 기능 및 7대 라이프도메인 요약

1. **1인 다중 통합 가계부 (Multi-Ledger & SCR-LED-01)**
   - 가입 즉시 `[내 개인 가계부]` 자동 생성 (Zero-Onboarding).
   - `STANDARD` (그룹/개인 가계부), `POCKET_MONEY` (용돈기입장), `SHORT_TERM` (단기 정산형) / `LONG_TERM` (장기 연속형) 장부 분류 및 책꽂이 뷰어.
   - 단방향 원장 분리 (`expense_records` 원자 지출 SSOT) 및 N개 멀티 증빙 체인 (영수증 OCR, 카드사 명세서 대사).
2. **모아당번 (MoaDuty) & 모임 관계 관리**
   - 회원/게스트 순번 집안일 지정, 사진 인증 및 진행(`progress_status`)·완료(`is_fulfilled`)·평가(`evaluation_status`) 직교 3상태머신.
   - 상계 정산 및 기여도 랭킹 뷰어.
3. **모아루틴 (MoaRoutine) 4대 플러그인 & 모아부릉 (MoaCar)**
   - 약 복용, 세금 납부, 알뜰폰 다중회선, 세무계산서 등 4대 라이프케어 루틴 트래커 및 잔디 심기 캘린더.
   - 자동차 6대 일상 관리 허브 (주유, 정비, 소모품, 사고이력, 가계부 지출 모아 연결) 및 대화형 OCR 매핑.
4. **모아목표 (Goal) & 모아데이 (Day) 스마트 다이어리**
   - 재무, 습관, 학습 3대 플러그인 기반 게이미피케이션 목표 관리 및 오프라인 큐 검증.
   - 전역 일정 허브, 반복 설정, 에피소드 태그 및 오디오 블록 뷰어.
5. **로그인 전용 모아게임 허브 및 비로그인 게스트홈**
   - 사다리타기, 룰렛, 정산 실시간 방공유(WebSocket/Presence) 및 호스트 주도 중계 동기화 엔진.
   - 비로그인 게스트용 소멸성 인스턴스 및 3초 딥링크 간편 송금 (토스/카카오페이/네이버페이).
6. **FSD (Feature-Sliced Design) & Repository DI 아키텍처**
   - 화면-도메인 간 철저한 의존성 격리(DI) 및 IndexedDB LWW 동기화 엔진을 통한 고성능 오프라인 PWA 지원.

---

## 📂 저장소 문서 구조 (`/docs/`)

AI 도구가 개발을 시작할 때 반드시 아래 `/docs/` 문서를 순서대로 읽고 참조하도록 안내하세요.

```text
/
├── README.md                                    # 마스터 저장소 설명서 (본 파일)
└── docs/
    ├── 00.인프라
    |   ├─ 00.문서관리
    |   |  └─ 01.문서관리정책.md                   # 문서관리정책
    |   └─ 01.바이브코딩
    |      └─ 01.moabogo-vibe-coding-master-docs.md # 바이브 코딩 마스터 통합 문서
    ├── 01.프로젝트
    |   ├─ 01-prd-spec.md                        # 제품 요구사항 정의서 (PRD v2.1+)
    |   └─ 02-backlog-spec.md                    # 백로그 관리 명세
    ├── 02.아키텍처
    |   ├─ 01-architecture-spec.md               # 시스템 및 데이터 아키텍처
    |   ├─ 03-실시간동기화-기술검토서.md             # 실시간 동기화 기술 검토서
    |   └─ 05-라이프도메인_서비스독립성_플러그인_및_보안설계서.md # 라이프도메인 플러그인 설계
    ├── 03.디자인
    |   └─ 01-design-api-spec.md                 # UI/UX & API/딥링크 규격서
    └── 04.데이터
        ├─ 01.데이터설계.md                        # 데이터설계 v4.0 (53개 테이블)
        └─ init_schema.sql                       # PostgreSQL 16 최종 DDL 스크립트
```

---

## 🤖 구글 AI 스튜디오 (Google AI Studio) 지시 프롬프트

구글 AI 스튜디오 또는 Cursor 프로젝트 시작 시 아래 프롬프트를 입력하세요:

```text
[System Instruction for MoaBogo Project]
You are a senior full-stack engineer developing '모아보고 (MoaBogo)' (moabogo.com).
Please read and strictly follow the specs in README.md and all documents in /docs/: 
- /docs/00.인프라/00.문서관리/01.문서관리정책.md (인프라 정책)
- /docs/01.프로젝트/01-prd-spec.md (PRD & Business Logic)
- /docs/02.아키텍처/01-architecture-spec.md (Ubuntu/Docker Resource Limits & Task State Machine)
- /docs/03.디자인/01-design-api-spec.md (LETO Design System & BigTech Deep Links)
- /docs/04.데이터/01-erd-schema.sql (PostgreSQL 16 Schema)
Generate modular, clean, and production-ready code based on these exact specifications.
```
