-- ============================================================================
-- V0003__p05_rls_complete_and_audit_hardening.sql
-- 5차계획(WP-02) 누락 31개 테이블 RLS 전면 활성화, 불변 감사 테이블 보호(FND-09),
-- SECURITY DEFINER 이벤트 트리거 search_path 고정(FND-10)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. [FND-10] SECURITY DEFINER 이벤트 트리거 함수 search_path 고정
-- ----------------------------------------------------------------------------
ALTER FUNCTION db_ops.fn_capture_ddl_audit() SET search_path = pg_catalog, db_ops;

-- ----------------------------------------------------------------------------
-- 2. [FND-09] 불변 감사 테이블(sys_audit_change_logs, sys_pii_access_logs)
--    app_user_<ENV> UPDATE/DELETE 권한 회수 (INSERT/SELECT만 허용)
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
            'REVOKE UPDATE, DELETE ON public.sys_audit_change_logs, public.sys_pii_access_logs FROM %I',
            r_name
        );
    END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 3. [FND-03] RLS 헬퍼 함수 (SECURITY DEFINER + search_path 고정으로 순환 재귀 방지)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_rls_current_user_id()
RETURNS UUID
LANGUAGE sql
STABLE
SET search_path = pg_catalog, public
AS $$
    SELECT NULLIF(current_setting('app.current_user_id', true), '')::UUID;
$$;

