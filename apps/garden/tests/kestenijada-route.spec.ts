import { readFile } from 'node:fs/promises';
import { kestenijadaItems } from '@gredice/js/kestenijada';
import { getLocalSandboxBlockData } from '../../../packages/game/src/localSandboxBlockData';
import { expect, test } from './gardenRouteTest';

// Match chromium-webgl-outlet's functional startup bound for cold game imports
// and software WebGL initialization.
const canvasStartupTimeout = 30_000;

const offers = getLocalSandboxBlockData()
    .filter((row) =>
        kestenijadaItems.some((item) => item.name === row.information.name),
    )
    .map((row, i) => ({ ...row, id: 900 + i, prices: { sunflowers: 10 } }));

test.afterEach(async () => {
    // HTTP 200 and a rendered page can hide a failed runtime prerender pass.
    const serverLog = await readFile(
        '.next/kestenijada-route-server.log',
        'utf8',
    );
    expect(serverLog).not.toMatch(/Error: Route "\/"|while prerendering/);
    expect(serverLog).not.toContain(
        'Unexpected server-side block directory read',
    );
});

for (const signedIn of [false, true]) {
    test(`homepage prerenders and renders for a signed-${signedIn ? 'in' : 'out'} visitor`, async ({
        page,
    }) => {
        const pageErrors: string[] = [];
        const privateRequests: string[] = [];
        page.on('pageerror', (error) => pageErrors.push(error.message));
        const discoveryLink = page.locator('a[href="/kestenijada"]');
        const user = {
            id: 'prerender-test-user',
            userName: 'prerender-test-user',
            displayName: 'Test vrtlar',
            isTemporary: false,
            createdAt: '2026-01-01T00:00:00Z',
            birthday: null,
            birthdayLastRewardAt: null,
            birthdayLastUpdatedAt: null,
        };
        const garden = {
            id: 1,
            name: 'Testni vrt',
            isPublic: false,
            isSandbox: false,
            backgroundPalette: 'current',
            createdAt: user.createdAt,
            updatedAt: user.createdAt,
            latitude: 45.739,
            longitude: 16.572,
            raisedBeds: [],
            stacks: {},
        };
        await page.route('**/api/gredice/**', (route) => {
            const path = new URL(route.request().url()).pathname;
            if (path.includes('/directories/entities/block'))
                return route.fulfill({
                    json: {
                        items: getLocalSandboxBlockData(),
                        nextCursor: null,
                    },
                });
            if (path.includes('/directories/'))
                return route.fulfill({ json: { items: [], nextCursor: null } });
            if (path.endsWith('/data/weather/now'))
                return route.fulfill({
                    json: { cloudy: 0, temperature: 15, windSpeed: 0 },
                });
            if (path.endsWith('/data/weather/history/range'))
                return route.fulfill({ json: { from: null, to: null } });
            if (path.includes('/data/weather'))
                return route.fulfill({ json: { items: [], nextCursor: null } });
            privateRequests.push(path);
            if (path.endsWith('/auth/current-claims'))
                return route.fulfill({
                    status: signedIn ? 200 : 401,
                    json: signedIn ? user : { error: 'Unauthorized' },
                });
            if (path.endsWith('/users/current'))
                return route.fulfill({ json: user });
            if (path.endsWith('/api/gardens'))
                return route.fulfill({
                    json: { items: [garden], nextCursor: null },
                });
            if (path.endsWith('/api/gardens/selected'))
                return route.fulfill({ json: garden });
            if (path.endsWith('/accounts/gardens'))
                return route.fulfill({ json: { items: [], nextCursor: null } });
            if (path.endsWith('/accounts/current'))
                return route.fulfill({ status: 404, json: {} });
            return route.fulfill({
                status: 404,
                json: { error: 'Unavailable fixture' },
            });
        });

        const response = await page.goto('/');
        expect(response?.status()).toBe(200);
        await expect
            .poll(() =>
                privateRequests.some((path) =>
                    path.endsWith('/auth/current-claims'),
                ),
            )
            .toBe(true);
        // The garden name appears in the HUD after the WebGL scene mounts.
        await expect(page.locator('canvas')).toBeVisible({
            timeout: canvasStartupTimeout,
        });
        if (signedIn) {
            await expect(
                page.getByRole('button', { name: 'Testni vrt', exact: true }),
            ).toBeVisible();
            await expect(
                page.getByRole('dialog', { name: 'Prijava', exact: true }),
            ).toHaveCount(0);
            await expect
                .poll(() =>
                    privateRequests.some((path) =>
                        path.endsWith('/api/gardens'),
                    ),
                )
                .toBe(true);
        } else {
            await expect(
                page.getByRole('dialog', { name: 'Prijava', exact: true }),
            ).toBeVisible();
            await expect(
                page.getByRole('button', {
                    name: 'Nastavi kao gost',
                    exact: true,
                }),
            ).toBeVisible();
            await expect(
                page.getByRole('button', { name: 'Testni vrt', exact: true }),
            ).toHaveCount(0);
        }
        await expect(discoveryLink).toHaveCount(0);
        await expect(
            page.getByRole('button', {
                name: /Paketi za vrt|Jesenski album/,
                includeHidden: true,
            }),
        ).toHaveCount(0);
        expect(
            privateRequests.filter((path) =>
                /\/(garden-pack|autumn-activity)/.test(path),
            ),
        ).toEqual([]);
        await page.reload();
        await expect(discoveryLink).toHaveCount(0);
        expect(pageErrors).toEqual([]);
    });
}

