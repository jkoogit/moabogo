/**
 * [개발 DB 전용 샘플 카탈로그 시드 스크립트]
 * - stg / prd 환경에서는 실행을 차단하며, 개발(dev) DB의 public.system_governance_configs에
 *   화면설계 기준 샘플(매장 풀, 사다리/룰렛 프리셋, 약관 MD, 서비스 배너 메뉴, 비밀번호 정책)을 등록합니다.
 */
import { createDbClient } from './db-client.ts';
import { loadDbConfig } from './db-config.ts';
import { upsertGovernanceConfig } from '../../server/repositories/systemRepository.ts';
import { PUBLIC_DEFAULT_STORE_CATALOG } from '../../src/shared/lib/gameStoreCatalog';
import {
  LADDER_ROLE_PRESETS,
  ROULETTE_PRESETS,
} from '../../src/sample/data/systemStorePool';

const DEV_SAMPLE_TERMS = [
  {
    id: 'term-svc-01',
    type: 'SERVICE',
    typeLabel: '서비스이용약관',
    title: '모아보고 서비스 이용약관 동의',
    version: 'v1.0',
    effectiveDate: '2026-12-01',
    isCurrent: true,
    priority: 1,
    isRequired: true,
    contentMarkdown: [
      '# 모아보고 서비스 이용약관',
      '',
      '### 제1조 (목적)',
      '본 약관은 모아보고(MoaBogo)가 제공하는 분산형 가계부 및 스마트 모임 라이프 서비스의 이용 조건과 절차를 규정합니다.',
      '',
      '### 제2조 (단일 귀속성 및 오프라인 우선 원칙)',
      '- 모든 지출 및 정산 데이터는 단일 귀속성 원칙에 따라 투명하게 기록됩니다.',
      '- 네트워크 단절 시에도 IndexedDB 기반 오프라인 큐를 통해 안전하게 보관 후 동기화됩니다.',
    ].join('\n'),
    history: [],
  },
  {
    id: 'term-prv-01',
    type: 'PRIVACY',
    typeLabel: '개인정보수집및 이용동의',
    title: '개인정보 수집 및 이용 동의',
    version: 'v1.0',
    effectiveDate: '2026-12-01',
    isCurrent: true,
    priority: 2,
    isRequired: true,
    contentMarkdown: [
      '# 개인정보 수집 및 이용 동의',
      '',
      '### 1. 수집 항목',
      '- 필수: 이메일 주소, 사용자 ID, 닉네임, 암호화된 비밀번호 해시',
      '- 선택: 대표 정산 계좌(마스킹 저장), 알림 수신 설정',
      '',
      '### 2. 보유 및 이용 기간',
      '- 회원 탈퇴 시까지 안전하게 보관하며, 법령에 따른 보존 기간 경과 후 지체 없이 파기합니다.',
    ].join('\n'),
    history: [],
  },
  {
    id: 'term-mkt-01',
    type: 'MARKETING',
    typeLabel: '이벤트알림 및 라이프 혜택 정보수신동의',
    title: '이벤트 알림 및 라이프 혜택 정보 수신 동의',
    version: 'v1.0',
    effectiveDate: '2026-12-01',
    isCurrent: true,
    priority: 3,
    isRequired: false,
    contentMarkdown: [
      '# 이벤트 알림 및 라이프 혜택 정보 수신 동의 (선택)',
      '',
      '- 신규 생활 루틴, 모임 정산 이벤트 및 맞춤 혜택 안내를 수신합니다.',
      '- 동의하지 않아도 기본 가계부·모임 서비스 이용에는 제한이 없습니다.',
    ].join('\n'),
    history: [],
  },
];

