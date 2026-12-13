-- =============================================================================
-- 모아보고 (MoaBogo) - 환경별 공통 소유자 그룹(Role) 기반 테이블/객체 권한 정리 템플릿
-- 대상 환경: <ENV> (dev / stg / prd)
-- 대상 DB  : <TARGET_DB> (moabogo_dev / moabogo_stg / moabogo_prd)
--
-- [설계 목적]
-- 1. PostgreSQL에서 테이블/시퀀스/뷰/함수의 OWNER는 단일 Role만 지정 가능합니다.
-- 2. 메인 계정(<MAIN_DB_USER>)과 백업·마이그레이션 관리 계정(ops_migrator_<ENV>)이
--    모두 DDL/DML/백업 작업을 동일 권한으로 수행할 수 있도록 공통 소유자 그룹 Role
--    (moabogo_owner_<ENV>, NOLOGIN INHERIT)을 생성하고 두 계정에 상속합니다.
-- 3. app_user_<ENV>는 그룹에 포함하지 않고 public DML + 함수 실행만 유지합니다.
--
-- [실행 방법]
--   postgres 슈퍼유저 또는 기존 객체 소유자(<MAIN_DB_USER>)로 <TARGET_DB>에 접속하여 실행
--   예: psql -h 192.168.219.125 -p <PORT> -U postgres -d <TARGET_DB> -f db/scripts/261205_07_sync_owner_group_<ENV>.sql
-- =============================================================================

-- [Step 1] 공통 소유자 그룹 Role 생성 (NOLOGIN INHERIT) 및 두 관리 계정 상속
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'moabogo_owner_<ENV>') THEN
        CREATE ROLE moabogo_owner_<ENV> NOLOGIN INHERIT;
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '<MAIN_DB_USER>') THEN
        EXECUTE 'ALTER ROLE <MAIN_DB_USER> INHERIT';
        EXECUTE 'GRANT moabogo_owner_<ENV> TO <MAIN_DB_USER>';
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ops_migrator_<ENV>') THEN
        EXECUTE 'ALTER ROLE ops_migrator_<ENV> INHERIT';
        EXECUTE 'GRANT moabogo_owner_<ENV> TO ops_migrator_<ENV>';
    END IF;
END $$;

-- [Step 2] 스키마 및 객체 기본 권한 정리 (공통 소유자 그룹에 전권 부여)
GRANT CONNECT, TEMP ON DATABASE <TARGET_DB> TO moabogo_owner_<ENV>;
GRANT ALL PRIVILEGES ON SCHEMA public, db_ops TO moabogo_owner_<ENV>;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public, db_ops TO moabogo_owner_<ENV>;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public, db_ops TO moabogo_owner_<ENV>;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public, db_ops TO moabogo_owner_<ENV>;

-- [Step 3] public / db_ops 기존 테이블·시퀀스·뷰·함수 소유권을 공통 소유자 그룹으로 이관
-- (확장(extension) 소속 함수는 제외)
DO $$
DECLARE
    r RECORD;
BEGIN
    -- 3-1. 테이블
    FOR r IN
        SELECT schemaname, tablename
        FROM pg_tables
        WHERE schemaname IN ('public', 'db_ops')
        ORDER BY schemaname, tablename
    LOOP
        EXECUTE format('ALTER TABLE %I.%I OWNER TO moabogo_owner_<ENV>', r.schemaname, r.tablename);
    END LOOP;

    -- 3-2. 시퀀스 (소유 테이블과 분리된 독립 시퀀스 포함)
    FOR r IN
        SELECT schemaname, sequencename
        FROM pg_sequences
        WHERE schemaname IN ('public', 'db_ops')
        ORDER BY schemaname, sequencename
    LOOP
        EXECUTE format('ALTER SEQUENCE %I.%I OWNER TO moabogo_owner_<ENV>', r.schemaname, r.sequencename);
    END LOOP;

    -- 3-3. 뷰
    FOR r IN
        SELECT schemaname, viewname
        FROM pg_views
        WHERE schemaname IN ('public', 'db_ops')
        ORDER BY schemaname, viewname
    LOOP
        EXECUTE format('ALTER VIEW %I.%I OWNER TO moabogo_owner_<ENV>', r.schemaname, r.viewname);
    END LOOP;

    -- 3-4. 함수/프로시저 (pg_depend deptype='e' 확장 소속 객체 제외)
    FOR r IN
        SELECT n.nspname AS schema_name,
               p.proname AS func_name,
               pg_get_function_identity_arguments(p.oid) AS func_args,
               p.prokind
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname IN ('public', 'db_ops')
          AND NOT EXISTS (
              SELECT 1 FROM pg_depend d
              WHERE d.objid = p.oid AND d.deptype = 'e'
          )
        ORDER BY n.nspname, p.proname
    LOOP
        IF r.prokind = 'p' THEN
            EXECUTE format('ALTER PROCEDURE %I.%I(%s) OWNER TO moabogo_owner_<ENV>', r.schema_name, r.func_name, r.func_args);
        ELSE
            EXECUTE format('ALTER FUNCTION %I.%I(%s) OWNER TO moabogo_owner_<ENV>', r.schema_name, r.func_name, r.func_args);
        END IF;
    END LOOP;
