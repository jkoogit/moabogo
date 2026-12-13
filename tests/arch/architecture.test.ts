import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const SRC_ROOT = path.resolve(process.cwd(), 'src');

function walkFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(fullPath, out);
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(fullPath);
    }
  }
  return out;
}

function collectImports(files: string[]): Array<{ file: string; target: string }> {
  const results: Array<{ file: string; target: string }> = [];
  const re = /import\s+(?:type\s+)?[\s\S]*?\s+from\s+['"]([^'"]+)['"]/g;
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    let match: RegExpExecArray | null;
    while ((match = re.exec(content)) !== null) {
      results.push({
        file: path.relative(process.cwd(), file).replace(/\\/g, '/'),
        target: match[1],
      });
    }
  }
  return results;
}

describe('아키텍처 경계 불변식 가드 (WP-02 / WP-04)', () => {
  const allFiles = walkFiles(SRC_ROOT);
  const serviceFiles = allFiles.filter((f) => f.includes(`${path.sep}services${path.sep}`));
  const dataFiles = allFiles.filter((f) => f.includes(`${path.sep}sample${path.sep}data${path.sep}`));
  const screenFiles = allFiles.filter((f) => f.includes(`${path.sep}sample${path.sep}screen${path.sep}`));
  const componentFiles = allFiles.filter((f) => f.includes(`${path.sep}widgets${path.sep}`));
  const sharedUiFiles = allFiles.filter((f) => f.includes(`${path.sep}shared${path.sep}ui${path.sep}`));
  const scrRootFiles = allFiles.filter((f) => /SCR_[A-Z0-9_]+\.tsx$/.test(path.basename(f)));

  it('src/services/** 는 src/sample/** 를 직접 import 하지 않는다 (0건)', () => {
    const violations = collectImports(serviceFiles).filter((imp) => imp.target.includes('sample/'));
    assert.deepEqual(violations, []);
  });

  it('src/sample/data/** 는 src/sample/screen/** 를 역참조하지 않는다 (0건)', () => {
    const violations = collectImports(dataFiles).filter((imp) => imp.target.includes('screen/'));
    assert.deepEqual(violations, []);
  });

  it('SCR_*.tsx 화면 파일 간 상호 직접 import 는 0건이다', () => {
    const violations = collectImports(scrRootFiles).filter((imp) => /SCR_[A-Z0-9_]+/.test(imp.target));
    assert.deepEqual(violations, []);
  });

  it('Loop 1 완료 풀(6종)은 screen 및 components 에서 직접 import 되지 않는다 (0건)', () => {
    const loop1Pools = [
      'offlineQueueStore',
      'offlineSessionStore',
      'dashboardConfigPool',
      'externalAccountStorePool',
      'servicePreferencesPool',
      'accountStorePool',
    ];
    const targetImports = collectImports([...screenFiles, ...componentFiles]);
    const violations = targetImports.filter((imp) =>
      loop1Pools.some((pool) => imp.target.includes(`data/${pool}`))
    );
    assert.deepEqual(violations, []);
  });

  it('Loop 2 완료 풀(goal-mock-data)은 screen 및 components 에서 직접 import 되지 않는다 (0건)', () => {
    const targetImports = collectImports([...screenFiles, ...componentFiles]);
    const violations = targetImports.filter((imp) => imp.target.includes('data/goal-mock-data'));
    assert.deepEqual(violations, []);
  });

  it('Loop 3 완료 로컬 Mock 3종(carMockData·routineMockData·dutyStore)은 screen 및 components 에서 직접 import 되지 않는다 (0건)', () => {
    const targetImports = collectImports([...screenFiles, ...componentFiles]);
    const violations = targetImports.filter((imp) =>
      ['carMockData', 'routineMockData', 'dutyStore'].some((m) => imp.target.includes(m))
    );
    assert.deepEqual(violations, []);
  });

  it('Loop 4 완료 풀(systemStorePool)은 screen 및 components 에서 직접 import 되지 않는다 (0건)', () => {
    const targetImports = collectImports([...screenFiles, ...componentFiles]);
    const violations = targetImports.filter((imp) => imp.target.includes('data/systemStorePool'));
    assert.deepEqual(violations, []);
  });

  it('Loop 5 완료 풀(systemGovernancePool)은 screen 및 components 에서 직접 import 되지 않는다 (0건)', () => {
    const targetImports = collectImports([...screenFiles, ...componentFiles]);
    const violations = targetImports.filter((imp) => imp.target.includes('data/systemGovernancePool'));
    assert.deepEqual(violations, []);
  });

  it('Loop 6 가드(WP-03): RepositoryContext 는 localRepositoryAdapter 를 정적 import 하지 않는다', () => {
    const repoCtxPath = path.join(SRC_ROOT, 'app', 'RepositoryContext.tsx');
    const content = fs.readFileSync(repoCtxPath, 'utf8');
    const hasStaticImport = /import\s+[\s\S]*?from\s+['"][^'"]*localRepositoryAdapter['"]/.test(content);
    assert.equal(hasStaticImport, false);
  });

  it('Loop 6 가드(WP-03): screen·components·services·shared·hooks 는 src/sample/data/** 를 직접 import 하지 않는다 (0건)', () => {
    const protectedFiles = allFiles.filter((f) => {
      const rel = path.relative(SRC_ROOT, f).replace(/\\/g, '/');
      return (
        rel.startsWith('sample/screen/') ||
        rel.startsWith('widgets/') ||
        rel.startsWith('services/') ||
        rel.startsWith('shared/') ||
        rel.startsWith('hooks/')
      );
    });
    const violations = collectImports(protectedFiles).filter((imp) =>
      imp.target.includes('sample/data') || imp.target.includes('../data/')
    );
    assert.deepEqual(violations, []);
  });

  it('Loop 6 가드(WP-03): runtimeStorageAdapter 는 src/sample/** 나 더미 시드 문자열을 포함하지 않는다', () => {
    const runtimePath = path.join(SRC_ROOT, 'adapters', 'runtime', 'runtimeStorageAdapter.ts');
    const content = fs.readFileSync(runtimePath, 'utf8');
    assert.equal(content.includes('sample/'), false);
    assert.equal(content.includes('u-decoy-01'), false);
    assert.equal(content.includes('host_decoy_01@example.invalid'), false);
    assert.equal(content.includes('q-seed-1'), false);
    assert.equal(content.includes('가명_호스트01'), false);
  });

  it('WP-04 가드: src/shared/ui/** 는 sample/·services/·widgets/·adapters/ 를 역참조하지 않는다 (0건)', () => {
    const violations = collectImports(sharedUiFiles).filter((imp) =>
      ['sample/', 'services/', 'widgets/', 'adapters/'].some((forbidden) => imp.target.includes(forbidden))
    );
    assert.deepEqual(violations, []);
  });

  it('WP-04 가드: src/widgets/** 는 src/sample/** 를 직접 import 하지 않는다 (0건)', () => {
    const violations = collectImports(componentFiles).filter((imp) => imp.target.includes('sample/'));
    assert.deepEqual(violations, []);
  });

  it('WP-04 가드: ui-tokens-metadata.json 과 src/shared/ui/index.ts 는 31종 토큰 1:1 정합을 유지한다', () => {
    const metaPath = path.join(SRC_ROOT, 'shared', 'config', 'ui-tokens-metadata.json');
    const metaList = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as Array<{ id: string; componentName: string }>;
    const uiIndexContent = fs.readFileSync(path.join(SRC_ROOT, 'shared', 'ui', 'index.ts'), 'utf8');
    assert.equal(metaList.length, 31);
    for (const item of metaList) {
      assert.ok(
        item.componentName && uiIndexContent.includes(item.componentName),
        `ui-tokens-metadata(${item.id} -> ${item.componentName}) 가 src/shared/ui/index.ts 에서 누락됨`
      );
    }
  });

  it('WP-04 가드: shared/ui 및 widgets 전 파일은 500줄 이하·한글 JSDoc·제로 any·제로 PII 를 준수한다', () => {
    const targetFiles = [...sharedUiFiles, ...componentFiles];
    assert.ok(targetFiles.length > 0);
    for (const file of targetFiles) {
      const content = fs.readFileSync(file, 'utf8');
      const lineCount = content.split('\n').length;
      assert.ok(lineCount <= 500, `${path.relative(SRC_ROOT, file)}: ${lineCount}줄 > 500줄`);
      assert.ok(content.includes('/**'), `${path.relative(SRC_ROOT, file)}: /** JSDoc 누락`);
      assert.equal(/:\s*any\b|\bas\s+any\b|<any>/.test(content), false, `${path.relative(SRC_ROOT, file)}: 명시적 any 잔존`);
      assert.equal(content.includes('구본영'), false, `${path.relative(SRC_ROOT, file)}: 실명 PII 잔존`);
    }
  });

  it('WP-06 가드: src/contracts/** 내부는 function 및 class 선언이 0건이다 (순수 타입/스키마 계약 SSOT)', () => {
    const contractFiles = allFiles.filter((f) => f.includes(`${path.sep}contracts${path.sep}`));
    assert.ok(contractFiles.length > 0, 'contracts 파일 목록이 비어있지 않아야 함');
    const funcOrClassRegex = /^\s*(export\s+)?(async\s+)?function\b|^\s*(export\s+)?class\b/m;
    for (const file of contractFiles) {
      const content = fs.readFileSync(file, 'utf8');
      const match = funcOrClassRegex.exec(content);
      assert.equal(
        match,
        null,
        `${path.relative(SRC_ROOT, file)}: 런타임 function 또는 class 선언이 발견됨 (${match?.[0]})`
      );
    }
  });

  it('WP-08 가드: src/shared/lib/ 하위에 .tsx 확장자 파일 존재는 0건이다', () => {
    const sharedLibFiles = allFiles.filter((f) => f.includes(`${path.sep}shared${path.sep}lib${path.sep}`));
    const tsxFiles = sharedLibFiles.filter((f) => f.endsWith('.tsx'));
    assert.deepEqual(tsxFiles, [], 'src/shared/lib/ 내부에 .tsx 파일이 존재하면 안 됩니다');
  });
});

