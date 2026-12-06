import { runDbCheck } from './db-check.ts';
import { runDbMigrate, runDbRollback } from './db-migrate.ts';
import { runDbHistory, runDbValidate, runDbVerifyRbac } from './db-validate.ts';
import {
  runBackupRecord,
  runGfsPrune,
  runPiiMask,
  runRestoreDrill,
} from './db-backup.ts';

function parseArg(args: string[], flag: string): string | undefined {
  const index = args.indexOf(flag);
  if (index === -1 || index + 1 >= args.length) {
    return undefined;
  }
  return args[index + 1];
}

function hasFlag(args: string[], flag: string): boolean {
  return args.includes(flag);
}

async function main() {
  const [, , command = 'check', ...rest] = process.argv;
  const targetEnv = parseArg(rest, '--env');

  if (command === 'check') {
    const result = await runDbCheck(process.cwd(), targetEnv);
    console.log(result.markdown);
    process.exit(result.status === 'connected' ? 0 : 1);
  }

  if (command === 'migrate') {
    const dryRun = hasFlag(rest, '--dry-run');
    const result = await runDbMigrate(process.cwd(), targetEnv, { dryRun });
    console.log(result.markdown);
    process.exit(result.status === 'success' ? 0 : 1);
  }

  if (command === 'rollback') {
    const version = parseArg(rest, '--version');
    if (!version) {
      console.error('Usage: node --import tsx agentwork/db-ops/cli.ts rollback --version <0001> [--env dev]');
      process.exit(1);
    }
    const result = await runDbRollback(process.cwd(), version, targetEnv);
    console.log(result.markdown);
    process.exit(result.status === 'success' ? 0 : 1);
  }

  if (command === 'validate') {
    const targetSchema = parseArg(rest, '--schema');
    const maxVersion = parseArg(rest, '--max-version');
    const result = await runDbValidate(process.cwd(), targetEnv, {
      targetSchema,
      maxVersion,
    });
    console.log(result.markdown);
    process.exit(result.status === 'valid' ? 0 : 1);
  }

  if (command === 'history') {
    const result = await runDbHistory(process.cwd(), targetEnv);
    console.log(result.markdown);
    process.exit(result.status === 'ok' ? 0 : 1);
  }

  if (command === 'verify-rbac') {
    const result = await runDbVerifyRbac(process.cwd(), targetEnv);
    console.log(result.markdown);
    process.exit(result.status === 'valid' ? 0 : 1);
  }

  if (command === 'backup-record') {
    const result = await runBackupRecord(process.cwd(), targetEnv, {
      backupType: parseArg(rest, '--type'),
      gfsTier: parseArg(rest, '--tier'),
      storagePath: parseArg(rest, '--path'),
      checksumSha256: parseArg(rest, '--sha256'),
      encryptionKeyId: parseArg(rest, '--key-id'),
      retentionLock: hasFlag(rest, '--lock'),
    });
    console.log(result.markdown);
    process.exit(result.status === 'success' ? 0 : 1);
  }

  if (command === 'gfs-prune') {
    const result = await runGfsPrune(process.cwd(), targetEnv, {
      dryRun: !hasFlag(rest, '--apply'),
      confirmPrd: hasFlag(rest, '--confirm-prd'),
    });
    console.log(result.markdown);
    process.exit(result.status === 'success' ? 0 : 1);
  }

  if (command === 'pii-mask') {
    const result = await runPiiMask(process.cwd(), targetEnv, {
      apply: hasFlag(rest, '--apply'),
    });
    console.log(result.markdown);
    process.exit(result.status === 'success' ? 0 : 1);
  }

  if (command === 'restore-drill') {
    const backupIdRaw = parseArg(rest, '--backup-id');
    const result = await runRestoreDrill(process.cwd(), targetEnv, {
      backupId: backupIdRaw ? Number(backupIdRaw) : undefined,
      detailNote: parseArg(rest, '--note'),
    });
    console.log(result.markdown);
    process.exit(result.status === 'success' ? 0 : 1);
  }

  console.error(`Unknown db-ops command: ${command}`);
  console.error(
    'Usage: node --import tsx agentwork/db-ops/cli.ts <check|migrate|rollback|validate|history|verify-rbac|backup-record|gfs-prune|pii-mask|restore-drill> [--env dev|stg|prd]',
  );
  process.exit(1);
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`db-ops error: ${message}`);
  process.exit(1);
});
