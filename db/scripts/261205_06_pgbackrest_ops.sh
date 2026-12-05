#!/usr/bin/env bash
# =============================================================================
# 모아보고 (MoaBogo) - pgBackRest 백업 · GFS 회전 · 격리 PITR 복구 리허설 스크립트
# 실행 환경: Ubuntu 홈서버 (PostgreSQL + pgBackRest)
# 저장소 경로: /var/svc-backups/moabogo/pgbackrest (WAL/물리) & /var/svc-backups/moabogo/milestones (덤프)
# =============================================================================
set -euo pipefail

STANZA="${PGBACKREST_STANZA:-moabogo}"
BACKUP_ROOT="/var/svc-backups/moabogo"
MILESTONE_DIR="${BACKUP_ROOT}/milestones"
RESTORE_SANDBOX_DIR="${RESTORE_SANDBOX_DIR:-/var/lib/postgresql/17-restore}"
TARGET_DB="${TARGET_DB:-moabogo_prd}"
MODE="${1:-help}"

log() {
  printf '[moabogo-backup] %s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*"
}

cmd_init_stanza() {
  log "Checking/creating pgBackRest stanza=${STANZA}..."
  mkdir -p "${BACKUP_ROOT}/pgbackrest" "${MILESTONE_DIR}"
  pgbackrest --stanza="${STANZA}" stanza-create
  pgbackrest --stanza="${STANZA}" check
  log "Stanza ${STANZA} check passed."
}

cmd_backup_full() {
  local tier="${2:-DAILY}"
  log "Starting pgBackRest FULL backup (stanza=${STANZA}, gfs_tier=${tier})..."
  pgbackrest --stanza="${STANZA}" --type=full backup
  pgbackrest --stanza="${STANZA}" info --output=json > "${BACKUP_ROOT}/latest_info.json"
  log "FULL backup completed."
}

cmd_backup_diff() {
  log "Starting pgBackRest DIFF backup (stanza=${STANZA})..."
  pgbackrest --stanza="${STANZA}" --type=diff backup
  log "DIFF backup completed."
}

cmd_milestone_dump() {
  local env_name="${2:-dev}"
  local tag="${3:-manual}"
  local db_name="moabogo_${env_name}"
  local out_file="${MILESTONE_DIR}/${db_name}_${tag}_$(date '+%Y%m%d_%H%M%S').dump"
  mkdir -p "${MILESTONE_DIR}"
  log "Creating pg_dump -Fc milestone dump for ${db_name} -> ${out_file}"
  pg_dump -Fc -d "${db_name}" -f "${out_file}"
  sha256sum "${out_file}" > "${out_file}.sha256"
  log "Milestone dump completed: ${out_file}"
}

cmd_restore_drill() {
  local target_time="${2:-}"
  log "Starting isolated PITR restore drill (--db-include=${TARGET_DB}) -> ${RESTORE_SANDBOX_DIR}"
  rm -rf "${RESTORE_SANDBOX_DIR}"
  mkdir -p "${RESTORE_SANDBOX_DIR}"
  chmod 0700 "${RESTORE_SANDBOX_DIR}"

  if [[ -n "${target_time}" ]]; then
    pgbackrest --stanza="${STANZA}" --db-include="${TARGET_DB}" \
      --type=time "--target=${target_time}" --target-action=promote \
      --pg1-path="${RESTORE_SANDBOX_DIR}" restore
  else
    pgbackrest --stanza="${STANZA}" --db-include="${TARGET_DB}" \
      --type=immediate --target-action=promote \
      --pg1-path="${RESTORE_SANDBOX_DIR}" restore
  fi
  log "Restore files extracted to ${RESTORE_SANDBOX_DIR}. Ready for sandbox PostgreSQL verification."
}

case "${MODE}" in
  init)
    cmd_init_stanza
    ;;
  backup-full)
    cmd_backup_full "$@"
    ;;
  backup-diff)
    cmd_backup_diff
    ;;
  milestone-dump)
    cmd_milestone_dump "$@"
    ;;
  restore-drill)
    cmd_restore_drill "$@"
    ;;
  *)
    cat <<EOF
Usage: $0 <init|backup-full [TIER]|backup-diff|milestone-dump [env] [tag]|restore-drill [target_time]>
EOF
    exit 1
    ;;
esac
