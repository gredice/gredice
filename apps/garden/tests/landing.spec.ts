import { fireworkBoxNames } from '@gredice/js/fireworkBoxes';
import { winterCollectionNames } from '@gredice/js/winterCollection';
import { encryptOverrides } from 'flags';
import type { AdventReceipt } from '../../../packages/game/src/hooks/adventCampaignRequests';
import { getLocalSandboxBlockData } from '../../../packages/game/src/localSandboxBlockData';
import {
    autumnLaunchFirstWaveNames,
    createAutumnLaunchFixture,
} from '../app/debug/profile/game/profileAutumnLaunch';
import { returningUserStorageKey } from '../lib/auth/returningUser';
import { gardenTestFlagsSecret } from '../playwright/gardenFlagTestSupport';
import {
    type ConsoleMessage,
    expect,
    type Page,
    test,
} from './gardenRouteTest';

type GardenRenderProbeWindow = Window & {
    __gardenWebglContextRequests?: number;
};

const currentUser = {
    avatarUrl: null,
    birthday: null,
    birthdayLastRewardAt: null,
    birthdayLastUpdatedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    displayName: 'Test User',
    email: 'test@example.com',
    id: 'test-user',
    isTemporary: false,
    userName: 'test-user',
};

const temporaryUser = {
    ...currentUser,
    displayName: 'Mali Suncokret 4821',
    id: 'temporary-user',
    isTemporary: true,
    userName: 'Mali Suncokret 4821',
};

const sandboxGarden = {
    backgroundPalette: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    farmId: 1,
    id: 1,
    isSandbox: true,
    latitude: 45.739,
    longitude: 16.572,
    name: 'Vrt za igru',
    raisedBeds: [],
    stacks: {
        '0': {
            '0': [
                {
                    id: 'block-1',
                    name: 'Block_Grass',
                    rotation: 0,
                },
            ],
        },
    },
};

const tutorialChecklist = {
    groups: [],
    totals: {
        availableSunflowers: 0,
        claimableCount: 0,
        completedCount: 0,
        earnedSunflowers: 0,
        totalCount: 0,
    },
};

const gardenOverviewListItem = {
    createdAt: '2026-07-01T00:00:00.000Z',
    id: 1,
    isSandbox: false,
    name: 'Testni vrt',
};

const gardenOverviewDetail = {
    ...gardenOverviewListItem,
    backgroundPalette: 'current',
    farmId: 1,
    homeCamera: null,
    isPublic: false,
    latitude: 45.739,
    longitude: 16.572,
    previewImage: null,
    previewSourceRevision: null,
    raisedBeds: [
        {
            abandonReason: null,
            appliedOperations: [],
            blockId: 'raised-bed-primary',
            createdAt: '2026-07-01T00:00:00.000Z',
            fields: [],
            id: 10,
            isValid: true,
            name: 'Testna gredica',
            orientation: 'vertical',
            physicalId: null,
            status: 'active',
            updatedAt: '2026-07-01T00:00:00.000Z',
            weedState: null,
        },
    ],
    structures: [],
    stacks: {
        '0': {
            '0': [
                {
                    id: 'grass-0-0',
                    name: 'Block_Grass',
                    rotation: 0,
                },
                {
                    id: 'raised-bed-primary',
                    name: 'Raised_Bed',
                    rotation: 0,
                },
            ],
            '1': [
                {
                    id: 'grass-0-1',
                    name: 'Block_Grass',
                    rotation: 0,
                },
                {
                    id: 'raised-bed-secondary',
                    name: 'Raised_Bed',
                    rotation: 0,
                },
            ],
        },
        '2': {
            '-1': [
                {
                    id: 'grass-2--1',
                    name: 'Block_Grass',
                    rotation: 0,
                },
                {
                    id: 'tree-2--1',
                    name: 'Tree',
                    rotation: 0,
                },
            ],
        },
    },
    updatedAt: '2026-07-01T00:00:00.000Z',
};

const onboardingPlantSorts = [
    [206, 'Rajčica', 'Rajčica saint pierre'],
    [216, 'Paprika', 'Paprika crvena roga'],
    [226, 'Krastavac', 'Krastavac pariški kornišon'],
    [230, 'Mrkva', 'Mrkva nantes'],
    [284, 'Špinat', 'Špinat matador'],
    [357, 'Salata', 'Salata vegorka'],
    [373, 'Luk', 'Luk Stuttgarter'],
    [353, 'Brokula', 'Brokula gea F1'],
].map(([id, plantName, sortName]) => ({
    id,
    information: {
        name: sortName,
        plant: {
            id: Number(id) + 10_000,
            information: { name: plantName },
            relationships: null,
        },
    },
    store: { availableInStore: true },
}));

const outletOffer = {
    comparePrice: 3.99,
    endAt: '2026-08-20T00:00:00.000Z',
    id: 302,
    imageUrls: [],
    initialPlantStatus: 'sprouted',
    outletPrice: 2.99,
    plantSort: {
        description: 'Slatka snack paprika.',
        id: 102,
        imageUrl: null,
        name: 'Paprika Zlata Snack',
        plant: { id: 2, name: 'Paprika' },
    },
    quantity: 3,
    remainingQuantity: 3,
    reservedQuantity: 0,
    soldQuantity: 0,
    sowingDate: '2026-05-20T00:00:00.000Z',
    startAt: '2026-08-10T00:00:00.000Z',
    url: 'https://www.gredice.test/outlet?offer=302',
};

const crashPatterns = [
    /Maximum update depth exceeded/u,
    /The result of getSnapshot should be cached/u,
    /Hydration failed/u,
    /There was an error while hydrating/u,
    /Minified React error/u,
];

function shouldFailOnConsoleMessage(message: ConsoleMessage) {
    const text = message.text();
    return crashPatterns.some((pattern) => pattern.test(text));
}

function collectRuntimeFailures(page: Page) {
    const failures: string[] = [];

    page.on('pageerror', (error) => {
        failures.push(`pageerror: ${error.message}`);
    });
    page.on('console', (message) => {
        if (shouldFailOnConsoleMessage(message)) {
            failures.push(`console.${message.type()}: ${message.text()}`);
        }
    });

    return failures;
}

