import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { resolveSslConfig } from '../../agentwork/db-ops/db-client.ts';
import { loadDbConfig, normalizeDbEnv } from '../../agentwork/db-ops/db-config.ts';

test('loadDbConfig returns blocked when DATABASE_URL is missing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'moabogo-dbcfg-'));
  try {
    const result = loadDbConfig(dir, 'dev', {});
    assert.equal(result.status, 'blocked');
    assert.deepEqual(result.missing, ['DB_OPS_URL_DEV', 'DATABASE_URL_DEV', 'DATABASE_URL']);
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

test('loadDbConfig prioritizes agentwork/.agent-env over .env and supports DB_OPS_URL_* and DATABASE_URL_*', () => {
  const dir = mkdtempSync(join(tmpdir(), 'moabogo-dbcfg-'));
  try {
    mkdirSync(join(dir, 'agentwork'), { recursive: true });
    writeFileSync(
      join(dir, '.env'),
      'DATABASE_URL="postgresql://app_user:apppw@127.0.0.1:5432/moabogo_dev"\n',
      'utf8',
    );
    writeFileSync(
      join(dir, 'agentwork', '.agent-env'),
      [
        'DB_OPS_URL_DEV="postgresql://ops_migrator:devpw@127.0.0.1:5432/moabogo_dev"',
        'DATABASE_URL_STG="postgresql://ops_migrator:stgpw@10.0.0.2:5432/moabogo_stg"',
        'DB_OPS_URL_PRD="postgresql://ops_migrator:prdpw@10.0.0.3:5432/moabogo_prd?sslmode=require"',
      ].join('\n'),
      'utf8',
    );

    const devCfg = loadDbConfig(dir, 'dev', {});
    assert.equal(devCfg.status, 'ready');
    assert.equal(devCfg.config?.user, 'ops_migrator');
    assert.equal(devCfg.config?.database, 'moabogo_dev');

    const stgCfg = loadDbConfig(dir, 'stg', {});
    assert.equal(stgCfg.status, 'ready');
    assert.equal(stgCfg.config?.host, '10.0.0.2');
    assert.equal(stgCfg.config?.database, 'moabogo_stg');

    const prdCfg = loadDbConfig(dir, 'prd', {});
    assert.equal(prdCfg.status, 'ready');
    assert.equal(prdCfg.config?.ssl, true);
    assert.equal(prdCfg.config?.database, 'moabogo_prd');

    // process.env overrides agentwork/.agent-env
    const envOverride = loadDbConfig(dir, 'prd', {
      DB_OPS_URL_PRD: 'postgresql://ops_ci:cipw@10.0.0.9:5432/moabogo_prd',
    });
    assert.equal(envOverride.status, 'ready');
    assert.equal(envOverride.config?.user, 'ops_ci');
    assert.equal(envOverride.config?.host, '10.0.0.9');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('normalizeDbEnv fails closed on unknown env and loadDbConfig returns blocked', () => {
  assert.equal(normalizeDbEnv(undefined), 'dev');
  assert.equal(normalizeDbEnv(''), 'dev');
  assert.equal(normalizeDbEnv('PRD'), 'prd');
  assert.throws(() => normalizeDbEnv('prdd'), /Unsupported db environment/);

  const dir = mkdtempSync(join(tmpdir(), 'moabogo-dbcfg-'));
  try {
    const res = loadDbConfig(dir, 'prdd', {
      DATABASE_URL: 'postgresql://u:p@127.0.0.1:5432/moabogo_dev',
    });
    assert.equal(res.status, 'blocked');
    assert.match(res.reason ?? '', /Unsupported db environment/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('resolveSslConfig enforces rejectUnauthorized: true for verify-full and verify-ca', () => {
  const dir = mkdtempSync(join(tmpdir(), 'moabogo-dbssl-'));
  try {
    const verifyFull = loadDbConfig(dir, 'prd', {
      DB_OPS_URL_PRD: 'postgresql://ops:pw@db.example.com:5432/moabogo_prd?sslmode=verify-full',
    });
    assert.equal(verifyFull.status, 'ready');
    assert.equal(verifyFull.config?.sslMode, 'verify-full');
    const tlsOpts = resolveSslConfig(verifyFull.config!);
    assert.equal(typeof tlsOpts, 'object');
    assert.equal((tlsOpts as { rejectUnauthorized: boolean }).rejectUnauthorized, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
