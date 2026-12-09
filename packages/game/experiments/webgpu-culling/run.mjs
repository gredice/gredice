import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStaticPacketCuller } from '../../src/scene/webgpu/staticPacketCuller.mjs';
import { staticPacketCullShader } from '../../src/scene/webgpu/staticPacketCullShader.mjs';
import { createDepthWitness } from './depth-witness.mjs';
import {
    captureStaticPacketFixture,
    installSceneProbe,
} from './garden-fixture.mjs';
import { installCullingPrototype } from './page-probe.mjs';

const [origin, ...flags] = process.argv.slice(2);
if (!origin) {
    throw new Error(
        'Usage: node run.mjs <Garden URL> [--smoke|--confirmation]',
    );
}
const repo = fileURLToPath(new URL('../../../../', import.meta.url));
const require = createRequire(join(repo, 'apps/garden/package.json'));
const { chromium } = require('@playwright/test');
const source = fileURLToPath(new URL('.', import.meta.url));
const out = join(source, '.output');
await mkdir(out, { recursive: true });
const smoke = flags.includes('--smoke');
const browser = await chromium.launch({
    args: [
        '--use-gl=angle',
        '--use-angle=metal',
        '--enable-unsafe-webgpu',
        '--disable-background-timer-throttling',
        '--disable-backgrounding-occluded-windows',
        '--disable-renderer-backgrounding',
    ],
});
const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
});
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().includes('status of 401'))
        errors.push(message.text());
});
const report = { chromium: browser.version(), errors, runs: [] };
const confirmation = flags.includes('--confirmation');
const output = join(
    out,
    smoke ? 'smoke.json' : confirmation ? 'confirmation.json' : 'results.json',
);
const save = () => writeFile(output, JSON.stringify(report, null, 2));
try {
    await page.addInitScript(installSceneProbe);
    for (const helper of [
        captureStaticPacketFixture,
        createDepthWitness,
        createStaticPacketCuller,
    ]) {
        await page.addInitScript({
            content: `globalThis.${helper.name} = ${helper.toString()};`,
        });
    }
    const url = new URL(
        '/debug/profile/game?mode=details&profile=dense&quality=medium&controls=1&cameraProfile=1&staticSceneCache=legacy&fixedTimeSeconds=0',
        origin,
    );
    await page.goto(url.href, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(
        () =>
            globalThis.gardenRoot?.() &&
            globalThis.__grediceGameProfile?.profileGardenBlockCount === 661,
        null,
        { timeout: 30000 },
    );
    await page.waitForTimeout(4500);
    const depthCode = await readFile(join(source, 'depth.wgsl'), 'utf8');
    report.fixture = await page.evaluate(installCullingPrototype, {
        cullCode: staticPacketCullShader,
        depthCode,
    });
    console.log(JSON.stringify(report.fixture));
    await save();
    report.parity = await page.evaluate(() =>
        globalThis.__webgpuCulling.parity(),
    );
    report.shadowReuse = await page.evaluate(() =>
        globalThis.__webgpuCulling.verifyShadowReuse(),
    );
    const mismatches = report.parity.reduce(
        (n, pose) => n + pose.mismatches.length,
        0,
    );
    const pickingFailures = report.parity.filter(
        (pose) => !pose.pickMatches || pose.uploadedPickMatches === false,
    ).length;
    console.log(
        'Draw differences:',
        mismatches,
        'Picking failures:',
        pickingFailures,
    );
    for (const row of report.parity[0].depths) {
        if (!row.thumbnail) continue;
        await writeFile(
            join(out, `depth-${row.pass}.png`),
            Buffer.from(row.thumbnail, 'base64'),
        );
        delete row.thumbnail;
    }
    await save();

    const modes = [
        'webgl-cull',
        'webgl-plan',
        'webgpu-compute',
        'webgpu-compute-draw',
        'webgl-cull-main',
        'webgpu-compute-main',
    ];
    for (const mode of modes)
        await page.evaluate(
            ({ mode }) => globalThis.__webgpuCulling.benchmark(mode, 120),
            { mode },
        );
    for (let index = 0; index < (smoke ? 1 : 7); index++) {
        const order =
            (index + Number(confirmation)) % 2 === 0
                ? modes
                : [...modes].reverse();
        for (const mode of order) {
            const run = await page.evaluate(
                ({ mode, frames }) =>
                    globalThis.__webgpuCulling.benchmark(mode, frames),
                { mode, frames: smoke ? 120 : 480 },
            );
            report.runs.push({ index, ...run });
            console.log(
                index + 1,
                mode,
                (
                    run.batches.reduce((a, b) => a + b, 0) / run.batches.length
                ).toFixed(4),
            );
            await save();
        }
    }
    const depthMismatch = report.parity.some((pose) =>
        pose.depths.some((row) => row.differences > 0 || row.covered === 0),
    );
    if (mismatches || depthMismatch || pickingFailures || errors.length)
        process.exitCode = 1;
} catch (error) {
    report.failure = error.stack;
    await save();
    console.error(error);
    process.exitCode = 1;
} finally {
    try {
        await page.evaluate(() => globalThis.__webgpuCulling?.destroy());
    } finally {
        await browser.close();
    }
}
