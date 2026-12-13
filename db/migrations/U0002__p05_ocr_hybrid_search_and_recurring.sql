-- ============================================================================
-- U0002__p05_ocr_hybrid_search_and_recurring.sql
-- V0002 롤백 스크립트 (dev 환경 전용)
-- ============================================================================

DROP INDEX IF EXISTS public.idx_bank_imports_owner_hash;
ALTER TABLE public.bank_statement_imports
    DROP COLUMN IF EXISTS duplicate_skipped_count,
    DROP COLUMN IF EXISTS source_file_hash;

DROP INDEX IF EXISTS public.idx_recurring_rules_active_schedule;
ALTER TABLE public.ledger_recurring_rules
    DROP COLUMN IF EXISTS last_executed_at,
    DROP COLUMN IF EXISTS last_executed_ym;

ALTER TABLE public.expense_proofs
    DROP COLUMN IF EXISTS clip_thumbnail_file_id,
    DROP COLUMN IF EXISTS roi_coords_json,
    DROP COLUMN IF EXISTS source_page_index;

DROP INDEX IF EXISTS public.idx_ocr_results_choseong;
DROP INDEX IF EXISTS public.idx_ocr_results_text_trgm;
DROP INDEX IF EXISTS public.idx_ocr_results_text_fts;
ALTER TABLE public.ocr_extraction_results
    DROP COLUMN IF EXISTS searchable_choseong,
    DROP COLUMN IF EXISTS searchable_text_nfc;

DROP INDEX IF EXISTS public.idx_ocr_tasks_idempotent_cache;
DROP INDEX IF EXISTS public.idx_ocr_tasks_queue_poll;
ALTER TABLE public.ocr_tasks
    DROP COLUMN IF EXISTS cache_rule_version,
    DROP COLUMN IF EXISTS garble_score,
    DROP COLUMN IF EXISTS extraction_source_code,
    DROP COLUMN IF EXISTS priority_score,
    DROP COLUMN IF EXISTS roi_coords_json,
    DROP COLUMN IF EXISTS page_count,
    DROP COLUMN IF EXISTS page_index,
    DROP COLUMN IF EXISTS source_mime_type;
