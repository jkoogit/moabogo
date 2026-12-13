-- =============================================================================
-- 모아보고 (MoaBogo) - U0001 Baseline Undo (dev 환경 전용)
-- 주의: prd 및 stg 환경에서는 db-ops가 Undo(U) 실행을 원천 차단합니다.
-- [중요] U0001 실행 시 public/db_ops 스키마가 초기화되므로, 이후 V0001 재적용 뒤
--        반드시 db/scripts/261205_07_sync_owner_group.sql 을 재실행하여
--        app_user_dev 권한 및 그룹 스코프를 복구해야 합니다.
-- =============================================================================

DROP EVENT TRIGGER IF EXISTS trg_moabogo_ddl_audit;
DROP SCHEMA IF EXISTS db_ops CASCADE;
DROP SCHEMA IF EXISTS public CASCADE;
CREATE SCHEMA public;
