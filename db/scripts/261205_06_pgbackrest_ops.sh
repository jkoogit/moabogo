#!/usr/bin/env bash
# =============================================================================
# 모아보고 (MoaBogo) - pgBackRest 백업 · GFS 회전 · 격리 PITR 복구 리허설 스크립트
# 실행 환경: Ubuntu 홈서버 (PostgreSQL + pgBackRest)
# 저장소 경로: /var/svc-backups/moabogo/pgbackrest (WAL/물리) & /var/svc-backups/moabogo/milestones (덤프)
# =============================================================================
set -euo pipefail
umask 077

STANZA="${PGBACKREST_STANZA:-moabogo}"
BACKUP_ROOT="/var/svc-backups/moabogo"
MILESTONE_DIR="${BACKUP_ROOT}/milestones"
RESTORE_SANDBOX_DIR="${RESTORE_SANDBOX_DIR:-/var/lib/postgresql/17-restore}"
TARGET_DB="${TARGET_DB:-moabogo_prd}"
PGPORT="${PGPORT:-35432}"
MODE="${1:-help}"

log() {
  printf '[moabogo-backup] %s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*"
}

die() {
  printf '[moabogo-backup] ERROR: %s\n' "$*" >&2
  exit 1
}

# rm -rf 실행 전 복구 샌드박스 경로가 허용된 격리 디렉토리인지 화이트리스트 검증
validate_restore_sandbox_dir() {
  local dir="$1"
  [[ -n "${dir}" ]] || die "RESTORE_SANDBOX_DIR must not be empty."
  [[ "${dir}" == /* ]] || die "RESTORE_SANDBOX_DIR must be an absolute path: ${dir}"
  [[ "${dir}" != *".."* ]] || die "RESTORE_SANDBOX_DIR must not contain '..': ${dir}"

  if [[ -n "${PGDATA:-}" && "${dir}" == "${PGDATA}" ]]; then
    die "Refusing to wipe live PGDATA directory: ${dir}"
  fi
  if [[ "${dir}" =~ ^/var/lib/postgresql/[0-9]+/main(/.*)?$ ]]; then
    die "Refusing to wipe live PostgreSQL main data directory: ${dir}"
  fi
  if [[ ! "${dir}" =~ ^/var/lib/postgresql/[0-9]+-restore([a-zA-Z0-9_-]*)?$ && ! "${dir}" =~ ^/tmp/moabogo-restore([a-zA-Z0-9_-]*)?$ ]]; then
    die "RESTORE_SANDBOX_DIR is outside allowed whitelist (/var/lib/postgresql/<ver>-restore* or /tmp/moabogo-restore*): ${dir}"
  fi
}

cmd_init_stanza() {
  log "Checking/creating pgBackRest stanza=${STANZA}..."
  mkdir -p "${BACKUP_ROOT}/pgbackrest" "${MILESTONE_DIR}"
  pgbackrest --stanza="${STANZA}" stanza-create
  pgbackrest --stanza="${STANZA}" check
  log "Stanza ${STANZA} check passed."
}

cmd_render_conf() {
  local template_path="${2:-db/scripts/261205_05_pgbackrest.conf.template}"
  local out_path="${3:-/etc/pgbackrest/pgbackrest.conf}"
  [[ -f "${template_path}" ]] || die "Template not found: ${template_path}"
  local pass="${PGBACKREST_CIPHER_PASS:-}"
  [[ -n "${pass}" ]] || die "PGBACKREST_CIPHER_PASS environment variable is required."
  [[ "${pass}" != *'${PGBACKREST_CIPHER_PASS}'* ]] || die "Unexpanded placeholder detected in PGBACKREST_CIPHER_PASS."
  [[ ${#pass} -ge 16 ]] || die "PGBACKREST_CIPHER_PASS must be at least 16 characters."

  command -v envsubst >/dev/null 2>&1 || die "envsubst command is required to render pgbackrest.conf."
  umask 077
  envsubst '${PGBACKREST_CIPHER_PASS}' < "${template_path}" > "${out_path}"
  chmod 0600 "${out_path}"
  log "Rendered pgBackRest configuration safely to ${out_path}"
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
  case "${env_name}" in
    dev|stg|prd) ;;
    *) die "Invalid env_name '${env_name}' (allowed: dev|stg|prd)" ;;
  esac
  [[ "${tag}" =~ ^[a-zA-Z0-9._-]+$ ]] || die "Invalid tag '${tag}' (allowed: [a-zA-Z0-9._-])"

  local db_name="moabogo_${env_name}"
  local out_file="${MILESTONE_DIR}/${db_name}_${tag}_$(date '+%Y%m%d_%H%M%S').dump"
  mkdir -p "${MILESTONE_DIR}"
  chmod 0700 "${MILESTONE_DIR}"
  umask 077
  log "Creating pg_dump -Fc milestone dump for ${db_name} (port=${PGPORT}) -> ${out_file}"
  pg_dump -p "${PGPORT}" -Fc -d "${db_name}" -f "${out_file}"
  chmod 0600 "${out_file}"
  sha256sum "${out_file}" > "${out_file}.sha256"
  log "Milestone dump completed: ${out_file}"
}

cmd_restore_drill() {
  local target_time="${2:-}"
  validate_restore_sandbox_dir "${RESTORE_SANDBOX_DIR}"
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
  render-conf)
    cmd_render_conf "$@"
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
Usage: $0 <init|render-conf [template] [out]|backup-full [TIER]|backup-diff|milestone-dump [env] [tag]|restore-drill [target_time]>
EOF
    exit 1
    ;;
esac
