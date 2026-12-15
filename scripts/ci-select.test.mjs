import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { matchesGlob } from 'node:path';
import test from 'node:test';
import { parse } from 'yaml';
import { selectJobs } from './ci-select.mjs';

const workflow = parse(readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8'));
const rules = parse(workflow.jobs.changes.steps.find((step) => step.id === 'filter').with.filters);

function select(files, options = {}) {
    const filters = Object.keys(rules).filter((key) =>
        files.some((path) => rules[key].some((pattern) => matchesGlob(path, pattern))),
    );
    return selectJobs({ event: 'pull_request', filters, files, ...options });
}

test('manual releases, shared CI and uncertain lockfiles run all suites', () => {
    const release = select([], { event: 'workflow_dispatch' });
    assert.equal(release.plugin_package, true);
    assert.equal(release.garden_profile, true);
    assert.equal(release.garden_matrix.length, 14);
    const lintApps = Object.values(workflow.jobs)
        .filter((job) => job.uses?.endsWith('/nextjs_ci_reusable.yml'))
        .map((job) => job.with.name);
    assert.deepEqual(release.lint_apps.toSorted(), lintApps.toSorted());
    assert.ok(workflow.jobs.ci_ok.needs.includes('lint'));
    for (const file of [
        'pnpm-lock.yaml',
        'package.json',
        'scripts/ci-select.mjs',
        '.github/workflows/ci.yml',
        '.github/workflows/nextjs_ci_reusable.yml',
    ]) {
        const result = select([file]);
        assert.deepEqual(result.lint_apps, release.lint_apps);
        assert.deepEqual(result.garden_matrix, release.garden_matrix);
        for (const key of Object.keys(rules).filter((key) => /^(app|packages)_/.test(key))) {
            assert.equal(result[key], true, key);
        }
    }
});

test('scoped dependencies union with changed apps and preserve API consumer checks', () => {
    const result = select(['apps/news/app/page.tsx', 'pnpm-lock.yaml'], {
        workspaces: ['apps/api', 'packages/js'],
        typeConsumers: ['apps/app', 'apps/garden', 'apps/storybook'],
    });
    assert.deepEqual(result.lint_apps.toSorted(), ['api', 'app', 'news', 'storybook']);
    assert.equal(result.packages_game, true);
    assert.deepEqual(result.api_typecheck, ['apps/garden']);
});

test('independent release workflows only select their owners', () => {
    assert.deepEqual(select(['WORKSPACE.md']).lint_apps, []);
    const android = select(['.github/workflows/android_ci_reusable.yml']);
    assert.equal(android.app_garden_android, true);
    assert.equal(android.app_delivery_android, true);
    assert.deepEqual(android.lint_apps, []);
    for (const [file, app] of [
        ['desktop-release-garden', 'desktop'],
        ['mcp-public-smoke', 'api'],
        ['storybook-production', 'storybook'],
    ]) {
        assert.deepEqual(select([`.github/workflows/${file}.yml`]).lint_apps, [app]);
    }
});

test('profiler-only PRs keep tooling, app units and lint', () => {
    const result = select([
        'apps/garden/scripts/profile-game-scene.mjs',
        'apps/garden/scripts/game-profile-population.mjs',
    ]);
    assert.deepEqual(result.lint_apps, ['garden']);
    assert.equal(result.garden_profile, true);
    assert.deepEqual(
        result.garden_matrix.map((job) => job.unitScript),
        ['test:ci:unit'],
    );
});

test('Garden server changes keep all built routes, shared inputs keep WebGL too', () => {
    const page = 'apps/garden/app/debug/profile/game/page.tsx';
    assert.deepEqual(
        select([page]).garden_matrix.map((job) => job.name),
        [
            'unit',
            'chromium 1/2',
            'chromium 2/2',
            'webgl routes',
            'kestenijada route',
            'pumpkin trail route',
            'outlet',
        ],
    );
    const release = select([], { event: 'workflow_dispatch' });
    for (const file of [
        'packages/game/src/GameScene.tsx',
        'apps/garden/playwright.config.ts',
        'apps/garden/tests/leaf-steps.spec.tsx',
        'apps/garden/scripts/fauna-trajectory-contract.mjs',
        'apps/garden/public/assets/models/Tree.glb',
        'apps/garden/app/globals.css',
    ]) {
        assert.deepEqual(select([page, file]).garden_matrix, release.garden_matrix, file);
    }
    assert.equal(select(['apps/garden/public/assets/models/Tree.glb']).packages_game, true);
    assert.deepEqual(
        select(['pnpm-lock.yaml'], { workspaces: ['apps/garden'] }).garden_matrix,
        release.garden_matrix,
    );
});

test('Garden WebGL routes use the built server separately from the other Chromium tests', () => {
    const matrix = select(['apps/garden/tests/entity-grid.spec.ts']).garden_matrix;
    const route = matrix.find((job) => job.name === 'webgl routes');
    assert.ok(route && !route.componentOnly);
    const prefix = '--project=chromium --grep=';
    assert.ok(route.args.startsWith(prefix));
    const pattern = route.args.slice(prefix.length);
    const filter = new RegExp(pattern);
    for (const name of [
        'entity-grid',
        'entity-navigation',
        'foliage-preview',
        'garden-initial-reveal',
        'terrain-details',
    ]) {
        assert.ok(filter.test(`tests/${name}.spec.ts`), name);
    }
    assert.ok(!filter.test('tests/garden-flags.spec.ts'));
    assert.ok(!filter.test('tests/entity-grid.spec.tsx'));
    for (const index of [1, 2]) {
        const job = matrix.find((entry) => entry.name === `chromium ${index}/2`);
        assert.equal(job.args, `--project=chromium --grep-invert=${pattern} --shard=${index}/2`);
    }
});

test('every WebGL spec, including new files, belongs to exactly one component group', () => {
    const matrix = select([], { event: 'workflow_dispatch' }).garden_matrix;
    const groups = matrix.filter((job) => job.name.startsWith('webgl components'));
    const specs = readdirSync(new URL('../apps/garden/tests/', import.meta.url)).filter((name) =>
        name.endsWith('.spec.tsx'),
    );
    assert.equal(groups.length, 4);
    for (const file of [...specs, 'new-test.spec.tsx']) {
        const matches = groups.filter(({ args }) => {
            const [flag, pattern] = args.split(' ').at(-1).split('=');
            const match = new RegExp(pattern).test(`tests/${file}`);
            return flag === '--grep' ? match : !match;
        });
        assert.equal(matches.length, 1, file);
    }
});
