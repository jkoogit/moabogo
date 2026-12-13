// ============================================================================
// src/services/sandboxMockHandler.ts
// VITE_IS_SANDBOX=true 환경에서 외부 네트워크 및 DB 접속 없이 완벽한 시나리오를 제공하는 Mock 핸들러
// ============================================================================

import type { HttpMethod } from './apiClient';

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

  // 3. Ledgers
  if (cleanPath.includes('/api/v1/ledgers')) {
    if (method === 'POST') {
      return {
        status: 201,
        data: {
          ledgerId: 'ledger-sandbox-01',
          ledgerName: (body as { ledgerName?: string })?.ledgerName || '샌드박스 그룹가계부',
          currency: 'KRW',
          createdAt: new Date().toISOString(),
        },
      };
    }
    return {
      status: 200,
      data: {
        items: [
          {
            ledgerId: 'ledger-sandbox-01',
            ledgerName: '샌드박스 그룹가계부',
            balance: 1540000,
            currency: 'KRW',
            membersCount: 3,
          },
        ],
      },
    };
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
