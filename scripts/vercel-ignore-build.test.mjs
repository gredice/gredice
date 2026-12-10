import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { test } from 'node:test';

const script = new URL('./vercel-ignore-build.mjs', import.meta.url);

async function fixture(t) {
    const root = await mkdtemp(join(tmpdir(), 'gredice-vercel-ignore-'));
    t.after(() => rm(root, { force: true, recursive: true }));

    function git(...args) {
        return execFileSync(
            'git',
            ['-c', 'core.hooksPath=/dev/null', ...args],
            { cwd: root, encoding: 'utf8' },
        ).trim();
    }

    async function commit(files) {
        for (const [file, contents] of Object.entries(files)) {
            await mkdir(dirname(join(root, file)), { recursive: true });
            await writeFile(join(root, file), contents);
        }
        git('add', '.');
        git('commit', '-qm', 'Fixture change');
        return git('rev-parse', 'HEAD');
    }

    git('init', '-q');
    git('config', 'user.name', 'Test');
    git('config', 'user.email', 'test@example.test');
    git('config', 'commit.gpgsign', 'false');
    const bin = join(root, 'bin');
    await mkdir(bin);
    await writeFile(
        join(bin, 'npx'),
        '#!/bin/sh\nprintf "%s" "$TURBO_TEST_RESULT"\n',
        { mode: 0o755 },
    );
    await mkdir(join(root, 'scripts'));
    const cli = join(root, 'scripts', 'vercel-ignore-build.mjs');
    await copyFile(script, cli);
    const base = await commit({
        'apps/garden/package.json': '{"name":"garden"}',
        'apps/app/package.json': '{"name":"app"}',
        'apps/news/package.json': '{"name":"news"}',
        'apps/status/package.json': '{"name":"status"}',
        'apps/www/package.json': '{"name":"www"}',
        'package.json': '{"devDependencies":{"turbo":"2.11.13"}}',
        'packages/game/package.json': '{"name":"@gredice/game"}',
    });

    function decision(args, env = {}) {
        const head = git('rev-parse', 'HEAD');
        const result = spawnSync(process.execPath, [cli, ...args], {
            cwd: join(root, 'apps', 'status'),
            encoding: 'utf8',
            env: {
                ...process.env,
                PATH: `${bin}${delimiter}${process.env.PATH}`,
                VERCEL_ENV: 'production',
                VERCEL_GIT_COMMIT_REF: 'main',
                VERCEL_GIT_COMMIT_SHA: head,
                VERCEL_GIT_PREVIOUS_SHA: base,
                ...env,
            },
        });
        assert.ifError(result.error);
        assert.equal(result.stderr, '');
        return result.status;
    }

    return { base, commit, decision };
}

test('approved repository edits skip builds only with a valid production baseline', async (t) => {
    const { commit, decision } = await fixture(t);
    const head = await commit({
        'GAME_ART.md': 'New design note',
        'docs/api-go-migration.md': 'New release note',
        'renovate.json': '{}',
    });
    assert.equal(decision(['status']), 0);
    assert.equal(decision(['status'], { VERCEL_GIT_PREVIOUS_SHA: '' }), 1);
    assert.equal(
        decision(['status'], { VERCEL_GIT_PREVIOUS_SHA: '0'.repeat(40) }),
        1,
    );
    assert.equal(decision(['status'], { VERCEL_GIT_PREVIOUS_SHA: head }), 1);
    assert.equal(decision(['status'], { VERCEL_ENV: 'preview' }), 1);
});

test('deployment inputs and unclassified repository files keep the build eligible', async (t) => {
    for (const path of [
        'docs/autumn-release-2026/pilot-selection.json',
        'assets/game-assets.json',
        'pnpm-lock.yaml',
        'scripts/build.mjs',
        '.github/workflows/unknown-release.yml',
    ]) {
        await t.test(path, async (t) => {
            const { commit, decision } = await fixture(t);
            await commit({ [path]: 'changed', 'README.md': 'Updated guide' });
            assert.equal(decision(['status']), 1);
        });
    }
});

test('mixed changes require Turbo to confirm the deploying app is unaffected', async (t) => {
    const { commit, decision } = await fixture(t);
    await commit({ 'packages/game/render.js': 'Updated game' });
    await commit({ 'DESIGN.md': 'Updated guide' });
    const answer = (...names) => ({
        TURBO_TEST_RESULT: JSON.stringify({
            data: {
                affectedPackages: {
                    items: names.map((name) => ({ name })),
                    length: names.length,
                },
            },
        }),
    });
    assert.equal(decision(['status'], answer()), 0);
    assert.equal(decision(['garden'], answer('garden')), 1);
    assert.equal(decision(['status'], { TURBO_TEST_RESULT: '{}' }), 1);
});

test('shared operation cover updates keep Garden, Admin and News builds eligible', async (t) => {
    const { commit, decision } = await fixture(t);
    await commit({
        'apps/www/public/assets/operation-icons/illustrated/plantPhoto.webp':
            'Updated cover bytes',
        'GAME_ART.md': 'Updated guide',
    });
    const unaffected = {
        TURBO_TEST_RESULT: JSON.stringify({
            data: { affectedPackages: { items: [], length: 0 } },
        }),
    };
    assert.equal(decision(['garden'], unaffected), 1);
    assert.equal(decision(['app'], unaffected), 1);
    assert.equal(decision(['news'], unaffected), 1);
    assert.equal(decision(['status'], unaffected), 0);
});

test('Storybook compares against the live commit and keeps pending work eligible', async (t) => {
    const { base, commit, decision } = await fixture(t);
    const docs = await commit({ 'DESIGN.md': 'Updated guide' });
    assert.equal(decision(['storybook', base, docs]), 0);

    await commit({ 'packages/game/render.js': 'Pending game change' });
    const head = await commit({ 'README.md': 'Follow-up guide' });
    assert.equal(decision(['storybook', base, head]), 1);
    assert.equal(decision(['storybook', head, head]), 1);
});
