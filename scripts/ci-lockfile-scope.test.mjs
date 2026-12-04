import assert from 'node:assert/strict';
import test from 'node:test';
import { getLockfileScope } from './ci-lockfile-scope.mjs';

const resolved = (version) => ({ specifier: version, version });
const fixture = () => ({
    lockfileVersion: '9.0',
    importers: {
        '.': {},
        'apps/api': { dependencies: { encoder: resolved('1.0.0') } },
        'apps/garden': { dependencies: { game: resolved('link:../../packages/game') } },
        'apps/news': {},
        'apps/storybook': {},
        'apps/www': { dependencies: { color: resolved('1.0.0') } },
        'packages/client': { devDependencies: { api: resolved('link:../../apps/api') } },
        'packages/game': { dependencies: { client: resolved('link:../client'), color: resolved('1.0.0') } },
    },
    packages: { 'encoder@1.0.0': {}, 'color@1.0.0': {}, 'palette@1.0.0': {}, 'palette@2.0.0': {} },
    snapshots: {
        'encoder@1.0.0': {},
        'color@1.0.0': { optionalDependencies: { palette: '1.0.0' } },
        'palette@1.0.0': {},
        'palette@2.0.0': {},
    },
});

const lockfile = (doc, pnpmVersion = '12.23.0') =>
    `---\npackageManager: ${pnpmVersion}\n---\n${JSON.stringify(doc)}\n`;

test('an API-only upgrade keeps its consumers in type checking', () => {
    const before = fixture();
    const after = fixture();
    after.importers['apps/api'].dependencies.encoder = resolved('2.0.0');
    delete after.snapshots['encoder@1.0.0'];
    delete after.packages['encoder@1.0.0'];
    after.snapshots['encoder@2.0.0'] = {};
    after.packages['encoder@2.0.0'] = {};
    assert.deepEqual(getLockfileScope(lockfile(before), lockfile(after)), {
        workspaces: ['apps/api'],
        typecheck: ['apps/garden', 'apps/storybook'],
    });
});

test('a transitive optional dependency selects all its runtime consumers', () => {
    const before = fixture();
    const after = fixture();
    after.snapshots['color@1.0.0'].optionalDependencies.palette = '2.0.0';
    const expected = { workspaces: ['apps/garden', 'apps/storybook', 'apps/www', 'packages/game'], typecheck: [] };
    assert.deepEqual(getLockfileScope(lockfile(before), lockfile(after)), expected);

    const changedMetadata = fixture();
    changedMetadata.packages['palette@1.0.0'].resolution = { integrity: 'changed' };
    assert.deepEqual(getLockfileScope(lockfile(before), lockfile(changedMetadata)), expected);
});

test('a News dependency change also validates Storybook stories that import News', () => {
    const before = fixture();
    const after = fixture();
    after.importers['apps/news'].dependencies = { color: resolved('1.0.0') };
    assert.deepEqual(getLockfileScope(lockfile(before), lockfile(after)), {
        workspaces: ['apps/news', 'apps/storybook'],
        typecheck: [],
    });
});

test('shared pnpm changes and unrecognized dependency references require full CI', () => {
    const before = fixture();
    const after = fixture();
    assert.throws(() => getLockfileScope(lockfile(before), lockfile(after, '12.24.0')), /Shared pnpm/);
    after.importers['.'].dependencies = { color: resolved('1.0.0') };
    assert.throws(() => getLockfileScope(lockfile(before), lockfile(after)), /shared or unclassified/);
    after.importers['.'].dependencies.color = resolved('unknown');
    assert.throws(() => getLockfileScope(lockfile(before), lockfile(after)), /Unknown snapshot/);
});