async function mockGardenApi(
    page: Page,
    signedIn: boolean,
    {
        malformedCurrentClaims = false,
        returningUser = false,
        withBlockData = false,
        withGarden = false,
        withTemporaryOnboarding = false,
    }: {
        malformedCurrentClaims?: boolean;
        returningUser?: boolean;
        withBlockData?: boolean;
        withGarden?: boolean;
        withTemporaryOnboarding?: boolean;
    } = {},
) {
    let sessionUser: typeof currentUser | typeof temporaryUser | null = signedIn
        ? currentUser
        : null;
    let shouldReturnMalformedCurrentClaims = malformedCurrentClaims;
    let temporaryAccountRequestCount = 0;
    let dailyRewardRequestCount = 0;

    await page.route('**/api/gredice/**', async (route) => {
        const { pathname } = new URL(route.request().url());
        let body: unknown;
        let status = 200;

        if (pathname.endsWith('/api/auth/temporary')) {
            temporaryAccountRequestCount += 1;
            sessionUser = temporaryUser;
            body = temporaryUser;
            status = 201;
        } else if (pathname.endsWith('/api/auth/login')) {
            sessionUser = currentUser;
            body = { refreshToken: 'refresh-token', token: 'access-token' };
        } else if (pathname.endsWith('/api/auth/current-claims')) {
            if (shouldReturnMalformedCurrentClaims) {
                shouldReturnMalformedCurrentClaims = false;
                body = {};
            } else if (sessionUser) {
                body = sessionUser;
            } else {
                body = { error: 'Unauthorized', returningUser };
                status = 401;
            }
        } else if (pathname.endsWith('/api/auth/last-login')) {
            body = {};
        } else if (pathname.endsWith('/api/users/current')) {
            body = sessionUser;
        } else if (pathname.endsWith('/api/gardens/selected/operations')) {
            body = { items: [], nextCursor: null, total: 0 };
        } else if (
            pathname.endsWith('/api/gardens/selected/raised-bed-notifications')
        ) {
            body = { notifications: [] };
        } else if (
            (withGarden || sessionUser?.isTemporary) &&
            pathname.endsWith(
                '/api/gardens/selected/raised-beds/selected/ai-history',
            )
        ) {
            body = { items: [], nextCursor: null };
        } else if (
            (withGarden || sessionUser?.isTemporary) &&
            pathname.endsWith(
                '/api/gardens/selected/raised-beds/selected/sensors',
            )
        ) {
            body = { items: [], nextCursor: null };
        } else if (pathname.endsWith('/api/gardens/selected')) {
            body = sessionUser?.isTemporary
                ? withTemporaryOnboarding
                    ? gardenOverviewDetail
                    : sandboxGarden
                : withGarden
                  ? gardenOverviewDetail
                  : undefined;
        } else if (pathname.endsWith('/api/gardens')) {
            body = sessionUser
                ? {
                      items: sessionUser.isTemporary
                          ? [
                                withTemporaryOnboarding
                                    ? gardenOverviewListItem
                                    : sandboxGarden,
                            ]
                          : withGarden
                            ? [gardenOverviewListItem]
                            : [],
                      nextCursor: null,
                  }
                : null;
        } else if (pathname.endsWith('/api/accounts/gardens')) {
            body = sessionUser
                ? {
                      items: [
                          {
                              accountId: 'test-account',
                              name: 'test@example.com račun',
                              isCurrent: true,
                              gardens: withGarden
                                  ? [
                                        {
                                            ...gardenOverviewListItem,
                                            isDefault: true,
                                        },
                                    ]
                                  : [],
                          },
                      ],
                      nextCursor: null,
                  }
                : null;
        } else if (pathname.endsWith('/entities/plantSort')) {
            body = { items: onboardingPlantSorts, nextCursor: null };
        } else if (pathname.includes('/api/directories/entities/')) {
            body = {
                items:
                    withBlockData && pathname.endsWith('/entities/block')
                        ? getLocalSandboxBlockData()
                        : [],
                nextCursor: null,
            };
        } else if (pathname.endsWith('/api/data/weather/now')) {
            body = {
                cloudy: 0,
                foggy: 0,
                measuredTemperature: null,
                rain: 0,
                rainy: 0,
                snowAccumulation: 0,
                symbol: null,
                temperature: 20,
                windDirection: null,
                windSpeed: 0,
            };
        } else if (pathname.endsWith('/api/data/weather/history/range')) {
            body = { from: null, to: null };
        } else if (pathname.endsWith('/api/data/weather/history')) {
            body = { items: [], nextCursor: null };
        } else if (pathname.endsWith('/api/data/weather')) {
            body = { items: [], nextCursor: null };
        } else if (pathname.endsWith('/api/news/changelog')) {
            body = { items: [], nextCursor: null };
        } else if (
            pathname.endsWith('/api/accounts/current/sunflowers/daily')
        ) {
            dailyRewardRequestCount += 1;
            body = {
                canClaim: Boolean(sessionUser?.isTemporary),
                current: { amount: 0, day: 1 },
                next: { amount: 1, day: 2 },
            };
        } else if (
            pathname.endsWith(
                '/api/accounts/current/sunflowers/drops/gardens/selected',
            )
        ) {
            expect(route.request().headers()['x-gredice-garden-id']).toBe('1');
            body = null;
        } else if (pathname.endsWith('/api/occasions/advent/active')) {
            body = { campaign: null };
        } else if (pathname.endsWith('/api/occasions/new-year')) {
            // Closed on every real date, so the HUD here never changes.
            body = {
                open: false,
                serverTime: '2026-12-31T12:00:00.000Z',
                startedAt: null,
            };
        } else if (pathname.endsWith('/api/accounts/current/sunflowers')) {
            body = { amount: 0, items: [], nextCursor: null };
        } else if (
            pathname.endsWith('/api/accounts/current/tutorial-checklist')
        ) {
            body = tutorialChecklist;
        } else if (pathname.endsWith('/api/accounts/current')) {
            body = sessionUser
                ? { id: 'test-account', name: 'Test Account' }
                : null;
        } else if (pathname.endsWith('/api/shopping-cart')) {
            body = {
                hasDeliverableItems: false,
                id: 'test-cart',
                items: [],
                total: 0,
                totalSunflowers: 0,
            };
        } else if (pathname.endsWith('/api/inventory')) {
            body = { items: [], nextCursor: null, gardenBoxes: [] };
        } else if (pathname.endsWith('/api/outlet/offers')) {
            body = { items: [], nextCursor: null };
        } else if (pathname.endsWith('/api/notifications/preferences')) {
            body = { preferences: [] };
        } else if (pathname.endsWith('/api/notifications/devices')) {
            body = { items: [], nextCursor: null };
        } else if (pathname.endsWith('/api/notifications/push-status')) {
            body = { hasDevices: false, status: 'unsubscribed' };
        } else if (pathname.endsWith('/detailed-inspection-reports')) {
            body = { items: [], nextCursor: null };
        } else if (pathname.endsWith('/api/notifications')) {
            body = { items: [], nextCursor: null };
        }

        if (body === undefined) {
            throw new Error(`Unexpected garden API request: ${pathname}`);
        }

        await route.fulfill({
            body: JSON.stringify(body),
            contentType: 'application/json',
            status,
        });
    });

    return {
        getDailyRewardRequestCount: () => dailyRewardRequestCount,
        getTemporaryAccountRequestCount: () => temporaryAccountRequestCount,
    };
}

async function expectNoImmediateRuntimeFailures(
    page: Page,
    failures: string[],
) {
    await page.waitForTimeout(1000);
    expect(failures).toEqual([]);
}

const safeAreaInsets = {
    bottom: 24,
    left: 12,
    right: 12,
    top: 32,
};

async function emulateSafeArea(page: Page) {
    const session = await page.context().newCDPSession(page);
    await session.send('Emulation.setSafeAreaInsetsOverride', {
        insets: {
            bottom: safeAreaInsets.bottom,
            bottomMax: safeAreaInsets.bottom,
            left: safeAreaInsets.left,
            leftMax: safeAreaInsets.left,
            right: safeAreaInsets.right,
            rightMax: safeAreaInsets.right,
            top: safeAreaInsets.top,
            topMax: safeAreaInsets.top,
        },
    });
}

