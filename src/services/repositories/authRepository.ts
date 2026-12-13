// ============================================================================
// src/services/repositories/authRepository.ts
// Wave 1 인증·사용자 프로필·오프라인 세션 원장 실 DB API Repository
// - API_ONLY 모드 및 400/401/403/409 오류 시 로컬 폴백 마스킹 원천 차단
// ============================================================================

import { apiClient, registerSessionTokenProvider } from '../apiClient';
import type { RepositoryContext } from './repositoryContract';

export interface AuthUserDto {
  userId: string;
  email: string;
  nickname: string;
  provider: string;
  providerId?: string;
  personalOcrKey?: string;
  createdAt: string;
  version: number;
  roleCode?: string;
  twoFactorEnabled?: boolean;
}

export interface OfflineSessionDto {
  sessionId: string;
  userId: string;
  provider: string;
  maskedToken: string;
  issuedAt: string;
  expiresAt: string;
  isActive: boolean;
  rawToken?: string;
}

export interface AuthSuccessDto {
  success: boolean;
  requires2fa?: boolean;
  challengeToken?: string;
  user?: AuthUserDto;
  role?: string;
  token?: string;
  offlineSession?: OfflineSessionDto;
  message?: string;
}

export interface TermAgreementRequest {
  termTypeCode: 'SERVICE' | 'PRIVACY' | 'MARKETING';
  termVersionCode: string;
  agreed: boolean;
}

const TOKEN_STORAGE_KEY = 'moabogo_access_token_v1';
let memoryAccessToken: string | null = null;

function readPersistedToken(): string | null {
  if (memoryAccessToken) return memoryAccessToken;
  try {
    if (typeof sessionStorage !== 'undefined') {
      const saved = sessionStorage.getItem(TOKEN_STORAGE_KEY);
      if (saved) {
        memoryAccessToken = saved;
        return saved;
      }
    }
  } catch {
    // ignore storage access error
  }
  return null;
}

export function setAuthAccessToken(token: string | null): void {
  memoryAccessToken = token;
  try {
    if (typeof sessionStorage !== 'undefined') {
      if (token) {
        sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
      } else {
        sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      }
    }
  } catch {
    // ignore storage access error
  }
}

export function getAuthAccessToken(): string | null {
  return readPersistedToken();
}

// apiClient 에 전역 JWT 세션 토큰 공급자 등록
registerSessionTokenProvider({
  getAccessToken: () => readPersistedToken(),
  getActiveSession: () => {
    const token = readPersistedToken();
    return token ? { sessionId: token, userId: '', isActive: true } : null;
  },
});

