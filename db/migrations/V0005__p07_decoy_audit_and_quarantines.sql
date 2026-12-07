-- ============================================================================
-- V0005__p07_decoy_audit_and_quarantines.sql
-- 7차계획(050007) 7P-02: 허니뷰·디코이 감사 로그 및 격리 상태 PostgreSQL 영속화,
-- RLS 운영자(ADMIN/OPS) 전용 조회·해제 정책 및 비인증 적재용 SECURITY DEFINER 함수
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. 디코이/트랩 감사 로그 테이블 (public.decoy_audit_logs)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.decoy_audit_logs (
    audit_id      VARCHAR(96)  PRIMARY KEY,
    requested_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    method        VARCHAR(16)  NOT NULL,
    path          VARCHAR(512) NOT NULL,
    client_ip     VARCHAR(64)  NOT NULL,
    user_agent    VARCHAR(512) NOT NULL,
    reason        VARCHAR(64)  NOT NULL,
    fingerprint   VARCHAR(64),
    trace_id      VARCHAR(64),
    quarantined   BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_decoy_audit_logs_requested_at
    ON public.decoy_audit_logs (requested_at DESC);

CREATE INDEX IF NOT EXISTS idx_decoy_audit_logs_client_ip
    ON public.decoy_audit_logs (client_ip, requested_at DESC);

-- ----------------------------------------------------------------------------
-- 2. 격리 상태 테이블 (public.decoy_quarantines)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.decoy_quarantines (
    id              VARCHAR(64) PRIMARY KEY,
    client_ip       VARCHAR(64) NOT NULL,
    fingerprint     VARCHAR(64) NOT NULL,
    trace_id        VARCHAR(64) NOT NULL,
    reason          VARCHAR(64) NOT NULL,
    quarantined_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at      TIMESTAMPTZ NOT NULL,
    hit_count       INTEGER     NOT NULL DEFAULT 1 CHECK (hit_count >= 1),
    released_at     TIMESTAMPTZ,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_decoy_quarantines_active
    ON public.decoy_quarantines (expires_at DESC)
    WHERE released_at IS NULL;

-- ----------------------------------------------------------------------------
-- 3. 불변 감사 로그 보호 및 RLS 운영자(ADMIN/OPS) 격리
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    r_name TEXT;
BEGIN
    FOR r_name IN
        SELECT rolname
          FROM pg_roles
         WHERE rolname IN ('app_user_dev', 'app_user_stg', 'app_user_prd')
    LOOP
        EXECUTE format(
            'REVOKE UPDATE, DELETE ON public.decoy_audit_logs FROM %I',
            r_name
        );
    END LOOP;
END $$;

ALTER TABLE public.decoy_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.decoy_quarantines ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pol_admin_decoy_audit_logs ON public.decoy_audit_logs;
CREATE POLICY pol_admin_decoy_audit_logs ON public.decoy_audit_logs
    FOR SELECT
    USING (current_setting('app.current_user_role', true) IN ('ADMIN', 'OPS'));

DROP POLICY IF EXISTS pol_admin_decoy_quarantines ON public.decoy_quarantines;
CREATE POLICY pol_admin_decoy_quarantines ON public.decoy_quarantines
    FOR ALL
    USING (current_setting('app.current_user_role', true) IN ('ADMIN', 'OPS'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('ADMIN', 'OPS'));

-- ----------------------------------------------------------------------------
-- 4. 비인증 트랩/차단 미들웨어 전용 SECURITY DEFINER 적재 함수
--    - 일반 app_user 컨텍스트에 테이블 전체 SELECT/UPDATE 권한을 열지 않고
--      단건 감사 로그 적재 및 격리 상태 UPSERT만 허용합니다.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_record_decoy_audit_log(
    p_audit_id     VARCHAR(96),
    p_requested_at TIMESTAMPTZ,
    p_method       VARCHAR(16),
    p_path         VARCHAR(512),
    p_client_ip    VARCHAR(64),
    p_user_agent   VARCHAR(512),
    p_reason       VARCHAR(64),
    p_fingerprint  VARCHAR(64) DEFAULT NULL,
    p_trace_id     VARCHAR(64) DEFAULT NULL,
    p_quarantined  BOOLEAN DEFAULT TRUE
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
    INSERT INTO public.decoy_audit_logs (
        audit_id, requested_at, method, path, client_ip, user_agent,
        reason, fingerprint, trace_id, quarantined
    ) VALUES (
        p_audit_id,
        COALESCE(p_requested_at, NOW()),
        LEFT(COALESCE(p_method, 'GET'), 16),
        LEFT(COALESCE(p_path, '/'), 512),
        LEFT(COALESCE(p_client_ip, 'unknown'), 64),
        LEFT(COALESCE(p_user_agent, 'unknown'), 512),
        LEFT(COALESCE(p_reason, 'UNKNOWN'), 64),
        LEFT(p_fingerprint, 64),
        LEFT(p_trace_id, 64),
        COALESCE(p_quarantined, TRUE)
    )
    ON CONFLICT (audit_id) DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_upsert_decoy_quarantine(
    p_id             VARCHAR(64),
    p_client_ip      VARCHAR(64),
    p_fingerprint    VARCHAR(64),
    p_trace_id       VARCHAR(64),
    p_reason         VARCHAR(64),
    p_quarantined_at TIMESTAMPTZ,
    p_expires_at     TIMESTAMPTZ,
    p_hit_count      INTEGER
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
    INSERT INTO public.decoy_quarantines (
        id, client_ip, fingerprint, trace_id, reason,
        quarantined_at, expires_at, hit_count, released_at, updated_at
    ) VALUES (
        p_id,
        LEFT(COALESCE(p_client_ip, 'unknown'), 64),
        LEFT(COALESCE(p_fingerprint, ''), 64),
        LEFT(COALESCE(p_trace_id, p_id), 64),
        LEFT(COALESCE(p_reason, 'UNKNOWN'), 64),
        COALESCE(p_quarantined_at, NOW()),
        p_expires_at,
        GREATEST(COALESCE(p_hit_count, 1), 1),
        NULL,
        NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
        reason = EXCLUDED.reason,
        expires_at = EXCLUDED.expires_at,
        hit_count = GREATEST(public.decoy_quarantines.hit_count + 1, EXCLUDED.hit_count),
        released_at = NULL,
        updated_at = NOW();
END;
$$;
