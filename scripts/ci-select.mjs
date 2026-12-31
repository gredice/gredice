import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';

const apps = [
    'www',
    'news',
    'garden',
    'farm',
    'delivery',
    'app',
    'api',
    'storybook',
    'status',
    'desktop',
];
const packageJobs = {
    'packages/storage': 'packages_storage',
    'packages/email': 'packages_email',
    'packages/game': 'packages_game',
    'packages/js': 'packages_game',
    'packages/notifications': 'packages_game',
};

function jobFor(workspace) {
    return (
        packageJobs[workspace] ??
        (workspace.startsWith('apps/') ? 'app_' + workspace.slice(5).replaceAll('-', '_') : null)
    );
}

// Playwright shards by test count. A few software-rendered files dominate the
// runtime, so group them by observed cost and keep a catch-all for new specs.
const slowFiles = [
    ['autumn-prop-wind', 'autumn-season', 'chestnut-steam'],
    ['garden-palette-packets', 'magic-snow-cover'],
    [
        'hedgehog-lifecycle',
        'rain-ripples',
        'squirrel-caching',
        'autumn-photo-prompts',
        'cold-weather',
    ],
    [
        'localized-steam',
        'kestenijada',
        'raised-bed-notification-bubble',
        'pumpkin-trail',
        'rigid-fauna-batches',
        'distant-bird-flocks',
        'leaf-steps',
    ],
];
const filePattern = (files, extension = 'tsx') => `tests/(${files.join('|')})\\.spec\\.${extension}\\b`;
const componentArgs = '--config=playwright.ci-components.config.ts --project=chromium-webgl';
const components = [
    ...slowFiles.map((files) => `--grep=${filePattern(files)}`),
    `--grep-invert=${filePattern(slowFiles.flat())}`,
].map((filter, index, groups) => ({
    name: `webgl components ${index + 1}/${groups.length}`,
    args: `${componentArgs} ${filter}`,
    componentOnly: true,
    timeoutMinutes: 30,
}));

function shards(name, args, count, options = {}) {
    return Array.from({ length: count }, (_, index) => ({
        name: `${name} ${index + 1}/${count}`,
        args: `${args} --shard=${index + 1}/${count}`,
        ...options,
    }));
}

const unit = { name: 'unit', unitScript: 'test:ci:unit' };
// Leave software WebGL on a dedicated single worker. Both route groups
// use the built server and the component groups only need Playwright CT.
const sceneRoutes = filePattern(
    ['entity-grid', 'entity-navigation', 'foliage-preview', 'garden-initial-reveal', 'terrain-details'],
    'ts',
);
const routeArgs = '--config=playwright.routes.config.ts --project=chromium';
const chromium = [
    { name: 'chromium routes', args: `${routeArgs} --grep-invert=${sceneRoutes}` },
    { name: 'webgl routes', args: `${routeArgs} --grep=${sceneRoutes}` },
    ...shards(
        'chromium components',
        '--config=playwright.components.config.ts --reporter=list --workers=2',
        2,
        { componentOnly: true, timeoutMinutes: 20 },
    ),
];
const routes = [
    { name: 'kestenijada route', args: '--config=playwright.kestenijada-route.config.ts' },
    { name: 'pumpkin trail route', args: '--config=playwright.pumpkin-trail-route.config.ts' },
    { name: 'outlet', args: '--project=chromium-webgl-outlet', timeoutMinutes: 25 },
];
// The first job in a build matrix is the only Next.js cache writer.
const allGarden = [
    ...chromium,
    unit,
    ...components,
    ...shards('webgl block options', componentArgs + '-block-options', 3, {
        componentOnly: true,
        timeoutMinutes: 30,
    }),
    ...routes,
];

function gardenMatrix(files) {
    if (!files.length) return allGarden;
    // The profiler runs outside the app. The fauna contract, unlike these
    // helpers, is imported by a browser spec.
    const profiling =
        /^apps\/garden\/scripts\/(?:profile-game-scene|profile-chunk-matrices|compare-game-profile-reports|game-profile-[\w-]+|static-cache-clearance)(?:\.unit)?\.mjs$/;
    if (files.every((file) => profiling.test(file))) return [unit];

    // These sources feed the Next server and regular Chromium tests. The
    // isolated WebGL projects mount game fixtures without that server.
    const appSource =
        /^apps\/garden\/(?:(?:app|components|lib|misc)\/.+\.tsx?|(?:instrumentation|proxy)\.ts|tests\/[\w-]+\.spec\.ts)$/;
    if (files.every((file) => profiling.test(file) || appSource.test(file))) {
        return [...chromium, unit, ...routes];
    }
    return allGarden;
}

export function selectJobs({ event, filters, workspaces, typeConsumers = [], files = [] }) {
    const selected = new Set(filters);
    const full =
        event === 'workflow_dispatch' ||
        selected.has('full_ci') ||
        (selected.has('lockfile') && !workspaces);
    for (const workspace of workspaces ?? []) {
        const job = jobFor(workspace);
        if (job) selected.add(job);
        if (workspace === 'apps/garden') selected.add('garden_profile');
    }

    // The admin app intentionally skips build type errors. Keep its established suite.
    if (typeConsumers.includes('apps/app')) selected.add('app_app');
    const jobs = [
        ...apps.map((app) => 'app_' + app),
        'app_garden_android',
        'app_delivery_android',
        ...new Set(Object.values(packageJobs)),
        'garden_profile',
    ];
    const outputs = Object.fromEntries(jobs.map((job) => [job, full || selected.has(job)]));
    return {
        ...outputs,
        plugin_package: event === 'workflow_dispatch' || selected.has('plugin_package'),
        api_typecheck: full ? [] : typeConsumers.filter((path) => !selected.has(jobFor(path))),
        lint_apps: apps.filter((app) => outputs['app_' + app]),
        garden_matrix: gardenMatrix(full || selected.has('lockfile') ? [] : files),
    };
}

function changedPaths() {
    // The PR checkout is a merge commit. Include both sides of renames.
    try {
        return execFileSync(
            'git',
            ['diff', '--no-renames', '--name-only', '-z', 'HEAD^1', 'HEAD', '--'],
            { encoding: 'utf8' },
        )
            .split('\0')
            .filter(Boolean);
    } catch {
        console.warn('Cannot scope Garden changes. Running the complete suite.');
        return [];
    }
}

if (import.meta.main) {
    const event = process.env.GITHUB_EVENT_NAME;
    const filters = JSON.parse(process.env.PATH_FILTERS);
    const files = event === 'pull_request' && filters.includes('app_garden') ? changedPaths() : [];
    const result = selectJobs({
        event,
        filters,
        files,
        workspaces: JSON.parse(process.env.WORKSPACES || 'null'),
        typeConsumers: JSON.parse(process.env.TYPECHECK || '[]'),
    });
    const output = Object.entries(result)
        .map(([name, value]) => `${name}=${JSON.stringify(value)}`)
        .join('\n');
    console.log(output);
    appendFileSync(process.env.GITHUB_OUTPUT, output + '\n');
}
