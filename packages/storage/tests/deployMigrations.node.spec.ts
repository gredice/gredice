import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import {
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { setTimeout } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import {
    deployMigrations,
    migrationProofs,
} from '../scripts/migrationEvidence';

const inputs = [
    'package.json',
    'pnpm-workspace.yaml',
    'pnpm-lock.yaml',
    'packages/js/package.json',
    'packages/js/src/pagination/index.ts',
    'packages/directory-types/package.json',
    'packages/directory-types/src/index.ts',
    'packages/storage/package.json',
    'packages/storage/tsconfig.json',
    'packages/storage/drizzle.config.ts',
    'packages/storage/src/migrations/meta/_journal.json',
    'packages/storage/src/migrations/0094.sql',
    'packages/storage/src/migrate.ts',
    'packages/storage/src/storage.ts',
    'packages/storage/src/schema/gardenPackIntegrity.ts',
    'packages/storage/src/repositories/gardenPackReadRepo.ts',
    'packages/storage/scripts/migrationEvidence.ts',
    'packages/storage/scripts/deployMigrations.ts',
    'packages/storage/scripts/stripePaymentMigration0078Verification.ts',
    'packages/storage/scripts/verifyGardenPackMigration0094.ts',
];

function fixture(t: TestContext) {
    const dir = mkdtempSync(join(tmpdir(), 'deploy-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const repo = join(dir, 'repo');
    const git = (...args: string[]) =>
        execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim();
    for (const file of inputs) {
        mkdirSync(dirname(join(repo, file)), { recursive: true });
        writeFileSync(join(repo, file), 'original');
    }
    git('init', '-q');
    git('add', '.');
    function commit() {
        git(
            '-c',
            'user.name=Test',
            '-c',
            'user.email=test@example.com',
            '-c',
            'commit.gpgsign=false',
            'commit',
            '--allow-empty',
            '-qm',
            'deploy',
        );
        return git('rev-parse', 'HEAD');
    }
    const previous = commit();
    const env: NodeJS.ProcessEnv = {
        VERCEL: '1',
        VERCEL_ENV: 'production',
        VERCEL_TARGET_ENV: 'production',
        VERCEL_PROJECT_ID: 'prj_fixture',
        VERCEL_PROJECT_NAME: 'api',
        VERCEL_GIT_COMMIT_REF: 'main',
        VERCEL_GIT_PREVIOUS_SHA: previous,
        VERCEL_GIT_COMMIT_SHA: commit(),
        POSTGRES_URL: 'postgresql://user:fixture@db.invalid/main',
    };
    function advance() {
        env.VERCEL_GIT_PREVIOUS_SHA = env.VERCEL_GIT_COMMIT_SHA;
        env.VERCEL_GIT_COMMIT_SHA = commit();
    }
    return { dir, root: repo, git, env, advance };
}

test('the production command keeps index builds, Drizzle and both mandatory readbacks fail-fast and ordered', () => {
    const { scripts } = JSON.parse(
        readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
    );
    assert.equal(
        scripts['migrate:deploy'],
        'tsx --conditions=react-server ./scripts/deployMigrations.ts',
    );
    assert.deepEqual(scripts['migrate:verify'].split(' && '), [
        'pnpm run migrate:indexes',
        'tsx --conditions=react-server ./src/migrate.ts',
        'pnpm run stripe-payment-claim:migration-readback',
        'pnpm run garden-packs:migration-readback',
    ]);
});

test('evidence binds deployed file names and bytes, database, project and successful deployment, even at depth one', (t) => {
    const { dir, root, env, advance, git } = fixture(t);
    const verified = migrationProofs(env, root)?.next;
    assert.ok(verified);
    advance();
    const shallow = join(dir, 'shallow');
    git('clone', '-q', '--depth=1', pathToFileURL(root).href, shallow);
    assert.equal(migrationProofs(env, shallow)?.expected, verified);
    writeFileSync(join(shallow, 'README.md'), 'unrelated');
    assert.equal(migrationProofs(env, shallow)?.expected, verified);
    for (const file of [
        ...inputs,
        'packages/storage/src/migrations/0095.sql',
    ]) {
        const path = join(shallow, file);
        writeFileSync(path, 'modified');
        assert.notEqual(
            migrationProofs(env, shallow)?.expected,
            verified,
            file,
        );
        writeFileSync(path, 'original');
    }
    for (const change of [
        { POSTGRES_URL: 'postgresql://user:fixture@db.invalid/other' },
        { POSTGRES_URL: undefined },
        { VERCEL_PROJECT_ID: 'other' },
        { VERCEL_GIT_PREVIOUS_SHA: undefined },
        { VERCEL_GIT_PREVIOUS_SHA: env.VERCEL_GIT_COMMIT_SHA },
        { VERCEL_GIT_PREVIOUS_SHA: '0'.repeat(40) },
        { VERCEL_GIT_COMMIT_SHA: env.VERCEL_GIT_PREVIOUS_SHA },
    ])
        assert.notEqual(
            migrationProofs({ ...env, ...change }, root)?.expected,
            verified,
        );
});

test('previews, tests, missing metadata and unavailable evidence always run the full chain and preserve failure', async (t) => {
    const { env, root } = fixture(t);
    for (const change of [
        { VERCEL_ENV: 'preview' },
        { VERCEL_TARGET_ENV: 'preview' },
        { GREDICE_PREVIEW_DATABASE_MIGRATIONS: '1' },
        { VERCEL_GIT_COMMIT_REF: 'feature' },
        { VERCEL_PROJECT_NAME: 'app' },
        { TEST_ENV: '1' },
        { VERCEL: undefined },
    ]) {
        const execute = t.mock.fn(async () => 'reuse');
        assert.equal(
            await deployMigrations(() => 17, {
                env: { ...env, ...change },
                root,
                execute,
            }),
            17,
        );
        assert.equal(execute.mock.callCount(), 0);
    }
    for (const change of [
        { VERCEL_PROJECT_ID: undefined },
        { VERCEL_GIT_COMMIT_SHA: 'bad' },
    ]) {
        const execute = t.mock.fn(
            async (_script: string, _args: string[]) => 'run',
        );
        assert.equal(
            await deployMigrations(() => 0, {
                env: { ...env, ...change },
                root,
                execute,
            }),
            0,
        );
        assert.deepEqual(execute.mock.calls[0].arguments[1].slice(0, 2), [
            '',
            '',
        ]);
        assert.equal(execute.mock.calls[1].arguments[1][1], '');
    }
    const unavailable = async (): Promise<string> => {
        throw new Error('unavailable');
    };
    for (const execute of [
        unavailable,
        async () => undefined,
        async () => 'unexpected',
    ]) {
        assert.equal(
            await deployMigrations(() => 23, { root, env, execute }),
            23,
        );
    }
    for (const status of [0, 1]) {
        const execute = t.mock.fn(unavailable);
        execute.mock.mockImplementationOnce(async () => 'run');
        assert.equal(
            await deployMigrations(() => status, { env, root, execute }),
            status,
        );
        assert.equal(execute.mock.callCount(), 2);
    }
});

test('a verified deployment skips all PostgreSQL work and failed checks never publish success', async (t) => {
    const { env, root } = fixture(t);
    const run = t.mock.fn(() => 19);
    const execute = t.mock.fn(async (_script: string, args: string[]) => {
        assert.ok(!JSON.stringify(args).includes('fixture'));
        return 'reuse';
    });
    assert.equal(await deployMigrations(run, { env, root, execute }), 0);
    assert.equal(run.mock.callCount(), 0);
    execute.mock.mockImplementationOnce(async () => 'run');
    assert.equal(await deployMigrations(run, { env, root, execute }), 19);
    assert.equal(run.mock.callCount(), 1);
    assert.deepEqual(execute.mock.calls[2].arguments[1], [
        execute.mock.calls[1].arguments[1][2],
        '',
    ]);
});

test('Redis only carries forward one fresh verified result and fences overlapping or abandoned writers', async (t) => {
    if (
        ['redis-server', 'redis-cli'].some(
            (bin) => spawnSync(bin, ['--version']).status !== 0,
        )
    ) {
        t.skip('Requires disposable local Redis binaries');
        return;
    }
    const { env, root, advance, dir } = fixture(t);
    const socket = join(dir, 'r.sock');
    const redis = spawn(
        'redis-server',
        [
            '--port',
            '0',
            '--unixsocket',
            socket,
            '--save',
            '',
            '--appendonly',
            'no',
        ],
        { stdio: 'ignore' },
    );
    t.after(() => {
        redis.kill();
    });
    const command = (...args: string[]) =>
        JSON.parse(
            execFileSync('redis-cli', ['--json', '-s', socket, ...args], {
                encoding: 'utf8',
                stdio: ['ignore', 'pipe', 'ignore'],
            }),
        );
    for (let i = 0; ; i++) {
        try {
            command('PING');
            break;
        } catch {
            assert.ok(i < 100);
            await setTimeout(10);
        }
    }
    const execute = async (script: string, args: string[]) =>
        command('EVAL', script, '1', 'proof', ...args);
    const run = t.mock.fn(() => 0);
    const deploy = () => deployMigrations(run, { env, root, execute });
    assert.equal(await deploy(), 0);
    assert.equal(run.mock.callCount(), 1);
    assert.match(command('GET', 'proof'), /^[a-f0-9]{64}$/);
    command('PEXPIRE', 'proof', '60000');
    advance();
    await deploy();
    advance();
    await deploy();
    assert.equal(run.mock.callCount(), 1);
    assert.ok(command('PTTL', 'proof') <= 60000);
    await deploy(); // same SHA redeployed
    assert.equal(run.mock.callCount(), 2);
    advance();
    writeFileSync(
        join(root, 'packages/storage/src/migrations/0094.sql'),
        'changed migration',
    );
    run.mock.mockImplementationOnce(() => 31);
    assert.equal(await deploy(), 31);
    assert.equal(command('GET', 'proof'), null);
    writeFileSync(
        join(root, 'packages/storage/src/migrations/0094.sql'),
        'original',
    );
    await deploy(); // rollback to old inputs after failed readback
    assert.equal(run.mock.callCount(), 4);
    advance();
    command('PERSIST', 'proof');
    await deploy();
    assert.equal(run.mock.callCount(), 5);
    advance();
    // Simulate cancellation after verifying but before deployment.
    const previous = env.VERCEL_GIT_PREVIOUS_SHA;
    advance();
    env.VERCEL_GIT_PREVIOUS_SHA = previous;
    await deploy();
    assert.equal(run.mock.callCount(), 6);
    let concurrent: Promise<number> | undefined;
    run.mock.mockImplementationOnce(() => {
        concurrent = deploy();
        return 0;
    });
    await deploy();
    assert.equal(await concurrent, 0);
    assert.equal(command('GET', 'proof'), 'running:overlap');
    advance();
    await deploy();
    assert.equal(run.mock.callCount(), 9);
});
