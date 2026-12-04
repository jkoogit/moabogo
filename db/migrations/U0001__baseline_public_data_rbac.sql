-- =============================================================================
-- 모아보고 (MoaBogo) - U0001 Baseline Undo (dev 환경 전용)
-- 주의: prd 및 stg 환경에서는 db-ops가 Undo(U) 실행을 원천 차단합니다.
-- =============================================================================

DROP EVENT TRIGGER IF EXISTS trg_moabogo_ddl_audit;
DROP SCHEMA IF EXISTS db_ops CASCADE;
DROP SCHEMA IF EXISTS public CASCADE;
CREATE SCHEMA public;
