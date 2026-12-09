import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const repositoryFiles = new Set([
    'AGENTS.md',
    'CODE_OF_CONDUCT.md',
    'CONTRIBUTING.md',
    'DESIGN.md',
    'FRONTEND.md',
    'GAME_ART.md',
    'GAME_UI.md',
    'PRODUCT_SENSE.md',
    'QUALITY_SCORE.md',
    'README.md',
    'RELIABILITY.md',
    'SECURITY.md',
    'SEO.md',
    'WORKSPACE.md',
    'renovate.json',
]);
const ciWorkflows = new Set([
    '.github/workflows/ci.yml',
    '.github/workflows/nextjs_ci_reusable.yml',
    '.github/workflows/storybook-production.yml',
]);
const gitProjects = new Set([
    'api',
    'app',
    'delivery',
    'farm',
    'garden',
    'news',
    'status',
    'www',
]);
const operationCoverProjects = new Set(['app', 'garden', 'news']);
const commitHash = /^[a-f0-9]{40}$/;

function run(command, args) {
    return execFileSync(command, args, {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 20_000,
    });
}

function readManifest(path) {
    return JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
}

function isRepositoryOnly(path) {
    return (
        repositoryFiles.has(path) ||
        (/^(docs\/|\.agents\/skills\/)/.test(path) && path.endsWith('.md'))
    );
}

function shouldSkip(project, liveCommit, requestedCommit) {
    const storybook = project === 'storybook';
    if (
        !storybook &&
        (!gitProjects.has(project) ||
            process.env.VERCEL_ENV !== 'production' ||
            process.env.VERCEL_GIT_COMMIT_REF !== 'main')
    ) {
        return false;
    }

    const base = storybook ? liveCommit : process.env.VERCEL_GIT_PREVIOUS_SHA;
    const head = storybook
        ? requestedCommit
        : process.env.VERCEL_GIT_COMMIT_SHA;
    if (
        !commitHash.test(base ?? '') ||
        !commitHash.test(head ?? '') ||
        base === head ||
        run('git', ['rev-parse', 'HEAD']).trim() !== head
    ) {
        return false;
    }

    run('git', ['merge-base', '--is-ancestor', base, head]);
    const changed = run('git', [
        'diff',
        '--no-renames',
        '--name-only',
        '-z',
        base,
        head,
        '--',
    ])
        .split('\0')
        .filter(Boolean);
    const ignored = storybook
        ? isRepositoryOnly
        : (path) => isRepositoryOnly(path) || ciWorkflows.has(path);
    if (changed.length === 0 || !changed.some(ignored)) return false;
    const remaining = changed.filter((path) => !ignored(path));
    if (remaining.length === 0) return true;
    if (storybook) return false;
    if (
        operationCoverProjects.has(project) &&
        remaining.some((path) =>
            path.startsWith('apps/www/public/assets/operation-icons/'),
        )
    ) {
        return false;
    }

    // Let Vercel handle unknown repository inputs. Turbo can scope workspace changes.
    const workspaces = new Set();
    for (const path of remaining) {
        const match = /^(apps|packages)\/([^/]+)\//.exec(path);
        if (!match) return false;
        workspaces.add(`${match[1]}/${match[2]}`);
    }
    for (const workspace of workspaces) {
        if (
            !existsSync(
                new URL(`../${workspace}/package.json`, import.meta.url),
            )
        ) {
            return false;
        }
    }

    const name = readManifest(`../apps/${project}/package.json`).name;
    const version = readManifest('../package.json').devDependencies?.turbo;
    if (name !== project || !/^\d+\.\d+\.\d+$/.test(version ?? ''))
        return false;

    const result = JSON.parse(
        run('npx', [
            '--yes',
            `--package=turbo@${version}`,
            'turbo',
            '--skip-infer',
            '--no-update-notifier',
            'query',
            'affected',
            '--base',
            base,
            '--head',
            head,
            '--packages',
            name,
        ]),
    );
    const affected = result.data?.affectedPackages;
    return (
        !result.errors && affected?.length === 0 && affected.items?.length === 0
    );
}

const [, , project, liveCommit, requestedCommit] = process.argv;
let skip = false;
try {
    skip = shouldSkip(project, liveCommit, requestedCommit);
} catch {
    console.log('Could not verify the deployment diff. Proceeding.');
}

console.log(
    skip
        ? 'No deployment inputs changed. Skipping.'
        : 'Proceeding with deployment.',
);
process.exitCode = skip ? 0 : 1;
