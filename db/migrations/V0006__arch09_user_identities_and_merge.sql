-- ============================================================================
-- V0006: ARCH-09 멀티소셜 계정통합(user_identities 1:N) 및 명시적 계정 병합
-- ============================================================================

-- 1. user_identities 테이블 신설 (users 1 : N user_identities)
CREATE TABLE IF NOT EXISTS public.user_identities (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
  provider_code VARCHAR(20) NOT NULL CHECK (provider_code IN ('LOCAL', 'KAKAO', 'NAVER', 'GOOGLE')),
  provider_id VARCHAR(255) NOT NULL,
  login_id VARCHAR(120),
  email_text VARCHAR(255),
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  linked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 채널별 고유 식별자 중복 방지
CREATE UNIQUE INDEX IF NOT EXISTS uq_user_identities_provider_pid
  ON public.user_identities (provider_code, provider_id);

-- LOCAL 채널의 login_id 중복 방지
CREATE UNIQUE INDEX IF NOT EXISTS uq_user_identities_local_login_id
  ON public.user_identities (login_id)
  WHERE provider_code = 'LOCAL' AND login_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_user_identities_user_id
  ON public.user_identities (user_id);

-- 2. 기존 users 테이블 인증 정보 백필 (멱등)
INSERT INTO public.user_identities (
  user_id,
  provider_code,
  provider_id,
  login_id,
  email_text,
  is_primary,
  linked_at
)
SELECT
  u.user_id,
  CASE
    WHEN UPPER(COALESCE(u.provider_code, '')) IN ('KAKAO', 'NAVER', 'GOOGLE') THEN UPPER(u.provider_code)
    ELSE 'LOCAL'
  END,
  COALESCE(NULLIF(u.provider_id, ''), NULLIF(u.email_text, ''), 'local_' || u.user_id::text),
  NULLIF(u.email_text, ''),
  u.email_text,
  TRUE,
  COALESCE(u.created_at, NOW())
FROM public.users u
WHERE u.deleted_yn = FALSE
ON CONFLICT (provider_code, provider_id) DO NOTHING;

-- 3. account_merge_requests 테이블 신설 (8단계 명시적 계정 병합)
CREATE TABLE IF NOT EXISTS public.account_merge_requests (
  id BIGSERIAL PRIMARY KEY,
  requester_user_id UUID NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
  target_user_id UUID NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
  target_provider_code VARCHAR(20) NOT NULL CHECK (target_provider_code IN ('LOCAL', 'KAKAO', 'NAVER', 'GOOGLE')),
  target_provider_id VARCHAR(255) NOT NULL,
  pin_hash VARCHAR(128) NOT NULL,
  pin_salt VARCHAR(64) NOT NULL,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  status_code VARCHAR(20) NOT NULL DEFAULT 'PENDING'
    CHECK (status_code IN ('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED', 'CANCELLED')),
  main_user_id UUID REFERENCES public.users(user_id),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours'),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_account_merge_requests_target_status
  ON public.account_merge_requests (target_user_id, status_code);

CREATE INDEX IF NOT EXISTS idx_account_merge_requests_requester_status
  ON public.account_merge_requests (requester_user_id, status_code);
