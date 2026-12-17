#!/usr/bin/env bash
set -euo pipefail

# MoaBogo 11P-05: 일일 pg_dump -Fc 및 3-2-1 오프사이트 백업 자동화 스크립트
# 3-2-1 원칙:
#   - 3개 사본: 로컬(Primary) + NAS/별도 스토리지(Secondary) + 외부 클라우드(Offsite)
#   - 2개 이상 매체: 로컬 디스크 + NAS/클라우드 오브젝트 스토리지
#   - 1개 이상 오프사이트: rclone (1순위) 또는 aws s3 (2순위)

DRY_RUN=false
if [[ "${1:-}" == "--dry-run" ]]; then
  DRY_RUN=true
fi

# 기본 환경변수 (외부 .env.backup 또는 환경변수로 오버라이드 가능)
PGHOST="${PGHOST:-127.0.0.1}"
PGPORT="${PGPORT:-5432}"
PGUSER="${PGUSER:-postgres}"
PGDATABASE="${PGDATABASE:-moabogo}"

BACKUP_LOCAL_DIR="${BACKUP_LOCAL_DIR:-/var/svc-backups/moabogo/daily}"
BACKUP_NAS_DIR="${BACKUP_NAS_DIR:-/mnt/nas/moabogo/backups/daily}"
OFFSITE_SYNC_TOOL="${OFFSITE_SYNC_TOOL:-auto}" # auto | rclone | aws
OFFSITE_REMOTE_PATH="${OFFSITE_REMOTE_PATH:-}"  # 예: remote:moabogo-backups/daily 또는 s3://moabogo-backups/daily
RETENTION_DAYS="${RETENTION_DAYS:-14}"
ALERT_WEBHOOK_URL="${ALERT_WEBHOOK_URL:-}"

TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
DUMP_FILENAME="${PGDATABASE}_${TIMESTAMP}.dump"
DUMP_PATH="${BACKUP_LOCAL_DIR}/${DUMP_FILENAME}"
SHA_PATH="${DUMP_PATH}.sha256"

log() {
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*"
}

notify_failure() {
  local msg="$1"
  log "ERROR: ${msg}"
  if [[ -n "${ALERT_WEBHOOK_URL}" && "${DRY_RUN}" == "false" ]]; then
    curl -fsS -X POST -H "Content-Type: application/json" \
      -d "{\"text\":\"[MoaBogo Backup Failed] ${msg}\"}" \
      "${ALERT_WEBHOOK_URL}" >/dev/null 2>&1 || true
  fi
}

trap 'notify_failure "Unexpected error at line $LINENO"' ERR

run_cmd() {
  if [[ "${DRY_RUN}" == "true" ]]; then
    log "[DRY-RUN] $*"
  else
    "$@"
  fi
}

# 1. 로컬 백업 디렉터리 준비 및 pg_dump -Fc 실행
log "Starting pg_dump -Fc for database '${PGDATABASE}'..."
run_cmd mkdir -p "${BACKUP_LOCAL_DIR}"
run_cmd pg_dump -h "${PGHOST}" -p "${PGPORT}" -U "${PGUSER}" -Fc -f "${DUMP_PATH}" "${PGDATABASE}"

# 2. SHA-256 체크섬 생성
if [[ "${DRY_RUN}" == "true" ]]; then
  log "[DRY-RUN] sha256sum ${DUMP_PATH} > ${SHA_PATH}"
else
  sha256sum "${DUMP_PATH}" > "${SHA_PATH}"
  log "Checksum generated: ${SHA_PATH}"
fi

# 3. 2차 사본: NAS / 별도 마운트 스토리지 동기화
if [[ -n "${BACKUP_NAS_DIR}" ]]; then
  if [[ "${DRY_RUN}" == "true" || -d "$(dirname "${BACKUP_NAS_DIR}")" ]]; then
    log "Syncing to secondary NAS storage: ${BACKUP_NAS_DIR}"
    run_cmd mkdir -p "${BACKUP_NAS_DIR}"
    if command -v rsync >/dev/null 2>&1; then
      run_cmd rsync -av --checksum "${DUMP_PATH}" "${SHA_PATH}" "${BACKUP_NAS_DIR}/"
    else
      run_cmd cp -p "${DUMP_PATH}" "${SHA_PATH}" "${BACKUP_NAS_DIR}/"
    fi
  else
    log "WARN: NAS parent directory not mounted/found ($(dirname "${BACKUP_NAS_DIR}")), skipping NAS sync."
  fi
fi

# 4. 3차 사본: 외부 클라우드 오프사이트 동기화 (rclone 1순위, aws s3 2순위)
sync_offsite() {
  if [[ -z "${OFFSITE_REMOTE_PATH}" ]]; then
    log "INFO: OFFSITE_REMOTE_PATH is not set, skipping cloud offsite sync."
    return 0
  fi

  local tool="${OFFSITE_SYNC_TOOL}"
  if [[ "${tool}" == "auto" ]]; then
    if command -v rclone >/dev/null 2>&1; then
      tool="rclone"
    elif command -v aws >/dev/null 2>&1; then
      tool="aws"
    else
      notify_failure "Neither rclone nor aws CLI found for offsite sync."
      return 1
    fi
  fi

  log "Syncing to offsite cloud (${tool}): ${OFFSITE_REMOTE_PATH}"
  if [[ "${tool}" == "rclone" ]]; then
    run_cmd rclone copy "${DUMP_PATH}" "${OFFSITE_REMOTE_PATH}" --checksum
    run_cmd rclone copy "${SHA_PATH}" "${OFFSITE_REMOTE_PATH}" --checksum
  elif [[ "${tool}" == "aws" ]]; then
    run_cmd aws s3 cp "${DUMP_PATH}" "${OFFSITE_REMOTE_PATH}/${DUMP_FILENAME}"
    run_cmd aws s3 cp "${SHA_PATH}" "${OFFSITE_REMOTE_PATH}/${DUMP_FILENAME}.sha256"
  else
    notify_failure "Unsupported OFFSITE_SYNC_TOOL: ${tool}"
    return 1
  fi
}

sync_offsite

# 5. GFS 보관주기 정리 (로컬 및 NAS)
log "Cleaning up backups older than ${RETENTION_DAYS} days..."
run_cmd find "${BACKUP_LOCAL_DIR}" -type f \( -name "*.dump" -o -name "*.sha256" \) -mtime "+${RETENTION_DAYS}" -delete
if [[ -d "${BACKUP_NAS_DIR}" ]]; then
  run_cmd find "${BACKUP_NAS_DIR}" -type f \( -name "*.dump" -o -name "*.sha256" \) -mtime "+${RETENTION_DAYS}" -delete
fi

log "Backup completed successfully: ${DUMP_FILENAME}"
