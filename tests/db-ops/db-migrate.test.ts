import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import type { DbClient } from '../../agentwork/db-ops/db-client.ts';
import {
  computeEffectiveAppliedMigrations,
  computeSha256,
  detectPrdUnsafeStatements,
  loadMigrationFiles,
  parseMigrationFilename,
  runDbMigrate,
  runDbRollback,
  stripSqlComments,
} from '../../agentwork/db-ops/db-migrate.ts';

test('parseMigrationFilename parses V/U/B scripts and ignores invalid names', () => {
  const v = parseMigrationFilename('V0001__baseline_public_data.sql');
  assert.deepEqual(v, {
    kind: 'V',
    versionNumber: 1,
    version: '0001',
    scriptName: 'V0001__baseline_public_data.sql',
    description: 'baseline public data',
  });

  const u = parseMigrationFilename('U0002__drop_temp_idx.sql');
  assert.equal(u?.kind, 'U');
  assert.equal(u?.version, '0002');

  assert.equal(parseMigrationFilename('README.md'), null);
  assert.equal(parseMigrationFilename('0001_invalid.sql'), null);
});

test('computeSha256 normalizes CRLF and LF to identical hashes', () => {
  const lf = 'SELECT 1;\nSELECT 2;\n';
  const crlf = 'SELECT 1;\r\nSELECT 2;\r\n';
  assert.equal(computeSha256(lf), computeSha256(crlf));
});

test('detectPrdUnsafeStatements flags DROP/TRUNCATE but ignores comments', () => {
  const safeSql = `
    -- DROP TABLE public.users;
    /* TRUNCATE public.ledgers; */
    ALTER TABLE public.users ADD COLUMN nick VARCHAR(50);
  `;
  assert.deepEqual(detectPrdUnsafeStatements(safeSql), []);

  const unsafeSql = `
    ALTER TABLE public.users ADD COLUMN temp TEXT;
    DROP TABLE public.old_table;
    TRUNCATE public.cache_tbl;
  `;
  assert.deepEqual(detectPrdUnsafeStatements(unsafeSql), ['DROP TABLE', 'TRUNCATE']);
});

test('loadMigrationFiles sorts migration files by version ascending', () => {
  const dir = mkdtempSync(join(tmpdir(), 'moabogo-mig-'));
  try {
    writeFileSync(join(dir, 'V0010__tenth.sql'), 'SELECT 10;\n', 'utf8');
    writeFileSync(join(dir, 'V0002__second.sql'), 'SELECT 2;\n', 'utf8');
    writeFileSync(join(dir, 'U0002__second.sql'), 'SELECT 0;\n', 'utf8');
    writeFileSync(join(dir, 'notes.txt'), 'ignore', 'utf8');

    const files = loadMigrationFiles(dir);
    assert.deepEqual(
      files.map((f) => f.scriptName),
      ['U0002__second.sql', 'V0002__second.sql', 'V0010__tenth.sql'],
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('runDbRollback blocks Undo execution in prd and stg environments', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'moabogo-rb-'));
  const prevStg = process.env.DATABASE_URL_STG;
  const prevPrd = process.env.DATABASE_URL_PRD;
  try {
    process.env.DATABASE_URL_STG = 'postgresql://u:p@127.0.0.1:5432/moabogo_stg';
    process.env.DATABASE_URL_PRD = 'postgresql://u:p@127.0.0.1:5432/moabogo_prd';

    const stgRes = await runDbRollback(dir, '0001', 'stg');
    assert.equal(stgRes.status, 'blocked');
    assert.match(stgRes.items[0].detail, /forbidden in 'stg'/);

    const prdRes = await runDbRollback(dir, '0001', 'prd');
    assert.equal(prdRes.status, 'blocked');
    assert.match(prdRes.items[0].detail, /forbidden in 'prd'/);
  } finally {
    if (prevStg === undefined) delete process.env.DATABASE_URL_STG;
    else process.env.DATABASE_URL_STG = prevStg;
    if (prevPrd === undefined) delete process.env.DATABASE_URL_PRD;
    else process.env.DATABASE_URL_PRD = prevPrd;
    rmSync(dir, { recursive: true, force: true });
  }
});

test('detectPrdUnsafeStatements detects destructive DDL inside dollar-quoted DO blocks', () => {
  const dollarQuotedSql = `
    DO $$
    BEGIN
      -- comment inside block
      EXECUTE 'SELECT 1';
      DROP TABLE public.users;
    END $$;
  `;
  assert.deepEqual(detectPrdUnsafeStatements(dollarQuotedSql), ['DROP TABLE']);

  const stripped = stripSqlComments("SELECT '-- keep' AS note; -- remove comment");
  assert.equal(stripped.includes("'-- keep'"), true);
  assert.equal(stripped.includes('remove comment'), false);
});

test('computeEffectiveAppliedMigrations allows re-applying V script after U rollback', () => {
  const effective = computeEffectiveAppliedMigrations([
    { version: '0001', script_type: 'V', script_name: 'V0001__init.sql', checksum_sha256: 'aaa' },
    { version: '0002', script_type: 'V', script_name: 'V0002__feat.sql', checksum_sha256: 'bbb' },
    { version: '0002', script_type: 'U', script_name: 'U0002__feat.sql', checksum_sha256: 'ccc' },
  ]);
  assert.equal(effective.has('0001'), true);
  assert.equal(effective.has('0002'), false);
});

test('runDbMigrate blocks concurrent execution when pg_try_advisory_lock returns false', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'moabogo-lock-'));
  try {
    writeFileSync(join(dir, 'V0001__init.sql'), 'SELECT 1;\n', 'utf8');
    const prevDev = process.env.DATABASE_URL;
    process.env.DATABASE_URL = 'postgresql://u:p@127.0.0.1:5432/moabogo_dev';
    try {
      let ended = false;
      const lockedMockClient: DbClient = {
        async query(sql: string) {
          if (sql.includes('pg_try_advisory_lock')) {
            return { rows: [{ locked: false }] };
          }
          return { rows: [] };
        },
        async end() {
          ended = true;
        },
      };
      const res = await runDbMigrate(dir, 'dev', {
        migrationsDir: dir,
        clientFactory: async () => lockedMockClient,
      });
      assert.equal(res.status, 'blocked');
      assert.match(res.items[0].detail, /advisory lock/);
      assert.equal(ended, true);
    } finally {
      if (prevDev === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = prevDev;
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