CREATE OR REPLACE FUNCTION public.fn_rls_is_ledger_owner(p_ledger_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
    SELECT EXISTS (
        SELECT 1
          FROM public.ledgers l
         WHERE l.ledger_id = p_ledger_id
           AND l.owner_user_id = public.fn_rls_current_user_id()
           AND l.deleted_yn = FALSE
    );
$$;

CREATE OR REPLACE FUNCTION public.fn_rls_has_ledger_access(p_ledger_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
    SELECT EXISTS (
        SELECT 1
          FROM public.ledgers l
         WHERE l.ledger_id = p_ledger_id
           AND l.owner_user_id = public.fn_rls_current_user_id()
           AND l.deleted_yn = FALSE
    )
    OR EXISTS (
        SELECT 1
          FROM public.ledger_members lm
         WHERE lm.ledger_id = p_ledger_id
           AND lm.user_id = public.fn_rls_current_user_id()
           AND lm.deleted_yn = FALSE
    );
$$;

CREATE OR REPLACE FUNCTION public.fn_rls_has_duty_access(p_duty_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
    SELECT EXISTS (
        SELECT 1
          FROM public.moa_duties d
         WHERE d.duty_id = p_duty_id
           AND (
               d.current_user_id = public.fn_rls_current_user_id()
               OR public.fn_rls_has_ledger_access(d.ledger_id)
           )
    )
    OR EXISTS (
        SELECT 1
          FROM public.moa_duty_participants dp
         WHERE dp.duty_id = p_duty_id
           AND dp.user_id = public.fn_rls_current_user_id()
           AND dp.deleted_yn = FALSE
    );
$$;

CREATE OR REPLACE FUNCTION public.fn_rls_has_goal_access(p_goal_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
    SELECT EXISTS (
        SELECT 1
          FROM public.moa_goals g
         WHERE g.goal_id = p_goal_id
           AND g.owner_user_id = public.fn_rls_current_user_id()
    )
    OR EXISTS (
        SELECT 1
          FROM public.moa_goal_members gm
         WHERE gm.goal_id = p_goal_id
           AND gm.user_id = public.fn_rls_current_user_id()
           AND gm.deleted_yn = FALSE
    );
$$;

CREATE OR REPLACE FUNCTION public.fn_rls_has_event_access(p_event_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
    SELECT EXISTS (
        SELECT 1
          FROM public.standalone_events e
         WHERE e.event_id = p_event_id
           AND e.owner_user_id = public.fn_rls_current_user_id()
    )
    OR EXISTS (
        SELECT 1
          FROM public.event_participants ep
         WHERE ep.event_id = p_event_id
           AND ep.user_id = public.fn_rls_current_user_id()
           AND ep.deleted_yn = FALSE
    );
$$;

CREATE OR REPLACE FUNCTION public.fn_rls_has_vehicle_access(p_vehicle_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
    SELECT EXISTS (
        SELECT 1
          FROM public.vehicles v
         WHERE v.vehicle_id = p_vehicle_id
           AND v.owner_user_id = public.fn_rls_current_user_id()
    );
$$;

-- ----------------------------------------------------------------------------
-- 4. [FND-03] 누락 31개 테이블 RLS 활성화 및 도메인별 정책 적용
-- ----------------------------------------------------------------------------

-- [4-1] owner_user_id 직접 소유 테이블 (4개)
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'ledger_recurring_rules',
        'bank_statement_imports',
        'atomic_expenses',
        'vehicle_logs'
    ]
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
        EXECUTE format('DROP POLICY IF EXISTS pol_owner_%I ON public.%I;', tbl, tbl);
        EXECUTE format(
            'CREATE POLICY pol_owner_%I ON public.%I
             USING (owner_user_id = public.fn_rls_current_user_id())
             WITH CHECK (owner_user_id = public.fn_rls_current_user_id());',
            tbl, tbl
        );
    END LOOP;
END $$;

-- [4-2] users (소셜 로그인 트랜잭션 내 app.auth_flow = 'social_login' 예외 허용)
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pol_owner_users ON public.users;
CREATE POLICY pol_owner_users ON public.users
    USING (
        user_id = public.fn_rls_current_user_id()
        OR current_setting('app.auth_flow', true) = 'social_login'
    )
    WITH CHECK (
        user_id = public.fn_rls_current_user_id()
        OR current_setting('app.auth_flow', true) = 'social_login'
    );

-- [4-3] 장부(Ledger) 및 공유 멤버십 (5개)
ALTER TABLE public.ledgers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pol_owner_ledgers ON public.ledgers;
CREATE POLICY pol_owner_ledgers ON public.ledgers
    USING (
        owner_user_id = public.fn_rls_current_user_id()
        OR public.fn_rls_has_ledger_access(ledger_id)
    )
    WITH CHECK (owner_user_id = public.fn_rls_current_user_id());

ALTER TABLE public.ledger_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pol_owner_ledger_members ON public.ledger_members;
CREATE POLICY pol_owner_ledger_members ON public.ledger_members
    USING (
        user_id = public.fn_rls_current_user_id()
        OR public.fn_rls_has_ledger_access(ledger_id)
    )
    WITH CHECK (
        user_id = public.fn_rls_current_user_id()
        OR public.fn_rls_is_ledger_owner(ledger_id)
    );

ALTER TABLE public.ledger_expense_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pol_owner_ledger_expense_items ON public.ledger_expense_items;
CREATE POLICY pol_owner_ledger_expense_items ON public.ledger_expense_items
    USING (public.fn_rls_has_ledger_access(ledger_id))
    WITH CHECK (public.fn_rls_has_ledger_access(ledger_id));

ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pol_owner_transactions ON public.transactions;
CREATE POLICY pol_owner_transactions ON public.transactions
    USING (
        owner_user_id = public.fn_rls_current_user_id()
        OR public.fn_rls_has_ledger_access(ledger_id)
    )
    WITH CHECK (
        owner_user_id = public.fn_rls_current_user_id()
        OR public.fn_rls_has_ledger_access(ledger_id)
    );

ALTER TABLE public.ledger_daily_aggregations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pol_owner_ledger_daily_aggregations ON public.ledger_daily_aggregations;
CREATE POLICY pol_owner_ledger_daily_aggregations ON public.ledger_daily_aggregations
    USING (public.fn_rls_has_ledger_access(ledger_id))
    WITH CHECK (public.fn_rls_has_ledger_access(ledger_id));

-- [4-4] 지출 증빙 / 용돈 / 대여금 / 차량 규칙·첨부 (5개)
ALTER TABLE public.expense_proofs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pol_owner_expense_proofs ON public.expense_proofs;
CREATE POLICY pol_owner_expense_proofs ON public.expense_proofs
    USING (
        EXISTS (
            SELECT 1
              FROM public.atomic_expenses ae
             WHERE ae.atomic_expense_id = expense_proofs.atomic_expense_id
               AND ae.owner_user_id = public.fn_rls_current_user_id()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
              FROM public.atomic_expenses ae
             WHERE ae.atomic_expense_id = expense_proofs.atomic_expense_id
               AND ae.owner_user_id = public.fn_rls_current_user_id()
        )
    );

ALTER TABLE public.moa_allowances ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pol_owner_moa_allowances ON public.moa_allowances;
CREATE POLICY pol_owner_moa_allowances ON public.moa_allowances
    USING (
        requester_user_id = public.fn_rls_current_user_id()
        OR approver_user_id = public.fn_rls_current_user_id()
    )
    WITH CHECK (
        requester_user_id = public.fn_rls_current_user_id()
        OR approver_user_id = public.fn_rls_current_user_id()
    );

ALTER TABLE public.moa_loans ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pol_owner_moa_loans ON public.moa_loans;
CREATE POLICY pol_owner_moa_loans ON public.moa_loans
    USING (
        lender_user_id = public.fn_rls_current_user_id()
        OR borrower_user_id = public.fn_rls_current_user_id()
    )
    WITH CHECK (
        lender_user_id = public.fn_rls_current_user_id()
        OR borrower_user_id = public.fn_rls_current_user_id()
    );

ALTER TABLE public.vehicle_maintenance_rules ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pol_owner_vehicle_maintenance_rules ON public.vehicle_maintenance_rules;
CREATE POLICY pol_owner_vehicle_maintenance_rules ON public.vehicle_maintenance_rules
    USING (public.fn_rls_has_vehicle_access(vehicle_id))
    WITH CHECK (public.fn_rls_has_vehicle_access(vehicle_id));

ALTER TABLE public.vehicle_attachments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pol_owner_vehicle_attachments ON public.vehicle_attachments;
CREATE POLICY pol_owner_vehicle_attachments ON public.vehicle_attachments
    USING (
        EXISTS (
            SELECT 1
              FROM public.vehicle_logs vl
             WHERE vl.vehicle_log_id = vehicle_attachments.vehicle_log_id
               AND vl.owner_user_id = public.fn_rls_current_user_id()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
              FROM public.vehicle_logs vl
             WHERE vl.vehicle_log_id = vehicle_attachments.vehicle_log_id
               AND vl.owner_user_id = public.fn_rls_current_user_id()
        )
    );

-- [4-5] 모아당번 (6개)
ALTER TABLE public.moa_duties ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pol_owner_moa_duties ON public.moa_duties;
CREATE POLICY pol_owner_moa_duties ON public.moa_duties
    USING (
        current_user_id = public.fn_rls_current_user_id()
        OR public.fn_rls_has_duty_access(duty_id)
        OR public.fn_rls_has_ledger_access(ledger_id)
    )
    WITH CHECK (
        current_user_id = public.fn_rls_current_user_id()
        OR public.fn_rls_has_ledger_access(ledger_id)
    );

ALTER TABLE public.moa_duty_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pol_owner_moa_duty_logs ON public.moa_duty_logs;
CREATE POLICY pol_owner_moa_duty_logs ON public.moa_duty_logs
    USING (
        executed_user_id = public.fn_rls_current_user_id()
        OR public.fn_rls_has_duty_access(duty_id)
    )
    WITH CHECK (
        executed_user_id = public.fn_rls_current_user_id()
        OR public.fn_rls_has_duty_access(duty_id)
    );

ALTER TABLE public.moa_duty_attachments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pol_owner_moa_duty_attachments ON public.moa_duty_attachments;
CREATE POLICY pol_owner_moa_duty_attachments ON public.moa_duty_attachments
    USING (
        EXISTS (
            SELECT 1
              FROM public.moa_duty_logs dl
             WHERE dl.duty_log_id = moa_duty_attachments.duty_log_id
               AND (
                   dl.executed_user_id = public.fn_rls_current_user_id()
                   OR public.fn_rls_has_duty_access(dl.duty_id)
               )
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
              FROM public.moa_duty_logs dl
             WHERE dl.duty_log_id = moa_duty_attachments.duty_log_id
               AND (
                   dl.executed_user_id = public.fn_rls_current_user_id()
                   OR public.fn_rls_has_duty_access(dl.duty_id)
               )
        )
    );

ALTER TABLE public.moa_duty_participants ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pol_owner_moa_duty_participants ON public.moa_duty_participants;
CREATE POLICY pol_owner_moa_duty_participants ON public.moa_duty_participants
    USING (
        user_id = public.fn_rls_current_user_id()
        OR public.fn_rls_has_duty_access(duty_id)
    )
    WITH CHECK (
        user_id = public.fn_rls_current_user_id()
        OR public.fn_rls_has_duty_access(duty_id)
    );

ALTER TABLE public.moa_duty_substitute_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pol_owner_moa_duty_substitute_requests ON public.moa_duty_substitute_requests;
CREATE POLICY pol_owner_moa_duty_substitute_requests ON public.moa_duty_substitute_requests
    USING (
        requester_user_id = public.fn_rls_current_user_id()
        OR target_user_id = public.fn_rls_current_user_id()
        OR public.fn_rls_has_duty_access(duty_id)
    )
    WITH CHECK (
        requester_user_id = public.fn_rls_current_user_id()
        OR target_user_id = public.fn_rls_current_user_id()
        OR public.fn_rls_has_duty_access(duty_id)
    );

ALTER TABLE public.moa_duty_settlements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pol_owner_moa_duty_settlements ON public.moa_duty_settlements;
CREATE POLICY pol_owner_moa_duty_settlements ON public.moa_duty_settlements
    USING (public.fn_rls_has_duty_access(duty_id))
    WITH CHECK (public.fn_rls_has_duty_access(duty_id));

-- [4-6] 모아목표 (5개)
ALTER TABLE public.moa_goals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pol_owner_moa_goals ON public.moa_goals;
CREATE POLICY pol_owner_moa_goals ON public.moa_goals
    USING (
        owner_user_id = public.fn_rls_current_user_id()
        OR public.fn_rls_has_goal_access(goal_id)
    )
    WITH CHECK (owner_user_id = public.fn_rls_current_user_id());

ALTER TABLE public.moa_goal_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pol_owner_moa_goal_members ON public.moa_goal_members;
CREATE POLICY pol_owner_moa_goal_members ON public.moa_goal_members
    USING (
        user_id = public.fn_rls_current_user_id()
        OR public.fn_rls_has_goal_access(goal_id)
    )
    WITH CHECK (
        user_id = public.fn_rls_current_user_id()
        OR public.fn_rls_has_goal_access(goal_id)
    );

ALTER TABLE public.moa_goal_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pol_owner_moa_goal_logs ON public.moa_goal_logs;
CREATE POLICY pol_owner_moa_goal_logs ON public.moa_goal_logs
    USING (public.fn_rls_has_goal_access(goal_id))
    WITH CHECK (public.fn_rls_has_goal_access(goal_id));

ALTER TABLE public.moa_goal_attachments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pol_owner_moa_goal_attachments ON public.moa_goal_attachments;
CREATE POLICY pol_owner_moa_goal_attachments ON public.moa_goal_attachments
    USING (
        EXISTS (
            SELECT 1
              FROM public.moa_goal_logs gl
             WHERE gl.goal_log_id = moa_goal_attachments.goal_log_id
               AND public.fn_rls_has_goal_access(gl.goal_id)
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
              FROM public.moa_goal_logs gl
             WHERE gl.goal_log_id = moa_goal_attachments.goal_log_id
               AND public.fn_rls_has_goal_access(gl.goal_id)
        )
    );

ALTER TABLE public.moa_goal_comments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pol_owner_moa_goal_comments ON public.moa_goal_comments;
CREATE POLICY pol_owner_moa_goal_comments ON public.moa_goal_comments
    USING (
        author_user_id = public.fn_rls_current_user_id()
        OR public.fn_rls_has_goal_access(goal_id)
    )
    WITH CHECK (
        author_user_id = public.fn_rls_current_user_id()
        OR public.fn_rls_has_goal_access(goal_id)
    );

-- [4-7] 독립 이벤트 & 참여자 (2개)
ALTER TABLE public.standalone_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pol_owner_standalone_events ON public.standalone_events;
CREATE POLICY pol_owner_standalone_events ON public.standalone_events
    USING (
        owner_user_id = public.fn_rls_current_user_id()
        OR public.fn_rls_has_event_access(event_id)
    )
    WITH CHECK (owner_user_id = public.fn_rls_current_user_id());

ALTER TABLE public.event_participants ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pol_owner_event_participants ON public.event_participants;
CREATE POLICY pol_owner_event_participants ON public.event_participants
    USING (
        user_id = public.fn_rls_current_user_id()
        OR public.fn_rls_has_event_access(event_id)
    )
    WITH CHECK (
        user_id = public.fn_rls_current_user_id()
        OR public.fn_rls_has_event_access(event_id)
    );

-- [4-8] 불변 감사 로그 (2개) & 실시간 게스트 게임방 (1개)
ALTER TABLE public.sys_audit_change_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pol_audit_change_select ON public.sys_audit_change_logs;
DROP POLICY IF EXISTS pol_audit_change_insert ON public.sys_audit_change_logs;
CREATE POLICY pol_audit_change_select ON public.sys_audit_change_logs
    FOR SELECT
    USING (actor_user_id = public.fn_rls_current_user_id());
CREATE POLICY pol_audit_change_insert ON public.sys_audit_change_logs
    FOR INSERT
    WITH CHECK (actor_user_id IS NULL OR actor_user_id = public.fn_rls_current_user_id());

ALTER TABLE public.sys_pii_access_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pol_audit_pii_select ON public.sys_pii_access_logs;
DROP POLICY IF EXISTS pol_audit_pii_insert ON public.sys_pii_access_logs;
CREATE POLICY pol_audit_pii_select ON public.sys_pii_access_logs
    FOR SELECT
    USING (
        viewer_user_id = public.fn_rls_current_user_id()
        OR target_user_id = public.fn_rls_current_user_id()
    );
CREATE POLICY pol_audit_pii_insert ON public.sys_pii_access_logs
    FOR INSERT
    WITH CHECK (viewer_user_id = public.fn_rls_current_user_id());

ALTER TABLE public.game_live_rooms ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pol_game_live_rooms_public ON public.game_live_rooms;
CREATE POLICY pol_game_live_rooms_public ON public.game_live_rooms
    USING (TRUE)
    WITH CHECK (TRUE);
