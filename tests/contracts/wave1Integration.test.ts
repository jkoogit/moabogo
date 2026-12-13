import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ApiError } from '../../src/services/apiClient';
import { preferencesRepository } from '../../src/services/repositories/preferencesRepository';

describe('Wave 1 실 DB 연동 계약: API_ONLY 모드 폴백 마스킹 차단', () => {
  it('API_ONLY 모드에서 네트워크/서버 장애(503) 시 localRepositoryAdapter 폴백 없이 ApiError 를 전파한다', async () => {
    const prevFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ error: 'DB_UNAVAILABLE', code: 'DB_UNAVAILABLE' }), {
        status: 503,
        headers: { 'content-type': 'application/json' },
      });

    try {
      await assert.rejects(
        () => preferencesRepository.fetchUserSettings({ mode: 'API_ONLY' }),
        (err: unknown) => err instanceof ApiError && err.status === 503,
      );
      await assert.rejects(
        () => preferencesRepository.fetchUserAccounts({ mode: 'API_ONLY' }),
        (err: unknown) => err instanceof ApiError && err.status === 503,
      );
    } finally {
      globalThis.fetch = prevFetch;
    }
  });

  it('API_WITH_LOCAL_FALLBACK 모드에서도 409 충돌 오류는 로컬 폴백으로 덮지 않고 그대로 전파한다', async () => {
    const prevFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ error: 'VERSION_CONFLICT', code: 'OPTIMISTIC_LOCK_CONFLICT' }), {
        status: 409,
        headers: { 'content-type': 'application/json' },
      });

    try {
      await assert.rejects(
        () =>
          preferencesRepository.updateUserSettings(
            { dashboardPresetCode: 'FINANCE_FIRST', version: 1 },
            { mode: 'API_WITH_LOCAL_FALLBACK' },
          ),
        (err: unknown) => err instanceof ApiError && err.status === 409 && err.isConflict,
      );
    } finally {
      globalThis.fetch = prevFetch;
    }
  });
});
