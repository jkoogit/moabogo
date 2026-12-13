import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveValidateOptions } from '../../agentwork/db-ops/db-validate.ts';

test('resolveValidateOptions defaults to public schema and no version cap', () => {
  const res = resolveValidateOptions(process.cwd(), 'dev', undefined, {});
  assert.equal(res.targetSchema, 'public');
  assert.equal(res.maxVersion, undefined);
});

test('resolveValidateOptions applies env-specific schema and max-version overrides', () => {
  const fromEnv = resolveValidateOptions(process.cwd(), 'stg', undefined, {
    DB_SCHEMA_STG: 'moabogo_stg_schema',
    DB_MAX_VERSION_STG: 'V0001',
  });
  assert.equal(fromEnv.targetSchema, 'moabogo_stg_schema');
  assert.equal(fromEnv.maxVersion, '0001');

  const fromCli = resolveValidateOptions(
    process.cwd(),
    'prd',
    { targetSchema: 'app_prd', maxVersion: '2' },
    { DB_SCHEMA_PRD: 'ignored', DB_MAX_VERSION_PRD: '0001' },
  );
  assert.equal(fromCli.targetSchema, 'app_prd');
  assert.equal(fromCli.maxVersion, '0002');
});

test('resolveValidateOptions rejects unsafe schema identifiers', () => {
  assert.throws(
    () =>
      resolveValidateOptions(process.cwd(), 'dev', {
        targetSchema: 'public; DROP TABLE users',
      }),
    /유효하지 않은 스키마명/,
  );
});