test('guest explicitly starts a temporary garden with separate login HUD and no welcome reward', async ({
    page,
}) => {
    test.setTimeout(20_000);
    const failures = collectRuntimeFailures(page);
    await page.setViewportSize({ height: 844, width: 390 });
    await emulateSafeArea(page);
    const api = await mockGardenApi(page, false, {
        withTemporaryOnboarding: true,
    });

    const response = await page.goto('/');

    expect(response?.ok()).toBe(true);
    await expect(page).toHaveTitle(/Gredice/);
    const initialLogin = page.getByRole('dialog', { name: 'Prijava' });
    await expect(initialLogin).toBeVisible();
    await expect(initialLogin).not.toContainText('privremenim vrtom');
    expect(api.getTemporaryAccountRequestCount()).toBe(0);
    const guestAction = initialLogin.getByRole('button', {
        name: 'Nastavi kao gost',
    });
    const emailAction = initialLogin.getByRole('button', {
        name: 'Nastavi s emailom',
    });
    await expect(guestAction).toBeVisible();
    await expect(guestAction.locator('svg')).toHaveCount(1);
    const [guestActionBounds, emailActionBounds] = await Promise.all([
        guestAction.boundingBox(),
        emailAction.boundingBox(),
    ]);
    if (!guestActionBounds || !emailActionBounds) {
        throw new Error('Expected guest and email action bounds');
    }
    expect(guestActionBounds.y).toBeLessThan(emailActionBounds.y);
    expect(guestActionBounds.height).toBeGreaterThan(emailActionBounds.height);
    await guestAction.click();
    await expect(page.getByTitle(/zvuk/u)).toBeVisible({ timeout: 15_000 });
    const loginHud = page.locator('[data-game-hud-temporary-auth="true"]');
    const loginButton = loginHud.getByRole('button', {
        name: 'Prijava ili registracija',
    });
    await expect(loginHud).toBeVisible();
    await expect(loginButton).toBeVisible();
    await expect(
        page
            .locator('[data-game-hud-top-left]')
            .getByRole('button', { name: 'Prijava ili registracija' }),
    ).toHaveCount(0);
    await expect(
        page.getByRole('dialog', { name: 'Brzi plan gredice' }),
    ).toBeVisible();
    await expect(page.getByText('Kreni u avanturu')).toHaveCount(0);
    expect(api.getDailyRewardRequestCount()).toBe(0);
    expect(api.getTemporaryAccountRequestCount()).toBe(1);
    await expect(page.locator('link[rel="manifest"]').first()).toHaveAttribute(
        'href',
        '/manifest.json',
    );
    await expect(
        page.locator('meta[name="apple-mobile-web-app-title"]').first(),
    ).toHaveAttribute('content', 'Gredice');

    await loginButton.click();
    await expect(
        page.getByRole('dialog', { name: 'Prijava u postojeći vrt' }),
    ).toBeVisible();
    await expect(loginHud).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(loginButton).toBeVisible();
    await expect(
        page.getByRole('dialog', { name: 'Brzi plan gredice' }),
    ).toBeVisible();
    await expectNoImmediateRuntimeFailures(page, failures);
});

test('rejects malformed current claims before creating a temporary account', async ({
    page,
}) => {
    const api = await mockGardenApi(page, false, {
        malformedCurrentClaims: true,
    });

    const response = await page.goto('/');

    expect(response?.ok()).toBe(true);
    const loginDialog = page.getByRole('dialog', { name: 'Prijava' });
    await expect(loginDialog).toBeVisible();
    expect(api.getTemporaryAccountRequestCount()).toBe(0);
    await loginDialog.getByRole('button', { name: 'Nastavi kao gost' }).click();
    await expect(
        page.getByRole('button', { name: 'Prijava ili registracija' }),
    ).toBeVisible({ timeout: 15_000 });
    expect(api.getTemporaryAccountRequestCount()).toBe(1);
    expect(
        await page.evaluate((storageKey) => {
            return window.localStorage.getItem(storageKey);
        }, returningUserStorageKey),
    ).toBeNull();
});

test('fresh signed-out visitor can log in without creating a temporary account', async ({
    page,
}) => {
    test.setTimeout(20_000);
    const api = await mockGardenApi(page, false);

    const response = await page.goto('/');

    expect(response?.ok()).toBe(true);
    const loginDialog = page.getByRole('dialog', { name: 'Prijava' });
    await expect(loginDialog).toBeVisible();
    expect(api.getTemporaryAccountRequestCount()).toBe(0);

    await loginDialog
        .getByRole('button', { name: 'Nastavi s emailom' })
        .click();
    await loginDialog.getByLabel('Email').fill('vrtlar@example.com');
    await loginDialog.getByLabel('Zaporka').fill('sigurna-zaporka');
    await loginDialog.getByRole('button', { name: 'Prijava' }).click();

    await expect(page.getByTitle(/zvuk/u)).toBeVisible({ timeout: 15_000 });
    expect(api.getTemporaryAccountRequestCount()).toBe(0);
});

test('opens and clears a cross-app temporary login request from the URL', async ({
    page,
}) => {
    await mockGardenApi(page, false);

    const response = await page.goto('/?prijava=1');

    expect(response?.ok()).toBe(true);
    await expect(
        page.getByRole('dialog', { name: 'Prijava u postojeći vrt' }),
    ).toBeVisible();
    await page
        .getByRole('dialog', { name: 'Prijava u postojeći vrt' })
        .getByRole('button', { name: 'Zatvori' })
        .click();
    await expect(page).toHaveURL('/');
});

test('returning user with an expired session sees simplified login choices before a temporary garden is created', async ({
    page,
}) => {
    test.setTimeout(20_000);
    const api = await mockGardenApi(page, false, { returningUser: true });

    const response = await page.goto('/');

    expect(response?.ok()).toBe(true);
    await expect(page.getByRole('dialog', { name: 'Prijava' })).toBeVisible();
    await expect(
        page.getByRole('dialog', { name: 'Prijava' }),
    ).not.toContainText('privremenim vrtom');
    await expect(page.getByText(/prepoznali smo ovaj uređaj/iu)).toHaveCount(0);
    expect(api.getTemporaryAccountRequestCount()).toBe(0);
    expect(
        await page.evaluate((storageKey) => {
            return window.localStorage.getItem(storageKey);
        }, returningUserStorageKey),
    ).toBe('1');

    await page.getByRole('button', { name: 'Nastavi s emailom' }).click();
    await page.getByLabel('Email').fill('vrtlar@example.com');
    await page.getByLabel('Zaporka').fill('sigurna-zaporka');
    await page.getByRole('button', { name: 'Prijava' }).click();
    await expect(page.getByTitle(/zvuk/u)).toBeVisible({ timeout: 15_000 });
    expect(api.getTemporaryAccountRequestCount()).toBe(0);
});

test('remembered returning user sees login even when the expired account cookie is unavailable', async ({
    page,
}) => {
    await page.addInitScript((storageKey) => {
        window.localStorage.setItem(storageKey, '1');
    }, returningUserStorageKey);
    const api = await mockGardenApi(page, false);

    const response = await page.goto('/');

    expect(response?.ok()).toBe(true);
    await expect(page.getByRole('dialog', { name: 'Prijava' })).toBeVisible();
    expect(api.getTemporaryAccountRequestCount()).toBe(0);

    await page.getByRole('button', { name: 'Nastavi kao gost' }).click();
    await expect.poll(() => api.getTemporaryAccountRequestCount()).toBe(1);
    await expect(page.getByTitle(/zvuk/u)).toBeVisible({ timeout: 15_000 });
});

