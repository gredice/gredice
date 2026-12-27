import { expect, test } from '@playwright/experimental-ct-react';
import {
    ColdGardenSelectionStory,
    CreateOnlySandboxGardenAccountMenuItemsStory,
    DefaultGardenMutationGateStory,
    DefaultGardenSelectionGateStory,
    EmptyGardenAccountMenuItemsStory,
    GardenAccountMenuItemsStory,
    PostStartupCrossAccountSelectionStory,
    SandboxFirstGardenAccountMenuItemsStory,
    SingleRealGardenAccountMenuItemsStory,
} from './GardenAccountMenuItemsStory';
import { HiddenPageFixture } from './HiddenPageFixture';

const accountGroupsWithOtherDefault = [
    {
        accountId: 'test-account',
        name: 'test@example.com račun',
        isCurrent: true,
        gardens: [
            {
                id: 1,
                name: 'Test',
                isDefault: false,
                isSandbox: false,
                createdAt: '2026-06-01T00:00:00.000Z',
            },
            {
                id: 2,
                name: 'Vrt za igru 1',
                isDefault: false,
                isSandbox: true,
                createdAt: '2026-06-01T00:00:00.000Z',
            },
        ],
    },
    {
        accountId: 'other-account',
        name: 'other@example.com račun',
        isCurrent: false,
        gardens: [
            {
                id: 3,
                name: 'Drugi vrt',
                isDefault: true,
                isSandbox: false,
                createdAt: '2026-06-01T00:00:00.000Z',
            },
        ],
    },
];

const accountGroupsWithCurrentDefault = accountGroupsWithOtherDefault.map(
    (group) => ({
        ...group,
        gardens: group.gardens.map((garden) => ({
            ...garden,
            isDefault: garden.id === 1,
        })),
    }),
);

const otherAccountGardenList = [
    {
        id: 3,
        name: 'Drugi vrt',
        isSandbox: false,
        createdAt: '2026-06-01T00:00:00.000Z',
    },
];

const otherAccountGardenDetail = {
    id: 3,
    name: 'Drugi vrt',
    isSandbox: false,
    isPublic: false,
    backgroundPalette: 'current',
    homeCamera: null,
    farmId: null,
    latitude: 45.739,
    longitude: 16.572,
    previewImage: null,
    previewSourceRevision: null,
    stacks: {},
    raisedBeds: [],
};

