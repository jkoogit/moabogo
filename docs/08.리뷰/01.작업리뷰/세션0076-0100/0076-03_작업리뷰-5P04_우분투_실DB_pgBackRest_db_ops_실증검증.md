# [작업리뷰] 0076-03: `5P-04` 우분투 실 DB(`moabogo_dev`) `pgBackRest`/`db_ops` 실증 검증

- **세션 / 태스크**: `[0076-03]` (이슈 `#214`)
- **작업 일자**: 2026-12-05
- **대상 DB**: `192.168.219.125:35432/moabogo_dev` (PostgreSQL 17.12)
- **선행 작업**: [0076-01 작업리뷰](/docs/08.리뷰/01.작업리뷰/세션0076-0100/0076-01_작업리뷰-5P04_pgBackRest_백업_복구리허설_및_SCR_SYS_01_연동.md) (PR `#215`), [0076-02 작업리뷰](/docs/08.리뷰/01.작업리뷰/세션0076-0100/0076-02_작업리뷰-5P04_db_ops_세부테이블뷰_및_라우트통합검증.md) (PR `#216`)

---

## 1. 실 DB 검증 내역
1. **스키마 및 DDL 감사 무결성 (`npm run db:check`, `npm run db:validate`)**:
   - `public` 59/59 테이블, `db_ops` 5/5 테이블, `trg_moabogo_ddl_audit` 활성 (`total=815, non_db_ops=0`), `V0001` 체크섬(`526cfc27bb30`) 일치 확인
2. **PII 마스킹 탐지 (`npm run db:pii-mask` DRY-RUN)**:
   - 실 DB `public` 스키마 내 8개 `*_enc` 암호화 컬럼(`external_partner_accounts.account_no_enc`, `routine_mvno_lines.phone_no_enc`, `routine_mvno_lines.usim_serial_enc`, `routine_tax_clients.biz_no_enc`, `user_accounts.account_no_enc`, `users.personal_ocr_key_enc`, `users.two_factor_secret_enc`, `vehicles.plate_no_enc`) 정상 탐지
3. **백업 카탈로그 및 복구 리허설 실 DB 적재 (`npm run db:backup-record`, `npm run db:restore-drill`)**:
   - `db_ops.backup_catalog`: `id=1`, `DUMP`, `DAILY` (14일 만료), `retention_lock_yn=true` 적재 완료
   - `db_ops.restore_drill_logs`: `drill_id=1`, `result_status=PASS`, `verified_table_cnt=59`, `checksum_match_yn=true`, `recovery_ms=51 ms` 적재 완료
4. **RBAC 경계 재확인 (`npm run db:verify-rbac`)**:
   - `app_user_dev`의 `db_ops` 스키마 조회 및 `public` DDL 차단, `ops_migrator_dev`의 `db_ops` 조회 허용 실증 통과
5. **`initOpsDbPool()` + `getDbOpsOverview()` 실 DB 조회 확인**:
   - `public_table_count: 59`, `db_ops_table_count: 5`, `gfs_summary: DAILY 1건 (잠금 1)`, `latest_drill_status: PASS` 정상 반환