END $$;

-- [Step 4] 향후 신규 생성 객체에 대한 기본 권한(Default Privileges) 보장
-- 어느 계정(<MAIN_DB_USER>, ops_migrator_<ENV>, moabogo_owner_<ENV>)이 생성하든
-- 공통 소유자 그룹과 app_user_<ENV> 권한이 일관되게 유지되도록 설정
ALTER DEFAULT PRIVILEGES FOR ROLE moabogo_owner_<ENV> IN SCHEMA public
    GRANT ALL PRIVILEGES ON TABLES TO moabogo_owner_<ENV>;
ALTER DEFAULT PRIVILEGES FOR ROLE moabogo_owner_<ENV> IN SCHEMA public
    GRANT ALL PRIVILEGES ON SEQUENCES TO moabogo_owner_<ENV>;
ALTER DEFAULT PRIVILEGES FOR ROLE moabogo_owner_<ENV> IN SCHEMA public
    GRANT ALL PRIVILEGES ON FUNCTIONS TO moabogo_owner_<ENV>;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ops_migrator_<ENV>') THEN
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE ops_migrator_<ENV> IN SCHEMA public GRANT ALL PRIVILEGES ON TABLES TO moabogo_owner_<ENV>';
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE ops_migrator_<ENV> IN SCHEMA public GRANT ALL PRIVILEGES ON SEQUENCES TO moabogo_owner_<ENV>';
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE ops_migrator_<ENV> IN SCHEMA public GRANT ALL PRIVILEGES ON FUNCTIONS TO moabogo_owner_<ENV>';
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user_<ENV>') THEN
            EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE ops_migrator_<ENV> IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user_<ENV>';
            EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE ops_migrator_<ENV> IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO app_user_<ENV>';
            EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE ops_migrator_<ENV> IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO app_user_<ENV>';
        END IF;
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '<MAIN_DB_USER>') THEN
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE <MAIN_DB_USER> IN SCHEMA public GRANT ALL PRIVILEGES ON TABLES TO moabogo_owner_<ENV>';
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE <MAIN_DB_USER> IN SCHEMA public GRANT ALL PRIVILEGES ON SEQUENCES TO moabogo_owner_<ENV>';
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE <MAIN_DB_USER> IN SCHEMA public GRANT ALL PRIVILEGES ON FUNCTIONS TO moabogo_owner_<ENV>';
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user_<ENV>') THEN
            EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE <MAIN_DB_USER> IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user_<ENV>';
            EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE <MAIN_DB_USER> IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO app_user_<ENV>';
            EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE <MAIN_DB_USER> IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO app_user_<ENV>';
        END IF;
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user_<ENV>') THEN
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE moabogo_owner_<ENV> IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user_<ENV>';
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE moabogo_owner_<ENV> IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO app_user_<ENV>';
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE moabogo_owner_<ENV> IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO app_user_<ENV>';
    END IF;
END $$;

-- [Step 5] app_user_<ENV> 최소 권한 경계 재확인 (db_ops 및 public DDL 차단 유지)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user_<ENV>') THEN
        EXECUTE 'REVOKE moabogo_owner_<ENV> FROM app_user_<ENV>';
        EXECUTE 'REVOKE ALL ON SCHEMA db_ops FROM app_user_<ENV>';
        EXECUTE 'REVOKE CREATE ON SCHEMA public FROM PUBLIC';
        EXECUTE 'GRANT USAGE ON SCHEMA public TO app_user_<ENV>';
        EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user_<ENV>';
        EXECUTE 'REVOKE UPDATE, DELETE ON public.sys_audit_change_logs, public.sys_pii_access_logs FROM app_user_<ENV>';
        EXECUTE 'GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_user_<ENV>';
        EXECUTE 'GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO app_user_<ENV>';
    END IF;
END $$;

-- [Step 6] 적용 결과 검증 조회
SELECT tableowner, COUNT(*)::int AS table_count
FROM pg_tables
WHERE schemaname IN ('public', 'db_ops')
GROUP BY tableowner
ORDER BY tableowner;