test('loads the signed-in garden by fetching blocks during account bootstrap', async ({
    page,
}) => {
    test.setTimeout(20_000);
    const failures = collectRuntimeFailures(page);
    await mockGardenApi(page, true, { withBlockData: true, withGarden: true });
    const catalogRoute = '**/api/gredice/api/directories/entities/block?**';
    let catalogRequests = 0;
    await page.route(catalogRoute, (route) => {
        catalogRequests++;
        return route.fallback();
    });
    const catalogDuringBootstrap = page.waitForRequest(catalogRoute);
    await page.route(
        '**/api/gredice/api/accounts/gardens?**',
        async (route) => {
            await catalogDuringBootstrap;
            await route.fallback();
        },
    );

    const response = await page.goto('/');

    expect(response?.ok()).toBe(true);
    await expect(page).toHaveTitle(/Gredice/);
    await expect(
        page.locator('canvas[data-garden-initial-reveal="ready"]'),
    ).toBeVisible({ timeout: 15_000 });
    await expect(
        page.locator('canvas[data-garden-initial-reveal="ready"]'),
    ).toHaveAttribute('data-garden-native-renderer', 'webgl2');
    await expect(page.getByTitle(/zvuk/u)).toBeVisible({ timeout: 15_000 });
    await expect(
        page.getByRole('button', { name: 'Prijava', exact: true }),
    ).toHaveCount(0);
    await expectNoImmediateRuntimeFailures(page, failures);
    expect(catalogRequests).toBe(1);
});

test('a signed-in garden switches from sprites to Meadow with the browser override', async ({
    page,
    baseURL,
}) => {
    test.setTimeout(60_000);
    const failures = collectRuntimeFailures(page);
    await mockGardenApi(page, true, { withBlockData: true, withGarden: true });
    await page.addInitScript(() => {
        localStorage.setItem('game-quality-setting', 'high');
    });
    for (const enabled of [false, true]) {
        await page.context().addCookies([
            {
                name: 'gredice-garden-flag-overrides',
                url: new URL('/', baseURL).href,
                value: await encryptOverrides(
                    { enableGardenMeadow: enabled },
                    process.env.FLAGS_SECRET ?? gardenTestFlagsSecret,
                    '1h',
                ),
            },
        ]);
        await page.goto('/');
        await expect(
            page.locator('canvas[data-garden-initial-reveal="ready"]'),
        ).toBeVisible({ timeout: 20_000 });
        await expect
            .poll(
                () =>
                    page.evaluate(() => {
                        const profile = window.__grediceGameProfile;
                        if (profile?.meadowVisibleClumps) return 'meadow';
                        if (profile?.groundDecorationCount) return 'sprites';
                        return 'waiting';
                    }),
                { timeout: 15_000 },
            )
            .toBe(enabled ? 'meadow' : 'sprites');
    }
    await expectNoImmediateRuntimeFailures(page, failures);
});

test.describe('Garden WebGPU flag', () => {
    const native = process.env.GREDICE_TEST_NATIVE_WEBGPU === '1';
    for (const device of [
        'missing API',
        'no adapter',
        ...(native ? ['native GPU'] : []),
    ]) {
        test(`loads the signed-in garden with the override and ${device}`, async ({
            page,
            baseURL,
        }) => {
            test.setTimeout(30_000);
            const failures = collectRuntimeFailures(page);
            await mockGardenApi(page, true, {
                withBlockData: true,
                withGarden: true,
            });
            await page.context().addCookies([
                {
                    name: 'gredice-garden-flag-overrides',
                    url: new URL('/', baseURL).href,
                    value: await encryptOverrides(
                        { enableGardenWebGpu: true },
                        process.env.FLAGS_SECRET ?? gardenTestFlagsSecret,
                        '1h',
                    ),
                },
            ]);
            if (device !== 'native GPU') {
                await page.addInitScript((missing) => {
                    Object.defineProperty(navigator, 'gpu', {
                        value: missing
                            ? undefined
                            : { requestAdapter: async () => null },
                    });
                }, device === 'missing API');
            }
            await page.goto('/');
            const canvas = page.locator(
                'canvas[data-garden-initial-reveal="ready"]',
            );
            await expect(canvas).toBeVisible({ timeout: 20_000 });
            await expect(canvas).toHaveAttribute(
                'data-garden-native-renderer',
                device === 'native GPU' ? 'webgpu' : 'webgl-fallback',
            );
            await expect(page.getByTitle(/zvuk/u)).toBeVisible();
            await expectNoImmediateRuntimeFailures(page, failures);
        });
    }
});

test('hides Advent even on a direct link when discovery has no campaign', async ({
    baseURL,
    page,
}) => {
    await page.context().addCookies([
        {
            domain: new URL(baseURL ?? 'http://127.0.0.1').hostname,
            name: 'gredice_impersonating',
            path: '/',
            value: '1',
        },
    ]);
    await mockGardenApi(page, true, { withBlockData: true, withGarden: true });
    const discovery = page.waitForResponse((response) =>
        new URL(response.url()).pathname.endsWith(
            '/api/occasions/advent/active',
        ),
    );

    await page.goto('/pregled-vrta?vrt=1&advent=open');

    expect(await (await discovery).json()).toEqual({ campaign: null });
    await expect(
        page.getByRole('dialog', { name: 'Adventski kalendar' }),
    ).toHaveCount(0);
    await expect(
        page.getByRole('button', { name: 'Adventski kalendar' }),
    ).toHaveCount(0);
});

