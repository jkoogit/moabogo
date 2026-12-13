-- =============================================================================
-- 모아보고 (MoaBogo) - DEV 환경 공통 소유자 그룹(moabogo_owner_dev) 권한 정리 스크립트
-- 대상 DB  : moabogo_dev (192.168.219.125:35432)
-- 소속 계정: devdbusr (메인) + ops_migrator_dev (백업/마이그레이션 관리)
-- 실행 예시: psql -h 192.168.219.125 -p 35432 -U postgres -d moabogo_dev -f db/scripts/261205_08_sync_owner_group_dev.sql
-- =============================================================================

-- [Step 1] 공통 소유자 그룹 Role 생성 (NOLOGIN INHERIT) 및 두 관리 계정 상속
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'moabogo_owner_dev') THEN
        CREATE ROLE moabogo_owner_dev NOLOGIN INHERIT;
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'devdbusr') THEN
        EXECUTE 'ALTER ROLE devdbusr INHERIT';
        EXECUTE 'GRANT moabogo_owner_dev TO devdbusr';
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ops_migrator_dev') THEN
        EXECUTE 'ALTER ROLE ops_migrator_dev INHERIT';
        EXECUTE 'GRANT moabogo_owner_dev TO ops_migrator_dev';
    END IF;
END $$;

-- [Step 2] 스키마 및 객체 기본 권한 정리 (공통 소유자 그룹에 전권 부여)
GRANT CONNECT, TEMP ON DATABASE moabogo_dev TO moabogo_owner_dev;
GRANT ALL PRIVILEGES ON SCHEMA public, db_ops TO moabogo_owner_dev;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public, db_ops TO moabogo_owner_dev;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public, db_ops TO moabogo_owner_dev;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public, db_ops TO moabogo_owner_dev;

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
        EXECUTE format('ALTER TABLE %I.%I OWNER TO moabogo_owner_dev', r.schemaname, r.tablename);
    END LOOP;

    FOR r IN
        SELECT schemaname, sequencename
        FROM pg_sequences
        WHERE schemaname IN ('public', 'db_ops')
        ORDER BY schemaname, sequencename
    LOOP
        EXECUTE format('ALTER SEQUENCE %I.%I OWNER TO moabogo_owner_dev', r.schemaname, r.sequencename);
    END LOOP;

    FOR r IN
        SELECT schemaname, viewname
        FROM pg_views
        WHERE schemaname IN ('public', 'db_ops')
        ORDER BY schemaname, viewname
    LOOP
        EXECUTE format('ALTER VIEW %I.%I OWNER TO moabogo_owner_dev', r.schemaname, r.viewname);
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
            EXECUTE format('ALTER PROCEDURE %I.%I(%s) OWNER TO moabogo_owner_dev', r.schema_name, r.func_name, r.func_args);
        ELSE
            EXECUTE format('ALTER FUNCTION %I.%I(%s) OWNER TO moabogo_owner_dev', r.schema_name, r.func_name, r.func_args);
        END IF;
    END LOOP;
END $$;

-- [Step 4] 향후 신규 생성 객체에 대한 기본 권한(Default Privileges) 보장
ALTER DEFAULT PRIVILEGES FOR ROLE moabogo_owner_dev IN SCHEMA public
    GRANT ALL PRIVILEGES ON TABLES TO moabogo_owner_dev;
ALTER DEFAULT PRIVILEGES FOR ROLE moabogo_owner_dev IN SCHEMA public
    GRANT ALL PRIVILEGES ON SEQUENCES TO moabogo_owner_dev;
ALTER DEFAULT PRIVILEGES FOR ROLE moabogo_owner_dev IN SCHEMA public
    GRANT ALL PRIVILEGES ON FUNCTIONS TO moabogo_owner_dev;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ops_migrator_dev') THEN
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE ops_migrator_dev IN SCHEMA public GRANT ALL PRIVILEGES ON TABLES TO moabogo_owner_dev';
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE ops_migrator_dev IN SCHEMA public GRANT ALL PRIVILEGES ON SEQUENCES TO moabogo_owner_dev';
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE ops_migrator_dev IN SCHEMA public GRANT ALL PRIVILEGES ON FUNCTIONS TO moabogo_owner_dev';
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user_dev') THEN
            EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE ops_migrator_dev IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user_dev';
            EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE ops_migrator_dev IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO app_user_dev';
            EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE ops_migrator_dev IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO app_user_dev';
        END IF;
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'devdbusr') THEN
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE devdbusr IN SCHEMA public GRANT ALL PRIVILEGES ON TABLES TO moabogo_owner_dev';
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE devdbusr IN SCHEMA public GRANT ALL PRIVILEGES ON SEQUENCES TO moabogo_owner_dev';
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE devdbusr IN SCHEMA public GRANT ALL PRIVILEGES ON FUNCTIONS TO moabogo_owner_dev';
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user_dev') THEN
            EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE devdbusr IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user_dev';
            EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE devdbusr IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO app_user_dev';
            EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE devdbusr IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO app_user_dev';
        END IF;
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user_dev') THEN
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE moabogo_owner_dev IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user_dev';
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE moabogo_owner_dev IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO app_user_dev';
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE moabogo_owner_dev IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO app_user_dev';
    END IF;
END $$;

-- [Step 5] app_user_dev 최소 권한 경계 재확인
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user_dev') THEN
        EXECUTE 'REVOKE moabogo_owner_dev FROM app_user_dev';
        EXECUTE 'REVOKE ALL ON SCHEMA db_ops FROM app_user_dev';
        EXECUTE 'REVOKE CREATE ON SCHEMA public FROM PUBLIC';
        EXECUTE 'GRANT USAGE ON SCHEMA public TO app_user_dev';
        EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user_dev';
        EXECUTE 'GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_user_dev';
        EXECUTE 'GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO app_user_dev';
    END IF;
END $$;

-- [Step 6] 적용 결과 검증 조회
SELECT tableowner, COUNT(*)::int AS table_count
FROM pg_tables
WHERE schemaname IN ('public', 'db_ops')
GROUP BY tableowner
ORDER BY tableowner;
