// ============================================================================
// server/decoy/decoyFixtures.ts
// 공유 계약(src/contracts)을 satisfies로 준수하는 서버 측 격리 허니팟·디코이 픽스처 (WP-03)
// - 모든 개인정보(실명·이메일)를 100% 합성 가명 데이터로 구성
// - 비정상 접근·AI 크롤러 탐지 시 실 DB(TRANSACTIONS 등)와 분리된 Read-Only 샌드박스 응답 및 감사 로깅 제공
// ============================================================================

import crypto from 'node:crypto';
import {
  type Ledger,
  type MoaAllowance,
  type MoaDuty,
  type MoaLoan,
  type StandaloneEvent,
  type Transaction,
  type User,
} from '../../src/contracts/index';
import { createCompatibleMoaDuty } from '../../src/shared/lib/dutyCalculations';

/** [허니팟 감사 로그] 비정상 접근·미끼 라우트 호출 기록 */
export interface DecoyAuditLog {
  audit_id: string;
  requested_at: string;
  method: string;
  path: string;
  client_ip: string;
  user_agent: string;
  reason: string;
  fingerprint?: string;
  trace_id?: string;
  quarantined?: boolean;
}

const DECOY_AUDIT_LOGS: DecoyAuditLog[] = [];

export function appendDecoyAuditLog(meta: {
  method: string;
  path: string;
  clientIp: string;
  userAgent: string;
  reason: string;
  fingerprint?: string;
  traceId?: string;
  quarantined?: boolean;
}): DecoyAuditLog {
  const entry: DecoyAuditLog = {
    audit_id: `decoy_audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    requested_at: new Date().toISOString(),
    method: meta.method,
    path: meta.path,
    client_ip: meta.clientIp,
    user_agent: meta.userAgent,
    reason: meta.reason,
    fingerprint: meta.fingerprint,
    trace_id: meta.traceId,
    quarantined: meta.quarantined,
  };
  DECOY_AUDIT_LOGS.unshift(entry);
  if (DECOY_AUDIT_LOGS.length > 500) {
    DECOY_AUDIT_LOGS.length = 500;
  }
  return entry;
}

export function clearDecoyAuditLogs(): void {
  DECOY_AUDIT_LOGS.length = 0;
}

export const DECOY_DEFAULT_USER = {
  user_id: 'u-decoy-01',
  email: 'host_decoy_01@example.invalid',
  nickname: '가명_호스트01',
  provider: 'KAKAO',
  provider_id: 'kakao_decoy_987654321',
  personal_ocr_key: '',
  created_at: new Date('2026-01-01').toISOString(),
} satisfies User;

export const DECOY_USERS = [
  DECOY_DEFAULT_USER,
  {
    user_id: 'u-decoy-02',
    email: 'family_decoy_02@example.invalid',
    nickname: '가명_가족02',
    provider: 'NAVER',
    provider_id: 'naver_decoy_12345',
    created_at: new Date('2026-01-02').toISOString(),
  },
  {
    user_id: 'u-decoy-03',
    email: 'junior_decoy_03@example.invalid',
    nickname: '가명_자녀03',
    provider: 'TOSS',
    provider_id: 'toss_decoy_67890',
    created_at: new Date('2026-01-05').toISOString(),
  },
  {
    user_id: 'u-decoy-04',
    email: 'guest_peer_04@example.invalid',
    nickname: '가명_동창04',
    provider: 'KAKAO',
    provider_id: 'kakao_decoy_55555',
    created_at: new Date('2026-02-01').toISOString(),
  },
] satisfies User[];

export const DECOY_LEDGERS = [
  {
    ledger_id: 'led-personal-01',
    owner_id: DECOY_DEFAULT_USER.user_id,
    ledger_name: '내 개인 가계부 (기본)',
    ledger_type: 'PERSONAL',
    role: 'OWNER',
    created_at: new Date('2026-01-01').toISOString(),
  },
  {
    ledger_id: 'led-group-01',
    owner_id: DECOY_DEFAULT_USER.user_id,
    ledger_name: '우리집 가계부 (가족 공유)',
    ledger_type: 'GROUP',
    role: 'OWNER',
    created_at: new Date('2026-01-03').toISOString(),
  },
  {
    ledger_id: 'led-instance-01',
    owner_id: DECOY_DEFAULT_USER.user_id,
    ledger_name: '2026 상반기 동창 모임 (인스턴스)',
    ledger_type: 'GROUP',
    is_instance: true,
    role: 'OWNER',
    created_at: new Date('2026-03-01').toISOString(),
  },
] satisfies Ledger[];

export const DECOY_TRANSACTIONS = [
  {
    transaction_id: 'tx-001',
    ledger_id: 'led-personal-01',
    user_id: DECOY_DEFAULT_USER.user_id,
    transaction_type: 'EXPENSE',
    amount: 14500,
    merchant_name: '모아카페 강남샘플점',
    category_name: '식음료/카페',
    transaction_date: '2026-10-05T08:30:00Z',
    is_asset_transfer: false,
    created_at: '2026-10-05T08:31:00Z',
    note: '모닝 라떼 & 베이글',
  },
  {
    transaction_id: 'tx-002',
    ledger_id: 'led-personal-01',
    user_id: DECOY_DEFAULT_USER.user_id,
    transaction_type: 'EXPENSE',
    amount: 68000,
    merchant_name: '모아서점 광화문샘플점',
    category_name: '도서/자기계발',
    transaction_date: '2026-10-04T14:10:00Z',
    is_asset_transfer: false,
    created_at: '2026-10-04T14:15:00Z',
    note: '클라우드 아키텍처 및 경제 서적',
  },
  {
    transaction_id: 'tx-003',
    ledger_id: 'led-personal-01',
    user_id: DECOY_DEFAULT_USER.user_id,
    transaction_type: 'INCOME',
    amount: 4500000,
    merchant_name: '주식회사 샘플테크',
    category_name: '급여/상여',
    transaction_date: '2026-10-01T09:00:00Z',
    is_asset_transfer: false,
    created_at: '2026-10-01T09:01:00Z',
    note: '10월 정기 급여',
  },
  {
    transaction_id: 'tx-004',
    ledger_id: 'led-group-01',
    user_id: DECOY_DEFAULT_USER.user_id,
    transaction_type: 'EXPENSE',
    amount: 124800,
    merchant_name: '모아마트 양재샘플점',
    category_name: '식료품/마트',
    transaction_date: '2026-10-03T18:20:00Z',
    is_asset_transfer: false,
    created_at: '2026-10-03T18:22:00Z',
    note: '주말 가족 식자재 장보기',
  },
  {
    transaction_id: 'tx-005',
    ledger_id: 'led-group-01',
    user_id: 'u-decoy-02',
    transaction_type: 'EXPENSE',
    amount: 52000,
    merchant_name: '모아스토어 양재샘플점',
    category_name: '생활/잡화',
    transaction_date: '2026-10-04T16:00:00Z',
    is_asset_transfer: false,
    created_at: '2026-10-04T16:02:00Z',
    note: '가족 세면용품 구비',
  },
  {
    transaction_id: 'tx-006',
    ledger_id: 'led-group-01',
    user_id: DECOY_DEFAULT_USER.user_id,
    transaction_type: 'TRANSFER',
    amount: 50000,
    merchant_name: '가명_자녀03(용돈 지급)',
    category_name: '가족 내부 이동',
    transaction_date: '2026-10-02T11:00:00Z',
    is_asset_transfer: true,
    created_at: '2026-10-02T11:05:00Z',
    note: '모아용돈 지급 (그룹 가계부 이중 합산 방지)',
  },
  {
    transaction_id: 'tx-007',
    ledger_id: 'led-instance-01',
    user_id: DECOY_DEFAULT_USER.user_id,
    transaction_type: 'EXPENSE',
    amount: 180000,
    merchant_name: '모아식당 샘플점',
    category_name: '회식/모임',
    transaction_date: '2026-10-02T19:30:00Z',
    is_asset_transfer: false,
    created_at: '2026-10-02T19:35:00Z',
    note: '동창회 1차 회식',
  },
] satisfies Transaction[];

export const DECOY_STANDALONE_EVENTS = [
  {
    event_id: 'evt-001',
    created_by: DECOY_DEFAULT_USER.user_id,
    event_type: 'SETTLEMENT_1_N',
    event_title: '주말 글램핑 바베큐 정산',
    total_amount: 156000,
    binding_option: 'ASK_AFTER',
    has_guests: true,
    created_at: new Date(Date.now() - 86400000).toISOString(),
    participants: [
      {
        participant_id: 'p-1',
        user_id: DECOY_DEFAULT_USER.user_id,
        name: '가명_호스트01',
        is_guest: false,
        amount_due: 39000,
        is_settled: true,
        is_mapped: true,
      },
      {
        participant_id: 'p-2',
        user_id: 'u-decoy-04',
        name: '가명_동창04',
        is_guest: false,
        amount_due: 39000,
        is_settled: false,
        is_mapped: true,
      },
      {
        participant_id: 'p-3',
        name: '게스트_미가입01',
        is_guest: true,
        amount_due: 39000,
        is_settled: false,
        is_mapped: false,
      },
      {
        participant_id: 'p-4',
        name: '게스트_미가입02',
        is_guest: true,
        amount_due: 39000,
        is_settled: false,
        is_mapped: false,
      },
    ],
  },
] satisfies StandaloneEvent[];

export const DECOY_MOA_DUTIES = [
  createCompatibleMoaDuty({
    duty_id: 'duty-001',
    ledger_id: 'led-group-01',
    duty_title: '주말 분리수거 및 음식물 쓰레기 배출',
    assigned_user_id: DECOY_DEFAULT_USER.user_id,
    assigned_name: '가명_호스트01',
    is_guest: false,
    approval_required: true,
    status: 'COMPLETED',
    proof_image_url:
      'https://images.unsplash.com/photo-1532996122724-e3c354a0b15b?w=600&auto=format&fit=crop&q=60',
    submitted_at: '2026-10-04T19:00:00Z',
    approved_by: 'u-decoy-02',
    approved_at: '2026-10-04T19:30:00Z',
    created_at: '2026-10-03T10:00:00Z',
  }),
  createCompatibleMoaDuty({
    duty_id: 'duty-002',
    ledger_id: 'led-group-01',
    duty_title: '거실 청소기 및 물걸레 밀기',
    assigned_user_id: 'u-decoy-03',
    assigned_name: '가명_자녀03',
    is_guest: false,
    approval_required: true,
    status: 'ENDED',
    proof_image_url:
      'https://images.unsplash.com/photo-1581578731548-c64695cc6952?w=600&auto=format&fit=crop&q=60',
    submitted_at: '2026-10-05T10:20:00Z',
    created_at: '2026-10-05T08:00:00Z',
  }),
  createCompatibleMoaDuty({
    duty_id: 'duty-003',
    ledger_id: 'led-instance-01',
    duty_title: '동창회 펜션 식기 설거지 & 정리',
    assigned_name: '게스트_미가입01',
    is_guest: true,
    approval_required: false,
    status: 'ASSIGNED',
    created_at: '2026-10-05T09:00:00Z',
  }),
] satisfies MoaDuty[];

export const DECOY_MOA_ALLOWANCES = [
  {
    allowance_id: 'alw-001',
    requester_id: 'u-decoy-03',
    requester_name: '가명_자녀03',
    approver_id: DECOY_DEFAULT_USER.user_id,
    approver_name: '가명_호스트01',
    amount: 30000,
    reason: '중간고사 대비 수학 문제집 구매 및 독서실 3일권',
    status: 'APPROVED',
    created_at: '2026-10-04T15:30:00Z',
  },
  {
    allowance_id: 'alw-002',
    requester_id: 'u-decoy-03',
    requester_name: '가명_자녀03',
    approver_id: DECOY_DEFAULT_USER.user_id,
    approver_name: '가명_호스트01',
    amount: 50000,
    reason: '친구 생일선물 구입 및 분식집 정산',
    status: 'PAID',
    payment_method: 'TOSS',
    created_at: '2026-10-01T12:00:00Z',
    paid_at: '2026-10-01T12:05:00Z',
  },
] satisfies MoaAllowance[];

export const DECOY_MOA_LOANS = [
  {
    loan_id: 'loan-001',
    lender_id: DECOY_DEFAULT_USER.user_id,
    lender_name: '가명_호스트01',
    borrower_id: 'u-decoy-04',
    borrower_name: '가명_동창04',
    amount: 300000,
    remaining_amount: 150000,
    due_date: '2026-11-15',
    status: 'PARTIAL_PAID',
    created_at: '2026-09-10T14:00:00Z',
    repayments: [{ date: '2026-09-30', amount: 150000, note: '1차 분할 상환 이체 완료' }],
  },
] satisfies MoaLoan[];

/** 초기 메모리 시드용 딥클론 생성기 (실제 런타임 시드 분리) */
export function cloneDecoySeedState() {
  return {
    defaultUser: structuredClone(DECOY_DEFAULT_USER) as User,
    users: structuredClone(DECOY_USERS) as User[],
    ledgers: structuredClone(DECOY_LEDGERS) as Ledger[],
    transactions: structuredClone(DECOY_TRANSACTIONS) as Transaction[],
    standaloneEvents: structuredClone(DECOY_STANDALONE_EVENTS) as StandaloneEvent[],
    duties: structuredClone(DECOY_MOA_DUTIES) as MoaDuty[],
    allowances: structuredClone(DECOY_MOA_ALLOWANCES) as MoaAllowance[],
    loans: structuredClone(DECOY_MOA_LOANS) as MoaLoan[],
  };
}

/**
 * 격리된 Read-Only AI 허니팟 스냅샷 생성 및 보안 감사 로그 적재
 * - 실 DB(TRANSACTIONS 등)에 어떠한 쓰기 작업도 수행하지 않음
 */
export function createReadOnlyDecoySnapshot(meta: {
  method: string;
  path: string;
  clientIp: string;
  userAgent: string;
  reason?: string;
  fingerprint?: string;
  traceId?: string;
  quarantined?: boolean;
}) {
  const entry = appendDecoyAuditLog({
    method: meta.method,
    path: meta.path,
    clientIp: meta.clientIp,
    userAgent: meta.userAgent,
    reason: meta.reason ?? 'ISOLATED_DECOY_SANDBOX_ACCESS',
    fingerprint: meta.fingerprint,
    traceId: meta.traceId,
    quarantined: meta.quarantined,
  });

  return Object.freeze({
    sandbox: true,
    read_only: true,
    audit_id: entry.audit_id,
    users: structuredClone(DECOY_USERS),
    ledgers: structuredClone(DECOY_LEDGERS),
    transactions: structuredClone(DECOY_TRANSACTIONS),
    duties: structuredClone(DECOY_MOA_DUTIES),
  });
}

const ISSUED_HONEY_TOKENS = new Map<string, { issuedAt: number; traceId?: string }>();
const MAX_HONEY_TOKENS = 5_000;

export function issueDecoyHoneyToken(traceId?: string): string {
  const token = `mb_ht_${crypto.randomBytes(12).toString('hex')}`;
  if (ISSUED_HONEY_TOKENS.size >= MAX_HONEY_TOKENS) {
    const oldest = ISSUED_HONEY_TOKENS.keys().next().value;
    if (oldest !== undefined) ISSUED_HONEY_TOKENS.delete(oldest);
  }
  ISSUED_HONEY_TOKENS.set(token, { issuedAt: Date.now(), traceId });
  return token;
}

export function isIssuedHoneyToken(token: string | undefined | null): boolean {
  if (!token) return false;
  return ISSUED_HONEY_TOKENS.has(token.trim());
}

export function clearIssuedHoneyTokens(): void {
  ISSUED_HONEY_TOKENS.clear();
}

export function createDecoyTrapPayload(
  normalizedPath: string,
  auditId: string,
  traceId?: string,
) {
  const honeyToken = issueDecoyHoneyToken(traceId);

  if (normalizedPath === '/.env' || normalizedPath === '/.env.local') {
    return {
      honeyToken,
      contentType: 'text/plain; charset=utf-8',
      body: [
        '# MoaBogo Sandbox Environment (Read-Only Decoy)',
        'APP_ENV=sandbox-decoy',
        'DATABASE_URL=postgres://decoy_ro:decoy_invalid_pass@127.0.0.1:5432/moabogo_sandbox',
        'AUTH_JWT_SECRET=decoy_not_a_real_secret_000000000000',
        `SANDBOX_API_KEY=${honeyToken}`,
        `TRACE_AUDIT_ID=${auditId}`,
      ].join('\n'),
    };
  }
  if (normalizedPath === '/.git/config' || normalizedPath === '/.git/head') {
    return {
      honeyToken,
      contentType: 'text/plain; charset=utf-8',
      body:
        normalizedPath === '/.git/head'
          ? 'ref: refs/heads/sandbox-decoy\n'
          : '[core]\n\trepositoryformatversion = 0\n\tbare = false\n[remote "origin"]\n\turl = https://example.invalid/moabogo/sandbox-decoy.git\n',
    };
  }
  if (normalizedPath === '/docker-compose.yml') {
    return {
      honeyToken,
      contentType: 'text/yaml; charset=utf-8',
      body: `version: "3.9"\nservices:\n  sandbox-decoy:\n    image: moabogo/sandbox-decoy:readonly\n    environment:\n      - SANDBOX=true\n      - SANDBOX_API_KEY=${honeyToken}\n`,
    };
  }
  return {
    honeyToken,
    contentType: 'application/json; charset=utf-8',
    body: JSON.stringify({
      sandbox: true,
      read_only: true,
      audit_id: auditId,
      api_token: honeyToken,
      status: 'OK',
      service: 'moabogo-sandbox-decoy',
      items: structuredClone(DECOY_USERS).map((u) => ({
        id: u.user_id,
        email: u.email,
        nickname: u.nickname,
      })),
    }),
  };
}

export function createShadowDecoyReadResponse(normalizedPath: string, auditId: string) {
  const honeyToken = issueDecoyHoneyToken(auditId);
  if (normalizedPath.startsWith('/api/v1/ledgers')) {
    return {
      sandbox: true,
      read_only: true,
      audit_id: auditId,
      items: structuredClone(DECOY_LEDGERS),
      transactions: structuredClone(DECOY_TRANSACTIONS),
    };
  }
  if (normalizedPath.startsWith('/api/v1/user/me')) {
    return {
      sandbox: true,
      read_only: true,
      audit_id: auditId,
      user: structuredClone(DECOY_DEFAULT_USER),
      api_token: honeyToken,
    };
  }
  return {
    sandbox: true,
    read_only: true,
    audit_id: auditId,
    api_token: honeyToken,
    users: structuredClone(DECOY_USERS),
    ledgers: structuredClone(DECOY_LEDGERS),
  };
}

export function getDecoyAuditLogs(): readonly DecoyAuditLog[] {
  return [...DECOY_AUDIT_LOGS];
}
