import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { text } from 'node:stream/consumers';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const wrapper = fileURLToPath(
    new URL('./run-heavy-check.mjs', import.meta.url),
);

function fixture(t) {
    const root = mkdtempSync(join(tmpdir(), 'gredice-heavy-'));
    const main = join(root, 'main');
    const linked = join(root, 'linked');
    const jobs = [];
    t.after(async () => {
        for (const { child } of jobs) child.kill();
        await Promise.all(jobs.map((job) => job.done));
        rmSync(root, { force: true, recursive: true });
    });

    // Keep Git and the child wrappers independent of the caller's repository,
    // CI variables and any inherited heavy-check reservation.
    const env = { PATH: process.env.PATH, HOME: root };
    const git = (...args) =>
        execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], {
            cwd: root,
            env,
        });
    git('init', '-q', main);
    git('-C', main, 'config', 'user.name', 'Test');
    git('-C', main, 'config', 'user.email', 'test@example.test');
    git(
        '-C',
        main,
        'commit',
        '-qm',
        'Fixture',
        '--allow-empty',
        '--no-gpg-sign',
    );
    git('-C', main, 'worktree', 'add', '-q', '--detach', linked);

    function run(cwd, args, overrides = {}) {
        const child = spawn(process.execPath, [wrapper, ...args], {
            cwd,
            timeout: 8000,
            env: {
                ...env,
                // Stand in for pnpm so the tests never install or run packages.
                npm_execpath: process.execPath,
                ...overrides,
            },
        });
        const job = { child, done: once(child, 'close') };
        jobs.push(job);
        return job;
    }

    async function hold() {
        const job = run(main, [
            '-e',
            `
            process.stdin.once('data', () => process.exit(23));
            console.log('ready');
        `,
        ]);
        await expectOutput(job.child.stdout, /ready/);
        return job;
    }

    return { linked, hold, run };
}

async function expectOutput(stream, pattern) {
    const [chunk] = await once(stream, 'data', {
        signal: AbortSignal.timeout(5000),
    });
    assert.match(chunk.toString(), pattern);
}

test('a linked worktree waits until a failing check releases the lock', async (t) => {
    const { linked, hold, run } = fixture(t);
    const owner = await hold();
    const next = run(linked, ['-e', 'process.exit(0)']);
    await expectOutput(next.child.stderr, /Waiting/);
    owner.child.stdin.end('release');
    assert.deepEqual(await owner.done, [23, null]);
    assert.deepEqual(await next.done, [0, null]);
});

test('nested checks do not deadlock or reinterpret arguments', async (t) => {
    const { linked, run } = fixture(t);
    const args = ['--filter', 'one two', '$HOME', '*.spec.ts', '; exit 3'];
    const nested = run(linked, [
        wrapper,
        '-e',
        'console.log(JSON.stringify(process.argv.slice(1)))',
        '--',
        ...args,
    ]);
    assert.deepEqual(JSON.parse(await text(nested.child.stdout)), args);
    assert.deepEqual(await nested.done, [0, null]);
});

test('CI bypasses a held local lock', async (t) => {
    const { linked, hold, run } = fixture(t);
    const owner = await hold();
    const ci = run(linked, ['-e', 'process.exit(0)'], { CI: 'true' });
    assert.deepEqual(await ci.done, [0, null]);
    owner.child.stdin.end('release');
    assert.deepEqual(await owner.done, [23, null]);
});

test('cancelling a waiter leaves the owner locked until it is terminated', {
    skip: process.platform === 'win32',
}, async (t) => {
    const { linked, hold, run } = fixture(t);
    const owner = await hold();
    const waiter = run(linked, ['-e', 'process.exit(1)']);
    await expectOutput(waiter.child.stderr, /Waiting/);
    waiter.child.kill('SIGTERM');
    assert.deepEqual(await waiter.done, [null, 'SIGTERM']);
    const next = run(linked, ['-e', 'process.exit(0)']);
    await expectOutput(next.child.stderr, /Waiting/);
    owner.child.kill('SIGTERM');
    assert.deepEqual(await owner.done, [143, null]);
    assert.deepEqual(await next.done, [0, null]);
});
