import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { loadDbConfig } from '../../agentwork/db-ops/db-config.ts';

test('loadDbConfig returns blocked when DATABASE_URL is missing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'moabogo-dbcfg-'));
  try {
    const result = loadDbConfig(dir, 'dev', {});
    assert.equal(result.status, 'blocked');
    assert.deepEqual(result.missing, ['DATABASE_URL_DEV', 'DATABASE_URL']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('loadDbConfig parses DATABASE_URL from .env for dev environment', () => {
  const dir = mkdtempSync(join(tmpdir(), 'moabogo-dbcfg-'));
  try {
    writeFileSync(
      join(dir, '.env'),
      'DATABASE_URL="postgresql://devdbusr:secret%2Fpass@127.0.0.1:35432/moabogo_dev"\n',
      'utf8',
    );
    const result = loadDbConfig(dir, 'dev', {});
    assert.equal(result.status, 'ready');
    assert.equal(result.config?.env, 'dev');
    assert.equal(result.config?.host, '127.0.0.1');
    assert.equal(result.config?.port, 35432);
    assert.equal(result.config?.database, 'moabogo_dev');
    assert.equal(result.config?.user, 'devdbusr');
    assert.equal(result.config?.password, 'secret/pass');
    assert.equal(result.config?.ssl, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('loadDbConfig isolates stg/prd keys and blocks invalid URL without leaking secrets', () => {
  const dir = mkdtempSync(join(tmpdir(), 'moabogo-dbcfg-'));
  try {
    const result = loadDbConfig(dir, 'stg', {
      DATABASE_URL: 'postgresql://devdbusr:pw@127.0.0.1:5432/moabogo_dev',
      DATABASE_URL_STG: 'not-a-valid-url-secret',
    });
    assert.equal(result.status, 'blocked');
    assert.equal(result.reason?.includes('not-a-valid-url-secret'), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