const DEV_SERVICE_BANNER_MENUS = [
  {
    id: 'MNU_LED_01',
    name: '모아금고관리',
    category: '가계부 & 용돈관리',
    badgeLabel: '1인 다중 가계부',
    bannerDescription:
      '가입 즉시 개인 가계부가 자동 생성되며, 모임/가족 그룹 가계부를 무제한 분리 기장합니다. 가계부 간 자금 이동은 TRANSFER 단일 연결로 투명하게 회계 처리됩니다.',
    targetScreenId: 'SCR-LED-01',
    bannerTheme: 'emerald',
    isEnabled: true,
    isBannerVisible: true,
    order: 1,
  },
  {
    id: 'MNU_LIF_01',
    name: '모아생활',
    category: '목표 & 당번 관리',
    badgeLabel: '라이프 서비스',
    bannerDescription:
      '모아목표로 단계별 달성률과 인증사진을 공유하고, 모아당번의 직교 3상태머신(진행/인정/평가)을 통해 집안일과 과업을 투명하고 공정하게 분담합니다.',
    targetScreenId: 'SCR-DUT-01',
    bannerTheme: 'indigo',
    isEnabled: true,
    isBannerVisible: true,
    order: 2,
  },
  {
    id: 'MNU_MON_01',
    name: '모아머니',
    category: '요구머니 & 간편정산',
    badgeLabel: '3초 간편 송금',
    bannerDescription:
      '모임 정산과 요구머니·모아빌림 내역을 한눈에 추적하고, 카카오페이·토스 딥링크 및 원클릭 계좌 복사로 빠르게 정산합니다.',
    targetScreenId: 'SCR-MON-01',
    bannerTheme: 'amber',
    isEnabled: true,
    isBannerVisible: true,
    order: 3,
  },
];

async function main() {
  const appEnv = (process.env.APP_ENV || process.env.NODE_ENV || 'dev').toLowerCase();
  if (appEnv === 'stg' || appEnv === 'staging' || appEnv === 'prd' || appEnv === 'production') {
    console.error(`[seed-dev-catalog] Refusing to seed non-dev environment: ${appEnv}`);
    process.exit(1);
  }

  const loaded = loadDbConfig(process.cwd(), 'dev');
  if (loaded.status === 'blocked' || !loaded.config) {
    console.error(`[seed-dev-catalog] Dev DB config unavailable: ${loaded.reason || 'DATABASE_URL not configured'}`);
    process.exit(1);
  }

  const client = await createDbClient(loaded.config);
  const pool = {
    query: <T extends Record<string, unknown>>(text: string, values?: unknown[]) =>
      client.query<T>(text, values),
  };

  try {
    await upsertGovernanceConfig(pool, {
      keyCode: 'GAME_STORE_POOL',
      categoryCode: 'GAME_POOL',
      payload: { items: PUBLIC_DEFAULT_STORE_CATALOG },
      description: '[DEV SEED] 비로그인/공용 시스템 매장 및 메뉴 풀',
    });
    await upsertGovernanceConfig(pool, {
      keyCode: 'GAME_LADDER_PRESETS',
      categoryCode: 'GAME_POOL',
      payload: { items: LADDER_ROLE_PRESETS },
      description: '[DEV SEED] 시스템 사다리 게임 프리셋',
    });
    await upsertGovernanceConfig(pool, {
      keyCode: 'GAME_ROULETTE_PRESETS',
      categoryCode: 'GAME_POOL',
      payload: { items: ROULETTE_PRESETS },
      description: '[DEV SEED] 시스템 룰렛 게임 프리셋',
    });
    await upsertGovernanceConfig(pool, {
      keyCode: 'AUTH_TERMS',
      categoryCode: 'LEGAL',
      payload: { items: DEV_SAMPLE_TERMS },
      description: '[DEV SEED] 회원가입 약관 목록 (Markdown)',
    });
    await upsertGovernanceConfig(pool, {
      keyCode: 'SERVICE_BANNER_MENUS',
      categoryCode: 'MENU_BANNER',
      payload: { items: DEV_SERVICE_BANNER_MENUS },
      description: '[DEV SEED] 비로그인 게스트 홈 서비스 배너 메뉴 정보',
    });
    await upsertGovernanceConfig(pool, {
      keyCode: 'AUTH_PASSWORD_POLICY',
      categoryCode: 'SECURITY',
      payload: {
        minLength: 10,
        requireUppercase: true,
        requireLowercase: true,
        allowedSpecialChars: '!@#$%^&*_-',
        requireSpecialChar: true,
        expireDays: 90,
      },
      description: '[DEV SEED] 시스템 비밀번호 규칙 정책',
    });

    console.log('✓ [seed-dev-catalog] 개발 DB 샘플 카탈로그 6종 등록 완료');
  } finally {
    await client.end();
  }
}

void main();
