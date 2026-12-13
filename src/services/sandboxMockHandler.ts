// ============================================================================
// src/services/sandboxMockHandler.ts
// VITE_IS_SANDBOX=true 환경에서 외부 네트워크 및 DB 접속 없이 완벽한 시나리오를 제공하는 Mock 핸들러
// ============================================================================

import type { HttpMethod } from './apiClient';

const SANDBOX_STORAGE_KEY = 'moabogo_sandbox_store_v1';

interface SandboxStore {
  version: string;
  ledgers: Array<{
    ledgerId: string;
    ledgerName: string;
    balance: number;
    currency: string;
    membersCount: number;
    createdAt?: string;
  }>;
  duties: Array<{
    dutyId: string;
    title: string;
    assignee: string;
    verified: boolean;
    verifiedAt?: string;
  }>;
}

const DEFAULT_SANDBOX_STORE: SandboxStore = {
  version: 'v1',
  ledgers: [
    {
      ledgerId: 'ledger-sandbox-01',
      ledgerName: '샌드박스 그룹가계부',
      balance: 1540000,
      currency: 'KRW',
      membersCount: 3,
    },
  ],
  duties: [
    {
      dutyId: 'duty-sandbox-01',
      title: '주방 설거지 및 분리수거',
      assignee: '샌드박스관리자',
      verified: false,
    },
  ],
};

function loadSandboxStore(): SandboxStore {
  if (typeof window === 'undefined' || !window.localStorage) {
    return DEFAULT_SANDBOX_STORE;
  }
  try {
    const raw = window.localStorage.getItem(SANDBOX_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(SANDBOX_STORAGE_KEY, JSON.stringify(DEFAULT_SANDBOX_STORE));
      return DEFAULT_SANDBOX_STORE;
    }
    const parsed = JSON.parse(raw) as SandboxStore;
    if (parsed.version !== DEFAULT_SANDBOX_STORE.version) {
      window.localStorage.setItem(SANDBOX_STORAGE_KEY, JSON.stringify(DEFAULT_SANDBOX_STORE));
      return DEFAULT_SANDBOX_STORE;
    }
    return parsed;
  } catch {
    return DEFAULT_SANDBOX_STORE;
  }
}

function saveSandboxStore(store: SandboxStore): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(SANDBOX_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore storage quota errors in sandbox
  }
}

export function resetSandboxStorage(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  window.localStorage.removeItem(SANDBOX_STORAGE_KEY);
}

export function handleSandboxMockRequest(path: string, method: HttpMethod, body?: unknown): { status: number; data: unknown } | null {
  const cleanPath = path.split('?')[0];

  // 1. Health check
  if (cleanPath.startsWith('/api/v1/health') || cleanPath.startsWith('/health')) {
    return {
      status: 200,
      data: { status: 'OK', sandboxMode: true, message: 'MoaBogo Sandbox API running without DB/external network' },
    };
  }

  // 2. Auth & User Profile
  if (cleanPath.includes('/api/v1/auth/me') || cleanPath.includes('/auth/me')) {
    return {
      status: 200,
      data: {
        userId: 999,
        email: 'sandbox.user@moabogo.local',
        nickname: '샌드박스관리자',
        provider: 'KAKAO',
        isVerified: true,
      },
    };
  }

  if (cleanPath.includes('/api/v1/auth/login') || cleanPath.includes('/oauth')) {
    return {
      status: 200,
      data: {
        accessToken: 'mock-sandbox-token-999',
        user: {
          userId: 999,
          email: 'sandbox.user@moabogo.local',
          nickname: '샌드박스관리자',
          provider: 'KAKAO',
        },
      },
    };
  }

  // 3. Ledgers (localStorage 영속화)
  if (cleanPath.includes('/api/v1/ledgers')) {
    const store = loadSandboxStore();
    if (method === 'POST') {
      const newLedger = {
        ledgerId: `ledger-sandbox-${Date.now()}`,
        ledgerName: (body as { ledgerName?: string })?.ledgerName || '샌드박스 그룹가계부',
        balance: 0,
        currency: 'KRW',
        membersCount: 1,
        createdAt: new Date().toISOString(),
      };
      store.ledgers = [newLedger, ...store.ledgers];
      saveSandboxStore(store);
      return { status: 201, data: newLedger };
    }
    return {
      status: 200,
      data: { items: store.ledgers },
    };
  }

  // 3-1. Duties (당번 인증 localStorage 영속화)
  if (cleanPath.includes('/api/v1/duties')) {
    const store = loadSandboxStore();
    if (method === 'POST' || method === 'PATCH') {
      const payload = (body as { dutyId?: string; verified?: boolean }) || {};
      store.duties = store.duties.map((d) =>
        d.dutyId === payload.dutyId
          ? { ...d, verified: payload.verified ?? true, verifiedAt: new Date().toISOString() }
          : d
      );
      saveSandboxStore(store);
      return { status: 200, data: { updated: true, items: store.duties } };
    }
    return { status: 200, data: { items: store.duties } };
  }

  // 4. PWA Sync Batch
  if (cleanPath.includes('/api/v1/sync/batch')) {
    return {
      status: 200,
      data: {
        successCount: 1,
        conflictCount: 0,
        results: [{ status: 'SYNCED', clientKey: 'sandbox-key-1' }],
      },
    };
  }

  // Generic fallback for other GET/POST requests in sandbox mode
  if (method === 'GET') {
    return {
      status: 200,
      data: { items: [], message: 'Sandbox mock data response' },
    };
  }

  return {
    status: 200,
    data: { success: true, message: 'Sandbox mock mutation processed' },
  };
}