test.describe('Garden account menu items', () => {
    test('uses the startup snapshot when the selection gate mounts before scene prefetch', async ({
        mount,
        page,
    }) => {
        const queries: string[] = [];
        const extraReads: string[] = [];
        const releaseSnapshot = Promise.withResolvers<void>();
        await page.route(
            (url) => url.pathname.endsWith('/api/accounts/gardens'),
            async (route) => {
                queries.push(new URL(route.request().url()).search);
                await releaseSnapshot.promise;
                await route.fulfill({
                    json: {
                        items: accountGroupsWithOtherDefault.map((group) => ({
                            ...group,
                            isCurrent: group.accountId === 'other-account',
                        })),
                        nextCursor: null,
                        scene: {
                            garden: otherAccountGardenDetail,
                            currentAccountGardens: otherAccountGardenList,
                        },
                    },
                });
            },
        );
        await page.route(
            (url) =>
                /\/api\/gardens(?:\/(?:\d+|selected))?$/.test(url.pathname),
            async (route) => {
                extraReads.push(new URL(route.request().url()).pathname);
                await route.fulfill({ status: 503 });
            },
        );

        await mount(<ColdGardenSelectionStory />);
        await expect.poll(() => queries.length).toBe(1);
        // Keep the gate's fetch in flight when the outer scene starts its prefetch.
        await page.getByRole('button', { name: 'Prefetch scene' }).click();
        releaseSnapshot.resolve();
        const query = new URLSearchParams(queries[0]);
        expect(query.get('scene')).toBe('true');
        expect(query.get('gardenId')).toBe('3');
        await expect(page.getByTestId('current-garden-id')).toHaveText('3');
        await expect(
            page.getByTestId('current-account-garden-list'),
        ).toHaveText('3');
        expect(queries).toHaveLength(1);
        expect(extraReads).toEqual([]);
    });

    test('drops the original account list during a cold deep-link switch even when the destination list fails', async ({
        mount,
        page,
    }) => {
        const startupRequests: URL[] = [];
        const switches: string[] = [];
        const releaseList = Promise.withResolvers<void>();
        const destinationReads: string[] = [];
        await page.route(
            (url) => url.pathname.endsWith('/api/accounts/gardens'),
            (route) => {
                startupRequests.push(new URL(route.request().url()));
                return route.fulfill({
                    json: {
                        items: accountGroupsWithCurrentDefault,
                        nextCursor: null,
                        scene: {
                            garden: null,
                            currentAccountGardens:
                                accountGroupsWithCurrentDefault[0].gardens,
                        },
                    },
                });
            },
        );
        await page.route(
            '**/api/gredice/api/accounts/switch',
            async (route) => {
                switches.push(route.request().postDataJSON().accountId);
                await route.fulfill({
                    json: { success: true, accountId: 'other-account' },
                });
            },
        );
        await page.route('**/api/gredice/api/gardens/selected', (route) =>
            route.fulfill({ json: otherAccountGardenDetail }),
        );
        await page.route('**/api/gredice/api/gardens', async (route) => {
            destinationReads.push(route.request().url());
            await releaseList.promise;
            await route.fulfill({ status: 503 });
        });

        await mount(<ColdGardenSelectionStory />);
        await expect.poll(() => destinationReads.length).toBe(1);
        expect(startupRequests).toHaveLength(1);
        expect(startupRequests[0].searchParams.get('scene')).toBe('true');
        expect(startupRequests[0].searchParams.get('gardenId')).toBe('3');
        expect(switches).toEqual(['other-account']);
        await expect(page.getByTestId('current-garden-id')).toHaveText('3');
        const list = page.getByTestId('current-account-garden-list');
        await expect(list).toHaveAttribute('data-fetch-status', 'fetching');
        await expect(list).toHaveText('empty');
        releaseList.resolve();
        await expect(list).toHaveAttribute('data-status', 'error');
        await expect(list).toHaveText('empty');
        await expect(page.getByTestId('current-garden-id')).toHaveText('3');
    });

    test('switches gardens in both directions before account queries refresh', async ({
        mount,
        page,
    }) => {
        const accountSwitchRequests: string[] = [];
        await page.route(
            '**/api/gredice/api/accounts/switch',
            async (route) => {
                accountSwitchRequests.push(route.request().postData() ?? '');
                await route.fulfill({
                    contentType: 'application/json',
                    body: JSON.stringify({
                        success: true,
                        accountId: 'other-account',
                    }),
                });
            },
        );
        await mount(<GardenAccountMenuItemsStory />);

        await page.getByRole('button', { name: 'Otvori izbornik' }).click();
        await page
            .getByRole('menuitem', { name: 'Drugi vrt', exact: true })
            .click();

        await expect(page.getByTestId('selected-garden-id')).toHaveText('3', {
            timeout: 1_000,
        });

        await page.getByRole('button', { name: 'Otvori izbornik' }).click();
        await page.getByRole('menuitem', { name: 'Test', exact: true }).click();

        await expect(page.getByTestId('selected-garden-id')).toHaveText('1', {
            timeout: 1_000,
        });
        expect(accountSwitchRequests).toEqual([
            JSON.stringify({ accountId: 'other-account' }),
            JSON.stringify({ accountId: 'test-account' }),
        ]);
    });

    test('keeps sandbox gardens in a submenu with create on the trigger row', async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width: 600, height: 800 });
        await mount(<GardenAccountMenuItemsStory />);

        await page.getByRole('button', { name: 'Otvori izbornik' }).click();

        const sandboxMenuTrigger = page.getByRole('menuitem', {
            name: 'Vrtovi za igru',
        });
        const createSandboxGarden = page.getByTitle('Kreiraj vrt za igru');

        await expect(sandboxMenuTrigger).toBeVisible();
        await expect(createSandboxGarden).toBeVisible();
        await expect(page.getByText('Vrt za igru 1')).toHaveCount(0);
        await expect(
            page.getByRole('menuitem', { name: /Računi/ }),
        ).toHaveCount(0);

        const sandboxMenuBox = await sandboxMenuTrigger.boundingBox();
        const createSandboxBox = await createSandboxGarden.boundingBox();
        expect(sandboxMenuBox).not.toBeNull();
        expect(createSandboxBox).not.toBeNull();
        expect(createSandboxBox?.x ?? 0).toBeGreaterThan(
            sandboxMenuBox?.x ?? 0,
        );
        expect(
            Math.abs(
                (createSandboxBox?.y ?? 0) +
                    (createSandboxBox?.height ?? 0) / 2 -
                    ((sandboxMenuBox?.y ?? 0) +
                        (sandboxMenuBox?.height ?? 0) / 2),
            ),
        ).toBeLessThan(8);

        await sandboxMenuTrigger.hover();
        await expect(page.getByText('Vrt za igru 1')).toBeVisible();

        const sandboxGardenBox = await page
            .getByText('Vrt za igru 1')
            .boundingBox();
        expect(sandboxGardenBox).not.toBeNull();
        expect(sandboxGardenBox?.x ?? 0).toBeGreaterThanOrEqual(0);
        expect(
            (sandboxGardenBox?.x ?? 0) + (sandboxGardenBox?.width ?? 0),
        ).toBeLessThanOrEqual(600);
    });

    test('keeps the playground submenu off the create action', async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width: 1000, height: 800 });
        await mount(<GardenAccountMenuItemsStory />);

        await page.getByRole('button', { name: 'Otvori izbornik' }).click();

        const sandboxMenuTrigger = page.getByRole('menuitem', {
            name: 'Vrtovi za igru',
        });
        const createSandboxGarden = page.getByTitle('Kreiraj vrt za igru');

        await sandboxMenuTrigger.hover();
        await expect(page.getByText('Vrt za igru 1')).toBeVisible();

        const createSandboxBox = await createSandboxGarden.boundingBox();
        const submenuBox = await page.getByRole('menu').nth(1).boundingBox();
        expect(createSandboxBox).not.toBeNull();
        expect(submenuBox).not.toBeNull();
        expect(
            (createSandboxBox?.x ?? 0) + (createSandboxBox?.width ?? 0),
        ).toBeLessThanOrEqual(submenuBox?.x ?? 0);

        await createSandboxGarden.click();
    });

    test('does not open an empty playground submenu', async ({
        mount,
        page,
    }) => {
        await mount(<CreateOnlySandboxGardenAccountMenuItemsStory />);

        await page.getByRole('button', { name: 'Otvori izbornik' }).click();

        const playgroundGardensLabel = page
            .locator('span')
            .filter({ hasText: 'Vrtovi za igru' });
        await expect(playgroundGardensLabel).toBeVisible();
        await expect(
            page.getByRole('menuitem', { name: 'Vrtovi za igru' }),
        ).toHaveCount(0);
        await expect(page.getByTitle('Kreiraj vrt za igru')).toBeVisible();

        await playgroundGardensLabel.hover();
        await expect(page.getByRole('menu')).toHaveCount(1);
    });

    test('does not show billing when no gardens are available', async ({
        mount,
        page,
    }) => {
        await mount(<EmptyGardenAccountMenuItemsStory />);

        await page.getByRole('button', { name: 'Otvori izbornik' }).click();

        await expect(page.getByText('Još nemaš svoj vrt')).toBeVisible();
        await expect(
            page.getByRole('menuitem', { name: /Računi/ }),
        ).toHaveCount(0);
    });

    test('switches from a raw-first sandbox to a real garden', async ({
        mount,
        page,
    }) => {
        await mount(<SandboxFirstGardenAccountMenuItemsStory />);

        await expect(page.getByTestId('current-garden-id')).toHaveText('2');
        await expect(page.getByTestId('current-garden-kind')).toHaveText(
            'sandbox',
        );

        await page.getByRole('button', { name: 'Otvori izbornik' }).click();
        await page.getByRole('menuitem', { name: /^Test$/ }).click();

        await expect(page.getByTestId('selected-garden-id')).toHaveText('1');
        await expect(page.getByTestId('current-garden-id')).toHaveText('1');
        await expect(page.getByTestId('current-garden-kind')).toHaveText(
            'real',
        );
    });

    test('switches from a sandbox to a real garden on another account', async ({
        mount,
        page,
    }) => {
        const accountSwitchRequests: string[] = [];
        const gardenDetailRequests: string[] = [];
        let completeAccountSwitch: () => void = () => undefined;
        const accountSwitchCanComplete = new Promise<void>((resolve) => {
            completeAccountSwitch = resolve;
        });
        await page.route(
            '**/api/gredice/api/accounts/switch',
            async (route) => {
                accountSwitchRequests.push(route.request().postData() ?? '');
                await accountSwitchCanComplete;
                await route.fulfill({
                    contentType: 'application/json',
                    body: JSON.stringify({
                        success: true,
                        accountId: 'other-account',
                    }),
                });
            },
        );
        await page.route(
            '**/api/gredice/api/gardens/selected',
            async (route) => {
                expect(route.request().headers()['x-gredice-garden-id']).toBe(
                    '3',
                );
                gardenDetailRequests.push(route.request().url());
                await route.fulfill({
                    contentType: 'application/json',
                    body: JSON.stringify(otherAccountGardenDetail),
                });
            },
        );
        await page.route('**/api/gredice/api/gardens', async (route) => {
            await route.fulfill({
                contentType: 'application/json',
                body: JSON.stringify({
                    items: otherAccountGardenList,
                    nextCursor: null,
                }),
            });
        });
        await mount(<SandboxFirstGardenAccountMenuItemsStory />);

        await page.getByRole('button', { name: 'Otvori izbornik' }).click();
        await page
            .getByRole('menuitem', { name: 'Drugi vrt', exact: true })
            .click();

        await expect.poll(() => accountSwitchRequests.length).toBe(1);
        await expect(page.getByTestId('selected-garden-id')).toHaveText('2');
        await expect(page.getByTestId('current-garden-id')).toHaveText('2');
        expect(gardenDetailRequests).toEqual([]);

        completeAccountSwitch();

        await expect(page.getByTestId('selected-garden-id')).toHaveText('3');
        await expect(page.getByTestId('current-garden-id')).toHaveText('3');
        await expect(page.getByTestId('current-garden-kind')).toHaveText(
            'real',
        );
        await expect.poll(() => gardenDetailRequests.length).toBe(1);
        expect(accountSwitchRequests).toEqual([
            JSON.stringify({ accountId: 'other-account' }),
        ]);
    });

    test('marks only real gardens as default without switching gardens', async ({
        mount,
        page,
    }) => {
        const defaultGardenRequests: string[] = [];
        const accountSwitchRequests: string[] = [];
        await page.route(
            '**/api/gredice/api/accounts/gardens/default',
            async (route) => {
                defaultGardenRequests.push(route.request().postData() ?? '');
                await route.fulfill({
                    contentType: 'application/json',
                    body: JSON.stringify({
                        accountId: 'other-account',
                        gardenId: 3,
                    }),
                });
            },
        );
        await page.route(
            '**/api/gredice/api/accounts/gardens',
            async (route) => {
                await route.fulfill({
                    contentType: 'application/json',
                    body: JSON.stringify({
                        items: accountGroupsWithOtherDefault,
                        nextCursor: null,
                    }),
                });
            },
        );
        await page.route(
            '**/api/gredice/api/accounts/switch',
            async (route) => {
                accountSwitchRequests.push(route.request().postData() ?? '');
                await route.fulfill({
                    contentType: 'application/json',
                    body: JSON.stringify({
                        success: true,
                        accountId: 'other-account',
                    }),
                });
            },
        );
        await mount(<SandboxFirstGardenAccountMenuItemsStory />);

        await page.getByRole('button', { name: 'Otvori izbornik' }).click();
        await expect(
            page.getByTitle('Postavi Test kao zadani vrt'),
        ).toBeVisible();
        await expect(
            page.getByTitle('Postavi Drugi vrt kao zadani vrt'),
        ).toBeVisible();
        await expect(
            page.getByTitle(/Postavi Vrt za igru 1 kao zadani vrt/),
        ).toHaveCount(0);

        await page.getByTitle('Postavi Drugi vrt kao zadani vrt').click();

        await expect
            .poll(() => defaultGardenRequests)
            .toEqual([JSON.stringify({ gardenId: 3 })]);
        expect(accountSwitchRequests).toEqual([]);
        await expect(page.getByTestId('selected-garden-id')).toHaveText('2');
        await expect(page.getByTestId('current-garden-id')).toHaveText('2');
        await expect(
            page.getByTitle('Drugi vrt je zadani vrt'),
        ).toHaveAttribute('data-default-garden', 'true');
    });

    test('reaches a default-garden action with menu keyboard navigation', async ({
        mount,
        page,
    }) => {
        const defaultGardenRequests: string[] = [];
        await page.route(
            '**/api/gredice/api/accounts/gardens/default',
            async (route) => {
                defaultGardenRequests.push(route.request().postData() ?? '');
                await route.fulfill({
                    contentType: 'application/json',
                    body: JSON.stringify({
                        accountId: 'test-account',
                        gardenId: 1,
                    }),
                });
            },
        );
        await page.route(
            '**/api/gredice/api/accounts/gardens',
            async (route) => {
                await route.fulfill({
                    contentType: 'application/json',
                    body: JSON.stringify({
                        items: accountGroupsWithCurrentDefault,
                        nextCursor: null,
                    }),
                });
            },
        );
        await mount(<GardenAccountMenuItemsStory />);

        const trigger = page.getByRole('button', {
            name: 'Otvori izbornik',
        });
        await trigger.focus();
        await page.keyboard.press('Enter');
        await expect(
            page.getByRole('menuitem', { name: 'Test', exact: true }),
        ).toBeFocused();

        await page.keyboard.press('ArrowDown');
        await expect(
            page.getByTitle('Postavi Test kao zadani vrt'),
        ).toBeFocused();
        await page.keyboard.press('Enter');

        await expect
            .poll(() => defaultGardenRequests)
            .toEqual([JSON.stringify({ gardenId: 1 })]);
    });

    test('keeps the current garden open while changing the default', async ({
        mount,
        page,
    }) => {
        const defaultGardenRequests: string[] = [];
        const accountSwitchRequests: string[] = [];
        await page.route(
            '**/api/gredice/api/accounts/gardens/default',
            async (route) => {
                defaultGardenRequests.push(route.request().postData() ?? '');
                await route.fulfill({
                    contentType: 'application/json',
                    body: JSON.stringify({
                        accountId: 'other-account',
                        gardenId: 3,
                    }),
                });
            },
        );
        await page.route(
            '**/api/gredice/api/accounts/gardens',
            async (route) => {
                await route.fulfill({
                    contentType: 'application/json',
                    body: JSON.stringify({
                        items: accountGroupsWithOtherDefault,
                        nextCursor: null,
                    }),
                });
            },
        );
        await page.route(
            '**/api/gredice/api/accounts/switch',
            async (route) => {
                accountSwitchRequests.push(route.request().postData() ?? '');
                await route.fulfill({
                    contentType: 'application/json',
                    body: JSON.stringify({
                        success: true,
                        accountId: 'other-account',
                    }),
                });
            },
        );

        await mount(<DefaultGardenMutationGateStory />);
        await expect(page.getByTestId('selected-garden-id')).toHaveText(
            'default',
        );
        await expect(page.getByTestId('current-garden-id')).toHaveText('1');

        await page.getByRole('button', { name: 'Otvori izbornik' }).click();
        await page.getByTitle('Postavi Drugi vrt kao zadani vrt').click();

        await expect(page.getByTestId('selected-garden-id')).toHaveText('1');
        await expect(page.getByTestId('current-garden-id')).toHaveText('1');
        await expect
            .poll(() => defaultGardenRequests)
            .toEqual([JSON.stringify({ gardenId: 3 })]);
        expect(accountSwitchRequests).toEqual([]);
    });

    test('hides default controls when only one real garden is accessible', async ({
        mount,
        page,
    }) => {
        await mount(<SingleRealGardenAccountMenuItemsStory />);

        await page.getByRole('button', { name: 'Otvori izbornik' }).click();

        await expect(page.getByTitle(/zadani vrt/)).toHaveCount(0);
    });

    test('switches accounts before opening a cross-account default garden', async ({
        mount,
        page,
    }) => {
        // A garden missing from a loaded list may only be cached or partial,
        // so its unresolved purchase keeps its replay key.
        const unlistedGardenPurchaseKey =
            'gredice.hud-purchase.v1:["test-account",1]';
        const listedGardenPurchaseKey =
            'gredice.hud-purchase.v1:["other-account",3]';
        const storedPurchase = JSON.stringify({
            command: {
                blockName: 'Tree',
                expectedExistingBlocks: [],
                operationId: 'purchase-1',
                position: { x: 1, y: 1 },
            },
            createdAt: Date.now(),
        });
        await page.evaluate(
            ({ keys, purchase }) => {
                for (const key of keys) {
                    sessionStorage.setItem(key, purchase);
                }
            },
            {
                keys: [unlistedGardenPurchaseKey, listedGardenPurchaseKey],
                purchase: storedPurchase,
            },
        );
        const accountSwitchRequests: string[] = [];
        const gardenDetailRequests: string[] = [];
        let completeAccountSwitch: () => void = () => undefined;
        const accountSwitchCanComplete = new Promise<void>((resolve) => {
            completeAccountSwitch = resolve;
        });
        let completeGardenListRefresh: () => void = () => undefined;
        const gardenListRefreshCanComplete = new Promise<void>((resolve) => {
            completeGardenListRefresh = resolve;
        });
        await page.route(
            '**/api/gredice/api/accounts/switch',
            async (route) => {
                accountSwitchRequests.push(route.request().postData() ?? '');
                await accountSwitchCanComplete;
                await route.fulfill({
                    contentType: 'application/json',
                    body: JSON.stringify({
                        success: true,
                        accountId: 'other-account',
                    }),
                });
            },
        );
        await page.route(
            '**/api/gredice/api/gardens/selected',
            async (route) => {
                expect(route.request().headers()['x-gredice-garden-id']).toBe(
                    '3',
                );
                gardenDetailRequests.push(route.request().url());
                await route.fulfill({
                    contentType: 'application/json',
                    body: JSON.stringify(otherAccountGardenDetail),
                });
            },
        );
        await page.route('**/api/gredice/api/gardens', async (route) => {
            await gardenListRefreshCanComplete;
            await route.fulfill({
                contentType: 'application/json',
                body: JSON.stringify({
                    items: otherAccountGardenList,
                    nextCursor: null,
                }),
            });
        });

        await mount(<DefaultGardenSelectionGateStory />);

        await expect.poll(() => accountSwitchRequests.length).toBe(1);
        await expect(page.getByTestId('default-garden-ready')).toHaveCount(0);
        expect(gardenDetailRequests).toEqual([]);
        await expect
            .poll(() =>
                page.evaluate(
                    (keys) => keys.map((key) => sessionStorage.getItem(key)),
                    [unlistedGardenPurchaseKey, listedGardenPurchaseKey],
                ),
            )
            .toEqual([storedPurchase, storedPurchase]);

        completeAccountSwitch();

        await expect(page.getByTestId('default-garden-ready')).toBeVisible();
        await expect(page.getByTestId('current-garden-id')).toHaveText('3');
        await expect.poll(() => gardenDetailRequests.length).toBe(1);
        completeGardenListRefresh();
        expect(accountSwitchRequests).toEqual([
            JSON.stringify({ accountId: 'other-account' }),
        ]);
    });

    test('opens the garden after an account switch that ended on a hidden page', async ({
        mount,
        page,
    }) => {
        let completeAccountSwitch: () => void = () => undefined;
        const accountSwitchCanComplete = new Promise<void>((resolve) => {
            completeAccountSwitch = resolve;
        });
        await page.route(
            '**/api/gredice/api/accounts/switch',
            async (route) => {
                await accountSwitchCanComplete;
                await route.fulfill({
                    contentType: 'application/json',
                    body: JSON.stringify({
                        success: true,
                        accountId: 'other-account',
                    }),
                });
            },
        );
        await page.route('**/api/gredice/api/gardens/selected', (route) =>
            route.fulfill({
                contentType: 'application/json',
                body: JSON.stringify(otherAccountGardenDetail),
            }),
        );
        await page.route('**/api/gredice/api/gardens', (route) =>
            route.fulfill({
                contentType: 'application/json',
                body: JSON.stringify({
                    items: otherAccountGardenList,
                    nextCursor: null,
                }),
            }),
        );
        const switching = page.waitForRequest('**/accounts/switch');
        const switched = page.waitForResponse('**/accounts/switch');

        const fixture = await mount(
            <HiddenPageFixture>
                <DefaultGardenSelectionGateStory />
            </HiddenPageFixture>,
        );
        await switching;
        await fixture.update(
            <HiddenPageFixture hidden>
                <DefaultGardenSelectionGateStory />
            </HiddenPageFixture>,
        );
        completeAccountSwitch();
        await (await switched).finished();
        await fixture.update(
            <HiddenPageFixture>
                <DefaultGardenSelectionGateStory />
            </HiddenPageFixture>,
        );

        await expect(page.getByTestId('default-garden-ready')).toBeVisible();
        await expect(page.getByTestId('current-garden-id')).toHaveText('3');
    });

    test('switches accounts after a post-startup cross-account URL change', async ({
        mount,
        page,
    }) => {
        const accountSwitchRequests: string[] = [];
        const gardenDetailRequests: string[] = [];
        let completeAccountSwitch: () => void = () => undefined;
        const accountSwitchCanComplete = new Promise<void>((resolve) => {
            completeAccountSwitch = resolve;
        });
        await page.route(
            '**/api/gredice/api/accounts/switch',
            async (route) => {
                accountSwitchRequests.push(route.request().postData() ?? '');
                await accountSwitchCanComplete;
                await route.fulfill({
                    contentType: 'application/json',
                    body: JSON.stringify({
                        success: true,
                        accountId: 'other-account',
                    }),
                });
            },
        );
        await page.route(
            '**/api/gredice/api/gardens/selected',
            async (route) => {
                expect(route.request().headers()['x-gredice-garden-id']).toBe(
                    '3',
                );
                gardenDetailRequests.push(route.request().url());
                await route.fulfill({
                    contentType: 'application/json',
                    body: JSON.stringify(otherAccountGardenDetail),
                });
            },
        );
        await page.route('**/api/gredice/api/gardens', async (route) => {
            await route.fulfill({
                contentType: 'application/json',
                body: JSON.stringify({
                    items: otherAccountGardenList,
                    nextCursor: null,
                }),
            });
        });

        await mount(<PostStartupCrossAccountSelectionStory />);
        await expect(
            page.getByTestId('post-startup-selection-ready'),
        ).toBeVisible();
        await expect(page.getByTestId('current-garden-id')).toHaveText('1');

        await page
            .getByRole('button', { name: 'Otvori drugi vrt putem URL-a' })
            .click();

        await expect.poll(() => accountSwitchRequests.length).toBe(1);
        await expect(
            page.getByTestId('post-startup-selection-ready'),
        ).toHaveCount(0);
        expect(gardenDetailRequests).toEqual([]);

        completeAccountSwitch();

        await expect(
            page.getByTestId('post-startup-selection-ready'),
        ).toBeVisible();
        await expect(page.getByTestId('selected-garden-id')).toHaveText('3');
        await expect(page.getByTestId('current-garden-id')).toHaveText('3');
        await expect.poll(() => gardenDetailRequests.length).toBe(1);
        expect(accountSwitchRequests).toEqual([
            JSON.stringify({ accountId: 'other-account' }),
        ]);
    });
});
