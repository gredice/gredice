import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { kestenijadaItems } from '@gredice/js/kestenijada';
import { getLocalSandboxBlockData } from '../../../packages/game/src/localSandboxBlockData';
import { KestenijadaFixture } from '../../../packages/game/tests/KestenijadaFixture';
import { expect as baseExpect, test } from './webglComponentTest';

// Software WebGL can need extra time to load the scene and switch lighting.
// Keep the ordinary project aligned with the dedicated functional suite.
test.setTimeout(120000);
const expect = baseExpect.configure({ timeout: 60000 });
const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
function captureSource() {
    const git = (...args: string[]) =>
        execFileSync('git', args, {
            cwd: repositoryRoot,
            encoding: 'utf8',
        }).trim();
    const status = git(
        'status',
        '--porcelain',
        '--untracked-files=all',
        '--',
        '.',
        ':(exclude)docs/kestenijada-2026',
        ':(exclude)docs/autumn-arrangements-2026',
        ':(exclude)apps/garden/public/assets/arrangements',
    );
    expect(status, 'Commit capture inputs before generation.').toBe('');
    return {
        commit: git('rev-parse', 'HEAD'),
        tree: git('rev-parse', 'HEAD^{tree}'),
        status,
    };
}

const offers = getLocalSandboxBlockData()
    .filter((row) =>
        kestenijadaItems.some((item) => item.name === row.information.name),
    )
    .map((row, i) => ({ ...row, id: 900 + i, prices: { sunflowers: 10 } }));
test.beforeEach(async ({ page }) => {
    page.on('pageerror', (error) => console.error(error.message));
    await page.route('**/api/directories/entities/block**', (route) =>
        route.fulfill({ json: { items: offers, nextCursor: null } }),
    );
    await page.route('**/assets/**', (route) => {
        const url = new URL(route.request().url());
        return ['localhost', '127.0.0.1'].includes(url.hostname)
            ? route.continue()
            : route.abort();
    });
});
for (const phase of ['Dan', 'Sumrak', 'Noć'])
    test(`authored ${phase} view shows all five decorations, exact geometry and scenery without private requests`, async ({
        mount,
        page,
    }, info) => {
        const source = captureSource();
        const requests: string[] = [];
        page.on('request', (r) => requests.push(r.url()));
        const fixture = await mount(<KestenijadaFixture />);
        await expect(fixture).toHaveAttribute('data-ready', /.+/);
        if (phase !== 'Dan') {
            await page
                .getByRole('button', { name: phase, exact: true })
                .click();
            await expect(
                page.getByRole('button', { name: phase, exact: true }),
            ).toHaveAttribute('aria-pressed', 'true');
            await page.waitForTimeout(1500);
        }
        const data = JSON.parse(
            (await fixture.getAttribute('data-ready')) || '{}',
        );
        expect(data.geometry).toHaveLength(5);
        for (const item of data.geometry) {
            expect(item.meshes).toBeGreaterThan(0);
            expect(item.screen.minX).toBeGreaterThan(0);
            expect(item.screen.minY).toBeGreaterThan(0);
            expect(item.screen.maxX).toBeLessThan(data.width);
            expect(item.screen.maxY).toBeLessThan(data.height);
        }
        await expect(
            page.getByRole('heading', { name: 'Kolekcija Kestenijada' }),
        ).toBeVisible();
        await expect(
            page.getByRole('link', { name: /Pogledaj ponudu:/ }),
        ).toHaveCount(5);
        expect(
            requests.filter((url) =>
                /auth\/|accounts\/|gardens\/|presence/.test(url),
            ),
        ).toEqual([]);
        await info.attach(`kestenijada-${phase}.png`, {
            body: await page.locator('[data-kestenijada-scene]').screenshot({
                path: info.outputPath(`kestenijada-${phase}.png`),
            }),
            contentType: 'image/png',
        });
        await writeFile(
            info.outputPath(`kestenijada-${phase}.json`),
            JSON.stringify({ ...data, source }, null, 2),
        );
        await info.attach(`kestenijada-${phase}.json`, {
            body: JSON.stringify({ ...data, source }, null, 2),
            contentType: 'application/json',
        });
    });
