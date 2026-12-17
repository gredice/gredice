import { execFileSync } from 'node:child_process';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { redisFailFastClient } from '../src/cache/redisCache';

// One latest result, never a set of historical successes that a rollback
// could resurrect. Keep the key stable across database and format changes.
const key = 'gredice:api:production:migrate:deploy';
const commit = /^[0-9a-f]{40}$/;

// A hit carries the proof to the new commit without extending the original
// 24-hour lifetime. On a miss, retire it BEFORE Drizzle can commit. Overlap
// disqualifies both attempts, even if the older one finishes last.
const begin = `
local prior = redis.call('GET', KEYS[1])
if ARGV[1] ~= '' and prior == ARGV[1] then
    local ttl = redis.call('PTTL', KEYS[1])
    if ttl > 0 and ttl <= 86400000 then
        redis.call('SET', KEYS[1], ARGV[2], 'PX', ttl)
        return 'reuse'
    end
end
if prior and string.sub(prior, 1, 8) == 'running:' then
    redis.call('SET', KEYS[1], 'running:overlap', 'EX', 3600)
    return 'overlap'
end
redis.call('SET', KEYS[1], ARGV[3], 'EX', 3600)
return 'run'
`;

const finish = `
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
if ARGV[2] == '' then return redis.call('DEL', KEYS[1]) end
redis.call('SET', KEYS[1], ARGV[2], 'EX', 86400)
return 1
`;

// Read the deployed bytes, including migration SQL, journal, schema, both
// readbacks and their workspace imports. No previous tree or build cache.
function migrationInputs(root: string) {
    const files = [
        'package.json',
        'pnpm-workspace.yaml',
        'pnpm-lock.yaml',
        'packages/storage/tsconfig.json',
        'packages/storage/drizzle.config.ts',
        'packages/storage/package.json',
        'packages/js/package.json',
        'packages/directory-types/package.json',
    ];
    for (const dir of [
        'packages/storage/src',
        'packages/storage/scripts',
        'packages/js/src',
        'packages/directory-types/src',
    ]) {
        for (const entry of readdirSync(join(root, dir), {
            recursive: true,
            withFileTypes: true,
        })) {
            if (entry.isDirectory()) continue;
            if (!entry.isFile()) throw new Error('Unexpected migration input');
            files.push(relative(root, join(entry.parentPath, entry.name)));
        }
    }
    const hash = createHash('sha256').update(process.version);
    for (const file of files.sort()) {
        const bytes = readFileSync(join(root, file));
        hash.update(JSON.stringify([file, bytes.length])).update(bytes);
    }
    return hash.digest('hex');
}

function git(cwd: string, ...args: string[]) {
    return execFileSync('git', args, {
        cwd,
        encoding: 'utf8',
        timeout: 5000,
        stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
}

export function migrationProofs(env: NodeJS.ProcessEnv, root: string) {
    const current = env.VERCEL_GIT_COMMIT_SHA;
    const previous = env.VERCEL_GIT_PREVIOUS_SHA;
    const url = env.POSTGRES_URL;
    if (
        !url ||
        !env.VERCEL_PROJECT_ID ||
        !current ||
        !commit.test(current) ||
        git(root, 'rev-parse', 'HEAD') !== current
    )
        return;

    // Read the parent ID from the commit itself, even in a depth-one clone.
    // Git ancestry alone cannot establish that Vercel deployed the parent.
    const parent = git(root, 'cat-file', 'commit', 'HEAD').split('\n')[1];
    const forward =
        previous &&
        commit.test(previous) &&
        current !== previous &&
        parent === `parent ${previous}`;
    const inputs = migrationInputs(root);
    const proof = (sha: string) =>
        createHmac('sha256', url)
            .update(JSON.stringify([key, env.VERCEL_PROJECT_ID, inputs, sha]))
            .digest('hex');
    return {
        expected: forward ? proof(previous) : '',
        next: proof(current),
    };
}

async function evaluate(script: string, args: string[]) {
    const redis = redisFailFastClient('gredice', { timeoutMs: 3000 });
    return redis?.eval(script, [key], args);
}

async function startAttempt(
    env: NodeJS.ProcessEnv,
    root: string,
    execute: typeof evaluate,
) {
    if (
        env.VERCEL !== '1' ||
        env.VERCEL_ENV !== 'production' ||
        env.VERCEL_TARGET_ENV !== 'production' ||
        env.VERCEL_PROJECT_NAME !== 'api' ||
        env.VERCEL_GIT_COMMIT_REF !== 'main' ||
        env.TEST_ENV ||
        env.GREDICE_PREVIEW_DATABASE_MIGRATIONS
    )
        return;
    // Even an unverifiable production checkout can change PostgreSQL. Retire
    // old evidence if possible, but never issue a proof for that checkout.
    let proofs: ReturnType<typeof migrationProofs>;
    try {
        proofs = migrationProofs(env, root);
    } catch {
        console.warn('Could not verify migration inputs.');
    }
    const token = `running:${randomUUID()}`;
    const decision = await execute(begin, [
        proofs?.expected ?? '',
        proofs?.next ?? '',
        token,
    ]);
    if (proofs?.expected && decision === 'reuse') return 'reuse';
    if (decision !== 'run') return;
    console.info('Running full migration checks.', {
        inputsVerified: Boolean(proofs),
        previousDeploymentIsParent: Boolean(proofs?.expected),
    });
    return async (success: boolean) => {
        const recorded = await execute(finish, [
            token,
            success && proofs ? proofs.next : '',
        ]);
        if (success && proofs && recorded === 1)
            console.info('Recorded verified migration inputs.');
    };
}

export async function deployMigrations(
    run: () => number,
    {
        env = process.env,
        root = join(process.cwd(), '../..'),
        execute = evaluate,
    } = {},
) {
    const attempt = await startAttempt(env, root, execute).catch(
        () => undefined,
    );
    if (attempt === 'reuse') {
        console.info(
            'Migration and both readbacks already verified. Skipping PostgreSQL.',
        );
        return 0;
    }
    if (!attempt)
        console.info('Migration evidence unavailable. Running full checks.');
    // Redis is optional. Only the original command determines deployment success.
    const status = run();
    await attempt?.(status === 0).catch(() => {
        console.warn('Could not update migration evidence.');
    });
    return status;
}