test('uses server Advent status, reconciles a lost opening and preserves closed campaign rewards', async ({
    baseURL,
    page,
}) => {
    test.setTimeout(45_000);
    await page.context().addCookies([
        {
            domain: new URL(baseURL ?? 'http://127.0.0.1').hostname,
            name: 'gredice_impersonating',
            path: '/',
            value: '1',
        },
    ]);
    await page.clock.setFixedTime(new Date('2026-07-01T10:00:00Z'));
    await mockGardenApi(page, true, { withBlockData: true, withGarden: true });
    const rulesUrl =
        'https://www.gredice.com/legalno/natjecaji/adventski-kalendar-2026';
    const privacyUrl = `${rulesUrl}#privatnost`;
    const activeCampaign = {
        id: 'calendar-2026',
        year: 2026,
        timeZone: 'Europe/Zagreb',
        rulesUrl,
        privacyUrl,
        startsAt: '2026-11-30T23:00:00.000Z',
        endsAt: '2026-12-24T23:00:00.000Z',
        status: 'active',
        today: 2,
        nextOpensAt: '2026-12-02T23:00:00.000Z',
        serverTime: '2026-12-02T10:00:00.000Z',
    };
    let closed = false;
    const currentCampaign = () =>
        closed
            ? {
                  ...activeCampaign,
                  status: 'closed',
                  today: null,
                  nextOpensAt: null,
                  serverTime: '2026-12-25T10:00:00.000Z',
              }
            : activeCampaign;
    const accountId = 'test-account';
    let openRequests = 0;
    const receipts = new Map<number, AdventReceipt>([
        [
            1,
            {
                campaignId: activeCampaign.id,
                day: 1,
                openedAt: '2026-12-01T10:00:00.000Z',
                rewards: [{ kind: 'sunflowers', amount: 5 }],
            },
        ],
    ]);

    await page.route(
        (url) => url.pathname.endsWith('/api/occasions/advent/active'),
        (route) => route.fulfill({ json: { campaign: currentCampaign() } }),
    );
    await page.route(
        (url) =>
            url.pathname.endsWith(
                '/api/occasions/advent/campaigns/calendar-2026',
            ),
        (route) => {
            const campaign = currentCampaign();
            expect(
                new URL(route.request().url()).searchParams.get(
                    'expectedAccountId',
                ),
            ).toBe(accountId);
            const days = Array.from({ length: 24 }, (_, index) => {
                const day = index + 1;
                const opensAt = new Date(
                    Date.parse(campaign.startsAt) + index * 86_400_000,
                ).toISOString();
                const closesAt = new Date(
                    Date.parse(opensAt) + 86_400_000,
                ).toISOString();
                return {
                    day,
                    opensAt,
                    closesAt,
                    status: receipts.has(day)
                        ? 'opened'
                        : day === campaign.today
                          ? 'available'
                          : closed ||
                              (campaign.today !== null && day < campaign.today)
                            ? 'missed'
                            : 'future',
                    receipt: receipts.get(day) ?? null,
                };
            });
            return route.fulfill({
                json: {
                    accountId,
                    campaign,
                    days,
                    openedCount: receipts.size,
                    finalReward: { status: closed ? 'earned' : 'eligible' },
                },
            });
        },
    );
    await page.route(
        (url) =>
            url.pathname.endsWith(
                '/api/occasions/advent/campaigns/calendar-2026/open',
            ),
        (route) => {
            expect(route.request().postDataJSON()).toEqual({
                day: 2,
                expectedAccountId: accountId,
            });
            openRequests += 1;
            receipts.set(2, {
                campaignId: activeCampaign.id,
                day: 2,
                openedAt: activeCampaign.serverTime,
                rewards: [{ kind: 'sunflowers', amount: 12 }],
            });
            return route.abort('failed');
        },
    );

    await page.goto('/pregled-vrta?vrt=1&advent=open');

    const dialog = page.getByRole('dialog', { name: 'Adventski kalendar' });
    await expect(
        dialog.getByRole('link', { name: 'Pravila darivanja' }),
    ).toHaveAttribute('href', rulesUrl);
    await expect(
        dialog.getByRole('link', { name: 'Obavijest o privatnosti' }),
    ).toHaveAttribute('href', privacyUrl);
    await dialog
        .getByRole('button', { name: 'Dan 3, još nije dostupno' })
        .click();
    await expect(dialog.getByRole('status')).toContainText('Dan 3 otvara se');
    expect(openRequests).toBe(0);
    await dialog
        .getByRole('button', { name: 'Dan 2 – danas, dostupno za otvaranje' })
        .click();
    await expect(
        dialog.getByText('Suncokreti su dodani na račun.'),
    ).toBeVisible();
    await expect(dialog.getByRole('heading', { name: '12' })).toBeVisible();
    expect(openRequests).toBe(1);
    await dialog.getByRole('button', { name: 'Natrag na kalendar' }).click();
    await dialog
        .getByRole('button', { name: 'Dan 2 – danas, otvoreno' })
        .click();
    await expect(dialog.getByText('12 suncokreta na računu')).toBeVisible();
    expect(openRequests).toBe(1);

    for (let day = 3; day <= 24; day += 1) {
        receipts.set(day, {
            campaignId: activeCampaign.id,
            day,
            openedAt: new Date(Date.UTC(2026, 11, day, 10)).toISOString(),
            rewards:
                day === 3
                    ? [
                          {
                              kind: 'outlet-seedling-coupon',
                              title: 'Kupon za Outlet presadnice',
                              discountPercent: 25,
                              expiresAt: '2027-06-01T22:00:00.000Z',
                          },
                      ]
                    : [{ kind: 'sunflowers', amount: 5 }],
        });
    }
    closed = true;
    await page.route(
        (url) => url.pathname.endsWith('/api/accounts/gardens'),
        (route) =>
            route.fulfill({
                json: [
                    {
                        accountId,
                        name: 'Test Account',
                        isCurrent: true,
                        gardens: [],
                    },
                ],
            }),
    );
    await page.route(
        (url) => /\/api\/gardens(?:\/(?:\d+|selected))?$/u.test(url.pathname),
        (route) =>
            new URL(route.request().url()).pathname.endsWith('/api/gardens')
                ? route.fulfill({ json: { items: [], nextCursor: null } })
                : route.fulfill({
                      status: 404,
                      json: { error: 'Garden not found' },
                  }),
    );
    await page.setViewportSize({ width: 390, height: 700 });
    await page.goto('/pregled-vrta?advent=open');

    await expect(page.locator('[data-garden-renderer="2d"]')).toContainText(
        'Odaberite ili izradite vrt',
    );
    await expect(
        dialog.getByText('Darivanje je završilo.', { exact: false }),
    ).toBeVisible();
    await expect(
        dialog.getByText('Ostvario si pravo na fizički poklon.', {
            exact: false,
        }),
    ).toBeVisible();
    await dialog.getByRole('button', { name: 'Dan 3, otvoreno' }).click();
    await expect(
        dialog.getByText('25 % popusta', { exact: false }),
    ).toBeVisible();
    await expect(
        dialog.getByRole('link', { name: 'Pogledaj Outlet presadnice' }),
    ).toHaveAttribute('href', '/outlet');
    expect(openRequests).toBe(1);
});

test('loads the signed-out React-only garden page behind the login prompt', async ({
    page,
}) => {
    const failures = collectRuntimeFailures(page);
    await mockGardenApi(page, false, { withBlockData: true });

    const response = await page.goto('/pregled-vrta');

    expect(response?.ok()).toBe(true);
    await expect(page.locator('[data-garden-renderer="2d"]')).toBeVisible();
    await expect(
        page
            .getByRole('dialog', { name: 'Prijava' })
            .getByRole('button', { name: 'Nastavi s emailom' }),
    ).toBeVisible();
    await expect(page.locator('canvas')).toHaveCount(0);
    await expectNoImmediateRuntimeFailures(page, failures);
});

test('the garden and the Outlet are still there after a long visit to the other', async ({
    context,
    page,
}) => {
    // Two gardens load here, and CI draws them without a graphics card.
    test.setTimeout(100_000);
    const drawn = { timeout: 30_000 };
    const failures = collectRuntimeFailures(page);
    // Without the first bed's plan, which would cover the link.
    await context.addCookies([
        {
            domain: '127.0.0.1',
            name: 'gredice_impersonating',
            path: '/',
            value: '1',
        },
    ]);
    await page.clock.install();
    await mockGardenApi(page, true, { withBlockData: true, withGarden: true });
    // The link to the Outlet shows while it has something to sell.
    await page.route('**/api/outlet/offers**', (route) =>
        route.fulfill({ json: { items: [outletOffer], nextCursor: null } }),
    );
    await page.goto('/');
    const garden = page.locator('canvas[data-garden-initial-reveal="ready"]');
    await expect(garden).toBeVisible(drawn);
    const canvas = await garden.elementHandle();

    await page.getByRole('link', { name: 'Outlet sadnica' }).click();
    await expect(page).toHaveURL(/\/outlet/u);
    await expect(garden).toBeHidden();
    const outlet = page.locator('[data-outlet-garden] canvas');
    await expect(outlet).toBeVisible(drawn);
    const outletCanvas = await outlet.elementHandle();
    await page.clock.fastForward('30:00');
    const currentUserAgain = page.waitForResponse('**/api/auth/current-claims');
    await page.goBack();
    await currentUserAgain;

    await expect(garden).toBeVisible(drawn);
    expect(await canvas?.evaluate((element) => element.isConnected)).toBe(true);

    // The Outlet stays as well.
    await page.clock.fastForward('30:00');
    await page.goForward();
    await expect(outlet).toBeVisible(drawn);
    expect(await outletCanvas?.evaluate((element) => element.isConnected)).toBe(
        true,
    );
    await expectNoImmediateRuntimeFailures(page, failures);
});

