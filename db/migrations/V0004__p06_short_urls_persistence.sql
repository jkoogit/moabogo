-- ============================================================================
-- V0004__p06_short_urls_persistence.sql
-- 6차계획(6P-02 / BKL-OPS-03): 단축 URL(/i/:shortCode) PostgreSQL 영속화,
-- RLS 소유자 격리 및 비인증 리다이렉트용 SECURITY DEFINER 리졸브 함수
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. 단축 URL 영속 테이블 (public.short_urls)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.short_urls (
    short_code          VARCHAR(16)  PRIMARY KEY,
    target_path         VARCHAR(512) NOT NULL,
    created_by_user_id  UUID         NOT NULL,
    expires_at          TIMESTAMPTZ  NOT NULL,
    hit_count           INTEGER      NOT NULL DEFAULT 0 CHECK (hit_count >= 0),
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_short_urls_expires_at
    ON public.short_urls (expires_at);

CREATE INDEX IF NOT EXISTS idx_short_urls_created_by
    ON public.short_urls (created_by_user_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 2. RLS 활성화 및 생성자 격리 정책
-- ----------------------------------------------------------------------------
ALTER TABLE public.short_urls ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pol_owner_short_urls ON public.short_urls;
CREATE POLICY pol_owner_short_urls ON public.short_urls
    USING (created_by_user_id = public.fn_rls_current_user_id())
    WITH CHECK (created_by_user_id = public.fn_rls_current_user_id());

-- ----------------------------------------------------------------------------
-- 3. 비인증 /i/:shortCode 리다이렉트 전용 원자적 조회·카운트 함수
--    - 테이블 전체 SELECT 권한을 비인증 컨텍스트에 열지 않고
--      단건 short_code 일치 + 미만료 건만 hit_count+1 후 반환합니다.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_resolve_short_url(p_short_code TEXT)
RETURNS TABLE (
    short_code          VARCHAR(16),
    target_path         VARCHAR(512),
    created_by_user_id  UUID,
    created_at          TIMESTAMPTZ,
    expires_at          TIMESTAMPTZ,
    hit_count           INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
    IF p_short_code IS NULL OR p_short_code !~ '^[0-9A-Za-z]{4,16}$' THEN
        RETURN;
    END IF;

    RETURN QUERY
    UPDATE public.short_urls s
       SET hit_count  = s.hit_count + 1,
           updated_at = NOW()
     WHERE s.short_code = p_short_code
       AND s.expires_at > NOW()
    RETURNING
        s.short_code,
        s.target_path,
        s.created_by_user_id,
        s.created_at,
        s.expires_at,
        s.hit_count;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. 앱 런타임 계정(app_user_dev / app_user_stg / app_user_prd) 권한 부여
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
            'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.short_urls TO %I',
            r_name
        );
        EXECUTE format(
            'GRANT EXECUTE ON FUNCTION public.fn_resolve_short_url(TEXT) TO %I',
            r_name
        );
    END LOOP;
END $$;
