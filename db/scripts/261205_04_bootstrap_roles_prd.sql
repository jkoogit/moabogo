-- =============================================================================
-- 모아보고 (MoaBogo) - 환경별(dev / stg / prd) RBAC 역할 및 권한 분리 스크립트 템플릿
-- 문서 근거: 040005 (데이터 운영 전략 v1.1), 000501 (PostgreSQL 정책 v2.0)
--
-- [운영 원칙]
-- 1. 우분투 단일 PostgreSQL 인스턴스에 moabogo_dev, moabogo_stg, moabogo_prd 3개 DB가 공존합니다.
-- 2. Role은 클러스터 전역 객체이므로, 환경별 접미사로 분리합니다.
--    - dev: db/scripts/261205_02_bootstrap_roles_dev.sql (ops_migrator_dev / app_user_dev)
--    - stg: db/scripts/261205_03_bootstrap_roles_stg.sql (ops_migrator_stg / app_user_stg)
--    - prd: db/scripts/261205_04_bootstrap_roles_prd.sql (ops_migrator_prd / app_user_prd)
-- 3. 부트스트랩 슈퍼유저(devdbusr / postgres)로 대상 DB에 접속하여 실행하세요.
--    비밀번호에 /, + 등 특수문자가 포함되면 .env DATABASE_URL에 URL 인코딩이 필요합니다.
-- =============================================================================

-- [Step 1] 환경별 역할 생성 (클러스터 전역, 1회성)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ops_migrator_prd') THEN
        CREATE ROLE ops_migrator_prd WITH LOGIN PASSWORD '<STRONG_PASSWORD_OPS>';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user_prd') THEN
        CREATE ROLE app_user_prd WITH LOGIN PASSWORD '<STRONG_PASSWORD_APP>';
    END IF;
END $$;

-- [Step 2] 데이터베이스 접속 및 기본 PUBLIC CREATE 차단 (일반 유저 DDL 원천 차단)
REVOKE ALL ON DATABASE moabogo_prd FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;

GRANT CONNECT, TEMP ON DATABASE moabogo_prd TO ops_migrator_prd;
GRANT CONNECT ON DATABASE moabogo_prd TO app_user_prd;

-- [Step 3] ops_migrator_prd: db_ops 스키마 및 public DDL/DML 전권 + 기존 테이블 소유권 이관
GRANT ALL PRIVILEGES ON SCHEMA public, db_ops TO ops_migrator_prd;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public, db_ops TO ops_migrator_prd;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public, db_ops TO ops_migrator_prd;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public, db_ops TO ops_migrator_prd;

DO $$
DECLARE r RECORD;
BEGIN
    FOR r IN
        SELECT schemaname, tablename
        FROM pg_tables
        WHERE schemaname IN ('public', 'db_ops')
    LOOP
        EXECUTE format('ALTER TABLE %I.%I OWNER TO ops_migrator_prd', r.schemaname, r.tablename);
    END LOOP;
END $$;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT ALL PRIVILEGES ON TABLES TO ops_migrator_prd;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT ALL PRIVILEGES ON SEQUENCES TO ops_migrator_prd;

-- [Step 4] app_user_prd: public DML + 함수 실행만 허용, db_ops 및 DDL 완전 차단
REVOKE ALL ON SCHEMA db_ops FROM app_user_prd;
GRANT USAGE ON SCHEMA public TO app_user_prd;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user_prd;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_user_prd;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO app_user_prd;

ALTER DEFAULT PRIVILEGES FOR ROLE ops_migrator_prd IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user_prd;
ALTER DEFAULT PRIVILEGES FOR ROLE ops_migrator_prd IN SCHEMA public
    GRANT USAGE, SELECT ON SEQUENCES TO app_user_prd;

-- [Step 5] app_user_prd 기본 search_path 고정
ALTER ROLE app_user_prd IN DATABASE moabogo_prd SET search_path TO public;
