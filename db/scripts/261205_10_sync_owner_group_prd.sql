-- =============================================================================
-- 모아보고 (MoaBogo) - PRD(운영) 환경 공통 소유자 그룹(moabogo_owner_prd) 권한 정리 스크립트
-- 대상 DB  : moabogo_prd (192.168.219.125:55432)
-- 소속 계정: prddbusr (메인) + ops_migrator_prd (백업/마이그레이션 관리)
-- 실행 예시: psql -h 192.168.219.125 -p 55432 -U postgres -d moabogo_prd -f db/scripts/261205_10_sync_owner_group_prd.sql
-- =============================================================================

-- [Step 1] 공통 소유자 그룹 Role 생성 (NOLOGIN INHERIT) 및 두 관리 계정 상속
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'moabogo_owner_prd') THEN
        CREATE ROLE moabogo_owner_prd NOLOGIN INHERIT;
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'prddbusr') THEN
        EXECUTE 'ALTER ROLE prddbusr INHERIT';
        EXECUTE 'GRANT moabogo_owner_prd TO prddbusr';
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ops_migrator_prd') THEN
        EXECUTE 'ALTER ROLE ops_migrator_prd INHERIT';
        EXECUTE 'GRANT moabogo_owner_prd TO ops_migrator_prd';
    END IF;
END $$;

-- [Step 2] 스키마 및 객체 기본 권한 정리 (공통 소유자 그룹에 전권 부여)
GRANT CONNECT, TEMP ON DATABASE moabogo_prd TO moabogo_owner_prd;
GRANT ALL PRIVILEGES ON SCHEMA public, db_ops TO moabogo_owner_prd;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public, db_ops TO moabogo_owner_prd;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public, db_ops TO moabogo_owner_prd;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public, db_ops TO moabogo_owner_prd;

-- [Step 3] public / db_ops 기존 테이블·시퀀스·뷰·함수 소유권을 공통 소유자 그룹으로 이관
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT schemaname, tablename
        FROM pg_tables
        WHERE schemaname IN ('public', 'db_ops')
        ORDER BY schemaname, tablename
    LOOP
        EXECUTE format('ALTER TABLE %I.%I OWNER TO moabogo_owner_prd', r.schemaname, r.tablename);
    END LOOP;

    FOR r IN
        SELECT schemaname, sequencename
        FROM pg_sequences
        WHERE schemaname IN ('public', 'db_ops')
        ORDER BY schemaname, sequencename
    LOOP
        EXECUTE format('ALTER SEQUENCE %I.%I OWNER TO moabogo_owner_prd', r.schemaname, r.sequencename);
    END LOOP;

    FOR r IN
        SELECT schemaname, viewname
        FROM pg_views
        WHERE schemaname IN ('public', 'db_ops')
        ORDER BY schemaname, viewname
    LOOP
        EXECUTE format('ALTER VIEW %I.%I OWNER TO moabogo_owner_prd', r.schemaname, r.viewname);
    END LOOP;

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
            EXECUTE format('ALTER PROCEDURE %I.%I(%s) OWNER TO moabogo_owner_prd', r.schema_name, r.func_name, r.func_args);
        ELSE
            EXECUTE format('ALTER FUNCTION %I.%I(%s) OWNER TO moabogo_owner_prd', r.schema_name, r.func_name, r.func_args);
        END IF;
    END LOOP;
END $$;

-- [Step 4] 향후 신규 생성 객체에 대한 기본 권한(Default Privileges) 보장
ALTER DEFAULT PRIVILEGES FOR ROLE moabogo_owner_prd IN SCHEMA public
    GRANT ALL PRIVILEGES ON TABLES TO moabogo_owner_prd;
ALTER DEFAULT PRIVILEGES FOR ROLE moabogo_owner_prd IN SCHEMA public
    GRANT ALL PRIVILEGES ON SEQUENCES TO moabogo_owner_prd;
ALTER DEFAULT PRIVILEGES FOR ROLE moabogo_owner_prd IN SCHEMA public
    GRANT ALL PRIVILEGES ON FUNCTIONS TO moabogo_owner_prd;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ops_migrator_prd') THEN
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE ops_migrator_prd IN SCHEMA public GRANT ALL PRIVILEGES ON TABLES TO moabogo_owner_prd';
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE ops_migrator_prd IN SCHEMA public GRANT ALL PRIVILEGES ON SEQUENCES TO moabogo_owner_prd';
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE ops_migrator_prd IN SCHEMA public GRANT ALL PRIVILEGES ON FUNCTIONS TO moabogo_owner_prd';
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user_prd') THEN
            EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE ops_migrator_prd IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user_prd';
            EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE ops_migrator_prd IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO app_user_prd';
            EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE ops_migrator_prd IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO app_user_prd';
        END IF;
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'prddbusr') THEN
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE prddbusr IN SCHEMA public GRANT ALL PRIVILEGES ON TABLES TO moabogo_owner_prd';
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE prddbusr IN SCHEMA public GRANT ALL PRIVILEGES ON SEQUENCES TO moabogo_owner_prd';
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE prddbusr IN SCHEMA public GRANT ALL PRIVILEGES ON FUNCTIONS TO moabogo_owner_prd';
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user_prd') THEN
            EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE prddbusr IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user_prd';
            EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE prddbusr IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO app_user_prd';
            EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE prddbusr IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO app_user_prd';
        END IF;
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user_prd') THEN
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE moabogo_owner_prd IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user_prd';
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE moabogo_owner_prd IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO app_user_prd';
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE moabogo_owner_prd IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO app_user_prd';
    END IF;
END $$;

-- [Step 5] app_user_prd 최소 권한 경계 재확인
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user_prd') THEN
        EXECUTE 'REVOKE moabogo_owner_prd FROM app_user_prd';
        EXECUTE 'REVOKE ALL ON SCHEMA db_ops FROM app_user_prd';
        EXECUTE 'REVOKE CREATE ON SCHEMA public FROM PUBLIC';
        EXECUTE 'GRANT USAGE ON SCHEMA public TO app_user_prd';
        EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user_prd';
        EXECUTE 'GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_user_prd';
        EXECUTE 'GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO app_user_prd';
    END IF;
END $$;

-- [Step 6] 적용 결과 검증 조회
SELECT tableowner, COUNT(*)::int AS table_count
FROM pg_tables
WHERE schemaname IN ('public', 'db_ops')
GROUP BY tableowner
ORDER BY tableowner;
