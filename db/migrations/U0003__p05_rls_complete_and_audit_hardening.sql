-- ============================================================================
-- U0003__p05_rls_complete_and_audit_hardening.sql
-- V0003 롤백 스크립트 (dev 환경 전용)
-- ============================================================================

-- 1. 감사 테이블 및 게임방 정책/RLS 원복
DROP POLICY IF EXISTS pol_game_live_rooms_public ON public.game_live_rooms;
ALTER TABLE public.game_live_rooms DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pol_audit_pii_insert ON public.sys_pii_access_logs;
DROP POLICY IF EXISTS pol_audit_pii_select ON public.sys_pii_access_logs;
ALTER TABLE public.sys_pii_access_logs DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pol_audit_change_insert ON public.sys_audit_change_logs;
DROP POLICY IF EXISTS pol_audit_change_select ON public.sys_audit_change_logs;
ALTER TABLE public.sys_audit_change_logs DISABLE ROW LEVEL SECURITY;

-- 2. 나머지 28개 테이블 정책 삭제 및 RLS 비활성화
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'event_participants',
        'standalone_events',
        'moa_goal_comments',
        'moa_goal_attachments',
        'moa_goal_logs',
        'moa_goal_members',
        'moa_goals',
        'moa_duty_settlements',
        'moa_duty_substitute_requests',
        'moa_duty_participants',
        'moa_duty_attachments',
        'moa_duty_logs',
        'moa_duties',
        'vehicle_attachments',
        'vehicle_maintenance_rules',
        'moa_loans',
        'moa_allowances',
        'expense_proofs',
        'ledger_daily_aggregations',
        'transactions',
        'ledger_expense_items',
        'ledger_members',
        'ledgers',
        'users',
        'vehicle_logs',
        'atomic_expenses',
        'bank_statement_imports',
        'ledger_recurring_rules'
    ]
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS pol_owner_%I ON public.%I;', tbl, tbl);
        EXECUTE format('ALTER TABLE public.%I DISABLE ROW LEVEL SECURITY;', tbl);
    END LOOP;
END $$;

-- 3. RLS 헬퍼 함수 삭제
DROP FUNCTION IF EXISTS public.fn_rls_has_vehicle_access(UUID);
DROP FUNCTION IF EXISTS public.fn_rls_has_event_access(UUID);
DROP FUNCTION IF EXISTS public.fn_rls_has_goal_access(UUID);
DROP FUNCTION IF EXISTS public.fn_rls_has_duty_access(UUID);
DROP FUNCTION IF EXISTS public.fn_rls_has_ledger_access(UUID);
DROP FUNCTION IF EXISTS public.fn_rls_is_ledger_owner(UUID);
DROP FUNCTION IF EXISTS public.fn_rls_current_user_id();

-- 4. 불변 감사 테이블 UPDATE/DELETE 권한 원복 (app_user_dev 등 존재 시)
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
            'GRANT UPDATE, DELETE ON public.sys_audit_change_logs, public.sys_pii_access_logs TO %I',
            r_name
        );
    END LOOP;
END $$;

-- 5. 이벤트 트리거 함수 search_path 원복
ALTER FUNCTION db_ops.fn_capture_ddl_audit() RESET search_path;