test('direct public route and real Link transition fence private reads while preserving authenticated routes', async ({
    page,
}, testInfo) => {
    // The canvas, guest bootstrap and transition waits below each allow
    // canvasStartupTimeout for software WebGL, so give them twice the
    // config's 60 s.
    test.setTimeout(120_000);
    const privateRequests: string[] = [];
    const temporaryAccountRequests: string[] = [];
    const modelOrigins: string[] = [];
    const guest = {
        id: 'kestenijada-test-guest',
        userName: 'Test visitor',
        displayName: 'Test visitor',
        isTemporary: true,
        createdAt: '2026-01-01T00:00:00Z',
        avatarUrl: null,
        birthday: null,
        birthdayLastRewardAt: null,
        birthdayLastUpdatedAt: null,
    };
    let temporaryAccountCreated = false;
    const guestReads = Promise.withResolvers<void>();
    let heldRequests = 0;
    page.on('request', (request) => {
        if (new URL(request.url()).pathname.startsWith('/assets/models/'))
            modelOrigins.push(new URL(request.url()).origin);
    });
    page.on('pageerror', (error) => console.error(error.message));
    await page.route('**/api/gredice/**', async (route) => {
        const url = route.request().url();
        const { pathname } = new URL(url);
        // Count account creations as they arrive, before any hold.
        if (pathname.endsWith('/api/auth/temporary'))
            temporaryAccountRequests.push(route.request().method());
        // Once the account exists, every read but its claims waits until the
        // guest bootstrap UI has closed (see below).
        if (temporaryAccountCreated && !url.includes('/auth/current-claims')) {
            heldRequests += 1;
            await guestReads.promise;
            heldRequests -= 1;
        }
        if (url.includes('/directories/entities/block'))
            return route.fulfill({ json: { items: offers, nextCursor: null } });
        if (url.includes('/directories/'))
            return route.fulfill({ json: { items: [], nextCursor: null } });
        if (url.endsWith('/data/weather/now'))
            return route.fulfill({
                json: {
                    cloudy: 0,
                    foggy: 0,
                    temperature: 15,
                    rainy: 0,
                    snowy: 0,
                    windSpeed: 0,
                },
            });
        if (url.endsWith('/data/weather/history/range'))
            return route.fulfill({ json: { from: null, to: null } });
        if (url.includes('/data/weather'))
            return route.fulfill({ json: { items: [], nextCursor: null } });
        privateRequests.push(url);
        if (url.endsWith('/api/auth/temporary')) {
            temporaryAccountCreated = true;
            return route.fulfill({ status: 201, json: {} });
        }
        if (url.includes('/auth/current-claims')) {
            if (temporaryAccountCreated) return route.fulfill({ json: guest });
            return route.fulfill({
                status: 401,
                json: { error: 'Unauthorized test visitor' },
            });
        }
        if (pathname.endsWith('/api/auth/last-login'))
            return route.fulfill({ json: {} });
        // Home may render its private scene after guest bootstrap. Keep its
        // empty garden list valid rather than returning an error object as data.
        if (url.endsWith('/api/gardens'))
            return route.fulfill({ json: { items: [], nextCursor: null } });
        if (url.endsWith('/api/accounts/gardens'))
            return route.fulfill({ json: { items: [], nextCursor: null } });
        if (temporaryAccountCreated) {
            if (pathname.endsWith('/api/users/current'))
                return route.fulfill({ json: guest });
            if (pathname.endsWith('/api/accounts/current'))
                return route.fulfill({
                    json: { id: 'guest-account', name: 'Test visitor' },
                });
            if (pathname.endsWith('/api/accounts/current/sunflowers'))
                return route.fulfill({
                    json: { amount: 0, items: [], nextCursor: null },
                });
            if (pathname.endsWith('/api/accounts/current/tutorial-checklist'))
                return route.fulfill({
                    json: {
                        groups: [],
                        totals: {
                            availableSunflowers: 0,
                            claimableCount: 0,
                            completedCount: 0,
                            earnedSunflowers: 0,
                            totalCount: 0,
                        },
                    },
                });
            if (/\/api\/gardens\/selected\/operations$/u.test(pathname))
                return route.fulfill({
                    json: { items: [], nextCursor: null, total: 0 },
                });
        }
        if (pathname.endsWith('/api/accounts/current'))
            return route.fulfill({ status: 404, json: {} });
        return route.fulfill({
            status: 403,
            json: { error: 'test account unavailable' },
        });
    });
    await page.goto('/kestenijada');
    await expect(
        page.getByRole('heading', { name: 'Kestenijada', exact: true }),
    ).toBeVisible();
    await expect(page.locator('canvas')).toBeVisible({
        timeout: canvasStartupTimeout,
    });
    await expect(
        page.getByRole('link', { name: /Pogledaj ponudu:/ }),
    ).toHaveCount(5);
    expect(privateRequests).toEqual([]);
    await expect.poll(() => modelOrigins.length).toBeGreaterThan(0);
    expect([...new Set(modelOrigins)]).toEqual([new URL(page.url()).origin]);
    await expect(
        page.getByText('Primjer uređenja za inspiraciju.'),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Podijeli primjer' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Trenutak uz kestene' }),
    ).toHaveCount(0);
    const timeOrigin = await page.evaluate(() => performance.timeOrigin);
    const [signedOutClaims] = await Promise.all([
        page.waitForResponse('**/api/gredice/api/auth/current-claims'),
        page.getByRole('link', { name: 'Otvori vrt', exact: true }).click(),
    ]);
    await expect(page).toHaveURL(/\/$/);
    expect(signedOutClaims.status()).toBe(401);
    const guestBootstrapUi = page
        .getByRole('dialog', { name: 'Prijava', exact: true })
        .or(page.getByText('Pripremamo tvoj vrt...', { exact: true }))
        .filter({ visible: true });
    // Choose once the signed-out preview scene is up behind the dialog, as a
    // player would.
    await expect(page.locator('canvas')).toBeVisible({
        timeout: canvasStartupTimeout,
    });
    // The guest bootstrap UI closes once the new account's claims are known.
    // Every other read (the private garden list, the queries the bootstrap
    // refetches) is held until then, so a UI that waited for any of them
    // would never close. This pins what the UI waits for rather than a
    // wall-clock bound. The preview paces its frames to the GPU and is
    // dropped when the account is requested, so on CI's software WebGL its
    // startup no longer holds the claims response for seconds (#5927), but
    // a stalled GPU still can. The 30 s timeout is an observation window for
    // that stall, not a UX budget. The close time is logged and annotated so
    // a slower bootstrap stays visible.
    const [guestGardens] = await Promise.all([
        page.waitForResponse('**/api/gredice/api/gardens'),
        page
            .waitForResponse('**/api/gredice/api/auth/temporary')
            .then(async (response) => {
                try {
                    expect(response.request().method()).toBe('POST');
                    expect(response.status()).toBe(201);
                    const accountCreatedAt = Date.now();
                    await expect(guestBootstrapUi).toHaveCount(0, {
                        timeout: canvasStartupTimeout,
                    });
                    const closed = `${(Date.now() - accountCreatedAt).toString()} ms after the 201, with ${heldRequests.toString()} requests held`;
                    testInfo.annotations.push({
                        type: 'guest bootstrap UI closed',
                        description: closed,
                    });
                    console.log(`Guest bootstrap UI closed ${closed}`);
                } finally {
                    guestReads.resolve();
                }
            }),
        page
            .getByRole('button', { name: 'Nastavi kao gost', exact: true })
            .click(),
    ]);
    expect(temporaryAccountCreated).toBe(true);
    expect(guestGardens.request().method()).toBe('GET');
    expect(guestGardens.ok()).toBe(true);
    await expect(
        page.getByText('Nismo uspjeli pripremiti privremeni vrt.'),
    ).toHaveCount(0);
    await expect(page.locator('a[href="/kestenijada"]:visible')).toHaveCount(0);
    await page.goBack();
    // The private home scene starts software WebGL as the guest settles, and
    // the transition commits only once that main-thread work yields.
    await expect(page).toHaveURL(/\/kestenijada$/, {
        timeout: canvasStartupTimeout,
    });
    await expect(
        page.getByRole('heading', { name: 'Kestenijada', exact: true }),
    ).toBeVisible({ timeout: canvasStartupTimeout });
    const publicMounted = privateRequests.length;
    await page.waitForTimeout(1500);
    expect(privateRequests.slice(publicMounted)).toEqual([]);
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(timeOrigin);
    // One guest choice creates one temporary account.
    expect(temporaryAccountRequests).toEqual(['POST']);
});
