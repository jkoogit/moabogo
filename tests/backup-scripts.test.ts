import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const BACKUP_DIR = resolve(process.cwd(), 'scripts/backup');

describe('11P-05 Offsite Backup Scripts', () => {
  it('required backup scripts and systemd files exist', () => {
    const requiredFiles = [
      'pg-offsite-backup.sh',
      'pg-restore-verify.sh',
      '.env.backup.example',
      'moabogo-backup.service',
      'moabogo-backup.timer',
    ];
    for (const file of requiredFiles) {
      expect(existsSync(resolve(BACKUP_DIR, file))).toBe(true);
    }
  });

  it('pg-offsite-backup.sh implements pg_dump -Fc, 3-2-1 sync (rclone first, aws fallback), and dry-run', () => {
    const script = readFileSync(resolve(BACKUP_DIR, 'pg-offsite-backup.sh'), 'utf8');
    expect(script).toContain('pg_dump');
    expect(script).toContain('-Fc');
    expect(script).toContain('sha256sum');
    expect(script).toContain('--dry-run');
    expect(script).toContain('BACKUP_LOCAL_DIR');
    expect(script).toContain('BACKUP_NAS_DIR');
    expect(script).toContain('rclone copy');
    expect(script).toContain('aws s3 cp');
    expect(script).toContain('RETENTION_DAYS');
  });

  it('pg-restore-verify.sh verifies sha256sum and pg_restore --list', () => {
    const script = readFileSync(resolve(BACKUP_DIR, 'pg-restore-verify.sh'), 'utf8');
    expect(script).toContain('sha256sum -c');
    expect(script).toContain('pg_restore --list');
  });

  it('systemd service and timer are properly configured', () => {
    const service = readFileSync(resolve(BACKUP_DIR, 'moabogo-backup.service'), 'utf8');
    const timer = readFileSync(resolve(BACKUP_DIR, 'moabogo-backup.timer'), 'utf8');
    expect(service).toContain('pg-offsite-backup.sh');
    expect(service).toContain('pg-restore-verify.sh');
    expect(timer).toContain('OnCalendar=*-*-* 03:00:00');
  });
});