export const authRepository = {
  getAccessToken: getAuthAccessToken,
  setAccessToken: setAuthAccessToken,
  clearAccessToken(): void {
    setAuthAccessToken(null);
  },

  async sendEmailVerification(
    input: { email: string },
    ctx?: RepositoryContext,
  ): Promise<{ success: boolean; expiresInSeconds: number; deliveryMode: 'SMTP' | 'DEV_CONSOLE' }> {
    return apiClient.post<{ success: boolean; expiresInSeconds: number; deliveryMode: 'SMTP' | 'DEV_CONSOLE' }>(
      '/api/v1/auth/email-verification/send',
      input,
      { skipAuth: true, signal: ctx?.signal },
    );
  },

  async verifyEmailVerification(
    input: { email: string; code: string },
    ctx?: RepositoryContext,
  ): Promise<{ success: boolean; verified: boolean; verificationToken: string }> {
    return apiClient.post<{ success: boolean; verified: boolean; verificationToken: string }>(
      '/api/v1/auth/email-verification/verify',
      input,
      { skipAuth: true, signal: ctx?.signal },
    );
  },

  async signupEmail(
    input: {
      email: string;
      password: string;
      nickname: string;
      loginId?: string;
      emailVerificationToken?: string;
      agreements: TermAgreementRequest[];
      keepOfflineSession?: boolean;
      deviceHash?: string;
    },
    ctx?: RepositoryContext,
  ): Promise<AuthSuccessDto> {
    const res = await apiClient.post<AuthSuccessDto>('/api/v1/auth/signup', input, {
      skipAuth: true,
      signal: ctx?.signal,
    });
    if (res.token) setAuthAccessToken(res.token);
    return res;
  },

  async loginEmail(
    input: {
      email: string;
      password: string;
      keepOfflineSession?: boolean;
      deviceHash?: string;
    },
    ctx?: RepositoryContext,
  ): Promise<AuthSuccessDto> {
    const res = await apiClient.post<AuthSuccessDto>('/api/v1/auth/login', input, {
      skipAuth: true,
      signal: ctx?.signal,
    });
    if (res.token && !res.requires2fa) {
      setAuthAccessToken(res.token);
    }
    return res;
  },

  async verify2fa(
    input: {
      challengeToken: string;
      code: string;
      keepOfflineSession?: boolean;
      deviceHash?: string;
    },
    ctx?: RepositoryContext,
  ): Promise<AuthSuccessDto> {
    const res = await apiClient.post<AuthSuccessDto>('/api/v1/auth/verify-2fa', input, {
      skipAuth: true,
      signal: ctx?.signal,
    });
    if (res.token) setAuthAccessToken(res.token);
    return res;
  },

  async socialLogin(
    input: {
      provider: string;
      nickname?: string;
      email?: string;
      providerId?: string;
      keepOfflineSession?: boolean;
      deviceHash?: string;
    },
    ctx?: RepositoryContext,
  ): Promise<AuthSuccessDto> {
    const res = await apiClient.post<AuthSuccessDto>('/api/v1/auth/social-login', input, {
      skipAuth: true,
      signal: ctx?.signal,
    });
    if (res.token) setAuthAccessToken(res.token);
    return res;
  },

  async getOAuthProviders(
    ctx?: RepositoryContext,
  ): Promise<{ providers: Array<{ provider: 'KAKAO' | 'NAVER' | 'GOOGLE'; configured: boolean }>; nodeEnv: string }> {
    return apiClient.get<{
      providers: Array<{ provider: 'KAKAO' | 'NAVER' | 'GOOGLE'; configured: boolean }>;
      nodeEnv: string;
    }>('/api/v1/auth/oauth/providers', { skipAuth: true, signal: ctx?.signal });
  },

  async exchangeOAuthCode(
    code: string,
    ctx?: RepositoryContext,
  ): Promise<AuthSuccessDto> {
    const res = await apiClient.post<AuthSuccessDto>(
      '/api/v1/auth/oauth/exchange',
      { code },
      { skipAuth: true, signal: ctx?.signal },
    );
    if (res.token) setAuthAccessToken(res.token);
    return res;
  },

  async getOAuthSignupProfile(
    token: string,
    ctx?: RepositoryContext,
  ): Promise<{ success: boolean; profile: { provider: 'KAKAO' | 'NAVER' | 'GOOGLE'; providerId: string; email?: string; nickname: string } }> {
    return apiClient.get<{
      success: boolean;
      profile: { provider: 'KAKAO' | 'NAVER' | 'GOOGLE'; providerId: string; email?: string; nickname: string };
    }>(`/api/v1/auth/oauth/signup-profile?token=${encodeURIComponent(token)}`, {
      skipAuth: true,
      signal: ctx?.signal,
    });
  },

  async signupSocial(
    input: {
      oauthSignupToken: string;
      nickname: string;
      email?: string;
      agreements: TermAgreementRequest[];
      keepOfflineSession?: boolean;
      deviceHash?: string;
    },
    ctx?: RepositoryContext,
  ): Promise<AuthSuccessDto> {
    const res = await apiClient.post<AuthSuccessDto>('/api/v1/auth/social-signup', input, {
      skipAuth: true,
      signal: ctx?.signal,
    });
    if (res.token) setAuthAccessToken(res.token);
    return res;
  },

  async findLoginId(
    input: { email: string },
    ctx?: RepositoryContext,
  ): Promise<{ found: boolean; provider?: string; maskedLoginId?: string; maskedEmail?: string }> {
    return apiClient.post<{ found: boolean; provider?: string; maskedLoginId?: string; maskedEmail?: string }>(
      '/api/v1/auth/find-id',
      input,
      { skipAuth: true, signal: ctx?.signal },
    );
  },

  async requestPasswordReset(
    input: { email: string },
    ctx?: RepositoryContext,
  ): Promise<{ success: boolean; expiresInSeconds: number; deliveryMode: 'SMTP' | 'DEV_CONSOLE' }> {
    return apiClient.post<{ success: boolean; expiresInSeconds: number; deliveryMode: 'SMTP' | 'DEV_CONSOLE' }>(
      '/api/v1/auth/password-reset/request',
      input,
      { skipAuth: true, signal: ctx?.signal },
    );
  },

  async confirmPasswordReset(
    input: { email: string; code: string; newPassword: string },
    ctx?: RepositoryContext,
  ): Promise<{ success: boolean; message: string }> {
    return apiClient.post<{ success: boolean; message: string }>(
      '/api/v1/auth/password-reset/confirm',
      input,
      { skipAuth: true, signal: ctx?.signal },
    );
  },

  async withdrawMe(ctx?: RepositoryContext): Promise<{ success: boolean; message: string }> {
    // TODO(개인정보 파기 고도화): 추후 탈퇴 시 개인정보 정리 프로세스 보완 필요 (현재는 테스트 목적 심플 삭제)
    const res = await apiClient.delete<{ success: boolean; message: string }>(
      '/api/v1/user/me',
      { signal: ctx?.signal },
    );
    setAuthAccessToken(null);
    return res;
  },

  async listOfflineSessions(ctx?: RepositoryContext): Promise<OfflineSessionDto[]> {
    const res = await apiClient.get<{ items: OfflineSessionDto[] }>(
      '/api/v1/auth/offline-sessions',
      { signal: ctx?.signal },
    );
    return res.items ?? [];
  },

  async verifyOfflineSession(
    input: { userId: string; sessionId: string; token: string },
    ctx?: RepositoryContext,
  ): Promise<{ valid: boolean; reason?: string; session?: OfflineSessionDto }> {
    return apiClient.post<{ valid: boolean; reason?: string; session?: OfflineSessionDto }>(
      '/api/v1/auth/offline-sessions/verify',
      input,
      { signal: ctx?.signal },
    );
  },

  async revokeOfflineSession(sessionId: string, ctx?: RepositoryContext): Promise<{ revoked: boolean }> {
    return apiClient.delete<{ revoked: boolean }>(
      `/api/v1/auth/offline-sessions/${encodeURIComponent(sessionId)}`,
      { signal: ctx?.signal },
    );
  },

  async getMe(ctx?: RepositoryContext): Promise<AuthUserDto> {
    return apiClient.get<AuthUserDto>('/api/v1/user/me', { signal: ctx?.signal });
  },

  async updateMe(
    input: { nickname: string; avatarUrl?: string | null; version?: number },
    ctx?: RepositoryContext,
  ): Promise<AuthUserDto> {
    return apiClient.patch<AuthUserDto>('/api/v1/user/me', input, { signal: ctx?.signal });
  },

  async updateOcrKey(
    input: { personalOcrKey: string; version?: number },
    ctx?: RepositoryContext,
  ): Promise<{ success: boolean; personalOcrKey: string; version: number }> {
    return apiClient.post<{ success: boolean; personalOcrKey: string; version: number }>(
      '/api/v1/user/ocr-key',
      input,
      { signal: ctx?.signal },
    );
  },

  async listUserIdentities(ctx?: RepositoryContext): Promise<{
    items: Array<{
      id: number;
      userId: number;
      providerCode: 'LOCAL' | 'KAKAO' | 'NAVER' | 'GOOGLE';
      providerId: string;
      loginId: string | null;
      emailText: string | null;
      isPrimary: boolean;
      linkedAt: string;
    }>;
  }> {
    return apiClient.get('/api/v1/auth/identities', { signal: ctx?.signal });
  },

  async listPendingMergeRequests(
    ctx?: RepositoryContext & { includeHistory?: boolean },
  ): Promise<{
    items: Array<{
      id: number;
      requesterUserId: number;
      targetUserId: number;
      targetProviderCode: 'LOCAL' | 'KAKAO' | 'NAVER' | 'GOOGLE';
      statusCode: string;
      failedAttempts: number;
      lockedUntil: string | null;
      expiresAt: string;
      createdAt: string;
    }>;
  }> {
    const query = ctx?.includeHistory ? '?includeHistory=true' : '';
    return apiClient.get(`/api/v1/auth/merge-requests${query}`, { signal: ctx?.signal });
  },

  async createMergeRequest(
    input: {
      targetUserId: number;
      targetProviderCode: 'LOCAL' | 'KAKAO' | 'NAVER' | 'GOOGLE';
      targetProviderId: string;
      pin: string;
    },
    ctx?: RepositoryContext,
  ): Promise<{ id: number; expiresAt: string }> {
    return apiClient.post('/api/v1/auth/merge-requests', input, { signal: ctx?.signal });
  },

  async approveMergeRequest(
    requestId: number,
    input: { mainUserId: number; pin: string },
    ctx?: RepositoryContext,
  ): Promise<{ success: boolean; mergedSubUserId: number; mainUserId: number }> {
    return apiClient.post(`/api/v1/auth/merge-requests/${requestId}/approve`, input, {
      signal: ctx?.signal,
    });
  },

  async rejectMergeRequest(
    requestId: number,
    ctx?: RepositoryContext,
  ): Promise<{ success: boolean }> {
    return apiClient.post(`/api/v1/auth/merge-requests/${requestId}/reject`, {}, {
      signal: ctx?.signal,
    });
  },

  async cancelMergeRequest(
    requestId: number,
    ctx?: RepositoryContext,
  ): Promise<{ success: boolean }> {
    return apiClient.post(`/api/v1/auth/merge-requests/${requestId}/cancel`, {}, {
      signal: ctx?.signal,
    });
  },

  async deleteMergeRequest(
    requestId: number,
    ctx?: RepositoryContext,
  ): Promise<{ success: boolean; mode: 'REQUESTER_DELETED' | 'TARGET_REJECTED' }> {
    return apiClient.delete(`/api/v1/auth/merge-requests/${requestId}`, {
      signal: ctx?.signal,
    });
  },
};
