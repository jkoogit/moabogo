# MoaBogo 11P-05 3-2-1 오프사이트 백업 운영 Runbook

## 1. 구성 파일
- `pg-offsite-backup.sh`: 일일 `pg_dump -Fc`, SHA-256 체크섬 생성, 로컬/NAS/외부 클라우드(`rclone` 우선, `aws s3` 폴백) 3-2-1 동기화 및 보관주기 정리
- `pg-restore-verify.sh`: `.sha256` 무결성 검증 및 `pg_restore --list` 복구 가능성 점검
- `.env.backup.example`: 백업 환경변수 템플릿
- `moabogo-backup.service` / `moabogo-backup.timer`: 매일 `03:00` 자동 실행 systemd 유닛

## 2. 서버 설치 및 활성화 절차
```bash
sudo mkdir -p /etc/moabogo /var/svc-backups/moabogo/daily
sudo cp scripts/backup/pg-offsite-backup.sh /usr/local/bin/
sudo cp scripts/backup/pg-restore-verify.sh /usr/local/bin/
sudo chmod +x /usr/local/bin/pg-offsite-backup.sh /usr/local/bin/pg-restore-verify.sh
sudo cp scripts/backup/.env.backup.example /etc/moabogo/backup.env
# /etc/moabogo/backup.env 편집 후:
sudo cp scripts/backup/moabogo-backup.service /etc/systemd/system/
sudo cp scripts/backup/moabogo-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now moabogo-backup.timer
```

## 3. 드라이런(Dry-Run) 및 수동 복구
- **드라이런 점검**: `env $(cat /etc/moabogo/backup.env | xargs) /usr/local/bin/pg-offsite-backup.sh --dry-run`
- **수동 복구 예시**:
  ```bash
  /usr/local/bin/pg-restore-verify.sh /var/svc-backups/moabogo/daily/moabogo_YYYYMMDD_HHMMSS.dump
  pg_restore -h 127.0.0.1 -U postgres -d moabogo --clean --if-exists /var/svc-backups/moabogo/daily/moabogo_YYYYMMDD_HHMMSS.dump
  ```
