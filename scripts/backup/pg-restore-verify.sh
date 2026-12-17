#!/usr/bin/env bash
set -euo pipefail

# MoaBogo 11P-05: 백업 파일 무결성(.sha256) 및 복구 가능성(pg_restore --list) 검증 스크립트

BACKUP_LOCAL_DIR="${BACKUP_LOCAL_DIR:-/var/svc-backups/moabogo/daily}"
TARGET_DUMP="${1:-}"

if [[ -z "${TARGET_DUMP}" ]]; then
  TARGET_DUMP="$(ls -1t "${BACKUP_LOCAL_DIR}"/*.dump 2>/dev/null | head -n 1 || true)"
fi

if [[ -z "${TARGET_DUMP}" || ! -f "${TARGET_DUMP}" ]]; then
  echo "ERROR: No dump file found to verify in ${BACKUP_LOCAL_DIR}" >&2
  exit 1
fi

SHA_FILE="${TARGET_DUMP}.sha256"
if [[ -f "${SHA_FILE}" ]]; then
  echo "[1/2] Verifying SHA-256 checksum: ${SHA_FILE}"
  sha256sum -c "${SHA_FILE}"
else
  echo "WARN: Checksum file not found (${SHA_FILE}), skipping sha256sum check."
fi

echo "[2/2] Verifying pg_restore archive structure: ${TARGET_DUMP}"
pg_restore --list "${TARGET_DUMP}" >/dev/null
echo "OK: Backup archive is valid and restorable: ${TARGET_DUMP}"
