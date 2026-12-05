-- ============================================================================
-- V0002__p05_ocr_hybrid_search_and_recurring.sql
-- 5P-05 잔여 고도화 백로그(BKL-OCR-03, BKL-FIX-04, BKL-EXP-06) 스키마 확장
-- ============================================================================

-- 1. BKL-OCR-03: public.ocr_tasks 하이브리드 PDF/ROI/우선순위/캐시버전 확장
ALTER TABLE public.ocr_tasks
    ADD COLUMN IF NOT EXISTS source_mime_type       VARCHAR(80)  NOT NULL DEFAULT 'image/jpeg',
    ADD COLUMN IF NOT EXISTS page_index             INT          NULL,
    ADD COLUMN IF NOT EXISTS page_count             INT          NULL,
    ADD COLUMN IF NOT EXISTS roi_coords_json        JSONB        NULL,
    ADD COLUMN IF NOT EXISTS priority_score         SMALLINT     NOT NULL DEFAULT 10,
    ADD COLUMN IF NOT EXISTS extraction_source_code VARCHAR(30)  NULL,
    ADD COLUMN IF NOT EXISTS garble_score           NUMERIC(6,2) NULL,
    ADD COLUMN IF NOT EXISTS cache_rule_version     VARCHAR(16)  NOT NULL DEFAULT 'v1';

CREATE INDEX IF NOT EXISTS idx_ocr_tasks_queue_poll
    ON public.ocr_tasks (status_code, priority_score DESC, created_at ASC)
    WHERE deleted_yn = FALSE AND status_code IN ('PENDING', 'PROCESSING');

CREATE INDEX IF NOT EXISTS idx_ocr_tasks_idempotent_cache
    ON public.ocr_tasks (owner_user_id, source_image_hash, COALESCE(page_index, -1), cache_rule_version)
    WHERE deleted_yn = FALSE AND status_code = 'COMPLETED';

-- 2. BKL-OCR-03: public.ocr_extraction_results 검색용 NFC/초성 컬럼 및 GIN 인덱스
DO $$
BEGIN
    CREATE EXTENSION IF NOT EXISTS pg_trgm;
EXCEPTION
    WHEN insufficient_privilege OR undefined_file THEN
        NULL;
END $$;

ALTER TABLE public.ocr_extraction_results
    ADD COLUMN IF NOT EXISTS searchable_text_nfc TEXT NULL,
    ADD COLUMN IF NOT EXISTS searchable_choseong TEXT NULL;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_ocr_results_text_trgm ON public.ocr_extraction_results USING GIN (searchable_text_nfc gin_trgm_ops) WHERE deleted_yn = FALSE';
    ELSE
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_ocr_results_text_fts ON public.ocr_extraction_results USING GIN (to_tsvector(''simple'', COALESCE(searchable_text_nfc, ''''))) WHERE deleted_yn = FALSE';
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_ocr_results_choseong
    ON public.ocr_extraction_results (owner_user_id, searchable_choseong)
    WHERE deleted_yn = FALSE AND searchable_choseong IS NOT NULL;

-- 3. BKL-OCR-03: public.expense_proofs 원본 PDF ROI 점프 좌표 및 클립 참조
ALTER TABLE public.expense_proofs
    ADD COLUMN IF NOT EXISTS source_page_index      INT   NULL,
    ADD COLUMN IF NOT EXISTS roi_coords_json        JSONB NULL,
    ADD COLUMN IF NOT EXISTS clip_thumbnail_file_id UUID  NULL;

-- 4. BKL-FIX-04: public.ledger_recurring_rules 월별 멱등 실행 추적 컬럼 및 인덱스
ALTER TABLE public.ledger_recurring_rules
    ADD COLUMN IF NOT EXISTS last_executed_ym CHAR(7)     NULL,
    ADD COLUMN IF NOT EXISTS last_executed_at TIMESTAMPTZ NULL;

CREATE INDEX IF NOT EXISTS idx_recurring_rules_active_schedule
    ON public.ledger_recurring_rules (day_of_month_count, active_yn, last_executed_ym)
    WHERE deleted_yn = FALSE AND active_yn = TRUE;

-- 5. BKL-EXP-06: public.bank_statement_imports 배치 멱등 해시 및 중복 스킵 건수
ALTER TABLE public.bank_statement_imports
    ADD COLUMN IF NOT EXISTS source_file_hash        VARCHAR(128) NULL,
    ADD COLUMN IF NOT EXISTS duplicate_skipped_count INT          NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_bank_imports_owner_hash
    ON public.bank_statement_imports (owner_user_id, source_file_hash)
    WHERE deleted_yn = FALSE AND source_file_hash IS NOT NULL;
