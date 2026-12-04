-- =============================================================================
-- 모아보고 (MoaBogo) - 환경별(dev / stg / prd) RBAC 역할 및 권한 분리 스크립트 템플릿
-- 문서 근거: 040005 (데이터 운영 전략 v1.1), 000501 (PostgreSQL 정책 v2.0)
--
-- [운영 원칙]
-- 1. 우분투 단일 PostgreSQL 인스턴스에 moabogo_dev, moabogo_stg, moabogo_prd 3개 DB가 공존합니다.
-- 2. Role은 클러스터 전역 객체이므로, 환경 간 권한 침범을 막기 위해 환경별 접미사를 권장합니다.
--    - dev: ops_migrator_dev / app_user_dev (대상 DB: moabogo_dev)
--    - stg: ops_migrator_stg / app_user_stg (대상 DB: moabogo_stg)
--    - prd: ops_migrator_prd / app_user_prd (대상 DB: moabogo_prd)
-- 3. 아래 스크립트는 부트스트랩 슈퍼유저(예: devdbusr / postgres)로 대상 DB에 접속하여 실행합니다.
--    실행 전 <ENV>, <TARGET_DB>, <STRONG_PASSWORD_*> 플레이스홀더를 치환하세요.
-- =============================================================================

-- [Step 1] 환경별 역할 생성 (클러스터 전역, 1회성)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ops_migrator_<ENV>') THEN
        CREATE ROLE ops_migrator_<ENV> WITH LOGIN PASSWORD '<STRONG_PASSWORD_OPS>';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user_<ENV>') THEN
        CREATE ROLE app_user_<ENV> WITH LOGIN PASSWORD '<STRONG_PASSWORD_APP>';
    END IF;
END $$;

-- [Step 2] 데이터베이스 접속 및 기본 public CREATE 차단 (중요: 일반 유저 DDL 원천 차단)
REVOKE ALL ON DATABASE <TARGET_DB> FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;

GRANT CONNECT, TEMP ON DATABASE <TARGET_DB> TO ops_migrator_<ENV>;
GRANT CONNECT ON DATABASE <TARGET_DB> TO app_user_<ENV>;

-- [Step 3] ops_migrator_<ENV>: db_ops 스키마 및 public DDL/DML 전권 부여
GRANT ALL PRIVILEGES ON SCHEMA public TO ops_migrator_<ENV>;
GRANT ALL PRIVILEGES ON SCHEMA db_ops TO ops_migrator_<ENV>;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO ops_migrator_<ENV>;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO ops_migrator_<ENV>;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public TO ops_migrator_<ENV>;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA db_ops TO ops_migrator_<ENV>;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA db_ops TO ops_migrator_<ENV>;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA db_ops TO ops_migrator_<ENV>;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT ALL PRIVILEGES ON TABLES TO ops_migrator_<ENV>;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT ALL PRIVILEGES ON SEQUENCES TO ops_migrator_<ENV>;

-- [Step 4] app_user_<ENV>: public DML(SELECT/INSERT/UPDATE/DELETE)만 허용, db_ops 및 DDL 완전 차단
REVOKE ALL ON SCHEMA db_ops FROM app_user_<ENV>;
GRANT USAGE ON SCHEMA public TO app_user_<ENV>;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user_<ENV>;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_user_<ENV>;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO app_user_<ENV>;

ALTER DEFAULT PRIVILEGES FOR ROLE ops_migrator_<ENV> IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user_<ENV>;
ALTER DEFAULT PRIVILEGES FOR ROLE ops_migrator_<ENV> IN SCHEMA public
    GRANT USAGE, SELECT ON SEQUENCES TO app_user_<ENV>;

-- [Step 5] app_user_<ENV> 기본 search_path 고정
ALTER ROLE app_user_<ENV> IN DATABASE <TARGET_DB> SET search_path TO public;