test('mobile low/reduced-motion/weather-disabled view remains complete and directory retry does not invent offers', async ({
    mount,
    page,
}, info) => {
    const source = captureSource();
    await page.setViewportSize({ width: 390, height: 1000 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    let failed = true;
    await page.route('**/api/directories/entities/block**', (route) =>
        failed
            ? route.fulfill({ status: 503, json: { error: 'unavailable' } })
            : route.fulfill({ json: { items: offers, nextCursor: null } }),
    );
    const fixture = await mount(<KestenijadaFixture />);
    await expect(fixture).toHaveAttribute('data-ready', /.+/);
    await expect(page.getByRole('alert')).toContainText('Ponudu trenutačno');
    await expect(
        page.getByRole('link', { name: /Pogledaj ponudu:/ }),
    ).toHaveCount(0);
    failed = false;
    await page.getByRole('button', { name: 'Pokušaj ponovno' }).click();
    await expect(
        page.getByRole('link', { name: /Pogledaj ponudu:/ }),
    ).toHaveCount(5);
    const data = JSON.parse((await fixture.getAttribute('data-ready')) || '{}');
    expect(data.width).toBeLessThan(390);
    for (const item of data.geometry) {
        expect(item.screen.minX).toBeGreaterThan(0);
        expect(item.screen.minY).toBeGreaterThan(0);
        expect(item.screen.maxX).toBeLessThan(data.width);
        expect(item.screen.maxY).toBeLessThan(data.height);
    }
    await writeFile(
        info.outputPath('kestenijada-mobile-low.json'),
        JSON.stringify({ ...data, source }, null, 2),
    );
    await info.attach('kestenijada-mobile-low.png', {
        body: await page.locator('[data-kestenijada-scene]').screenshot({
            path: info.outputPath('kestenijada-mobile-low.png'),
        }),
        contentType: 'image/png',
    });
});
test('an unavailable cart leaves four individual offers and hides the collection', async ({
    mount,
    page,
}) => {
    const items = offers.filter(
        (row) => row.information.name !== 'ChestnutRoastingCart',
    );
    await page.route('**/api/directories/entities/block**', (route) =>
        route.fulfill({ json: { items, nextCursor: null } }),
    );
    await mount(<KestenijadaFixture />);
    await expect(
        page.getByRole('link', { name: /Pogledaj ponudu:/ }),
    ).toHaveCount(4);
    await expect(page.getByText('Trenutačno nije u ponudi')).toHaveCount(1);
    await expect(
        page.getByRole('heading', { name: 'Kolekcija Kestenijada' }),
    ).toHaveCount(0);
    await expect(
        page.getByText('Primjer uređenja za inspiraciju.'),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Trenutak uz kestene' }),
    ).toHaveCount(0);
});

test('the public sample shares only its canonical link and never starts a photo capture', async ({
    mount,
    page,
}) => {
    const unexpected: string[] = [];
    page.on('request', (request) => {
        const { pathname } = new URL(request.url());
        if (
            !['GET', 'HEAD'].includes(request.method()) ||
            (pathname.includes('/api/') &&
                !pathname.endsWith('/directories/entities/block'))
        )
            unexpected.push(pathname);
    });
    await page.evaluate(() => {
        history.replaceState(null, '', '?garden=private-test#visitor');
        Object.defineProperty(navigator, 'share', {
            value: async (data: ShareData) => {
                document.documentElement.dataset.shared = JSON.stringify(data);
            },
        });
    });
    const fixture = await mount(<KestenijadaFixture />);
    await expect(fixture).toHaveAttribute('data-ready', /.+/);
    await expect(
        page.getByRole('link', { name: /Pogledaj ponudu:/ }),
    ).toHaveCount(5);
    await expect(
        page.getByText('Primjer uređenja za inspiraciju.'),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Trenutak uz kestene' }),
    ).toHaveCount(0);
    await expect(page.locator('a[download]')).toHaveCount(0);
    expect(
        await page.evaluate(() => document.documentElement.dataset.shared),
    ).toBeUndefined();
    await page.getByRole('button', { name: 'Podijeli primjer' }).click();
    expect(
        await page.evaluate(() =>
            JSON.parse(document.documentElement.dataset.shared ?? 'null'),
        ),
    ).toEqual({
        title: 'Kestenijada | Gredice',
        url: 'https://vrt.gredice.com/kestenijada',
    });
    expect(unexpected).toEqual([]);
});

test('clipboard fallback copies only the public link after an explicit click', async ({
    mount,
    page,
}) => {
    await page.evaluate(() => {
        history.replaceState(null, '', '?account=private-test#visitor');
        Object.defineProperty(navigator, 'share', { value: undefined });
        Object.defineProperty(navigator, 'clipboard', {
            value: {
                writeText: async (url: string) => {
                    document.documentElement.dataset.copied = url;
                },
            },
        });
    });
    await mount(<KestenijadaFixture />);
    const copied = () =>
        page.evaluate(() => document.documentElement.dataset.copied);
    expect(await copied()).toBeUndefined();
    await page.getByRole('button', { name: 'Podijeli primjer' }).click();
    await expect(page.getByText('Poveznica je kopirana.')).toBeVisible();
    expect(await copied()).toBe('https://vrt.gredice.com/kestenijada');
});

test('night-only offers follow the shop clock independently of preview lighting', async ({
    mount,
    page,
}) => {
    await page.clock.install();
    const items = offers.map((row) =>
        row.information.name === 'WoodenHandLantern'
            ? {
                  ...row,
                  attributes: { ...row.attributes, nightOnlyPurchase: true },
              }
            : row,
    );
    await page.route('**/api/directories/entities/block**', (route) =>
        route.fulfill({ json: { items, nextCursor: null } }),
    );
    await mount(<KestenijadaFixture />);
    const links = page.getByRole('link', { name: /Pogledaj ponudu:/ });
    await expect(links).toHaveCount(4);
    const night = page.getByRole('button', { name: 'Noć', exact: true });
    await night.click();
    await expect(night).toHaveAttribute('aria-pressed', 'true');
    await expect(links).toHaveCount(4);
    await expect(page.getByText('Trenutačno nije u ponudi')).toHaveCount(1);
    await page.getByRole('button', { name: 'Dan', exact: true }).click();
    await page.clock.fastForward('12:00:00');
    await expect(links).toHaveCount(5);
    await expect(page.getByText('Trenutačno nije u ponudi')).toHaveCount(0);
});