test('opens the React-only garden page from the existing HUD', async ({
    context,
    page,
}) => {
    test.setTimeout(20_000);
    await context.addCookies([
        {
            domain: '127.0.0.1',
            name: 'gredice_impersonating',
            path: '/',
            value: '1',
        },
    ]);
    await mockGardenApi(page, true);

    const response = await page.goto('/?vrt=1');

    expect(response?.ok()).toBe(true);
    await expect(page.getByTitle('Profil')).toBeVisible({ timeout: 15_000 });
    await page.getByTitle('Profil').click();
    const overviewLink = page.getByRole('menuitem', {
        name: '2D prikaz vrta',
    });
    await expect(overviewLink).toHaveAttribute('href', '/pregled-vrta?vrt=1');
    await overviewLink.click();
    await expect(page).toHaveURL(/\/pregled-vrta\?vrt=1$/u);
    await expect(page.locator('[data-garden-renderer="2d"]')).toBeVisible();
    await expect(page.locator('canvas')).toHaveCount(0);
});

type OverviewPiece = { id: string; name: string; rotation: number };

/** Opens the 2D overview and waits for each piece's image at every turn. */
async function expectOverviewPieces(
    page: Page,
    stacks: Record<number, Record<number, OverviewPiece[]>>,
    pieces: OverviewPiece[],
    twoCells: ReadonlySet<string>,
) {
    await mockGardenApi(page, true, { withGarden: true, withBlockData: true });
    await page.route(/\/api\/gardens\/selected(?:\?.*)?$/u, (route) =>
        route.fulfill({
            json: { ...gardenOverviewDetail, raisedBeds: [], stacks },
        }),
    );
    await page.goto('/pregled-vrta?vrt=1');
    const grid = page.getByRole('region', { name: 'Tlocrt vrta Testni vrt' });
    for (const turn of [0, 1, 2, 3]) {
        if (turn) await page.getByTitle('Okreni desno').click();
        await expect(grid).toHaveAttribute('data-world-rotation', String(turn));
        const expected = pieces.map(({ name, rotation }) => {
            const angle = (rotation + turn) % 4;
            const wide = twoCells.has(name);
            return {
                file: `${name}_${angle + 1}.webp`,
                columns: wide && angle % 2 === 0 ? 'span 2' : 'span 1',
                rows: wide && angle % 2 === 1 ? 'span 2' : 'span 1',
            };
        });
        await expect
            .poll(() =>
                grid.locator('img').evaluateAll((images) =>
                    images.flatMap((image) => {
                        if (
                            !(image instanceof HTMLImageElement) ||
                            !image.complete ||
                            !image.naturalWidth
                        )
                            return [];
                        const file = decodeURIComponent(image.currentSrc).match(
                            /\/top-down\/([^/?&]+\.webp)/u,
                        )?.[1];
                        const style = image.parentElement?.style;
                        return file
                            ? [
                                  {
                                      file,
                                      columns: style?.gridColumnEnd,
                                      rows: style?.gridRowEnd,
                                  },
                              ]
                            : [];
                    }),
                ),
            )
            .toEqual(expect.arrayContaining(expected));
    }
    await expect(page.locator('canvas')).toHaveCount(0);
}

test('2D overview loads every autumn pilot piece at all four rotations', async ({
    page,
}) => {
    test.setTimeout(30_000);
    const failures = collectRuntimeFailures(page);
    const fixture = createAutumnLaunchFixture('small');
    const stacks: Record<
        number,
        Record<number, (typeof fixture.stacks)[number]['blocks']>
    > = {};
    for (const { x, y, blocks } of fixture.stacks) {
        stacks[x] ??= {};
        stacks[x][y] = blocks;
    }
    const names = new Set([
        ...autumnLaunchFirstWaveNames,
        'StoneMedium',
        'EnamelGardenLamp',
    ]);
    const pieces = fixture.stacks.flatMap(({ blocks }) =>
        blocks.filter(({ name }) => names.has(name)),
    );
    expect(pieces).toHaveLength(26);
    expect(new Set(pieces.map(({ name }) => name))).toEqual(names);
    await expectOverviewPieces(
        page,
        stacks,
        pieces,
        new Set(['HarvestWheelbarrow', 'FallenLog', 'AutumnBlanketBench']),
    );
    expect(failures).toEqual([]);
});

test('2D overview loads every winter piece at all four rotations', async ({
    page,
}) => {
    test.setTimeout(60_000);
    const failures = collectRuntimeFailures(page);
    const stacks: Record<number, Record<number, OverviewPiece[]>> = {};
    const pieces = winterCollectionNames.map((name, index) => ({
        id: `winter-${index}`,
        name,
        rotation: index % 4,
    }));
    for (const [index, piece] of pieces.entries()) {
        // A free field between the pieces leaves room for the wheelbarrow.
        const x = (index % 7) * 2 - 6;
        const y = Math.floor(index / 7) * 2 - 6;
        stacks[x] ??= {};
        stacks[x][y] = [
            { id: `grass-${index}`, name: 'Block_Grass', rotation: 0 },
            piece,
        ];
    }
    await expectOverviewPieces(
        page,
        stacks,
        pieces,
        new Set(['WinterWheelbarrow']),
    );
    expect(failures).toEqual([]);
});

test('2D overview loads every firework box at all four rotations', async ({
    page,
}) => {
    test.setTimeout(60_000);
    const failures = collectRuntimeFailures(page);
    const pieces = fireworkBoxNames.map((name, index) => ({
        id: `firework-box-${index}`,
        name,
        rotation: index % 4,
    }));
    const stacks: Record<number, Record<number, OverviewPiece[]>> = {};
    for (const [index, piece] of pieces.entries()) {
        stacks[index - 3] = {
            0: [
                { id: `grass-${index}`, name: 'Block_Grass', rotation: 0 },
                piece,
            ],
        };
    }
    await expectOverviewPieces(page, stacks, pieces, new Set());
    expect(failures).toEqual([]);
});

