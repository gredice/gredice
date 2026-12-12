import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { globSync } from 'node:fs';
import { matchesGlob, normalize } from 'node:path';

const [, , workspace, ...patterns] = process.argv;
const suites = {
    api: {
        files: 'lib/**/*.node.spec.ts',
        flags: [
            '--experimental-test-module-mocks',
            '--conditions=react-server',
        ],
    },
    game: {
        files: 'src/**/*.unit.ts',
        flags: ['--import', './scripts/register-test-assets.mjs'],
    },
};
const suite = suites[workspace];
if (!Object.hasOwn(suites, workspace)) {
    throw new Error('Run pnpm --filter <@gredice/game|api> unit [files...]');
}

// A missing glob normally passes with zero tests. Check each selector, even
// when another one matches, and run overlapping selections only once.
const files = globSync(suite.files).sort();
const selected = new Set();
for (const pattern of patterns.length ? patterns : [suite.files]) {
    const selector = normalize(pattern);
    const matches = files.filter(
        (file) => file === selector || matchesGlob(file, selector),
    );
    if (!matches.length) {
        console.error(
            `No ${workspace} unit tests matched ${pattern} (${suite.files})`,
        );
        process.exit(1);
    }
    for (const file of matches) selected.add(file);
}

async function test(paths, flags = []) {
    if (!paths.length) return;
    const reporter = patterns.length
        ? []
        : ['--test-reporter=../../scripts/unit-summary.mjs'];
    const child = spawn(
        process.execPath,
        [
            '--import',
            'tsx',
            ...suite.flags,
            '--test',
            ...reporter,
            ...flags,
            ...paths,
        ],
        { stdio: 'inherit' },
    );
    const [code] = await once(child, 'close');
    if (code !== 0) process.exitCode = 1;
}

// Focused runs and API module mocks always get a fresh process per file.
if (workspace === 'game' && !patterns.length) {
    // Separate React renderers, module hooks and global Three shader patches.
    // Run the CPU-heavy geometry checks alongside the shared process.
    const isolated = new Set(
        [
            'src/controls/useHudPlacementPreview.unit.ts',
            'src/entities/avatar/useGardenAvatarAsset.unit.ts',
            'src/entities/helpers/WeatheredEntityPart.unit.ts',
            'src/scene/litSurfaceShaderChunks.unit.ts',
            'src/data/mulchAssets.unit.ts',
        ].map((file) => normalize(file)),
    );
    const separate = files.filter((file) => isolated.has(file));
    const shared = files.filter((file) => !isolated.has(file));
    console.log(
        `Game units: ${shared.length} shared files, ${separate.length} isolated`,
    );
    await Promise.all([
        test(separate),
        test(shared, ['--test-isolation=none']),
    ]);
} else {
    await test([...selected]);
}