test('renders the shared HUD over a React-only 2D garden overview', async ({
    context,
    page,
}) => {
    test.setTimeout(20_000);
    const failures = collectRuntimeFailures(page);
    const modelRequests: string[] = [];
    let raisedBedNotificationRequestCount = 0;
    await page.setViewportSize({ height: 844, width: 390 });
    await page.addInitScript(() => {
        const probeWindow = window as GardenRenderProbeWindow;
        probeWindow.__gardenWebglContextRequests = 0;
        const originalGetContext = HTMLCanvasElement.prototype.getContext;
        const instrumentedGetContext = function (
            this: HTMLCanvasElement,
            contextId: string,
            ...args: unknown[]
        ) {
            if (contextId === 'webgl' || contextId === 'webgl2') {
                probeWindow.__gardenWebglContextRequests =
                    (probeWindow.__gardenWebglContextRequests ?? 0) + 1;
            }
            return Reflect.apply(originalGetContext, this, [
                contextId,
                ...args,
            ]);
        };
        HTMLCanvasElement.prototype.getContext =
            instrumentedGetContext as typeof originalGetContext;
    });
    page.on('request', (request) => {
        const { pathname } = new URL(request.url());
        if (pathname.endsWith('.glb')) {
            modelRequests.push(request.url());
        }
        if (
            pathname.endsWith('/api/gardens/selected/raised-bed-notifications')
        ) {
            raisedBedNotificationRequestCount += 1;
        }
    });
    await context.addCookies([
        {
            domain: '127.0.0.1',
            name: 'gredice_impersonating',
            path: '/',
            value: '1',
        },
    ]);
    await mockGardenApi(page, true, {
        withBlockData: true,
        withGarden: true,
    });

    const response = await page.goto('/pregled-vrta?vrt=1');

    expect(response?.ok()).toBe(true);
    await expect(page.locator('[data-garden-renderer="2d"]')).toBeVisible();
    await expect(
        page.getByRole('region', { name: 'Tlocrt vrta Testni vrt' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: /Otvori gredicu Testna gredica/u }),
    ).toBeVisible();
    await expect
        .poll(() => raisedBedNotificationRequestCount)
        .toBeGreaterThan(0);
    await expect(page.getByTitle('Profil')).toBeVisible();
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect(page.getByTitle(/zvuk/u)).toHaveCount(0);
    expect(modelRequests).toEqual([]);
    await expect
        .poll(() =>
            page.evaluate(
                () =>
                    (window as GardenRenderProbeWindow)
                        .__gardenWebglContextRequests ?? 0,
            ),
        )
        .toBe(0);

    const overview = page.getByRole('region', {
        name: 'Tlocrt vrta Testni vrt',
    });
    const topDownBlockImages = overview.locator('img[src*="top-down"]');
    await expect(topDownBlockImages).toHaveCount(6);
    await expect
        .poll(() =>
            topDownBlockImages.evaluateAll((images) =>
                images.every(
                    (image) =>
                        image instanceof HTMLImageElement &&
                        image.complete &&
                        image.naturalWidth > 0,
                ),
            ),
        )
        .toBe(true);
    const overviewScrollport = page.locator('[data-garden-overview-2d]');
    await expect(overview).toHaveAttribute('data-preview-track-padding', '2');
    const initialScrollBounds = await overviewScrollport.boundingBox();
    const initialOverviewBounds = await overview.boundingBox();
    expect(initialScrollBounds).not.toBeNull();
    expect(initialOverviewBounds).not.toBeNull();
    expect(initialOverviewBounds?.x).toBeGreaterThanOrEqual(
        initialScrollBounds?.x ?? 0,
    );
    const horizontalScrollRange = await overviewScrollport.evaluate(
        (element) => {
            element.scrollLeft = element.scrollWidth - element.clientWidth;
            return element.scrollWidth - element.clientWidth;
        },
    );
    expect(horizontalScrollRange).toBeGreaterThan(0);
    const finalScrollBounds = await overviewScrollport.boundingBox();
    const finalOverviewBounds = await overview.boundingBox();
    expect(finalScrollBounds).not.toBeNull();
    expect(finalOverviewBounds).not.toBeNull();
    expect(
        (finalOverviewBounds?.x ?? 0) + (finalOverviewBounds?.width ?? 0),
    ).toBeLessThanOrEqual(
        (finalScrollBounds?.x ?? 0) + (finalScrollBounds?.width ?? 0) + 1,
    );

    const dragStartScrollLeft = await overviewScrollport.evaluate(
        (element, scrollRange) => {
            element.scrollLeft = scrollRange / 2;
            return element.scrollLeft;
        },
        horizontalScrollRange,
    );
    const panBounds = await overviewScrollport.boundingBox();
    expect(panBounds).not.toBeNull();
    // Above the bottom HUD, where Suncokret's greeting stacks over its
    // medallion on phones once it pops in.
    const panStartX = (panBounds?.x ?? 0) + (panBounds?.width ?? 0) * 0.7;
    const panStartY = (panBounds?.y ?? 0) + (panBounds?.height ?? 0) * 0.45;
    await page.mouse.move(panStartX, panStartY);
    await page.mouse.down();
    await page.mouse.move(panStartX - 100, panStartY, { steps: 5 });
    await expect(overviewScrollport).toHaveAttribute('data-panning', 'true');
    await page.mouse.up();
    await expect
        .poll(() =>
            overviewScrollport.evaluate((element) => element.scrollLeft),
        )
        .toBeGreaterThan(dragStartScrollLeft + 60);
    await expect(overviewScrollport).toHaveAttribute('data-panning', 'false');

    const touchStartScrollLeft = await overviewScrollport.evaluate(
        (element, scrollRange) => {
            element.scrollLeft = scrollRange / 2;
            return element.scrollLeft;
        },
        horizontalScrollRange,
    );
    const cdpSession = await page.context().newCDPSession(page);
    await cdpSession.send('Input.dispatchTouchEvent', {
        touchPoints: [{ x: panStartX, y: panStartY }],
        type: 'touchStart',
    });
    await cdpSession.send('Input.dispatchTouchEvent', {
        touchPoints: [{ x: panStartX - 100, y: panStartY }],
        type: 'touchMove',
    });
    await expect(overviewScrollport).toHaveAttribute('data-panning', 'true');
    await cdpSession.send('Input.dispatchTouchEvent', {
        touchPoints: [],
        type: 'touchEnd',
    });
    await cdpSession.detach();
    await expect
        .poll(() =>
            overviewScrollport.evaluate((element) => element.scrollLeft),
        )
        .toBeGreaterThan(touchStartScrollLeft + 60);
    await expect(overviewScrollport).toHaveAttribute('data-panning', 'false');

    await expect(overview).toHaveAttribute('data-world-rotation', '0');
    await expect(
        overview.locator('img[src*="Raised_Bed_1"]').first(),
    ).toBeVisible();
    // On phones the bottom-left buttons fold behind a gear.
    await page.getByRole('button', { name: 'Prikaži gumbe' }).click();
    await page.getByTitle('Okreni desno').click();
    await expect(overview).toHaveAttribute('data-world-rotation', '1');
    await expect(
        overview.locator('img[src*="Raised_Bed_2"]').first(),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Sakrij gumbe' }).click();

    await page
        .getByRole('button', {
            name: 'Privremeno sakrij banner impersonacije',
        })
        .click();
    await page.getByTitle('Profil').click();
    await expect(
        page.getByRole('menuitem', { name: '3D prikaz vrta' }),
    ).toHaveAttribute('href', '/?vrt=1');

    await page.keyboard.press('Escape');
    await page
        .getByRole('button', { name: /Otvori gredicu Testna gredica/u })
        .click();
    await expect(page).toHaveURL(/gredica=Testna\+gredica/u);
    await expect(page.locator('[data-garden-overview-2d]')).toHaveClass(
        /opacity-0/u,
    );
    await expect(
        page.getByRole('button', {
            name: 'Podignuta gredica Testna gredica',
        }),
    ).toBeVisible();
    const raisedBedPlaceholder = page.locator(
        '[data-raised-bed-2d-placeholder]',
    );
    await expect(raisedBedPlaceholder).toBeVisible();
    await expect(
        raisedBedPlaceholder.locator('[data-raised-bed-soil]'),
    ).toBeVisible();
    await expect(
        raisedBedPlaceholder.locator('[data-raised-bed-plank]'),
    ).toHaveCount(4);
    await expectNoImmediateRuntimeFailures(page, failures);
    await expect(page.locator('canvas')).toHaveCount(0);
    expect(modelRequests).toEqual([]);
    await expect
        .poll(() =>
            page.evaluate(
                () =>
                    (window as GardenRenderProbeWindow)
                        .__gardenWebglContextRequests ?? 0,
            ),
        )
        .toBe(0);
});

test('renders the whole game edge to edge while keeping HUD controls safe', async ({
    context,
    page,
}) => {
    await page.setViewportSize({ height: 844, width: 390 });
    await emulateSafeArea(page);
    await context.addCookies([
        {
            domain: '127.0.0.1',
            name: 'gredice_impersonating',
            path: '/',
            value: '1',
        },
    ]);
    await mockGardenApi(page, true);

    const response = await page.goto('/');

    expect(response?.ok()).toBe(true);
    await expect(page.getByTitle(/zvuk/u)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Impersonacija je aktivna.')).toBeVisible();

    const viewportMeta = page.locator('meta[name="viewport"]');
    await expect(viewportMeta).toHaveCount(1);
    await expect(viewportMeta).toHaveAttribute(
        'content',
        /viewport-fit=cover/u,
    );
    await expect(page.locator('meta[name="theme-color"]')).toHaveCount(1);
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute(
        'content',
        '#2e6f40',
    );

    const viewportSize = page.viewportSize();
    expect(viewportSize).not.toBeNull();

    const gameCanvas = page.locator('canvas').first();
    await expect
        .poll(async () => (await gameCanvas.boundingBox())?.width)
        .toBe(viewportSize?.width);
    const canvasBounds = await gameCanvas.boundingBox();
    expect(canvasBounds).not.toBeNull();
    expect(canvasBounds?.x).toBe(0);
    expect(canvasBounds?.y).toBe(0);
    expect(canvasBounds?.width).toBe(viewportSize?.width);
    expect(canvasBounds?.height).toBe(viewportSize?.height);

    const topLeftBounds = await page
        .locator('[data-game-hud-top-left]')
        .boundingBox();
    expect(topLeftBounds).not.toBeNull();
    expect(topLeftBounds?.x).toBeGreaterThanOrEqual(safeAreaInsets.left);
    expect(topLeftBounds?.y).toBeGreaterThanOrEqual(safeAreaInsets.top);

    const topRightBounds = await page
        .locator('[data-game-hud-top-right]')
        .boundingBox();
    expect(topRightBounds).not.toBeNull();
    expect(
        (topRightBounds?.x ?? 0) + (topRightBounds?.width ?? 0),
    ).toBeLessThanOrEqual((viewportSize?.width ?? 0) - safeAreaInsets.right);
    expect(topRightBounds?.y).toBeGreaterThanOrEqual(safeAreaInsets.top);

    const bottomControlsBounds = await page
        .locator('[data-game-hud-bottom-controls]')
        .boundingBox();
    expect(bottomControlsBounds).not.toBeNull();
    expect(
        (bottomControlsBounds?.y ?? 0) + (bottomControlsBounds?.height ?? 0),
    ).toBeLessThanOrEqual((viewportSize?.height ?? 0) - safeAreaInsets.bottom);

    const impersonationBannerBounds = await page
        .getByText('Impersonacija je aktivna.')
        .locator('..')
        .boundingBox();
    expect(impersonationBannerBounds).not.toBeNull();
    expect(impersonationBannerBounds?.x).toBeGreaterThanOrEqual(
        safeAreaInsets.left,
    );
    expect(impersonationBannerBounds?.y).toBeGreaterThanOrEqual(
        safeAreaInsets.top,
    );

    const overflow = await page.evaluate(() => ({
        height: document.documentElement.scrollHeight - window.innerHeight,
        width: document.documentElement.scrollWidth - window.innerWidth,
    }));
    expect(overflow.width).toBeLessThanOrEqual(0);
    expect(overflow.height).toBeLessThanOrEqual(0);
});

test('keeps landscape game dialogs inside the safe area', async ({ page }) => {
    const landscapeSafeArea = { bottom: 18, left: 47, right: 21, top: 0 };
    await page.setViewportSize({ height: 390, width: 844 });
    const session = await page.context().newCDPSession(page);
    await session.send('Emulation.setSafeAreaInsetsOverride', {
        insets: {
            bottom: landscapeSafeArea.bottom,
            bottomMax: landscapeSafeArea.bottom,
            left: landscapeSafeArea.left,
            leftMax: landscapeSafeArea.left,
            right: landscapeSafeArea.right,
            rightMax: landscapeSafeArea.right,
            top: landscapeSafeArea.top,
            topMax: landscapeSafeArea.top,
        },
    });
    await mockGardenApi(page, true);

    const response = await page.goto('/?pregled=generalno');

    expect(response?.ok()).toBe(true);
    const dialog = page.getByRole('dialog', { name: 'Profil' });
    await expect(dialog).toBeVisible({ timeout: 15_000 });
    await expect(dialog).toHaveCSS(
        'padding-left',
        `${landscapeSafeArea.left + 24}px`,
    );
    await expect(dialog).toHaveCSS(
        'padding-right',
        `${landscapeSafeArea.right + 24}px`,
    );

    // GameModal briefly scales past its final size as it opens.
    await expect(dialog).toHaveCSS('scale', 'none');
    const closeBounds = await dialog
        .getByRole('button', { name: 'Zatvori' })
        .boundingBox();
    expect(closeBounds).not.toBeNull();
    expect(closeBounds?.x).toBeGreaterThanOrEqual(landscapeSafeArea.left);
    expect(
        (closeBounds?.x ?? 0) + (closeBounds?.width ?? 0),
    ).toBeLessThanOrEqual(844 - landscapeSafeArea.right);
});

test('keeps edge-to-edge viewport behavior scoped to garden experience routes', async ({
    request,
}) => {
    const gameResponse = await request.get('/');
    const overviewResponse = await request.get('/pregled-vrta');
    const documentResponse = await request.get('/pozivnica');

    expect(gameResponse.ok()).toBe(true);
    expect(overviewResponse.ok()).toBe(true);
    expect(documentResponse.ok()).toBe(true);

    const gameHtml = await gameResponse.text();
    const overviewHtml = await overviewResponse.text();
    const documentHtml = await documentResponse.text();

    expect(gameHtml.match(/name="viewport"/gu)).toHaveLength(1);
    expect(gameHtml).toContain('viewport-fit=cover');
    expect(overviewHtml.match(/name="viewport"/gu)).toHaveLength(1);
    expect(overviewHtml).toContain('viewport-fit=cover');
    expect(documentHtml).not.toContain('viewport-fit=cover');
});

test('preserves the published Garden Android app contract', async ({
    request,
}) => {
    const manifestResponse = await request.get('/manifest.json');
    const assetLinksResponse = await request.get(
        '/.well-known/assetlinks.json',
    );

    expect(manifestResponse.ok()).toBe(true);
    expect(assetLinksResponse.ok()).toBe(true);

    const manifest = await manifestResponse.json();
    expect(manifest).toMatchObject({
        background_color: '#2e6f40',
        display: 'fullscreen',
        display_override: ['window-controls-overlay', 'standalone', 'browser'],
        id: '/',
        related_applications: [
            {
                id: 'com.gredice.vrt.twa',
                platform: 'play',
            },
        ],
        scope: 'https://vrt.gredice.com',
        start_url: '/',
        theme_color: '#2e6f40',
    });

    const assetLinks = await assetLinksResponse.json();
    expect(assetLinks).toEqual([
        {
            relation: ['delegate_permission/common.handle_all_urls'],
            target: {
                namespace: 'android_app',
                package_name: 'com.gredice.vrt.twa',
                sha256_cert_fingerprints: [
                    '33:8A:CB:39:A4:46:2F:AD:42:1B:97:63:F2:76:CE:2E:91:47:01:E0:79:37:61:C2:55:3E:EE:E3:DD:39:77:F2',
                ],
            },
        },
    ]);
});
