import type {
    FavoriteEntityType,
    FavoriteItem,
    PlantData,
    PlantSortData,
    SetFavoriteInput,
} from '@gredice/client';
import { expect, test } from '@playwright/experimental-ct-react';
import type { Locator, Page, Route } from '@playwright/test';
import { settleMotion } from './motionTestSupport';
import {
    OperationFavoriteTestStory,
    RaisedBedCloseupHudStory,
    RaisedBedFieldDndDialogStory,
    RaisedBedFieldHudStory,
    RaisedBedFieldSuggestionsStory,
    RaisedBedInfoModalStory,
    RemountedOperationFavoriteTestStory,
} from './RaisedBedFieldHudStory';
import {
    allPlants,
    allSorts,
    buildCartItem,
    buildOperation,
    type FieldConfig,
    type RaisedBedScenario,
    testSorts,
} from './raisedBedFieldHudScenarios';

const MOBILE_VIEWPORT = { width: 390, height: 844 };
const DESKTOP_VIEWPORT = { width: 1280, height: 800 };

test('empty bed defers varieties until a quick pick and permits one retry after a lookup failure', async ({
    mount,
    page,
}) => {
    let requests = 0;
    let unlock = () => {};
    const lookup = new Promise<void>((resolve) => {
        unlock = resolve;
    });
    const writes: unknown[] = [];
    await page.route('**/entities/plantSort**', async (route) => {
        requests++;
        if (requests === 1) return route.fulfill({ status: 503 });
        await lookup;
        await route.fulfill({
            json: {
                items: [{ ...testSorts.tomato, id: 229 }],
                nextCursor: null,
            },
        });
    });
    await page.route('**/shopping-cart', async (route) => {
        if (route.request().method() === 'POST')
            writes.push(route.request().postDataJSON());
        await route.fulfill({ json: { items: [] } });
    });
    await mount(
        <RaisedBedCloseupHudStory scenario={{ fields: [], sorts: null }} />,
    );
    const salad = page.getByRole('button', { name: /Salata mix/ });
    await expect(salad).toBeEnabled();
    await expect(
        page.locator('[data-raised-bed-plant-picker-trigger]'),
    ).toHaveCount(18);
    expect(requests).toBe(0);
    await salad.click();
    await expect(page.getByRole('alert')).toHaveText(
        'Sorte nisu učitane. Pokušaj ponovo.',
    );
    expect(writes).toEqual([]);

    await salad.evaluate((button) => {
        if (button instanceof HTMLButtonElement) {
            button.click();
            button.click();
        }
    });
    await expect(salad).toBeDisabled();
    await expect.poll(() => requests).toBe(2);
    unlock();
    await expect.poll(() => writes.length).toBe(1);
    expect(writes[0]).toMatchObject({
        entityId: '229',
        gardenId: 1,
        raisedBedId: 1,
        positionIndex: 0,
    });
    await expect(salad).toBeEnabled();
    expect(writes).toHaveLength(1);
});

test('switching beds during a cold quick pick cancels its pending writes', async ({
    mount,
    page,
}) => {
    let unlock = () => {};
    const lookup = new Promise<void>((resolve) => {
        unlock = resolve;
    });
    let requests = 0;
    const writes: unknown[] = [];
    await page.route('**/entities/plantSort**', async (route) => {
        requests++;
        await lookup;
        await route.fulfill({
            json: {
                items: [{ ...testSorts.tomato, id: 229 }],
                nextCursor: null,
            },
        });
    });
    await page.route('**/shopping-cart', async (route) => {
        if (route.request().method() === 'POST')
            writes.push(route.request().postDataJSON());
        await route.fulfill({ json: { items: [] } });
    });
    const scenario = { fields: [], sorts: null };
    const fixture = await mount(
        <RaisedBedFieldSuggestionsStory scenario={scenario} />,
    );
    await page.getByRole('button', { name: /Salata mix/ }).click();
    await expect.poll(() => requests).toBe(1);
    await fixture.update(
        <RaisedBedFieldSuggestionsStory scenario={scenario} raisedBedId={2} />,
    );
    await expect(
        page.locator('[data-quick-sowing-recommendations]'),
    ).toHaveCount(0);
    const received = page.waitForResponse('**/entities/plantSort**');
    unlock();
    await (await received).finished();
    await page.evaluate(() => new Promise(requestAnimationFrame));
    expect(writes).toEqual([]);
});

for (const sowDays of [3, 20]) {
    test(`not sprouted confirmation explains refund at ${sowDays} days`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize(MOBILE_VIEWPORT);
        await mount(
            <RaisedBedFieldHudStory
                scenario={{
                    fields: [
                        {
                            positionIndex: 0,
                            plantSortId: testSorts.tomato.id,
                            plantStatus: 'sowed',
                            plantSowDate: new Date(
                                Date.now() - sowDays * 24 * 60 * 60 * 1000,
                            ).toISOString(),
                        },
                    ],
                }}
                positionIndex={0}
            />,
        );
        await page.getByRole('button').first().click();
        await page
            .getByRole('button', { name: 'Promijeni stanje biljke: Posijana' })
            .click();
        await page
            .getByRole('button', { name: 'Nije proklijala', exact: true })
            .click();
        const confirmation = page.getByRole('alertdialog', {
            name: 'Potvrda promjene stanja',
        });
        await expect(confirmation).toContainText(
            sowDays >= 15
                ? 'Puni plaćeni iznos sadnje'
                : 'Ova promjena stanja neće vratiti suncokrete',
        );
        await expect(
            confirmation.getByRole('button', { name: 'Odustani' }),
        ).toBeVisible();
        const overflows = await confirmation.evaluate(
            (node) => node.scrollWidth > node.clientWidth,
        );
        expect(overflows).toBe(false);
    });
}

test('not sprouted confirmation refuses a refund after recorded growth', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(MOBILE_VIEWPORT);
    await mount(
        <RaisedBedFieldHudStory
            scenario={{
                fields: [
                    {
                        positionIndex: 0,
                        plantSortId: testSorts.tomato.id,
                        plantStatus: 'sowed',
                        plantSowDate: new Date(
                            Date.now() - 20 * 24 * 60 * 60 * 1000,
                        ).toISOString(),
                        statusChanges: [
                            {
                                status: 'sprouted',
                                occurredAt: new Date(
                                    Date.now() - 10 * 24 * 60 * 60 * 1000,
                                ).toISOString(),
                            },
                            {
                                status: 'sowed',
                                occurredAt: new Date().toISOString(),
                            },
                        ],
                    },
                ],
            }}
            positionIndex={0}
        />,
    );
    await page.getByRole('button').first().click();
    await page
        .getByRole('button', { name: 'Promijeni stanje biljke: Posijana' })
        .click();
    await page
        .getByRole('button', { name: 'Nije proklijala', exact: true })
        .click();
    const confirmation = page.getByRole('alertdialog', {
        name: 'Potvrda promjene stanja',
    });
    await expect(confirmation).toContainText('već proklijala');
    await expect(confirmation).toContainText(
        'Ova promjena stanja neće vratiti suncokrete',
    );
});

async function expectRenderedGameIcon(icon: Locator, label?: string) {
    if (label) await expect(icon.locator('title')).toHaveText(label);
    const artwork = icon.locator('image');
    await expect(artwork).toBeVisible();
    await artwork.evaluate(async (element) => {
        const url = element.getAttribute('href');
        if (!url) throw new Error('Missing game icon artwork');
        const image = new Image();
        image.src = url;
        await image.decode();
    });
}

const favoriteTimestamp = '2026-06-01T00:00:00.000Z';
const healthRecommendationsViewedEvent =
    'game_plant_health_recommendations_viewed';

async function scrollFadeSize(viewport: Locator, edge: 'b' | 't') {
    return viewport.evaluate((element, property) => {
        const value = getComputedStyle(element).getPropertyValue(property);
        const measurement = document.createElement('div');
        measurement.style.cssText = `position:fixed;visibility:hidden;width:${value}`;
        document.body.appendChild(measurement);
        const width = measurement.getBoundingClientRect().width;
        measurement.remove();
        return width;
    }, `--scroll-fade-${edge}`);
}

type AnalyticsEvent = {
    eventName: string;
    properties?: Record<string, unknown>;
};

declare global {
    interface Window {
        recordGameAnalyticsEvent?: (event: unknown) => void;
    }
}

function favoriteItem({
    entityId,
    entityType,
}: {
    entityId: number;
    entityType: FavoriteEntityType;
}): FavoriteItem {
    return {
        id: entityId,
        entityType,
        entityId,
        createdAt: favoriteTimestamp,
        updatedAt: favoriteTimestamp,
    };
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function isFavoriteRequestBody(value: unknown): value is SetFavoriteInput {
    if (!isRecord(value)) {
        return false;
    }

    return (
        typeof value.entityType === 'string' &&
        ['plant', 'plantSort', 'operation'].includes(value.entityType) &&
        typeof value.entityId === 'number' &&
        typeof value.favorited === 'boolean'
    );
}

async function mockFavoriteRequests(
    page: Page,
    initialFavorites: FavoriteItem[],
) {
    let favorites = [...initialFavorites];
    const writes: SetFavoriteInput[] = [];

    await page.route('**/api/gredice/api/favorites**', async (route) => {
        const request = route.request();

        if (request.method() === 'PUT') {
            const body = request.postDataJSON();
            if (!isFavoriteRequestBody(body)) {
                throw new Error('Invalid favorite request body');
            }
            writes.push(body);
            favorites = body.favorited
                ? [
                      favoriteItem({
                          entityType: body.entityType,
                          entityId: body.entityId,
                      }),
                      ...favorites.filter(
                          (favorite) =>
                              favorite.entityType !== body.entityType ||
                              favorite.entityId !== body.entityId,
                      ),
                  ]
                : favorites.filter(
                      (favorite) =>
                          favorite.entityType !== body.entityType ||
                          favorite.entityId !== body.entityId,
                  );

            await route.fulfill({
                body: JSON.stringify({
                    favorited: body.favorited,
                    favorite: body.favorited
                        ? favoriteItem({
                              entityType: body.entityType,
                              entityId: body.entityId,
                          })
                        : null,
                }),
                contentType: 'application/json',
                status: 200,
            });
            return;
        }

        await route.fulfill({
            body: JSON.stringify({ favorites }),
            contentType: 'application/json',
            status: 200,
        });
    });

    return writes;
}

const localFavoriteModes: ('mock' | 'sandbox')[] = ['mock', 'sandbox'];
for (const favoriteTestMode of localFavoriteModes) {
    test(`favorite operations can toggle locally in ${favoriteTestMode} mode`, async ({
        mount,
        page,
    }) => {
        const requests: string[] = [];
        await page.route('**/api/gredice/api/favorites**', async (route) => {
            requests.push(route.request().method());
            await route.fulfill({ status: 401 });
        });

        await mount(
            <OperationFavoriteTestStory favoriteTestMode={favoriteTestMode} />,
        );
        const toggle = page.locator('[data-favorite-entity-id="171"]');
        await expect(toggle).toHaveAttribute('aria-pressed', 'false');
        for (const pressed of ['true', 'false', 'true']) {
            await toggle.click();
            await expect(toggle).toBeEnabled();
            expect(requests).toEqual([]);
            await expect(toggle).toHaveAttribute('aria-pressed', pressed);
        }
    });
}

test('favorite star rolls back when the first write is rejected', async ({
    mount,
    page,
}) => {
    await page.route('**/api/gredice/api/favorites', (route) =>
        route.fulfill({ status: 401 }),
    );
    await mount(<OperationFavoriteTestStory favoriteTestMode="guest" />);

    const toggle = page.locator('[data-favorite-entity-id="171"]');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    const response = page.waitForResponse(
        (response) =>
            response.url().endsWith('/api/gredice/api/favorites') &&
            response.request().method() === 'PUT',
    );
    await toggle.click();
    expect((await response).status()).toBe(401);
    await expect(toggle).toBeEnabled();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
});

test('local favorite toggles while offline', async ({ mount, page }) => {
    await page.route('**/api/gredice/api/favorites**', (route) =>
        route.abort(),
    );
    await mount(<OperationFavoriteTestStory favoriteTestMode="sandbox" />);
    const toggle = page.locator('[data-favorite-entity-id="171"]');
    await page.context().setOffline(true);
    try {
        await page.waitForFunction(() => !navigator.onLine);

        await toggle.click();
        await expect(toggle).toHaveAttribute('aria-pressed', 'true');
        await expect(toggle).toBeEnabled();
        await toggle.click();
        await expect(toggle).toHaveAttribute('aria-pressed', 'false');
        await expect(toggle).toBeEnabled();
    } finally {
        await page.context().setOffline(false);
    }
});

test('a favorite write stays pending across instances and a dialog remount', async ({
    mount,
    page,
}) => {
    let pendingAdd: Route | undefined;
    const writes: SetFavoriteInput[] = [];
    let reads = 0;
    await page.route('**/api/gredice/api/favorites', async (route) => {
        if (route.request().method() === 'GET') {
            reads++;
            await route.fulfill({ status: 503 });
            return;
        }
        const input: unknown = route.request().postDataJSON();
        if (!isFavoriteRequestBody(input)) {
            throw new Error('Invalid favorite request body');
        }
        writes.push(input);
        if (input.favorited) {
            pendingAdd = route;
            return;
        }
        await route.fulfill({ status: 500 });
    });

    await mount(<RemountedOperationFavoriteTestStory />);
    const dialogToggle = page
        .getByTestId('dialog-favorite')
        .getByRole('button');
    const otherToggle = page.getByTestId('other-favorite').getByRole('button');
    await dialogToggle.click();
    await expect(dialogToggle).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => writes.length).toBe(1);
    await expect(otherToggle).toBeDisabled();
    await expect(otherToggle).toHaveAttribute('aria-pressed', 'true');

    await page.getByRole('button', { name: 'Close dialog' }).click();
    await expect(dialogToggle).toHaveCount(0);
    await page.getByRole('button', { name: 'Reopen dialog' }).click();
    await expect(dialogToggle).toBeDisabled();
    await expect(dialogToggle).toHaveAttribute('aria-pressed', 'true');

    await page
        .getByRole('button', { name: 'Attempt overlapping removal' })
        .click();
    await expect(page.getByRole('status')).toHaveText(
        'A favorite update is already pending',
    );
    expect(writes).toEqual([
        { entityId: 171, entityType: 'operation', favorited: true },
    ]);
    expect(reads).toBe(0);
    await expect(dialogToggle).toBeDisabled();
    await expect(dialogToggle).toHaveAttribute('aria-pressed', 'true');

    const reconciliation = page.waitForResponse(
        (response) =>
            response.url().endsWith('/api/gredice/api/favorites') &&
            response.request().method() === 'GET',
    );
    if (!pendingAdd) {
        throw new Error('Expected the original favorite add request');
    }
    await pendingAdd.fulfill({ status: 500 });
    expect((await reconciliation).status()).toBe(503);
    for (const toggle of [dialogToggle, otherToggle]) {
        await expect(toggle).toBeEnabled();
        await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    }
    expect(reads).toBe(1);
});

const favoriteRaceScenarios = [
    { name: 'first write fails first', firstToSettle: 171, succeeds: false },
    { name: 'second write fails first', firstToSettle: 172, succeeds: false },
    {
        name: 'add succeeds before a rejected removal',
        firstToSettle: 172,
        succeeds: true,
        initialFirstFavorite: true,
    },
];

for (const {
    name,
    firstToSettle,
    succeeds,
    initialFirstFavorite = false,
} of favoriteRaceScenarios) {
    test(`overlapping favorite writes reconcile once when the ${name}`, async ({
        mount,
        page,
    }) => {
        const pending = new Map<number, Route>();
        let reads = 0;
        await page.route('**/api/gredice/api/favorites', async (route) => {
            if (route.request().method() === 'GET') {
                reads++;
                // A failed reconciliation exposes the state left by rollback.
                await route.fulfill({ status: 503 });
                return;
            }

            const input: unknown = route.request().postDataJSON();
            if (!isFavoriteRequestBody(input)) {
                throw new Error('Invalid favorite request body');
            }
            expect(input.favorited).toBe(
                !(initialFirstFavorite && input.entityId === 171),
            );
            pending.set(input.entityId, route);
        });

        await mount(
            <OperationFavoriteTestStory
                entityIds={[171, 172]}
                favorites={
                    initialFirstFavorite
                        ? [
                              favoriteItem({
                                  entityId: 171,
                                  entityType: 'operation',
                              }),
                          ]
                        : []
                }
                favoriteTestMode="authenticated"
            />,
        );
        const first = page.locator('[data-favorite-entity-id="171"]');
        const second = page.locator('[data-favorite-entity-id="172"]');
        await first.click();
        await second.click();

        const lastToSettle = firstToSettle === 171 ? 172 : 171;
        await expect.poll(() => pending.size).toBe(2);
        const firstResponse = pending.get(firstToSettle);
        const lastResponse = pending.get(lastToSettle);
        if (!firstResponse || !lastResponse) {
            throw new Error('Expected requests for both favorites');
        }

        const settledToggle = firstToSettle === 171 ? first : second;
        const pendingToggle = firstToSettle === 171 ? second : first;
        await expect(first).toHaveAttribute(
            'aria-pressed',
            `${!initialFirstFavorite}`,
        );
        await expect(second).toHaveAttribute('aria-pressed', 'true');
        await firstResponse.fulfill(
            succeeds
                ? {
                      json: {
                          favorited: true,
                          favorite: favoriteItem({
                              entityId: firstToSettle,
                              entityType: 'operation',
                          }),
                      },
                  }
                : { status: 500 },
        );
        await expect(settledToggle).toBeEnabled();
        await expect(settledToggle).toHaveAttribute(
            'aria-pressed',
            `${succeeds}`,
        );
        await expect(pendingToggle).toBeDisabled();
        await expect(pendingToggle).toHaveAttribute(
            'aria-pressed',
            `${!initialFirstFavorite}`,
        );
        expect(reads).toBe(0);

        const reconciliation = page.waitForResponse(
            (response) =>
                response.url().endsWith('/api/gredice/api/favorites') &&
                response.request().method() === 'GET',
        );
        await lastResponse.fulfill({ status: 500 });
        expect((await reconciliation).status()).toBe(503);
        await expect(pendingToggle).toBeEnabled();
        await expect(pendingToggle).toHaveAttribute(
            'aria-pressed',
            `${initialFirstFavorite}`,
        );
        await expect(settledToggle).toHaveAttribute(
            'aria-pressed',
            `${succeeds}`,
        );
        expect(reads).toBe(1);
    });
}

async function captureGameAnalyticsEvents(page: Page) {
    const analyticsEvents: AnalyticsEvent[] = [];

    await page.exposeFunction('recordGameAnalyticsEvent', (event: unknown) => {
        if (!isRecord(event) || typeof event.eventName !== 'string') {
            return;
        }

        analyticsEvents.push({
            eventName: event.eventName,
            properties: isRecord(event.properties)
                ? event.properties
                : undefined,
        });
    });

    await page.evaluate(() => {
        window.addEventListener('gredice:game-analytics', (event) => {
            if (event instanceof CustomEvent) {
                window.recordGameAnalyticsEvent?.(event.detail);
            }
        });
    });

    return analyticsEvents;
}

function countAnalyticsEvents(
    analyticsEvents: AnalyticsEvent[],
    eventName: string,
) {
    return analyticsEvents.filter((event) => event.eventName === eventName)
        .length;
}

async function expectPhotoButtonHoverAffordance(photoButton: Locator) {
    const overlay = photoButton.locator(
        '[data-raised-bed-photo-hover-overlay]',
    );
    const media = photoButton.locator('[data-raised-bed-photo-media]');

    await photoButton.hover();
    await expect
        .poll(async () =>
            Number(
                await overlay.evaluate(
                    (element) => getComputedStyle(element).opacity,
                ),
            ),
        )
        .toBeGreaterThan(0.9);
    await expect
        .poll(async () =>
            media.evaluate((element) => {
                const scale = getComputedStyle(element).scale;
                if (!scale || scale === 'none') {
                    return 1;
                }

                return Number(scale.split(' ')[0]);
            }),
        )
        .toBeGreaterThan(1.01);
}

function emptyScenario(): RaisedBedScenario {
    return { fields: [] };
}

function emptyFieldOperationsScenario(): RaisedBedScenario {
    return {
        fields: [],
        raisedBedStatus: 'active',
        operations: [
            buildOperation({
                appliesToEmptyFields: true,
                id: 191,
                name: 'mock-empty-field-preparation',
                label: 'Priprema praznog polja',
                stageName: 'soilPreparation',
                stageLabel: 'Priprema tla',
            }),
            buildOperation({
                appliesToAllTargets: true,
                id: 192,
                name: 'mock-plant-specific-care',
                label: 'Njega određene biljke',
                stageName: 'maintenance',
                stageLabel: 'Održavanje',
            }),
        ],
    };
}

function abandonedScenario(): RaisedBedScenario {
    return {
        fields: [],
        raisedBedAbandonReason: 'inactivity',
        raisedBedStatus: 'abandoned',
    };
}

function cartScenario(): RaisedBedScenario {
    return {
        fields: [],
        cartItems: [
            buildCartItem({
                id: 11,
                sort: testSorts.tomato,
                positionIndex: 0,
                scheduledDate: '2026-05-20T00:00:00.000Z',
            }),
        ],
    };
}

function checkedOutScheduledScenario(): RaisedBedScenario {
    return {
        fields: [
            {
                positionIndex: 0,
                plantSortId: testSorts.tomato.id,
                plantStatus: 'planned',
                plantScheduledDate: '2026-05-20T00:00:00.000Z',
            },
        ],
    };
}

function plantedGrowingScenario(): RaisedBedScenario {
    return {
        fields: [
            {
                positionIndex: 0,
                plantSortId: testSorts.tomato.id,
                plantStatus: 'sprouted',
                plantSowDate: daysAgoIso(40),
                plantGrowthDate: daysAgoIso(30),
            },
        ],
    };
}

function legacyDualSowingScenario(
    includeSelectedPlanting = false,
): RaisedBedScenario {
    return {
        ...plantedGrowingScenario(),
        plantings: [
            {
                configurationSource: 'legacy',
                id: 201,
                isActive: true,
                isDeleted: false,
                layoutKey: null,
                memberships: [{ positionIndex: 0 }],
                plantSortId: testSorts.tomato.id,
            },
            ...(includeSelectedPlanting
                ? [
                      {
                          anchorPositionIndex: 0,
                          configurationSource: 'selected',
                          id: 202,
                          isActive: true,
                          isDeleted: false,
                          layoutKey: 'v1:fields:1x1:plants:2x2',
                          layoutVersion: 1,
                          lifecycleStartedAt: '2026-05-10T00:00:00.000Z',
                          memberships: [
                              {
                                  isAnchor: true,
                                  positionIndex: 0,
                                  relativeColumn: 0,
                                  relativeRow: 0,
                              },
                          ],
                          plantCount: 4,
                          plantSortId: testSorts.basil.id,
                          plantsPerAxis: 2,
                          selectedSeedingDistanceCm: 15,
                          selectedTask: null,
                          spanColumns: 1,
                          spanRows: 1,
                      },
                  ]
                : []),
        ],
    };
}

function plantedGrowingWithRecommendedOperationsScenario(): RaisedBedScenario {
    const operations = [
        buildOperation({
            id: 201,
            name: 'mock-hoeing',
            label: 'Okopavanje',
            stageName: 'maintenance',
            stageLabel: 'Održavanje',
            relativeDays: 1,
        }),
        buildOperation({
            id: 202,
            name: 'mock-weeding',
            label: 'Uklanjanje korova',
            stageName: 'maintenance',
            stageLabel: 'Održavanje',
            relativeDays: 2,
        }),
    ];
    const tomatoSortWithOperations = {
        ...testSorts.tomato,
        information: {
            ...testSorts.tomato.information,
            plant: {
                ...testSorts.tomato.information.plant,
                information: {
                    ...testSorts.tomato.information.plant.information,
                    operations,
                },
            },
        },
    };

    return {
        ...plantedGrowingScenario(),
        operations,
        sorts: [tomatoSortWithOperations],
        operationHistoryItems: [
            {
                id: 801,
                entityId: 201,
                taskVersionEventId: 801,
                entityTypeName: 'operation',
                raisedBedId: 1,
                raisedBedFieldId: 1,
                status: 'completed',
                createdAt: '2026-05-09T00:00:00.000Z',
                scheduledDate: '2026-05-10T00:00:00.000Z',
                scheduledAt: '2026-05-09T00:00:00.000Z',
                completedAt: '2026-05-10T08:00:00.000Z',
                verifiedAt: '2026-05-10T09:00:00.000Z',
                canceledAt: null,
                cancellationReason: null,
                blockedAt: null,
                blockReasonLabel: null,
                blockNote: null,
                blockImageUrls: [],
                imageUrls: [],
                completionNotes: null,
                targetLabel: 'Raised Bed 1 › Polje 1',
                statusHistory: [
                    {
                        status: 'new',
                        changedAt: '2026-05-09T00:00:00.000Z',
                    },
                    {
                        status: 'planned',
                        changedAt: '2026-05-09T00:00:00.000Z',
                    },
                    {
                        status: 'completed',
                        changedAt: '2026-05-10T09:00:00.000Z',
                    },
                ],
            },
            {
                id: 802,
                entityId: 202,
                taskVersionEventId: 802,
                entityTypeName: 'operation',
                raisedBedId: 1,
                raisedBedFieldId: 1,
                status: 'planned',
                createdAt: '2026-05-11T00:00:00.000Z',
                scheduledDate: '2026-05-12T00:00:00.000Z',
                scheduledAt: '2026-05-11T00:00:00.000Z',
                completedAt: null,
                verifiedAt: null,
                canceledAt: null,
                cancellationReason: null,
                blockedAt: null,
                blockReasonLabel: null,
                blockNote: null,
                blockImageUrls: [],
                imageUrls: [],
                completionNotes: null,
                targetLabel: 'Raised Bed 1 › Polje 1',
                statusHistory: [
                    {
                        status: 'new',
                        changedAt: '2026-05-11T00:00:00.000Z',
                    },
                    {
                        status: 'planned',
                        changedAt: '2026-05-11T00:00:00.000Z',
                    },
                ],
            },
        ],
    };
}

function plantedGrowingWithHealthRecommendedOperationsScenario(): RaisedBedScenario {
    const scenario = plantedGrowingWithRecommendedOperationsScenario();
    const healthOperation = buildOperation({
        id: 203,
        name: 'mock-pest-rinse',
        label: 'Ispiranje biljke od štetnika',
        stageName: 'maintenance',
        stageLabel: 'Održavanje',
        relativeDays: 3,
    });
    const tomatoPlantWithHealth = {
        ...testSorts.tomato.information.plant,
        health: {
            pests: [
                {
                    id: 501,
                    slug: 'mock-aphids',
                    name: 'Lisne uši',
                    kind: 'pest',
                    operations: {
                        reduction: [
                            {
                                id: healthOperation.id,
                                slug: healthOperation.slug,
                                name: healthOperation.information.name,
                                label: healthOperation.information.label,
                            },
                        ],
                    },
                },
            ],
        },
    } satisfies PlantData;

    return {
        ...scenario,
        operations: [...(scenario.operations ?? []), healthOperation],
        plants: [
            tomatoPlantWithHealth,
            testSorts.basil.information.plant,
            testSorts.lettuce.information.plant,
        ],
    };
}

function greenhouseSeedlingScenario(): RaisedBedScenario {
    return {
        fields: [
            {
                positionIndex: 0,
                plantSortId: testSorts.tomato.id,
                plantStatus: 'sprouted',
                sowingLocation: 'greenhouse',
                plantSowDate: '2026-05-01T00:00:00.000Z',
                plantGrowthDate: '2026-05-10T00:00:00.000Z',
            },
        ],
        operations: [
            buildOperation({
                appliesToAllTargets: true,
                id: 402,
                name: 'mock-seedling-check',
                label: 'Kontrola sadnice',
                stageName: 'maintenance',
                stageLabel: 'Održavanje',
                relativeDays: 2,
            }),
            buildOperation({
                id: 593,
                name: 'seedlingTranslanting',
                label: 'Presađivanje sadnice',
                stageName: 'planting',
                stageLabel: 'Sadnja',
                relativeDays: 14,
            }),
        ],
    };
}

function plantedGrowingWithOperationHistoryScenario(): RaisedBedScenario {
    const wateringOperation = buildOperation({
        id: 301,
        name: 'mock-history-watering',
        label: 'Površinsko zalijevanje gredice (20L)',
        stageName: 'maintenance',
        stageLabel: 'Održavanje',
    });
    const tomatoSortWithOperation = {
        ...testSorts.tomato,
        information: {
            ...testSorts.tomato.information,
            plant: {
                ...testSorts.tomato.information.plant,
                information: {
                    ...testSorts.tomato.information.plant.information,
                    operations: [wateringOperation],
                },
            },
        },
    };

    return {
        ...plantedGrowingScenario(),
        operations: [wateringOperation],
        sorts: [tomatoSortWithOperation],
        operationDiaryEntries: [
            {
                id: 991,
                name: 'Savjeti suncokreta',
                description:
                    '## Sažetak stanja\n\nBiljka izgleda dobro nakon zalijevanja.',
                status: null,
                timestamp: new Date('2026-05-10T10:00:00.000Z'),
                imageUrls: ['https://example.com/watering.jpg'],
                isMarkdown: true,
            },
        ],
        operationHistoryItems: [
            {
                id: 901,
                entityId: wateringOperation.id,
                taskVersionEventId: 901,
                entityTypeName: 'operation',
                raisedBedId: 1,
                raisedBedFieldId: 1,
                status: 'confirmed',
                createdAt: '2026-05-10T00:00:00.000Z',
                scheduledDate: '2026-05-10T00:00:00.000Z',
                scheduledAt: '2026-05-09T00:00:00.000Z',
                completedAt: '2026-05-10T08:00:00.000Z',
                verifiedAt: null,
                canceledAt: null,
                cancellationReason: null,
                blockedAt: null,
                blockReasonLabel: null,
                blockNote: null,
                blockImageUrls: [],
                imageUrls: ['https://example.com/watering.jpg'],
                completionNotes: 'Biljka je zalivena nakon pregleda tla.',
                targetLabel: 'Raised Bed 1 › Polje 1',
                statusHistory: [
                    {
                        status: 'new',
                        changedAt: '2026-05-09T00:00:00.000Z',
                    },
                    {
                        status: 'planned',
                        changedAt: '2026-05-09T00:00:00.000Z',
                    },
                    {
                        status: 'assigned',
                        changedAt: '2026-05-10T07:00:00.000Z',
                    },
                    {
                        status: 'confirmed',
                        changedAt: '2026-05-10T08:00:00.000Z',
                    },
                ],
            },
            {
                id: 902,
                entityId: wateringOperation.id,
                taskVersionEventId: 902,
                entityTypeName: 'operation',
                raisedBedId: 1,
                raisedBedFieldId: 99,
                status: 'completed',
                createdAt: '2026-05-10T00:00:00.000Z',
                scheduledDate: null,
                scheduledAt: null,
                completedAt: '2026-05-10T08:00:00.000Z',
                verifiedAt: '2026-05-10T09:00:00.000Z',
                canceledAt: null,
                cancellationReason: null,
                blockedAt: null,
                blockReasonLabel: null,
                blockNote: null,
                blockImageUrls: [],
                imageUrls: [],
                completionNotes: 'Ovo je zapis za drugo polje.',
                targetLabel: 'Raised Bed 1 › Polje 99',
                statusHistory: [
                    {
                        status: 'completed',
                        changedAt: '2026-05-10T09:00:00.000Z',
                    },
                ],
            },
        ],
    };
}

function plantedGrowingWithMarkdownOperationNotesScenario(): RaisedBedScenario {
    const scenario = plantedGrowingWithOperationHistoryScenario();
    const [operation, ...remainingOperations] =
        scenario.operationHistoryItems ?? [];

    if (!operation) {
        return scenario;
    }

    return {
        ...scenario,
        operationHistoryItems: [
            {
                ...operation,
                completionNotes:
                    '**Pregled**\nPolje 1\nPolje 2\n\n- Ukloni korov\n- Provjeri kupus',
            },
            ...remainingOperations,
        ],
    };
}

function plantedGrowingWithPendingOperationHistoryScenario(): RaisedBedScenario {
    const scenario = plantedGrowingWithOperationHistoryScenario();
    const operation = scenario.operations?.[0];

    if (!operation) {
        return scenario;
    }

    return {
        ...scenario,
        operationHistoryItems: [
            ...(scenario.operationHistoryItems ?? []),
            {
                id: 903,
                entityId: operation.id,
                taskVersionEventId: 903,
                entityTypeName: 'operation',
                raisedBedId: 1,
                raisedBedFieldId: 1,
                status: 'confirmed',
                createdAt: '2026-06-23T00:00:00.000Z',
                scheduledDate: '2026-06-24T00:00:00.000Z',
                scheduledAt: '2026-06-23T00:00:00.000Z',
                completedAt: null,
                verifiedAt: null,
                canceledAt: null,
                cancellationReason: null,
                blockedAt: null,
                blockReasonLabel: null,
                blockNote: null,
                blockImageUrls: [],
                imageUrls: [],
                completionNotes: null,
                targetLabel: 'Raised Bed 1 › Polje 1',
                statusHistory: [
                    {
                        status: 'planned',
                        changedAt: '2026-06-23T00:00:00.000Z',
                    },
                    {
                        status: 'assigned',
                        changedAt: '2026-06-23T08:00:00.000Z',
                    },
                    {
                        status: 'confirmed',
                        changedAt: '2026-06-23T09:00:00.000Z',
                    },
                ],
            },
        ],
    };
}

function raisedBedScrollableOperationHistoryScenario(): RaisedBedScenario {
    const scenario = plantedGrowingWithOperationHistoryScenario();
    const baseOperationHistoryItem = scenario.operationHistoryItems?.[0];

    if (!baseOperationHistoryItem) {
        return scenario;
    }

    return {
        ...scenario,
        operationHistoryItems: Array.from({ length: 7 }).map((_, index) => ({
            ...baseOperationHistoryItem,
            id: 950 + index,
            completedAt: `2026-05-${String(10 - index).padStart(2, '0')}T08:00:00.000Z`,
            completionNotes: `Zapis radnje ${index + 1}.`,
            imageUrls: index === 0 ? baseOperationHistoryItem.imageUrls : [],
            raisedBedFieldId:
                index % 2 === 0
                    ? baseOperationHistoryItem.raisedBedFieldId
                    : null,
            scheduledDate: `2026-05-${String(10 - index).padStart(2, '0')}T00:00:00.000Z`,
            targetLabel:
                index % 2 === 0
                    ? baseOperationHistoryItem.targetLabel
                    : 'Raised Bed 1',
        })),
    };
}

function plantedSownWithScheduledScenario(): RaisedBedScenario {
    return {
        fields: [
            {
                positionIndex: 0,
                plantSortId: testSorts.tomato.id,
                plantStatus: 'sprouted',
                plantScheduledDate: '2026-05-01T00:00:00.000Z',
                plantSowDate: '2026-05-01T00:00:00.000Z',
                plantGrowthDate: '2026-05-10T00:00:00.000Z',
            },
        ],
    };
}

function plantedReadyScenario(): RaisedBedScenario {
    return {
        fields: [
            {
                positionIndex: 0,
                plantSortId: testSorts.tomato.id,
                plantStatus: 'ready',
                plantSowDate: daysAgoIso(60),
                plantGrowthDate: daysAgoIso(45),
                plantReadyDate: daysAgoIso(2),
            },
        ],
    };
}

function plantedWithFutureReadyDateScenario(): RaisedBedScenario {
    return {
        fields: [
            {
                positionIndex: 0,
                plantSortId: testSorts.tomato.id,
                plantStatus: 'ready',
                plantSowDate: daysAgoIso(60),
                plantGrowthDate: daysAgoIso(45),
                plantReadyDate: daysFromNowIso(140),
            },
        ],
    };
}

function plantedHarvestedScenario(): RaisedBedScenario {
    return {
        fields: [
            {
                positionIndex: 0,
                plantSortId: testSorts.tomato.id,
                plantStatus: 'ready',
                plantSowDate: daysAgoIso(80),
                plantGrowthDate: daysAgoIso(70),
                plantReadyDate: daysAgoIso(20),
                plantHarvestedDate: daysAgoIso(5),
            },
        ],
    };
}

function harvestedWithoutCleanHarvestPlant() {
    const plant = {
        ...testSorts.tomato.information.plant,
        attributes: {
            ...testSorts.tomato.information.plant.attributes,
            cleanHarvest: false,
        },
    };
    const sort = {
        ...testSorts.tomato,
        information: {
            ...testSorts.tomato.information,
            plant,
        },
    };
    return { plant, sort };
}

function neverSproutedFieldScenario(): RaisedBedScenario {
    return {
        fields: [
            {
                positionIndex: 0,
                plantSortId: testSorts.tomato.id,
                plantStatus: 'notSprouted',
                toBeRemoved: true,
                plantSowDate: daysAgoIso(20),
                plantDeadDate: daysAgoIso(1),
                statusChanges: [
                    { status: 'sowed', occurredAt: daysAgoIso(20) },
                    { status: 'notSprouted', occurredAt: daysAgoIso(1) },
                ],
            },
        ],
    };
}

function harvestedCleanHarvestFieldScenario(): RaisedBedScenario {
    return {
        fields: [
            {
                positionIndex: 0,
                plantSortId: testSorts.tomato.id,
                plantStatus: 'harvested',
                toBeRemoved: true,
                plantSowDate: daysAgoIso(80),
                plantGrowthDate: daysAgoIso(70),
                plantReadyDate: daysAgoIso(20),
                plantHarvestedDate: daysAgoIso(5),
            },
        ],
    };
}

function harvestedWithoutCleanHarvestFieldScenario(): RaisedBedScenario {
    const { plant, sort } = harvestedWithoutCleanHarvestPlant();
    return {
        plants: [plant, ...allPlants.slice(1)],
        sorts: [sort, ...allSorts.filter((item) => item.id !== sort.id)],
        fields: [
            {
                positionIndex: 0,
                plantSortId: sort.id,
                plantStatus: 'harvested',
                toBeRemoved: true,
                plantSowDate: daysAgoIso(80),
                plantGrowthDate: daysAgoIso(70),
                plantReadyDate: daysAgoIso(20),
                plantHarvestedDate: daysAgoIso(5),
            },
        ],
    };
}

function diedFieldRequiresPaidRemovalScenario(): RaisedBedScenario {
    return {
        fields: [
            {
                positionIndex: 0,
                plantSortId: testSorts.tomato.id,
                plantStatus: 'died',
                toBeRemoved: true,
                plantSowDate: daysAgoIso(40),
                plantGrowthDate: daysAgoIso(30),
                plantDeadDate: daysAgoIso(1),
            },
        ],
    };
}

function sproutedThenMarkedNotSproutedScenario(): RaisedBedScenario {
    return {
        fields: [
            {
                positionIndex: 0,
                plantSortId: testSorts.tomato.id,
                plantStatus: 'notSprouted',
                toBeRemoved: true,
                plantSowDate: daysAgoIso(20),
                plantGrowthDate: daysAgoIso(10),
                plantDeadDate: daysAgoIso(1),
                statusChanges: [
                    { status: 'sowed', occurredAt: daysAgoIso(20) },
                    { status: 'sprouted', occurredAt: daysAgoIso(10) },
                    { status: 'notSprouted', occurredAt: daysAgoIso(1) },
                ],
            },
        ],
    };
}

function plantedWithHistoryScenario(historyCount = 2): RaisedBedScenario {
    const history = Array.from({ length: historyCount }).map((_, index) => ({
        positionIndex: 0,
        plantSortId:
            index % 2 === 0 ? testSorts.basil.id : testSorts.lettuce.id,
        plantStatus: 'ready' as const,
        plantSowDate: daysAgoIso(200 - index * 30),
        plantGrowthDate: daysAgoIso(190 - index * 30),
        plantReadyDate: daysAgoIso(170 - index * 30),
        plantHarvestedDate: daysAgoIso(150 - index * 30),
        active: false,
    }));
    return {
        fields: [
            ...history,
            {
                positionIndex: 0,
                plantSortId: testSorts.tomato.id,
                plantStatus: 'ready',
                plantSowDate: daysAgoIso(60),
                plantGrowthDate: daysAgoIso(45),
                plantReadyDate: daysAgoIso(2),
            },
        ],
    };
}

function emptyWithHistoryScenario(historyCount = 2): RaisedBedScenario {
    const history = Array.from({ length: historyCount }).map((_, index) => ({
        positionIndex: 0,
        plantSortId:
            index % 2 === 0 ? testSorts.basil.id : testSorts.lettuce.id,
        plantStatus: 'ready' as const,
        plantSowDate: daysAgoIso(200 - index * 30),
        plantGrowthDate: daysAgoIso(190 - index * 30),
        plantReadyDate: daysAgoIso(170 - index * 30),
        plantHarvestedDate: daysAgoIso(150 - index * 30),
        active: false,
    }));
    return { fields: history };
}

function daysAgoIso(days: number): string {
    const date = new Date('2026-05-13T12:00:00.000Z');
    date.setDate(date.getDate() - days);
    return date.toISOString();
}

function daysFromNowIso(days: number): string {
    const date = new Date('2026-05-13T12:00:00.000Z');
    date.setDate(date.getDate() + days);
    return date.toISOString();
}

test.describe('RaisedBedFieldItem HUD (desktop)', () => {
    test.use({ viewport: DESKTOP_VIEWPORT });

    test('quick sowing heading keeps the card text color in dark mode', async ({
        mount,
        page,
    }) => {
        await page.evaluate(() =>
            document.documentElement.classList.add('dark'),
        );
        await mount(
            <RaisedBedFieldSuggestionsStory scenario={emptyScenario()} />,
        );

        const recommendations = page.locator(
            '[data-quick-sowing-recommendations]',
        );
        const heading = page.getByText('Brzo sijanje', { exact: true });

        await expect(heading).toBeVisible();
        expect(
            await heading.evaluate(
                (element) => getComputedStyle(element).color,
            ),
        ).toBe(
            await recommendations.evaluate(
                (element) => getComputedStyle(element).color,
            ),
        );
    });

    test('opens the plant details modal on the Dnevnik tab from a field deep link', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedGrowingScenario()}
                positionIndex={0}
                searchParams="polje=1&polje-kartica=diary"
            />,
        );

        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        await expect(
            dialog.getByRole('tab', { name: /Dnevnik/ }),
        ).toHaveAttribute('aria-selected', 'true');
    });

    for (const reducedMotion of ['no-preference', 'reduce'] as const) {
        test(`planting mode cross-fades the fields and staggers seed medallions (${reducedMotion})`, async ({
            mount,
            page,
        }) => {
            await page.emulateMedia({ reducedMotion });
            await mount(
                <RaisedBedCloseupHudStory scenario={emptyScenario()} />,
            );
            const grid = page.locator('[data-raised-bed-field-grid]');
            await settleMotion(grid);
            const motion = await page
                .getByRole('button', { name: 'Dodaj biljku u polje' })
                .evaluate(async (toggle) => {
                    if (!(toggle instanceof HTMLElement))
                        throw new Error('Missing planting control');
                    toggle.click();
                    await new Promise(requestAnimationFrame);
                    const live =
                        '[data-raised-bed-field-layer="planting"]:not([inert])';
                    const leaving =
                        '[data-raised-bed-field-layer="tending"][inert]';
                    const delays = (selector: string, name: string) =>
                        Array.from(
                            document.querySelectorAll(selector),
                            (piece) =>
                                piece
                                    .getAnimations()
                                    .find(
                                        (animation) =>
                                            animation instanceof CSSAnimation &&
                                            animation.animationName.includes(
                                                name,
                                            ),
                                    )
                                    ?.effect?.getTiming().delay,
                        );
                    return {
                        exits: delays(leaving, 'game-fade-out'),
                        entries: delays(live, 'game-fade-in'),
                        seeds: delays(
                            `${live} [data-raised-bed-seed-medallion]`,
                            matchMedia('(prefers-reduced-motion: reduce)')
                                .matches
                                ? 'game-fade-in'
                                : 'game-pop',
                        ),
                    };
                });
            const stagger = (step: number) =>
                Array.from({ length: 18 }, (_, index) =>
                    reducedMotion === 'reduce'
                        ? 0
                        : Math.floor(index / 3) * step,
                );
            expect(motion.exits).toEqual(stagger(0));
            expect(motion.entries).toEqual(stagger(14));
            expect(motion.seeds).toEqual(stagger(28));
            await expect(
                grid.locator('[data-raised-bed-field-layer="tending"]'),
            ).toHaveCount(0);
        });
    }

    test('fields waiting for their row after planting mode take no press', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedCloseupHudStory
                scenario={{
                    fields: Array.from({ length: 18 }, (_, positionIndex) => ({
                        positionIndex,
                        plantSortId: testSorts.tomato.id,
                        plantStatus: 'sprouted',
                        plantSowDate: daysAgoIso(40),
                    })),
                }}
            />,
        );
        const planted = page.locator('[data-field-appearance="planted"]');
        await expect(planted).toHaveCount(18);
        await settleMotion(page.locator('[data-raised-bed-field-grid]'));

        // Into planting mode and straight back: the tending fields return
        // row by row, and a row still waiting must not be pressable.
        const waiting = await page.evaluate(async () => {
            const toggle = (label: string) => {
                const button = document.querySelector(
                    `button[aria-label="${label}"], button[title="${label}"]`,
                );
                if (!(button instanceof HTMLElement)) {
                    throw new Error(`Missing ${label}`);
                }
                button.click();
            };
            toggle('Dodaj biljku u polje');
            await new Promise((resolve) => setTimeout(resolve, 0));
            toggle('Završi dodavanje biljaka');
            await new Promise((resolve) => setTimeout(resolve, 0));
            const fields = Array.from(
                document.querySelectorAll<HTMLElement>(
                    '[data-field-appearance="planted"]',
                ),
            );
            // A field waits while an entrance above it is still in its delay.
            const waitingFields = fields.filter((field) => {
                for (
                    let element = field.parentElement;
                    element;
                    element = element.parentElement
                ) {
                    const inDelay = element
                        .getAnimations()
                        .some((animation) => {
                            const delay = Number(
                                animation.effect?.getTiming().delay ?? 0,
                            );
                            return (
                                delay > 0 &&
                                Number(animation.currentTime ?? 0) < delay
                            );
                        });
                    if (inDelay) return true;
                }
                return false;
            });
            return {
                waiting: waitingFields.length,
                pressable: waitingFields.filter((field) => {
                    const box = field.getBoundingClientRect();
                    return field.contains(
                        document.elementFromPoint(
                            box.x + box.width / 2,
                            box.y + box.height / 2,
                        ),
                    );
                }).length,
            };
        });
        expect(waiting.waiting).toBeGreaterThan(0);
        expect(waiting.pressable).toBe(0);
        await settleMotion(page.locator('[data-raised-bed-field-grid]'));
        await expect(planted.last()).toHaveCSS('visibility', 'visible');
    });

    test('neighbour marks fade out together when their layer is turned off', async ({
        mount,
        page,
    }) => {
        // Tomato and basil, side by side, are good neighbours.
        const companionSort = (
            sort: PlantSortData,
            neighbour: PlantData,
        ): PlantSortData => ({
            ...sort,
            information: {
                ...sort.information,
                plant: {
                    ...sort.information.plant,
                    relationships: {
                        antagonists: [],
                        companions: [
                            {
                                id: neighbour.id,
                                slug: neighbour.slug,
                                name: neighbour.information.name,
                                relationship: 'companion',
                            },
                        ],
                    },
                },
            },
        });
        await mount(
            <RaisedBedCloseupHudStory
                scenario={{
                    fields: [
                        {
                            positionIndex: 0,
                            plantSortId: testSorts.tomato.id,
                            plantStatus: 'sprouted',
                            plantSowDate: daysAgoIso(40),
                        },
                        {
                            positionIndex: 1,
                            plantSortId: testSorts.basil.id,
                            plantStatus: 'sprouted',
                            plantSowDate: daysAgoIso(40),
                        },
                    ],
                    sorts: [
                        companionSort(
                            testSorts.tomato,
                            testSorts.basil.information.plant,
                        ),
                        companionSort(
                            testSorts.basil,
                            testSorts.tomato.information.plant,
                        ),
                    ],
                }}
            />,
        );
        const marks = page.locator('[data-relationship-status]');
        await expect(marks.first()).toBeVisible();

        const leaving = page.evaluate(
            () =>
                new Promise<boolean>((resolve) => {
                    const observer = new MutationObserver(() => {
                        const left = document.querySelectorAll(
                            '[data-relationship-status]',
                        );
                        if (left.length === 0) {
                            observer.disconnect();
                            resolve(false);
                            return;
                        }
                        const fading = Array.from(left).every(
                            (mark) =>
                                mark.getAttribute('data-motion-state') ===
                                    'exiting' &&
                                getComputedStyle(mark).animationName.includes(
                                    'game-fade-out',
                                ),
                        );
                        if (fading) {
                            observer.disconnect();
                            resolve(true);
                        }
                    });
                    observer.observe(document.body, {
                        attributes: true,
                        childList: true,
                        subtree: true,
                    });
                }),
        );
        await page
            .getByRole('button', { name: 'Sakrij dobre i loše susjede' })
            .click();
        expect(await leaving).toBe(true);
        await expect(marks).toHaveCount(0);
    });

    test('opens the bed diary from a link with a normalized bed name', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedCloseupHudStory
                scenario={plantedGrowingScenario()}
                searchParams="gredica=%20raised%20bed%201%20&gredica-kartica=diary"
            />,
        );

        const dialog = page.getByRole('dialog', {
            name: 'Informacije o gredici',
        });
        await expect(dialog).toBeVisible();
        await expect(
            dialog.getByRole('tab', { name: /Dnevnik/ }),
        ).toHaveAttribute('aria-selected', 'true');
    });

    test('empty field keeps sowing as the primary action and exposes field operations', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={emptyFieldOperationsScenario()}
                positionIndex={0}
            />,
        );

        await expect(
            page.getByRole('button', { name: 'Posij biljku na polju 1' }),
        ).toBeVisible();
        const operationsTrigger = page.getByRole('button', {
            name: 'Otvori radnje za polje 1',
        });
        await expect(operationsTrigger).toBeVisible();
        await expect(page.locator('[data-field-icon-stack]')).toHaveCount(1);

        await operationsTrigger.click();

        const dialog = page.getByRole('dialog', {
            name: 'Radnje za polje 1',
        });
        await expect(dialog).toBeVisible();
        await expect(
            dialog.getByRole('button', {
                name: 'Priprema praznog polja 0.10€',
            }),
        ).toBeVisible();
        await expect(dialog.getByText('Njega određene biljke')).toHaveCount(0);
    });

    test('an unpaid crop shows its draft state and clears with the cart', async ({
        mount,
        page,
    }) => {
        const component = await mount(
            <RaisedBedFieldHudStory
                scenario={cartScenario()}
                positionIndex={0}
            />,
        );

        const cartButton = page.getByRole('button', {
            name: 'Otvori sadnju u košarici',
        });
        await expect(cartButton).toBeVisible();
        const stack = page.locator('[data-field-icon-stack]');
        await expect(stack).toHaveCount(1);
        await expect(stack).toHaveAttribute('data-touch-expanded', 'false');
        const fieldButton = page.getByRole('button').first();
        await expect(fieldButton).toHaveAttribute(
            'data-field-appearance',
            'draft',
        );
        await expect(
            fieldButton.getByText('U košari', { exact: true }),
        ).toBeVisible();
        const dateBadge = fieldButton.locator('[data-scheduled-sowing-badge]');
        await expect(dateBadge).toHaveAttribute(
            'title',
            /^Predloženi termin:/u,
        );
        await expect(dateBadge).toContainText('20');

        await component.update(
            <RaisedBedFieldHudStory
                scenario={{ fields: [] }}
                positionIndex={0}
            />,
        );
        await expect(fieldButton).toHaveAttribute(
            'data-field-appearance',
            'empty',
        );
        await expect(cartButton).toBeHidden();
    });

    test('full raised-bed HUD preserves controls for a pending cart planting', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldDndDialogStory
                scenario={{
                    ...cartScenario(),
                    raisedBedStatus: 'active',
                }}
            />,
        );

        await expect(
            page.getByRole('button', { name: 'Otvori sadnju u košarici' }),
        ).toBeVisible();
        await expect(page.locator('[data-field-icon-stack]')).toHaveCount(18);
        await expect(
            page.getByRole('button', { name: /Otvori radnje za polje/ }),
        ).toHaveCount(18);
        await expect(
            page.locator('[data-scheduled-sowing-badge]'),
        ).toContainText('20');
    });

    test('an ordered crop waits for sowing and changes when the farm has sown it', async ({
        mount,
        page,
    }) => {
        const component = await mount(
            <RaisedBedFieldHudStory
                scenario={checkedOutScheduledScenario()}
                positionIndex={0}
            />,
        );

        const fieldButton = page.getByRole('button').first();
        const scheduledBadge = fieldButton.locator(
            '[data-scheduled-sowing-badge]',
        );
        await expect(fieldButton).toHaveAttribute(
            'data-field-appearance',
            'ordered',
        );
        await expect(fieldButton.getByText('Čeka sijanje')).toBeVisible();
        await expect(scheduledBadge).toBeVisible();
        await expect(scheduledBadge).toHaveAttribute('title', /^Zakazano za /u);
        await expect(scheduledBadge).toContainText('20');

        await component.update(
            <RaisedBedFieldHudStory
                key="blocked"
                scenario={{
                    fields: [
                        {
                            positionIndex: 0,
                            plantSortId: testSorts.tomato.id,
                            plantStatus: 'blocked',
                            plantScheduledDate: '2026-05-20T00:00:00.000Z',
                        },
                    ],
                }}
                positionIndex={0}
            />,
        );
        await expect(fieldButton.getByText('Blokirano')).toBeVisible();
        await expect(scheduledBadge).toHaveCount(0);

        await component.update(
            <RaisedBedFieldHudStory
                key="sown"
                scenario={plantedSownWithScheduledScenario()}
                positionIndex={0}
            />,
        );
        await expect(fieldButton).toHaveAttribute(
            'data-field-appearance',
            'planted',
        );
        await expect(scheduledBadge).toHaveCount(0);
    });

    test('sown scheduled field does not show scheduled date badge', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedSownWithScheduledScenario()}
                positionIndex={0}
            />,
        );

        await expect(page.locator('[data-scheduled-sowing-badge]')).toHaveCount(
            0,
        );
    });

    test('opening a HUD dialog keeps drag sensors stable', async ({
        mount,
        page,
    }) => {
        const dragSensorErrors: string[] = [];
        page.on('console', (message) => {
            if (
                message.type() === 'error' &&
                message
                    .text()
                    .includes(
                        'The final argument passed to useEffect changed size between renders',
                    )
            ) {
                dragSensorErrors.push(message.text());
            }
        });

        await mount(<RaisedBedFieldDndDialogStory scenario={cartScenario()} />);
        await page.getByRole('button', { name: 'Toggle dialog' }).click();

        await expect(page.getByRole('dialog')).toBeVisible();
        await page.waitForTimeout(100);
        expect(dragSensorErrors).toEqual([]);
    });

    test('layer toggles stay borderless in light and dark modes', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldDndDialogStory
                scenario={{
                    ...emptyWithHistoryScenario(1),
                    raisedBedStatus: 'active',
                }}
            />,
        );

        const layerToggles = page.locator('[data-raised-bed-layer-control]');
        await expect(layerToggles).toHaveCount(3);

        for (const isDarkMode of [false, true]) {
            await page.evaluate((dark) => {
                document.documentElement.classList.toggle('dark', dark);
            }, isDarkMode);

            for (const layerToggle of await layerToggles.all()) {
                await expect(layerToggle).toHaveCSS('border-top-width', '0px');
            }
        }
    });

    test('active raised bed keeps empty-field operations but hides the history toggle without prior plants', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldDndDialogStory
                scenario={{
                    ...emptyScenario(),
                    raisedBedStatus: 'active',
                }}
            />,
        );

        await expect(
            page.locator('[data-empty-field-operations-trigger]'),
        ).toHaveCount(18);
        await expect(
            page.locator('[data-raised-bed-layer-control="history"]'),
        ).toHaveCount(0);
    });

    test('new empty raised bed hides empty-field operations', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldDndDialogStory scenario={emptyScenario()} />,
        );

        await expect(
            page.locator('[data-empty-field-operations-trigger]'),
        ).toHaveCount(0);
    });

    test('planting mode turns an active legacy field into an add-plant button', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldDndDialogStory
                scenario={legacyDualSowingScenario()}
            />,
        );

        const fieldPlantingTrigger = page.locator(
            '[data-raised-bed-plant-picker-trigger][data-position-index="0"]',
        );
        await expect(fieldPlantingTrigger).toHaveCount(0);

        await page
            .getByRole('button', { name: 'Dodaj biljku u polje' })
            .click();

        await expect(fieldPlantingTrigger).toBeVisible();
        await fieldPlantingTrigger.click();
        await expect(
            page.getByRole('dialog', { name: 'Sijanje biljke' }),
        ).toBeVisible();
    });

    test('planting mode does not expose a third planting button', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldDndDialogStory
                scenario={legacyDualSowingScenario(true)}
            />,
        );

        await page
            .getByRole('button', { name: 'Dodaj biljku u polje' })
            .click();

        await expect(
            page.locator(
                '[data-raised-bed-plant-picker-trigger][data-position-index="0"]',
            ),
        ).toHaveCount(0);
    });

    test('co-planted field splits both plants and switches their detail tabs', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldDndDialogStory
                scenario={legacyDualSowingScenario(true)}
            />,
        );

        const splitField = page.locator(
            '[data-advanced-sowing-field-position="0"]',
        );
        await expect(splitField).toBeVisible();
        await expect(
            splitField.locator('[data-advanced-sowing-field-segment]'),
        ).toHaveCount(2);
        await expect(
            splitField.getByRole('img', { name: 'Cherry rajčica' }),
        ).toBeVisible();
        await expect(
            splitField.getByRole('img', { name: 'Klasični bosiljak' }),
        ).toBeVisible();
        await expect(
            splitField.getByText('2 × 2', { exact: true }),
        ).toHaveCount(0);

        await splitField
            .locator('[data-advanced-sowing-field-segment="standard:0"]')
            .click();
        const standardDialog = page.getByRole('dialog', {
            name: 'Biljka "Cherry rajčica"',
        });
        await expect(standardDialog).toBeVisible();
        await expect(
            standardDialog.getByRole('tab', { name: 'Cherry rajčica' }),
        ).toBeVisible();
        await standardDialog
            .getByRole('tab', { name: 'Klasični bosiljak' })
            .click();

        const advancedDialog = page.getByRole('dialog', {
            name: 'Biljka "Klasični bosiljak"',
        });
        await expect(advancedDialog).toBeVisible();
        await expect(advancedDialog.getByText(/4 biljke/u)).toBeVisible();
        await advancedDialog.getByRole('button', { name: 'Zatvori' }).click();

        await splitField
            .locator('[data-advanced-sowing-field-segment="advanced:202"]')
            .click();
        await expect(
            page.getByRole('dialog', { name: 'Biljka "Klasični bosiljak"' }),
        ).toBeVisible();
    });

    test('abandoned raised bed shows inactivity message instead of sowing grid', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldDndDialogStory scenario={abandonedScenario()} />,
        );

        await expect(
            page.getByText('Gredica je napuštena zbog neaktivnosti.'),
        ).toBeVisible();
        await expect(
            page.getByText(
                'Nove sjetve i radnje više nisu dostupne za ovu gredicu.',
            ),
        ).toBeVisible();
        await expect(page.getByRole('button')).toHaveCount(1);
    });

    test('planted growing field renders lifecycle progress and no indicator stack', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedGrowingScenario()}
                positionIndex={0}
            />,
        );

        const growthBar = page.locator('[data-field-growth-progress]');
        await expect(growthBar).toBeVisible();
        await expect(growthBar).toContainText(/Napredak rasta \d+ %/u);
        await expect(page.locator('[data-field-icon-stack]')).toHaveCount(0);
    });

    test('greenhouse seedling field shows two-stage progress, diary, standard operations, and transplant action', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={greenhouseSeedlingScenario()}
                positionIndex={0}
            />,
        );

        await expect(
            page.locator('[data-greenhouse-seedling-visual]').first(),
        ).toBeVisible();
        await expect(page.locator('[data-field-icon-stack]')).toBeVisible();

        await page.getByRole('button').first().click();

        const dialog = page.getByRole('dialog');
        await expect(
            dialog.getByRole('heading', {
                name: /Sadnica u stakleniku "Cherry rajčica"/,
            }),
        ).toBeVisible();
        await expect(
            dialog.locator(
                '[data-greenhouse-seedling-progress] svg:not([data-plant-status-icon])',
            ),
        ).toHaveCount(2);
        await expect(dialog.getByText('Sadnica je u stakleniku')).toBeVisible();
        await expect(
            dialog.getByRole('button', { name: 'Klijanje: 9 dana' }),
        ).toBeVisible();
        await expect(
            dialog.getByRole('button', {
                name: /Presađivanje: \d+ dana/,
            }),
        ).toBeVisible();
        await expect(
            dialog.getByRole('tab', { name: /Dnevnik/ }),
        ).toBeVisible();
        await dialog
            .locator('[data-recommendation-section="operations"]')
            .getByRole('button', { name: /Radnje/ })
            .click();
        await expect(
            dialog.getByRole('button', { name: /Kontrola sadnice/ }),
        ).toBeVisible();
        await expect(
            dialog.locator('[data-greenhouse-transplant-action]'),
        ).toContainText('Presađivanje sadnice');
    });

    test('ready-to-harvest field shows the sprout status badge', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedReadyScenario()}
                positionIndex={0}
            />,
        );

        const stack = page.locator('[data-field-icon-stack]');
        await expect(stack).toBeVisible();
        await expectRenderedGameIcon(
            stack.locator('button[data-field-badge="ready"] svg'),
            'Biljka',
        );
    });

    for (const reducedMotion of ['no-preference', 'reduce'] as const) {
        test(`a field's tone ${reducedMotion === 'reduce' ? 'switches at once' : 'cross-fades'} when its state changes while watched (${reducedMotion})`, async ({
            mount,
            page,
        }) => {
            await page.emulateMedia({ reducedMotion });
            await mount(
                <RaisedBedFieldHudStory
                    scenario={plantedGrowingScenario()}
                    positionIndex={0}
                />,
            );
            const tile = page.locator('[data-field-appearance]').first();
            await expect(tile).toHaveAttribute(
                'data-field-appearance',
                'planted',
            );
            await expect(tile).toHaveAttribute('data-tone', 'grass');
            await settleMotion(tile);

            // The field ripens: the face is a gradient, yet its colours blend.
            const transitions = await tile.evaluate((element) => {
                element.setAttribute('data-field-appearance', 'ready');
                element.setAttribute('data-tone', 'sunflower');
                return element
                    .getAnimations()
                    .filter((animation) => animation instanceof CSSTransition)
                    .map((transition) => transition.transitionProperty)
                    .filter((property) => property.startsWith('--field-tone'))
                    .sort();
            });
            expect(transitions).toEqual(
                reducedMotion === 'reduce' ? [] : ['--field-tone-tint'],
            );
            await settleMotion(tile);
            await expect(tile).toHaveCSS('--field-tone-tint', /\S/);
        });
    }

    test('status popover allows reverting ready state back to sprouted', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedReadyScenario()}
                positionIndex={0}
            />,
        );

        await page.getByRole('button').first().click();

        const dialog = page.getByRole('dialog');
        await dialog
            .getByRole('button', {
                name: 'Promijeni stanje biljke: Spremna za berbu',
            })
            .click();

        await expect(page.getByText('Promijeni stanje')).toBeVisible();
        await expect(page.getByText('Proklijala').last()).toBeVisible();
        await expect(
            page.getByRole('button', { name: 'Odaberi datum promjene' }),
        ).toBeVisible();
    });

    test('future harvest date shows absolute harvest days', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedWithFutureReadyDateScenario()}
                positionIndex={0}
            />,
        );

        await page.getByRole('button').first().click();

        const dialog = page.getByRole('dialog');
        await expect(
            dialog.getByRole('button', { name: 'Berba: 140 dana' }),
        ).toBeVisible();
        await expect(dialog.getByText(/Berba:\s*-/)).toHaveCount(0);
    });

    test('harvested field shows check indicator', async ({ mount, page }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedHarvestedScenario()}
                positionIndex={0}
            />,
        );

        const stack = page.locator('[data-field-icon-stack]');
        await expect(stack).toBeVisible();
        await expect(
            stack.locator(
                'button[data-field-badge="harvested"] svg.lucide-check',
            ),
        ).toBeVisible();
    });

    test('never sprouted field can be removed without a paid operation', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={neverSproutedFieldScenario()}
                positionIndex={0}
                searchParams="polje=1"
            />,
        );

        const dialog = page.getByRole('dialog');
        await expect(
            dialog.getByRole('button', { name: 'Ukloni biljku' }),
        ).toBeVisible();
    });

    test('clean harvest field can be removed without a paid operation', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={harvestedCleanHarvestFieldScenario()}
                positionIndex={0}
                searchParams="polje=1"
            />,
        );

        const dialog = page.getByRole('dialog');
        await expect(
            dialog.getByRole('button', { name: 'Ukloni biljku' }),
        ).toBeVisible();
    });

    test('harvested plants without clean harvest require the paid removal operation', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={harvestedWithoutCleanHarvestFieldScenario()}
                positionIndex={0}
                searchParams="polje=1"
            />,
        );

        const dialog = page.getByRole('dialog');
        await expect(
            dialog.getByRole('button', { name: 'Ukloni biljku' }),
        ).toHaveCount(0);
        await expect(
            dialog.getByText(
                'Nakon berbe biljka može ostati u polju i tada je uklanjanje zasebna radnja.',
            ),
        ).toBeVisible();
    });

    test('dead plants require the paid removal operation', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={diedFieldRequiresPaidRemovalScenario()}
                positionIndex={0}
                searchParams="polje=1"
            />,
        );

        const dialog = page.getByRole('dialog');
        await expect(
            dialog.getByRole('button', { name: 'Ukloni biljku' }),
        ).toHaveCount(0);
        await expect(
            dialog.getByText(
                'Uklanjanje ove biljke zasebna je radnja. Naruči je u kartici Radnje.',
            ),
        ).toBeVisible();
    });

    test('changing a sprouted plant to not sprouted still requires paid removal', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={sproutedThenMarkedNotSproutedScenario()}
                positionIndex={0}
                searchParams="polje=1"
            />,
        );

        const dialog = page.getByRole('dialog');
        await expect(
            dialog.getByRole('button', { name: 'Ukloni biljku' }),
        ).toHaveCount(0);
    });

    test('empty field with 2 historical plants stacks avatar indicators', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={emptyWithHistoryScenario(2)}
                positionIndex={0}
            />,
        );

        const stack = page.locator('[data-field-icon-stack]');
        await expect(stack).toBeVisible();
        const avatars = page.getByRole('button', {
            name: /Povijest biljke /,
        });
        await expect(avatars).toHaveCount(2);
        await expect(
            page.getByRole('button', {
                name: 'Prikaži povijest biljaka za polje 1',
            }),
        ).toHaveCount(0);
    });

    test('empty field with 4 historical plants collapses extras into history modal trigger', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={emptyWithHistoryScenario(4)}
                positionIndex={0}
            />,
        );

        const stack = page.locator('[data-field-icon-stack]');
        await expect(stack).toBeVisible();
        await expect(
            page.getByRole('button', {
                name: /Povijest biljke /,
            }),
        ).toHaveCount(2);
        await expect(
            page.getByRole('button', {
                name: 'Prikaži povijest biljaka za polje 1',
            }),
        ).toBeVisible();
    });

    test('planted field with history stacks status badge with historical avatars', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedWithHistoryScenario(2)}
                positionIndex={0}
            />,
        );

        const stack = page.locator('[data-field-icon-stack]');
        await expect(stack).toBeVisible();
        await expectRenderedGameIcon(
            stack.locator('button[data-field-badge="ready"] svg'),
            'Biljka',
        );
        await expect(
            page.getByRole('button', { name: /Povijest biljke / }),
        ).toHaveCount(2);
    });

    test('the field under a hovered indicator stack stays clickable beside the medallions', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedWithHistoryScenario(2)}
                positionIndex={0}
            />,
        );

        const cell = page.getByTestId('hud-cell');
        const stack = page.locator('[data-field-icon-stack]');
        const medallions = stack.locator('button');
        await expect(medallions).toHaveCount(3);
        const cellBox = await cell.boundingBox();
        if (!cellBox) {
            throw new Error('Expected the field cell to be visible.');
        }
        const hitsStack = (point: { x: number; y: number }) =>
            page.evaluate(
                ({ x, y }) =>
                    Boolean(
                        document
                            .elementFromPoint(x, y)
                            ?.closest('[data-field-icon-stack]'),
                    ),
                point,
            );

        // Left of the collapsed medallions, inside the field's top edge: the
        // stack used to reserve its spread-out width here and swallow clicks.
        expect(await hitsStack({ x: cellBox.x + 20, y: cellBox.y + 12 })).toBe(
            false,
        );

        // Spread the stack out, then move just below the medallions, still
        // inside the field and inside the stack's old hover box.
        await medallions.last().hover();
        await expect
            .poll(async () => (await medallions.first().boundingBox())?.x ?? 0)
            .toBeLessThan(cellBox.x + 10);
        const belowMedallions = {
            x: cellBox.x + cellBox.width / 2,
            y: cellBox.y + 32,
        };
        await page.mouse.move(belowMedallions.x, belowMedallions.y);
        expect(await hitsStack(belowMedallions)).toBe(false);
        await page.mouse.click(belowMedallions.x, belowMedallions.y);

        await expect(
            page.getByRole('dialog').getByRole('heading', {
                name: /Biljka "Cherry rajčica"/,
            }),
        ).toBeVisible();
    });

    test('clicking planted field opens lifecycle modal on desktop', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedGrowingScenario()}
                positionIndex={0}
            />,
        );

        await page.getByRole('button').first().click();

        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        await expect(
            dialog.getByRole('heading', { name: /Biljka "Cherry rajčica"/ }),
        ).toBeVisible();
        await expect(dialog.getByRole('tab', { name: /Biljka/ })).toBeVisible();
        await expect(
            dialog.getByRole('tab', { name: /Dnevnik/ }),
        ).toBeVisible();
        await expect(dialog.getByRole('tab', { name: /Radnje/ })).toBeVisible();
    });

    test('recommendation list closed in the frame it opened leaves the DOM', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedGrowingWithRecommendedOperationsScenario()}
                positionIndex={0}
            />,
        );

        await page.getByRole('button').first().click();
        const operationsSection = page
            .getByRole('dialog')
            .locator('[data-recommendation-section="operations"]');
        const operationsHeader = operationsSection.getByRole('button', {
            name: /Radnje/,
        });
        await expect(operationsHeader).toBeVisible();

        // Open and close before the collapse has moved: no transition runs
        // back, so none ends, and the content must not stay behind.
        await operationsHeader.evaluate(async (button) => {
            if (!(button instanceof HTMLElement)) return;
            button.click();
            await new Promise((resolve) => setTimeout(resolve, 0));
            button.click();
        });
        await expect(operationsHeader).toHaveAttribute(
            'aria-expanded',
            'false',
        );
        await expect(
            operationsSection.locator('[data-recommendation-section-content]'),
        ).toHaveCount(0);
    });

    test('recommended operations list ends with all actions item', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedGrowingWithRecommendedOperationsScenario()}
                positionIndex={0}
            />,
        );

        await page.getByRole('button').first().click();

        const dialog = page.getByRole('dialog');
        await expect(
            dialog.getByRole('heading', { name: 'Preporuke' }),
        ).toBeVisible();
        await expect(dialog.getByText('Preporučene radnje')).toHaveCount(0);

        const operationsSection = dialog.locator(
            '[data-recommendation-section="operations"]',
        );
        await expect(operationsSection).toBeVisible();
        await expectRenderedGameIcon(
            operationsSection
                .locator('svg')
                .filter({ hasText: 'Vrtne radnje' }),
            'Vrtne radnje',
        );
        await expect(
            operationsSection.locator('[data-recommendation-section-icon]'),
        ).not.toHaveClass(/green/);
        await expect(
            operationsSection.locator('[data-recommendation-section-count]'),
        ).toHaveClass(/size-5/);
        await expect(operationsSection.getByTitle('2 preporuka')).toBeVisible();

        const recommendationsList = dialog.locator(
            '[data-recommended-operation-list]',
        );
        const operationsContent = operationsSection.locator(
            '[data-recommendation-section-content]',
        );
        const operationsCollapse = operationsSection.locator(
            '[data-collapse-state]',
        );
        await expect(operationsContent).toHaveCount(0);
        await expect(operationsCollapse).toHaveAttribute(
            'data-collapse-state',
            'closed',
        );
        await expect(operationsCollapse).toHaveCSS(
            'transition-property',
            'grid-template-rows, opacity',
        );
        await expect(operationsCollapse).toHaveCSS(
            'transition-duration',
            '0.2s',
        );

        const operationsHeader = operationsSection.getByRole('button', {
            name: /Radnje/,
        });
        await operationsHeader.click();

        await expect(operationsContent).toHaveAttribute('aria-hidden', 'false');
        await expect(operationsContent).not.toHaveAttribute('inert', '');
        await expect(operationsCollapse).toHaveAttribute(
            'data-collapse-state',
            'open',
        );
        await expect(
            operationsSection.locator('[data-recommendation-section-count]'),
        ).toHaveClass(/scale-95 opacity-0/);
        await expect(recommendationsList).toBeVisible();
        await expect(recommendationsList).toContainText('Okopavanje');
        await expect(recommendationsList).toContainText('Uklanjanje korova');
        await expect(
            recommendationsList.locator('[data-operation-id="201"]'),
        ).not.toContainText('Zakazano');
        await expect(
            recommendationsList.locator('[data-operation-id="202"]'),
        ).toContainText('Zakazano');

        // Closing before the list has opened at all removes it at once, with
        // no collapse left to watch; let it open first.
        await settleMotion(operationsCollapse);
        await operationsHeader.click();
        await expect(operationsSection.getByTitle('2 preporuka')).toHaveClass(
            /opacity-100/,
        );
        await expect(operationsContent).toHaveAttribute('aria-hidden', 'true');
        await expect(operationsContent).toHaveCount(0);
        await operationsHeader.click();
        await operationsHeader.click();
        await operationsHeader.click();
        await expect(operationsHeader).toHaveAttribute('aria-expanded', 'true');
        await expect(recommendationsList).toBeVisible();

        const listItems = recommendationsList.locator(':scope > *');
        await expect(listItems).toHaveCount(3);
        await expect(listItems.last()).toContainText('Sve radnje...');
        const allActionsButton = recommendationsList.getByRole('button', {
            name: 'Sve radnje...',
        });
        await expect(allActionsButton).toBeVisible();
        await expect(
            dialog.getByRole('button', { name: 'Sve radnje', exact: true }),
        ).toHaveCount(0);

        await allActionsButton.click();

        await expect(
            dialog.getByRole('tab', { name: /Radnje/ }),
        ).toHaveAttribute('aria-selected', 'true');
        await expect(
            dialog
                .locator('[role="tabpanel"]:not([hidden])')
                .locator('[data-scroll-area]'),
        ).toBeVisible();
        await expect(
            dialog
                .getByRole('tabpanel', { name: 'Radnje' })
                .locator('[data-operation-id="201"]'),
        ).not.toContainText('Zakazano');
        await expect(
            dialog
                .getByRole('tabpanel', { name: 'Radnje' })
                .locator('[data-operation-id="202"]'),
        ).toContainText('Zakazano');
    });

    test('an operation that moves up the list slides to its new place', async ({
        mount,
        page,
    }) => {
        await mockFavoriteRequests(page, []);
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedGrowingWithRecommendedOperationsScenario()}
                positionIndex={0}
            />,
        );
        await page.getByRole('button').first().click();
        const dialog = page.getByRole('dialog');
        await dialog.getByRole('tab', { name: /Radnje/ }).click();
        const rows = dialog
            .getByRole('tabpanel', { name: 'Radnje' })
            .locator('[data-operation-id]');
        await expect(rows.nth(1)).toBeVisible();
        const movingId = await rows.nth(1).getAttribute('data-operation-id');
        if (!movingId) throw new Error('Missing second operation');
        const moving = rows.and(
            page.locator(`[data-operation-id="${movingId}"]`),
        );
        await settleMotion(dialog);

        // Watch the row from the press on: it is laid out in its new place
        // at once and slides there with `translate`.
        const slide = moving.evaluate((row) => {
            if (!(row instanceof HTMLElement)) {
                throw new Error('Operation row is not an HTML element');
            }
            return new Promise<{
                top: number;
                translate: boolean;
                surface: string;
                zIndex: string;
            }>((resolve) => {
                const startTop = row.offsetTop;
                const deadline = performance.now() + 3000;
                const check = () => {
                    const sliding = row
                        .getAnimations()
                        .some((animation) =>
                            animation.effect instanceof KeyframeEffect
                                ? animation.effect
                                      .getKeyframes()
                                      .some(
                                          (frame) =>
                                              frame.translate !== undefined,
                                      )
                                : false,
                        );
                    if (
                        (sliding && row.offsetTop !== startTop) ||
                        performance.now() > deadline
                    ) {
                        const style = getComputedStyle(row);
                        resolve({
                            top: row.offsetTop,
                            translate: sliding,
                            surface: style.backgroundColor,
                            zIndex: style.zIndex,
                        });
                        return;
                    }
                    requestAnimationFrame(check);
                };
                check();
            });
        });
        await moving.locator('[data-favorite-entity-id]').click();
        // The labels of the row behind must not show through the moving row.
        expect(await slide).toEqual({
            top: 0,
            translate: true,
            surface: expect.not.stringContaining('rgba(0, 0, 0, 0)'),
            zIndex: '1',
        });
        await expect(rows.first()).toHaveAttribute(
            'data-operation-id',
            movingId,
        );
    });

    test('filtering the operations while a row slides stops it in place', async ({
        mount,
        page,
    }) => {
        await mockFavoriteRequests(page, []);
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedGrowingWithRecommendedOperationsScenario()}
                positionIndex={0}
            />,
        );
        await page.getByRole('button').first().click();
        const dialog = page.getByRole('dialog');
        await dialog.getByRole('tab', { name: /Radnje/ }).click();
        const panel = dialog.getByRole('tabpanel', { name: 'Radnje' });
        const rows = panel.locator('[data-operation-id]');
        await expect(rows.nth(1)).toBeVisible();
        const movingId = await rows.nth(1).getAttribute('data-operation-id');
        const labels: Record<string, string> = {
            '201': 'Okopavanje',
            '202': 'Uklanjanje korova',
        };
        const label = movingId ? labels[movingId] : undefined;
        if (!movingId || !label) throw new Error('Missing second operation');
        const moving = panel.locator(`[data-operation-id="${movingId}"]`);
        await settleMotion(dialog);

        // Bookmarked, it starts sliding to the top; filtered to it at once,
        // it must stand in its place in the short list, not keep sliding.
        const sliding = moving.evaluate(
            (row) =>
                new Promise<boolean>((resolve) => {
                    const deadline = performance.now() + 3000;
                    const check = () => {
                        if (row.getAnimations().length > 0) {
                            resolve(true);
                            return;
                        }
                        if (performance.now() > deadline) {
                            resolve(false);
                            return;
                        }
                        requestAnimationFrame(check);
                    };
                    check();
                }),
        );
        await moving.locator('[data-favorite-entity-id]').click();
        expect(await sliding).toBe(true);
        await panel.getByPlaceholder('Pretraži...').fill(label);
        await expect(rows).toHaveCount(1);
        expect(
            await moving.evaluate((row) => {
                if (!(row instanceof HTMLElement)) {
                    throw new Error('Operation row is not an HTML element');
                }
                return {
                    slides: row
                        .getAnimations()
                        .filter(
                            (animation) => animation.playState === 'running',
                        ).length,
                    top: row.offsetTop,
                };
            }),
        ).toEqual({ slides: 0, top: 0 });
    });

    test('recommendations group plant health operations with collapsed counts', async ({
        mount,
        page,
    }) => {
        const analyticsEvents = await captureGameAnalyticsEvents(page);

        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedGrowingWithHealthRecommendedOperationsScenario()}
                positionIndex={0}
            />,
        );

        await page.getByRole('button').first().click();

        const dialog = page.getByRole('dialog');
        const healthSection = dialog.locator(
            '[data-recommendation-section="health"]',
        );
        await expect(healthSection).toBeVisible();
        await expectRenderedGameIcon(
            healthSection.locator('[data-recommendation-section-icon] svg'),
            'Zdravlje biljke',
        );
        await expect(
            healthSection.locator('[data-recommendation-section-count]'),
        ).toHaveClass(/size-5/);
        await expect(healthSection.getByTitle('1 preporuka')).toBeVisible();

        const healthList = healthSection.locator(
            '[data-plant-health-operation-list]',
        );
        const healthContent = healthSection.locator(
            '[data-recommendation-section-content]',
        );
        await expect(healthContent).toHaveCount(0);
        await expect
            .poll(() =>
                countAnalyticsEvents(
                    analyticsEvents,
                    healthRecommendationsViewedEvent,
                ),
            )
            .toBe(0);

        const healthHeader = healthSection.getByRole('button', {
            name: /Zdravlje biljke/,
        });
        await healthHeader.click();

        await expect(healthContent).toHaveAttribute('aria-hidden', 'false');
        await expect(healthSection.getByText('Lisne uši')).toBeVisible();
        await expect(healthList).toBeVisible();
        await expect(healthList).toContainText('Ispiranje biljke od štetnika');
        await expect
            .poll(() =>
                countAnalyticsEvents(
                    analyticsEvents,
                    healthRecommendationsViewedEvent,
                ),
            )
            .toBe(1);

        // Closing before the list has opened at all removes it at once, with
        // no collapse left to watch; let it open first.
        await settleMotion(healthSection.locator('[data-collapse-state]'));
        await healthHeader.click();
        await expect(healthSection.getByTitle('1 preporuka')).toHaveClass(
            /opacity-100/,
        );
        await expect(healthContent).toHaveAttribute('aria-hidden', 'true');
        await healthHeader.click();
        await expect
            .poll(() =>
                countAnalyticsEvents(
                    analyticsEvents,
                    healthRecommendationsViewedEvent,
                ),
            )
            .toBe(1);
    });

    test('recommendation sections use reduced-motion opacity transitions', async ({
        mount,
        page,
    }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedGrowingWithRecommendedOperationsScenario()}
                positionIndex={0}
            />,
        );

        await page.getByRole('button').first().click();

        const section = page.locator(
            '[data-recommendation-section="operations"]',
        );
        const collapse = section.locator('[data-collapse-state]');
        const count = section.locator('[data-recommendation-section-count]');
        const chevron = section.locator('svg.lucide-chevron-down');

        await expect(collapse).toHaveCSS(
            'transition-property',
            'opacity, grid-template-rows',
        );
        await expect(collapse).toHaveCSS('transition-duration', '0.12s, 0s');
        await expect(collapse).toHaveCSS('transition-delay', '0s, 0.12s');
        await expect(count).toHaveCSS('transition-property', 'opacity');
        await expect(count).toHaveCSS('transition-duration', '0.12s');
        await expect(chevron).toHaveCSS('transition-property', 'none');

        await section.getByRole('button', { name: /Radnje/ }).click();
        await expect(collapse).toHaveCSS('transition-delay', '0s, 0s');
    });

    test('favorite operations are ranked first in recommendations and operation choices', async ({
        mount,
        page,
    }) => {
        const favorites = [
            favoriteItem({ entityType: 'operation', entityId: 202 }),
        ];
        const writes = await mockFavoriteRequests(page, favorites);

        await mount(
            <RaisedBedFieldHudStory
                favorites={favorites}
                scenario={plantedGrowingWithRecommendedOperationsScenario()}
                positionIndex={0}
            />,
        );

        await page.getByRole('button').first().click();

        const dialog = page.getByRole('dialog');
        await dialog
            .locator('[data-recommendation-section="operations"]')
            .getByRole('button', { name: /Radnje/ })
            .click();
        const recommendationsList = dialog.locator(
            '[data-recommended-operation-list]',
        );
        const recommendedOperationRows = recommendationsList.locator(
            '[data-operation-id]',
        );
        await expect(recommendedOperationRows.first()).toContainText(
            'Uklanjanje korova',
        );

        await recommendationsList
            .getByRole('button', {
                name: 'Sve radnje...',
            })
            .click();

        const operationsPanel = dialog.getByRole('tabpanel', {
            name: 'Radnje',
        });
        const operationRows = operationsPanel.locator('[data-operation-id]');
        await expect(operationRows.first()).toContainText('Uklanjanje korova');

        const favoritedOperationRow = operationsPanel.locator(
            '[data-operation-id="202"]',
        );
        const toggle = favoritedOperationRow.locator(
            '[data-favorite-entity-type="operation"]',
        );
        await expect(toggle).toHaveAttribute('aria-pressed', 'true');
        // Rows that changed places slide there; hit-test once they stand.
        await settleMotion(operationsPanel);
        await toggle.scrollIntoViewIfNeeded();
        expect(
            await toggle.evaluate((button) => {
                const { x, y, width, height } = button.getBoundingClientRect();
                return button.contains(
                    document.elementFromPoint(x + width / 2, y + height / 2),
                );
            }),
        ).toBe(true);
        for (const favorited of [false, true, false, true]) {
            const response = page.waitForResponse(
                (response) =>
                    response.url().endsWith('/api/gredice/api/favorites') &&
                    response.request().method() === 'PUT',
            );
            await toggle.click();
            expect((await response).status()).toBe(200);
            await expect(toggle).toHaveAttribute(
                'aria-pressed',
                `${favorited}`,
            );
            await expect(toggle).toBeEnabled();
        }
        expect(writes).toEqual(
            [false, true, false, true].map((favorited) => ({
                entityId: 202,
                entityType: 'operation',
                favorited,
            })),
        );
    });

    test('operation item click opens scheduling without a separate schedule action', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedGrowingWithRecommendedOperationsScenario()}
                positionIndex={0}
            />,
        );

        await page.getByRole('button').first().click();

        const dialog = page.getByRole('dialog');
        await dialog.getByRole('tab', { name: /Radnje/ }).click();

        const operationsPanel = dialog.getByRole('tabpanel', {
            name: 'Radnje',
        });
        await expect(
            operationsPanel.getByRole('button', { name: 'Zakaži' }),
        ).toHaveCount(0);

        const operationRow = operationsPanel.locator(
            '[data-operation-id="201"]',
        );
        await operationRow.getByRole('button', { name: /Okopavanje/ }).click();

        const scheduleDialog = page.getByRole('dialog', {
            name: 'Zakaži radnju: Okopavanje',
        });
        await expect(
            scheduleDialog.locator('[data-event-calendar]'),
        ).toBeVisible();
        await expect(
            scheduleDialog.getByText('Zakazivanje radnje'),
        ).toBeVisible();
    });

    test('operation scheduling calendar shows previous history with icon details', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedGrowingWithPendingOperationHistoryScenario()}
                positionIndex={0}
            />,
        );

        await page.getByRole('button').first().click();

        const dialog = page.getByRole('dialog');
        await dialog.getByRole('tab', { name: /Radnje/ }).click();

        const operationRow = dialog.locator('[data-operation-id="301"]');
        await operationRow
            .getByRole('button', {
                name: /Površinsko zalijevanje gredice/,
            })
            .click();

        const scheduleDialog = page.getByRole('dialog', {
            name: 'Zakaži radnju: Površinsko zalijevanje gredice (20L)',
        });
        await expect(
            scheduleDialog.locator('[data-event-calendar]'),
        ).toBeVisible();

        await expect(
            scheduleDialog.locator('[data-event-calendar-month="2026-05"]'),
        ).toBeVisible();
        await expect(
            scheduleDialog.locator('[data-event-calendar-tone="completed"]'),
        ).toBeVisible();

        await scheduleDialog
            .getByRole('button', {
                name: /10\. 05\. 2026.*Površinsko zalijevanje/u,
            })
            .click();

        await expect(
            page.locator('[data-event-calendar-entry-visual]'),
        ).toBeVisible();
        await expect(
            page.getByText('Obavljeno · Raised Bed 1 › Polje 1'),
        ).toBeVisible();
        await expect(page.getByText(/30 min/)).toHaveCount(0);

        await page.keyboard.press('Escape');
        await scheduleDialog
            .getByRole('button', { name: 'Sljedeći mjesec' })
            .click();
        await expect(
            scheduleDialog.locator('[data-event-calendar-month="2026-06"]'),
        ).toBeVisible();
        await scheduleDialog
            .getByRole('button', {
                name: /24\. 06\. 2026.*Površinsko zalijevanje/u,
            })
            .click();
        await expect(
            page.getByText('Zakazano · Raised Bed 1 › Polje 1'),
        ).toBeVisible();
    });

    test('diary tab shows filtered operation history with photos and notes', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedGrowingWithOperationHistoryScenario()}
                positionIndex={0}
            />,
        );

        await page.getByRole('button').first().click();

        const dialog = page.getByRole('dialog');
        await dialog.getByRole('tab', { name: /Dnevnik/ }).click();

        await expect(
            dialog.getByText('Površinsko zalijevanje gredice (20L)'),
        ).toBeVisible();
        await expect(
            dialog.getByText('Biljka je zalivena nakon pregleda tla.'),
        ).toBeVisible();
        await expect(dialog.locator('[data-operation-images]')).toBeVisible();
        await expect(
            dialog.locator('[data-garden-operation-card]').first(),
        ).toHaveClass(/bg-card/u);
        await expect(
            dialog.getByRole('button', {
                name: /Pregledaj savjete suncokreta/u,
            }),
        ).toBeVisible();
        await expect(
            dialog.getByRole('button', {
                name: /Pitaj suncokret za savjete/u,
            }),
        ).toHaveCount(0);
        await expect(
            dialog.getByText('Ovo je zapis za drugo polje.'),
        ).toHaveCount(0);
        expect(
            await dialog.evaluate(
                (element) => element.scrollWidth - element.clientWidth,
            ),
        ).toBeLessThanOrEqual(1);
    });

    test('diary tab renders operation notes as markdown with visible line breaks', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedGrowingWithMarkdownOperationNotesScenario()}
                positionIndex={0}
            />,
        );

        await page.getByRole('button').first().click();

        const dialog = page.getByRole('dialog');
        await dialog.getByRole('tab', { name: /Dnevnik/ }).click();

        const notes = dialog.locator('[data-operation-notes]');
        const paragraph = notes.locator('p');
        await expect(notes.locator('strong')).toHaveText('Pregled');
        await expect(notes.locator('li')).toHaveText([
            'Ukloni korov',
            'Provjeri kupus',
        ]);
        await expect(paragraph).toHaveCSS('white-space', 'pre-line');

        const paragraphLineCount = await paragraph.evaluate((element) => {
            const range = document.createRange();
            range.selectNodeContents(element);
            return new Set(
                Array.from(range.getClientRects(), (rect) =>
                    Math.round(rect.top),
                ),
            ).size;
        });
        expect(paragraphLineCount).toBeGreaterThanOrEqual(3);
    });

    test('closeup HUD photo shortcut opens the raised bed photos modal', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedCloseupHudStory
                scenario={plantedGrowingWithOperationHistoryScenario()}
            />,
        );

        const photoButton = page.getByRole('button', {
            name: /Fotografije gredice Raised Bed 1/u,
        });
        const titleCluster = page.locator('[data-raised-bed-title-cluster]');
        const detailsButton = page.locator('[data-raised-bed-details-trigger]');
        await expect(titleCluster).toBeVisible();
        await expect(photoButton).toBeVisible();
        await expect(detailsButton).toBeVisible();
        await expect(photoButton.locator('img')).toBeVisible();
        await expect(
            photoButton.locator('[data-raised-bed-photo-count]'),
        ).toHaveCount(0);
        const photoButtonClassName = await photoButton.evaluate(
            (element) => element.className,
        );
        expect(photoButtonClassName).not.toContain('!ring-0');
        expect(photoButtonClassName).toContain('focus-visible:!ring-2');

        await expect
            .poll(async () => {
                const photoBox = await photoButton.boundingBox();
                const detailsBox = await detailsButton.boundingBox();

                if (!photoBox || !detailsBox) {
                    return false;
                }

                return (
                    photoBox.x < detailsBox.x &&
                    Math.abs(photoBox.height - detailsBox.height) <= 1 &&
                    Math.abs(detailsBox.x - (photoBox.x + photoBox.width)) <= 1
                );
            })
            .toBe(true);

        await expectPhotoButtonHoverAffordance(photoButton);

        await photoButton.click();

        const photosModal = page.locator('[data-raised-bed-photos-modal]');
        await expect(
            photosModal.getByRole('heading', { name: 'Fotografije gredice' }),
        ).toBeVisible();
        await expect(
            photosModal.getByText('Površinsko zalijevanje gredice (20L)'),
        ).toBeVisible();
        await expect(
            photosModal.locator('[data-raised-bed-photo-entry]'),
        ).toHaveCount(1);
        await expect(
            photosModal.getByRole('button', {
                name: /Pregledaj savjete suncokreta/u,
            }),
        ).toBeVisible();
    });

    test('closeup HUD positions the contextual Suncokret trigger left of the raised-bed title', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedCloseupHudStory
                scenario={plantedGrowingWithOperationHistoryScenario()}
            />,
        );

        const trigger = page.getByRole('button', {
            name: 'Pitaj Suncokreta o ovoj gredici',
        });
        const titleCluster = page.locator('[data-raised-bed-title-cluster]');
        await expect(trigger).toBeVisible();
        await expect(titleCluster).toBeVisible();

        const triggerBox = await trigger.boundingBox();
        const titleBox = await titleCluster.boundingBox();
        expect(triggerBox).not.toBeNull();
        expect(titleBox).not.toBeNull();
        expect((triggerBox?.x ?? 0) + (triggerBox?.width ?? 0)).toBeLessThan(
            titleBox?.x ?? 0,
        );
    });

    for (const reducedMotion of ['no-preference', 'reduce'] as const) {
        test(`Radnje shows content from the first frame (${reducedMotion})`, async ({
            mount,
            page,
        }) => {
            await page.emulateMedia({ reducedMotion });
            await mount(
                <RaisedBedInfoModalStory
                    scenario={plantedGrowingWithOperationHistoryScenario()}
                />,
            );
            const dialog = page.getByRole('dialog');
            await settleMotion(dialog);
            const firstFrame = await dialog
                .getByRole('tab', { name: /Radnje/ })
                .evaluate(async (tab) => {
                    if (!(tab instanceof HTMLElement))
                        throw new Error('Missing tab');
                    tab.click();
                    await new Promise(requestAnimationFrame);
                    const panel = document.querySelector<HTMLElement>(
                        '[role="tabpanel"]:not([hidden], [inert])',
                    );
                    if (!panel) throw new Error('Empty tab panel');
                    return {
                        visible: panel.checkVisibility({
                            opacityProperty: true,
                        }),
                        count: Array.from(
                            document.querySelectorAll('[role="tabpanel"]'),
                        ).filter((element) => element.checkVisibility()).length,
                        animations: panel
                            .getAnimations()
                            .flatMap((animation) =>
                                animation instanceof CSSAnimation
                                    ? [animation.animationName]
                                    : [],
                            ),
                    };
                });
            expect(firstFrame.visible).toBe(true);
            expect(firstFrame.count).toBe(1);
            expect(firstFrame.animations).toEqual(
                reducedMotion === 'reduce'
                    ? []
                    : [expect.stringContaining('game-rise')],
            );
        });
    }

    test('raised-bed detail tabs expose a contextual Suncokret trigger', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedInfoModalStory
                scenario={plantedGrowingWithOperationHistoryScenario()}
            />,
        );

        const dialog = page.getByRole('dialog');
        await expect(
            dialog.getByRole('button', {
                name: 'Pitaj Suncokreta o ovoj kartici gredice',
            }),
        ).toBeVisible();
        await dialog.getByRole('tab', { name: /Radnje/ }).click();
        await expect(
            dialog.getByRole('button', {
                name: 'Pitaj Suncokreta o ovoj kartici gredice',
            }),
        ).toBeVisible();
    });

    test('plant detail tabs expose a contextual Suncokret trigger', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedGrowingWithOperationHistoryScenario()}
                positionIndex={0}
            />,
        );
        await page.getByRole('button').first().click();
        const dialog = page.getByRole('dialog');
        await expect(
            dialog.getByRole('button', {
                name: 'Pitaj Suncokreta o ovoj kartici biljke',
            }),
        ).toBeVisible();
        await dialog.getByRole('tab', { name: /Dnevnik/ }).click();
        await expect(
            dialog.getByRole('button', {
                name: 'Pitaj Suncokreta o ovoj kartici biljke',
            }),
        ).toBeVisible();
    });

    test('closeup HUD photo AI action keeps dark mode button colors', async ({
        mount,
        page,
    }) => {
        await page.evaluate(() =>
            document.documentElement.classList.add('dark'),
        );
        await mount(
            <RaisedBedCloseupHudStory
                scenario={plantedGrowingWithOperationHistoryScenario()}
            />,
        );

        await page
            .getByRole('button', {
                name: /Fotografije gredice Raised Bed 1/u,
            })
            .click();

        const photosModal = page.locator('[data-raised-bed-photos-modal]');
        const aiButton = photosModal.getByRole('button', {
            name: /Pregledaj savjete suncokreta/u,
        });
        await expect(aiButton).toBeVisible();

        const aiButtonClassName = await aiButton.evaluate(
            (element) => element.className,
        );
        expect(aiButtonClassName).toContain('dark:from-green-700');
        expect(aiButtonClassName).toContain('dark:to-green-800');
        expect(aiButtonClassName).toContain('dark:text-white');
        expect(aiButtonClassName).not.toContain('dark:from-lime-200');
        expect(aiButtonClassName).not.toContain('dark:to-lime-200');
        expect(aiButtonClassName).not.toContain('dark:text-primary-foreground');
    });

    test('closeup HUD controls use dark surfaces in dark mode', async ({
        mount,
        page,
    }) => {
        await page.evaluate(() =>
            document.documentElement.classList.add('dark'),
        );

        await mount(<RaisedBedCloseupHudStory scenario={emptyScenario()} />);

        const titleCluster = page.locator('[data-raised-bed-title-cluster]');
        const detailsButton = page.locator('[data-raised-bed-details-trigger]');
        const fieldButton = page
            .locator('[data-raised-bed-plant-picker-trigger="true"]')
            .first();
        const fieldPositionLabel = fieldButton.locator(
            '[data-raised-bed-field-position-label]',
        );

        await expect(titleCluster).toBeVisible();
        await expect(detailsButton).toBeVisible();
        await expect(fieldButton).toBeVisible();
        await expect(fieldPositionLabel).toBeVisible();

        const [
            titleClusterStyles,
            detailsButtonStyles,
            fieldButtonStyles,
            fieldPositionLabelStyles,
            themeBackgroundColor,
        ] = await Promise.all([
            titleCluster.evaluate((element) => {
                const styles = window.getComputedStyle(element);
                return {
                    backgroundColor: styles.backgroundColor,
                    backgroundImage: styles.backgroundImage,
                    color: styles.color,
                };
            }),
            detailsButton.evaluate((element) => {
                const styles = window.getComputedStyle(element);
                return { color: styles.color };
            }),
            fieldButton.evaluate((element) => {
                const styles = window.getComputedStyle(element);
                return {
                    backgroundImage: styles.backgroundImage,
                    borderTopStyle: styles.borderTopStyle,
                };
            }),
            fieldPositionLabel.evaluate((element) => {
                const styles = window.getComputedStyle(element);
                return { color: styles.color };
            }),
            page.evaluate(
                () => window.getComputedStyle(document.body).backgroundColor,
            ),
        ]);

        // The title card is a game card on the dark theme surface; empty
        // fields are dashed outlines on the soil.
        expect(titleClusterStyles.backgroundColor).toBe(themeBackgroundColor);
        expect(titleClusterStyles.backgroundImage).not.toContain(
            '217, 249, 157',
        );
        expect(fieldButtonStyles.backgroundImage).not.toContain(
            '217, 249, 157',
        );
        expect(fieldButtonStyles.borderTopStyle).toBe('dashed');
        expect(detailsButtonStyles.color).toBe(titleClusterStyles.color);
        expect(fieldPositionLabelStyles.color).not.toContain('77, 124, 15');
    });

    test('closeup HUD photo shortcut searches older history pages before hiding', async ({
        mount,
        page,
    }) => {
        const scenario = plantedGrowingWithOperationHistoryScenario();
        const baseOperation = scenario.operationHistoryItems?.[0];

        if (!baseOperation) {
            throw new Error('Expected operation history item.');
        }

        const firstPageWithoutPhotos = Array.from({ length: 20 }).map(
            (_, index) => ({
                ...baseOperation,
                id: 800 + index,
                imageUrls: [],
                completionNotes: null,
                statusHistory: [
                    {
                        status: 'completed' as const,
                        changedAt: `2026-05-${String(12 - Math.floor(index / 2)).padStart(2, '0')}T09:00:00.000Z`,
                    },
                ],
            }),
        );
        const olderOperationWithPhoto = {
            ...baseOperation,
            id: 999,
            completedAt: '2026-04-20T08:00:00.000Z',
            imageUrls: ['https://example.com/older-watering.jpg'],
            completionNotes: 'Starija fotografija nakon pregleda tla.',
            statusHistory: [
                {
                    status: 'completed' as const,
                    changedAt: '2026-04-20T09:00:00.000Z',
                },
            ],
        };

        const history = Promise.withResolvers<void>();
        await page.route('https://example.com/older-watering.jpg', (route) =>
            route.fulfill({ path: 'public/assets/blocks/BeachBall.webp' }),
        );
        await page.route(
            '**/api/gredice/api/gardens/*/operations**',
            async (route) => {
                const url = new URL(route.request().url());
                const cursor = url.searchParams.get('cursor');

                await history.promise;
                await route.fulfill({
                    body: JSON.stringify({
                        items: cursor === '20' ? [olderOperationWithPhoto] : [],
                        nextCursor: null,
                        total: 21,
                    }),
                    contentType: 'application/json',
                    status: 200,
                });
            },
        );

        await mount(
            <RaisedBedCloseupHudStory
                scenario={{
                    ...scenario,
                    operationHistoryItems: firstPageWithoutPhotos,
                    operationHistoryNextCursor: 20,
                }}
            />,
        );

        const title = page.locator('[data-raised-bed-title-cluster]');
        const name = title.getByText('Podignuta gredica Raised Bed 1', {
            exact: true,
        });
        const medallion = title.locator('[data-raised-bed-title-medallion]');
        await settleMotion(page.locator('[data-raised-bed-closeup-hud]'));
        await expect(medallion).toHaveCSS('opacity', '1');
        const nameLeft = await name.evaluate(
            (element) => element.getBoundingClientRect().left,
        );
        // Hold both running opacity transitions at the hand-off, even when
        // the next assertion runs after their normal duration.
        await title.evaluate((element) => {
            element.addEventListener('transitionrun', (event) => {
                if (
                    !(event.target instanceof HTMLElement) ||
                    !event.target.matches(
                        '[data-raised-bed-title-medallion], [data-raised-bed-photo-ready]',
                    )
                )
                    return;
                for (const animation of event.target.getAnimations()) {
                    if (
                        animation instanceof CSSTransition &&
                        animation.transitionProperty === 'opacity'
                    ) {
                        animation.pause();
                    }
                }
            });
        });
        history.resolve();
        const photoButton = page.getByRole('button', {
            name: /Fotografije gredice Raised Bed 1/u,
        });
        await expect(photoButton).toBeVisible();
        await expect(photoButton.locator('img')).toBeVisible();

        const photo = title.locator('[data-raised-bed-photo-ready]');
        await expect(photo).toBeAttached();
        for (const piece of [medallion, photo]) {
            const opacity = await piece.evaluate((element) =>
                element.getAnimations().flatMap((animation) => {
                    if (
                        !(animation instanceof CSSTransition) ||
                        animation.transitionProperty !== 'opacity' ||
                        !(animation.effect instanceof KeyframeEffect)
                    )
                        return [];
                    const frames = animation.effect
                        .getKeyframes()
                        .map((frame) => Number(frame.opacity));
                    animation.finish();
                    return frames;
                }),
            );
            expect(opacity).toEqual(piece === medallion ? [1, 0] : [0, 1]);
        }
        expect(
            await name.evaluate(
                (element) => element.getBoundingClientRect().left,
            ),
        ).toBeCloseTo(nameLeft, 0);
        expect(await photo.boundingBox()).toEqual(
            await medallion.boundingBox(),
        );

        await photoButton.click();

        const photosModal = page.locator('[data-raised-bed-photos-modal]');
        await expect(
            photosModal.getByText('Starija fotografija nakon pregleda tla.'),
        ).toBeVisible();
        await expect(
            photosModal.locator('[data-raised-bed-photo-entry]'),
        ).toHaveCount(1);
    });

    test('plant modal header opens field-scoped photos with AI actions', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedGrowingWithOperationHistoryScenario()}
                positionIndex={0}
            />,
        );

        await page.getByRole('button').first().click();

        const plantDialog = page.getByRole('dialog');
        const photoButton = plantDialog.getByRole('button', {
            name: /Fotografije biljke Cherry rajčica/u,
        });
        await expect(photoButton).toBeVisible();

        await photoButton.click();

        const photosModal = page.locator('[data-raised-bed-photos-modal]');
        await expect(
            photosModal.getByRole('heading', { name: 'Fotografije biljke' }),
        ).toBeVisible();
        await expect(photosModal.getByText('Cherry rajčica')).toBeVisible();
        await expect(
            photosModal.getByText('Površinsko zalijevanje gredice (20L)'),
        ).toBeVisible();
        await expect(
            photosModal.getByRole('button', {
                name: /Pregledaj savjete suncokreta/u,
            }),
        ).toBeVisible();
        await expect(
            photosModal.getByText('Ovo je zapis za drugo polje.'),
        ).toHaveCount(0);
    });

    test('plant photos schedule a photo request for the selected field', async ({
        mount,
        page,
    }) => {
        const plantPhotoOperation = buildOperation({
            appliesToAllTargets: true,
            id: 550,
            name: 'plantPhoto',
            label: 'Fotografija biljke',
            stageName: 'maintenance',
            stageLabel: 'Održavanje',
        });
        const internalPlantPhotoOperation = {
            ...plantPhotoOperation,
            id: 551,
            attributes: {
                ...plantPhotoOperation.attributes,
                internal: true,
            },
            information: {
                ...plantPhotoOperation.information,
                label: 'Interna fotografija biljke',
            },
        };
        const scenario = plantedGrowingWithOperationHistoryScenario();

        await page.route('**/*', async (route) => {
            const request = route.request();
            if (
                request.method() !== 'POST' ||
                !request.url().includes('/shopping-cart')
            ) {
                await route.fallback();
                return;
            }

            await route.fulfill({
                body: JSON.stringify({ success: true }),
                contentType: 'application/json',
                status: 200,
            });
        });

        await mount(
            <RaisedBedFieldHudStory
                scenario={{
                    ...scenario,
                    operations: [
                        ...(scenario.operations ?? []),
                        internalPlantPhotoOperation,
                        plantPhotoOperation,
                    ],
                }}
                positionIndex={0}
            />,
        );

        await page.getByRole('button').first().click();

        const plantDialog = page.getByRole('dialog');
        await plantDialog
            .getByRole('button', {
                name: /Fotografije biljke Cherry rajčica/u,
            })
            .click();

        const photosDialog = page.getByRole('dialog', {
            name: 'Fotografije biljke',
        });
        const requestPhotoButton = photosDialog.getByRole('button', {
            name: 'Zatraži fotografiju',
        });
        const closePhotosButton = photosDialog.getByRole('button', {
            name: 'Zatvori',
        });
        const [requestPhotoBox, closePhotosBox] = await Promise.all([
            requestPhotoButton.boundingBox(),
            closePhotosButton.boundingBox(),
        ]);

        if (!requestPhotoBox || !closePhotosBox) {
            throw new Error('Expected visible photo request and close buttons');
        }

        // The request sits under the album, clear of the corner medallions.
        expect(requestPhotoBox.y).toBeGreaterThanOrEqual(
            closePhotosBox.y + closePhotosBox.height + 7,
        );

        await requestPhotoButton.click();

        const scheduleDialog = page.getByRole('dialog', {
            name: 'Zakaži radnju: Fotografija biljke',
        });
        await expect(scheduleDialog).toBeVisible();

        const requestPromise = page.waitForRequest(
            (request) =>
                request.method() === 'POST' &&
                request.url().includes('/shopping-cart'),
        );
        await scheduleDialog.getByRole('button', { name: 'Potvrdi' }).click();

        const request = await requestPromise;
        const payload: unknown = request.postDataJSON();

        expect(isRecord(payload)).toBe(true);
        if (!isRecord(payload)) {
            throw new Error('Shopping cart payload is not an object');
        }

        expect(payload).toMatchObject({
            additionalData: expect.any(String),
            amount: 1,
            cartId: 1,
            entityId: '550',
            entityTypeName: 'operation',
            gardenId: 1,
            positionIndex: 0,
            raisedBedId: 1,
        });
        expect(typeof payload.additionalData).toBe('string');
        if (typeof payload.additionalData !== 'string') {
            throw new Error('Scheduled operation data is not a string');
        }

        const additionalData: unknown = JSON.parse(payload.additionalData);
        expect(additionalData).toEqual({
            scheduledDate: expect.any(String),
        });
    });

    test('diary tab allows rescheduling future active operation cards', async ({
        mount,
        page,
    }) => {
        await page.clock.setFixedTime(new Date('2026-05-13T12:00:00.000Z'));
        const scenario = plantedGrowingWithOperationHistoryScenario();
        const operation = scenario.operationHistoryItems?.[0];

        if (!operation) {
            throw new Error('Expected operation history item.');
        }

        await mount(
            <RaisedBedFieldHudStory
                scenario={{
                    ...scenario,
                    operationHistoryItems: [
                        {
                            ...operation,
                            scheduledDate: '2026-05-20T00:00:00.000Z',
                            scheduledAt: '2026-05-19T00:00:00.000Z',
                            completedAt: null,
                            verifiedAt: null,
                            imageUrls: [],
                            completionNotes: null,
                        },
                    ],
                }}
                positionIndex={0}
            />,
        );

        await page.getByRole('button').first().click();

        const dialog = page.getByRole('dialog');
        await dialog.getByRole('tab', { name: /Dnevnik/ }).click();

        await expect(
            dialog.getByText('Površinsko zalijevanje gredice (20L)'),
        ).toBeVisible();
        await expect(dialog.getByText('Zakazano:')).toHaveCount(0);
        await expect(
            dialog.locator('[data-operation-media="plant"]').first(),
        ).toBeVisible();
        await expect(
            dialog.locator('[data-operation-media-badge]').first(),
        ).toBeVisible();

        await dialog
            .getByRole('button', { name: '20. svibnja', exact: true })
            .click();

        await expect(
            page.getByText('Novi datum', { exact: true }),
        ).toBeVisible();
        await expect(
            page.getByRole('button', { name: 'Spremi' }),
        ).toBeVisible();
    });

    test('diary tab disables same-day schedule changes with a tooltip', async ({
        mount,
        page,
    }) => {
        await page.clock.setFixedTime(new Date('2026-05-13T12:00:00.000Z'));
        const scenario = plantedGrowingWithOperationHistoryScenario();
        const operation = scenario.operationHistoryItems?.[0];

        if (!operation) {
            throw new Error('Expected operation history item.');
        }

        await mount(
            <RaisedBedFieldHudStory
                scenario={{
                    ...scenario,
                    operationHistoryItems: [
                        {
                            ...operation,
                            status: 'planned',
                            scheduledDate: '2026-05-13T00:00:00.000Z',
                            scheduledAt: '2026-05-12T00:00:00.000Z',
                            completedAt: null,
                            verifiedAt: null,
                            imageUrls: [],
                            completionNotes: null,
                            statusHistory: [
                                {
                                    status: 'new',
                                    changedAt: '2026-05-12T00:00:00.000Z',
                                },
                                {
                                    status: 'planned',
                                    changedAt: '2026-05-12T00:00:00.000Z',
                                },
                            ],
                        },
                    ],
                }}
                positionIndex={0}
            />,
        );

        await page.getByRole('button').first().click();

        const dialog = page.getByRole('dialog');
        await dialog.getByRole('tab', { name: /Dnevnik/ }).click();

        const scheduleButton = dialog.getByRole('button', {
            name: '13. svibnja',
            exact: true,
        });
        await expect(scheduleButton).toBeDisabled();

        await scheduleButton.locator('xpath=..').hover();
        await expect(
            page
                .getByRole('tooltip')
                .getByText(
                    'Datum radnje zakazane za danas više nije moguće promijeniti.',
                ),
        ).toBeVisible();
    });

    test('diary tab shows Zakaži for active operation cards without a scheduled date', async ({
        mount,
        page,
    }) => {
        const scenario = plantedGrowingWithOperationHistoryScenario();
        const operation = scenario.operationHistoryItems?.[0];

        if (!operation) {
            throw new Error('Expected operation history item.');
        }

        await mount(
            <RaisedBedFieldHudStory
                scenario={{
                    ...scenario,
                    operationHistoryItems: [
                        {
                            ...operation,
                            status: 'planned',
                            scheduledDate: null,
                            scheduledAt: null,
                            completedAt: null,
                            verifiedAt: null,
                            imageUrls: [],
                            completionNotes: null,
                            statusHistory: [
                                {
                                    status: 'new',
                                    changedAt: '2026-05-12T00:00:00.000Z',
                                },
                            ],
                        },
                    ],
                }}
                positionIndex={0}
            />,
        );

        await page.getByRole('button').first().click();

        const dialog = page.getByRole('dialog');
        await dialog.getByRole('tab', { name: /Dnevnik/ }).click();
        await dialog.getByRole('button', { name: 'Zakaži' }).click();

        await expect(
            page.getByText('Novi datum', { exact: true }),
        ).toBeVisible();
        await expect(
            page.getByRole('button', { name: 'Spremi' }),
        ).toBeVisible();
    });

    test('diary tab shows completed dates as text instead of scheduled dates', async ({
        mount,
        page,
    }) => {
        await page.clock.setFixedTime(new Date('2026-05-13T12:00:00.000Z'));
        const scenario = plantedGrowingWithOperationHistoryScenario();
        const operation = scenario.operationHistoryItems?.[0];

        if (!operation) {
            throw new Error('Expected operation history item.');
        }

        await mount(
            <RaisedBedFieldHudStory
                scenario={{
                    ...scenario,
                    operationHistoryItems: [
                        {
                            ...operation,
                            status: 'completed',
                            completedAt: '2026-05-12T08:00:00.000Z',
                            verifiedAt: '2026-05-13T09:00:00.000Z',
                            statusHistory: [
                                ...operation.statusHistory,
                                {
                                    status: 'completed',
                                    changedAt: '2026-05-13T09:00:00.000Z',
                                },
                            ],
                        },
                    ],
                }}
                positionIndex={0}
            />,
        );

        await page.getByRole('button').first().click();

        const dialog = page.getByRole('dialog');
        await dialog.getByRole('tab', { name: /Dnevnik/ }).click();

        await expect(
            dialog.getByText('12. svibnja', { exact: true }),
        ).toBeVisible();
        await expect(
            dialog.getByText('10. svibnja', { exact: true }),
        ).toHaveCount(0);
        await expect(
            dialog.getByRole('button', { name: '12. svibnja', exact: true }),
        ).toHaveCount(0);
    });

    test('raised bed diary operation history does not overflow the modal', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedInfoModalStory
                scenario={plantedGrowingWithOperationHistoryScenario()}
            />,
        );

        const dialog = page.getByRole('dialog');
        const photoButton = dialog.getByRole('button', {
            name: /Fotografije gredice Raised Bed 1/u,
        });
        await expect(photoButton).toBeVisible();
        await expect(photoButton.locator('img')).toBeVisible();
        await expectPhotoButtonHoverAffordance(photoButton);
        await expect(
            dialog.getByText('Površinsko zalijevanje gredice (20L)').first(),
        ).toBeVisible();
        await expect(dialog.locator('[data-operation-images]')).toBeVisible();
        await expect(dialog.getByText('Gredica:')).toHaveCount(0);
        await expect(
            dialog.getByLabel('Raised Bed 1 › Polje 1').first(),
        ).toBeVisible();
        await expect(
            dialog.getByRole('button', {
                name: /Pregledaj savjete suncokreta/u,
            }),
        ).toBeVisible();
        expect(
            await dialog.evaluate(
                (element) => element.scrollWidth - element.clientWidth,
            ),
        ).toBeLessThanOrEqual(1);
    });

    test('raised bed details modal uses expanded desktop dimensions', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedCloseupHudStory
                scenario={raisedBedScrollableOperationHistoryScenario()}
            />,
        );

        await page.locator('[data-raised-bed-details-trigger]').click();

        const dialog = page.getByRole('dialog');
        const diaryViewport = dialog
            .locator('[data-scroll-area-viewport]')
            .first();
        await expect(dialog).toBeVisible();
        await expect(diaryViewport).toBeVisible();
        // The dialog grows out of the title it was opened from; measure it
        // once it has settled.
        await settleMotion(dialog);

        const dialogBox = await dialog.boundingBox();
        const diaryViewportBox = await diaryViewport.boundingBox();

        expect(dialogBox?.width).toBeGreaterThanOrEqual(800);
        expect(dialogBox?.height).toBeLessThanOrEqual(
            DESKTOP_VIEWPORT.height - 32,
        );
        expect(diaryViewportBox?.height).toBeGreaterThan(384);
    });

    test('raised bed diary scroll view uses modal edge scrollbar and overflow fades', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedInfoModalStory
                scenario={raisedBedScrollableOperationHistoryScenario()}
            />,
        );

        const dialog = page.getByRole('dialog');
        const activePanel = dialog.locator('[role="tabpanel"]:not([hidden])');
        const scrollArea = activePanel.locator('[data-scroll-area]').first();
        const viewport = scrollArea.locator('[data-scroll-area-viewport]');
        await expect(scrollArea).toBeVisible();
        await expect(viewport).toHaveClass(/scroll-fade-y/);
        await expect.poll(() => scrollFadeSize(viewport, 't')).toBe(0);
        await expect
            .poll(() => scrollFadeSize(viewport, 'b'))
            .toBeGreaterThan(0);

        await expect
            .poll(async () => {
                const dialogBox = await dialog.boundingBox();
                const viewportBox = await viewport.boundingBox();
                if (!dialogBox || !viewportBox) {
                    return Number.POSITIVE_INFINITY;
                }
                return Math.abs(
                    viewportBox.x +
                        viewportBox.width -
                        (dialogBox.x + dialogBox.width),
                );
            })
            .toBeLessThanOrEqual(2);

        await viewport.evaluate((element) => {
            element.scrollTop = 120;
        });
        await expect
            .poll(() => scrollFadeSize(viewport, 't'))
            .toBeGreaterThan(0);

        await viewport.evaluate((element) => {
            element.scrollTop = element.scrollHeight;
        });
        await expect.poll(() => scrollFadeSize(viewport, 'b')).toBe(0);
    });

    test('lifecycle modal opens status change popover from current state', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedSownWithScheduledScenario()}
                positionIndex={0}
            />,
        );

        await page.getByRole('button').first().click();

        const dialog = page.getByRole('dialog');
        await expect(dialog.getByText('Planirani datum')).toHaveCount(0);

        const germinationDetailsButton = dialog.getByRole('button', {
            name: 'Klijanje: 9 dana',
        });
        await expect(germinationDetailsButton).toBeVisible();
        await expect(dialog.getByText('1.-10.5.2026.')).toHaveCount(0);
        await germinationDetailsButton.click();
        await expect(page.getByText('1.-10.5.2026.')).toBeVisible();
        await expect(
            page.getByText('Očekivano za ovu sortu: 5-10 dana'),
        ).toBeVisible();
        await expect(
            page.getByText(
                'Klijanje je razdoblje od sijanja do trenutka kada sjeme proklija',
            ),
        ).toBeVisible();
        const stageDetailsLink = page
            .getByRole('link', { name: 'Detalji o biljci' })
            .filter({ hasText: 'Detalji o biljci' });
        await expect(stageDetailsLink).toHaveAttribute(
            'href',
            'https://www.gredice.com/biljke/rajcica/sorte/cherry-rajcica',
        );

        await dialog
            .getByRole('button', {
                name: 'Promijeni stanje biljke: Proklijala',
            })
            .click();

        await expect(page.getByText('Promijeni stanje')).toBeVisible();
        await expect(
            page.getByRole('button', { name: 'Nije proklijala' }),
        ).toBeVisible();
        await expect(
            page.getByRole('button', { name: 'Neuspjela' }),
        ).toBeVisible();
        const readyButton = page.getByRole('button', {
            name: 'Spremna za berbu',
        });
        await expectRenderedGameIcon(
            readyButton.locator('[data-plant-status-icon="ready"]'),
        );

        const statusChangeDateButton = page.getByRole('button', {
            name: /Odaberi datum promjene: \d{2}\. \d{2}\. \d{4}\./,
        });
        await expect(statusChangeDateButton).toBeVisible();
        await statusChangeDateButton.click();

        const statusChangeCalendar = page
            .getByRole('group', { name: 'Kalendar' })
            .last();
        await expect(statusChangeCalendar).toBeVisible();
        await expect(
            statusChangeCalendar.locator(
                '[data-calendar-date][aria-pressed="true"]',
            ),
        ).toHaveCount(1);
    });

    test('opening the plant history modal lists prior plants newest first', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={emptyWithHistoryScenario(4)}
                positionIndex={0}
            />,
        );

        // Icons in the stack visually overlap until hover spreads them out, so
        // hover the stack first to make the MoreHorizontal trigger clickable
        // without being intercepted by sibling icons stacked on top of it.
        // Only the medallions take the pointer, so hover the topmost one.
        await page.locator('[data-field-icon-stack] button').last().hover();
        await page
            .getByRole('button', {
                name: 'Prikaži povijest biljaka za polje 1',
            })
            .click();

        await expect(
            page.getByRole('heading', { name: 'Povijest polja' }),
        ).toBeVisible();
        const entries = page.getByRole('button', {
            name: /Otvori detalje biljke /,
        });
        await expect(entries).toHaveCount(4);
    });
});

test.describe('plant status transition menu', () => {
    const stages: {
        status: FieldConfig['plantStatus'];
        label: string;
        allowed: string[];
        forbidden: string[];
    }[] = [
        {
            status: 'sowed',
            label: 'Posijana',
            allowed: ['Proklijala', 'Nije proklijala'],
            forbidden: [
                'Prvi cvjetovi',
                'Prvi plodovi',
                'Spremna za berbu',
                'Ubrana',
                'Neuspjela',
            ],
        },
        {
            status: 'sprouted',
            label: 'Proklijala',
            allowed: [
                'Prvi cvjetovi',
                'Prvi plodovi',
                'Spremna za berbu',
                'Neuspjela',
            ],
            forbidden: ['Ubrana'],
        },
        {
            status: 'firstFlowers',
            label: 'Prvi cvjetovi',
            allowed: ['Prvi plodovi', 'Spremna za berbu', 'Neuspjela'],
            forbidden: ['Posijana', 'Nije proklijala', 'Ubrana'],
        },
        {
            status: 'firstFruitSet',
            label: 'Prvi plodovi',
            allowed: ['Spremna za berbu', 'Neuspjela'],
            forbidden: ['Posijana', 'Nije proklijala', 'Ubrana'],
        },
        {
            status: 'ready',
            label: 'Spremna za berbu',
            allowed: ['Proklijala', 'Ubrana', 'Neuspjela'],
            forbidden: ['Posijana', 'Nije proklijala'],
        },
    ];

    for (const stage of stages) {
        test(`${stage.status} offers logical next states`, async ({
            mount,
            page,
        }) => {
            await mount(
                <RaisedBedFieldHudStory
                    scenario={{
                        fields: [
                            {
                                positionIndex: 0,
                                plantSortId: testSorts.tomato.id,
                                plantStatus: stage.status,
                                plantSowDate: daysAgoIso(40),
                            },
                        ],
                    }}
                    positionIndex={0}
                />,
            );
            await page.getByRole('button').first().click();
            await page
                .getByRole('button', {
                    name: `Promijeni stanje biljke: ${stage.label}`,
                })
                .click();

            for (const label of stage.allowed) {
                await expect(
                    page.getByRole('button', { name: label, exact: true }),
                ).toBeVisible();
            }
            for (const label of stage.forbidden) {
                await expect(
                    page.getByRole('button', { name: label, exact: true }),
                ).toHaveCount(0);
            }
        });
    }

    test('long growth menu stays inside the mobile plant drawer', async ({
        mount,
        page,
    }, testInfo) => {
        await page.setViewportSize(MOBILE_VIEWPORT);
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedGrowingScenario()}
                positionIndex={0}
            />,
        );
        await page.getByRole('button').first().click();
        await page
            .getByRole('button', {
                name: 'Promijeni stanje biljke: Proklijala',
            })
            .click();

        const datePicker = page.getByRole('button', {
            name: /Odaberi datum promjene:/,
        });
        await expect(datePicker).toBeInViewport({ ratio: 1 });
        await expect(
            page.getByRole('button', { name: 'Posijana', exact: true }),
        ).toBeInViewport({ ratio: 1 });
        const ready = page.getByRole('button', {
            name: 'Spremna za berbu',
            exact: true,
        });
        await ready.scrollIntoViewIfNeeded();
        await expect(ready).toBeInViewport({ ratio: 1 });
        await expect(datePicker).toBeInViewport({ ratio: 1 });
        await testInfo.attach('mobile-growth-status-menu', {
            body: await page.screenshot(),
            contentType: 'image/png',
        });
    });

    for (const target of [
        { status: 'ready', label: 'Spremna za berbu' },
        { status: 'died', label: 'Neuspjela' },
    ]) {
        test(`first fruits confirms and submits ${target.status} on mobile`, async ({
            mount,
            page,
        }) => {
            await page.setViewportSize(MOBILE_VIEWPORT);
            const requests: unknown[] = [];
            await page.route(
                '**/api/gredice/api/gardens/*/raised-beds/*/fields/0',
                async (route) => {
                    expect(route.request().method()).toBe('PATCH');
                    requests.push(route.request().postDataJSON());
                    await route.fulfill({ json: { success: true } });
                },
            );
            await mount(
                <RaisedBedFieldHudStory
                    scenario={{
                        fields: [
                            {
                                positionIndex: 0,
                                plantSortId: testSorts.tomato.id,
                                plantStatus: 'firstFruitSet',
                                plantSowDate: daysAgoIso(90),
                                plantGrowthDate: daysAgoIso(80),
                            },
                        ],
                    }}
                    positionIndex={0}
                />,
            );
            await page.getByRole('button').first().click();
            await page
                .getByRole('button', {
                    name: 'Promijeni stanje biljke: Prvi plodovi',
                })
                .click();
            await page
                .getByRole('button', { name: target.label, exact: true })
                .click();

            const confirmation = page.getByRole('alertdialog', {
                name: 'Potvrda promjene stanja',
            });
            await expect(confirmation).toContainText(`u "${target.label}"?`);
            expect(requests).toHaveLength(0);
            await confirmation
                .getByRole('button', { name: 'Odustani' })
                .click();
            expect(requests).toHaveLength(0);

            await page
                .getByRole('button', { name: target.label, exact: true })
                .click();
            await confirmation
                .getByRole('button', { name: 'Promijeni stanje', exact: true })
                .click();
            await expect.poll(() => requests.length).toBe(1);
            expect(requests[0]).toEqual({
                expectedPlantCycleEventId: 101,
                expectedPlantCycleVersionEventId: 102,
                expectedPlantSortId: testSorts.tomato.id,
                status: target.status,
                timestamp: expect.any(String),
            });
        });
    }
});

test.describe('RaisedBedFieldItem HUD (mobile)', () => {
    test.use({
        viewport: MOBILE_VIEWPORT,
        hasTouch: true,
        isMobile: true,
    });

    test('cart item still renders cart indicator on mobile', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={cartScenario()}
                positionIndex={0}
            />,
        );

        await expect(
            page.getByRole('button', { name: 'Otvori sadnju u košarici' }),
        ).toBeVisible();
        await expect(page.locator('[data-field-icon-stack]')).toHaveAttribute(
            'data-touch-expanded',
            'false',
        );
    });

    test('quick sowing recommendations stay inside their card', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldSuggestionsStory scenario={emptyScenario()} />,
        );

        const recommendations = page.locator(
            '[data-quick-sowing-recommendations]',
        );
        await expect(recommendations).toBeVisible();

        const recommendationBox = await recommendations.boundingBox();
        expect(recommendationBox).not.toBeNull();

        const buttons = recommendations.locator('button');
        await expect(buttons).toHaveCount(2);

        await expect(buttons.first()).toHaveCSS(
            'background-image',
            /linear-gradient/u,
        );
        await expect(buttons.nth(1)).toHaveCSS(
            'background-image',
            /linear-gradient/u,
        );

        for (let index = 0; index < 2; index += 1) {
            const buttonBox = await buttons.nth(index).boundingBox();
            expect(buttonBox).not.toBeNull();
            expect(buttonBox?.x).toBeGreaterThanOrEqual(
                recommendationBox?.x ?? 0,
            );
            expect(
                (buttonBox?.x ?? 0) + (buttonBox?.width ?? 0),
            ).toBeLessThanOrEqual(
                (recommendationBox?.x ?? 0) + (recommendationBox?.width ?? 0),
            );
        }
    });

    test('first touch on a multi-icon stack expands instead of activating the icon', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedWithHistoryScenario(2)}
                positionIndex={0}
            />,
        );

        const stack = page.locator('[data-field-icon-stack]');
        await expect(stack).toHaveAttribute('data-touch-expanded', 'false');

        const historyButton = page
            .getByRole('button', { name: /Povijest biljke / })
            .last();
        await historyButton.dispatchEvent('pointerdown', {
            bubbles: true,
            cancelable: true,
            pointerType: 'touch',
        });
        await historyButton.dispatchEvent('click', {
            bubbles: true,
            cancelable: true,
        });

        await expect(stack).toHaveAttribute('data-touch-expanded', 'true');
        await expect(page.getByRole('dialog')).toHaveCount(0);

        await historyButton.dispatchEvent('pointerdown', {
            bubbles: true,
            cancelable: true,
            pointerType: 'touch',
        });
        await historyButton.dispatchEvent('click', {
            bubbles: true,
            cancelable: true,
        });

        await expect(page.getByRole('dialog')).toBeVisible();
    });

    test('planted field opens as a bottom drawer with a drag handle', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedGrowingScenario()}
                positionIndex={0}
            />,
        );

        await page.getByRole('button').first().click();

        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        await expect(
            dialog.locator('[data-modal-drawer-handle]'),
        ).toBeVisible();
    });

    test('raised bed header no longer exposes the abandonment action', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedInfoModalStory
                scenario={plantedGrowingWithOperationHistoryScenario()}
            />,
        );

        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        const photoButton = dialog.getByRole('button', {
            name: /Fotografije gredice Raised Bed 1/u,
        });
        const tabList = dialog.getByRole('tablist');
        await expect(photoButton).toBeVisible();
        await expect(photoButton.locator('img')).toBeVisible();
        await expect(
            photoButton.locator('[data-raised-bed-photo-count]'),
        ).toHaveCount(0);
        await expect(tabList).toBeVisible();

        await expect
            .poll(async () => {
                const photoBox = await photoButton.boundingBox();
                const tabListBox = await tabList.boundingBox();

                if (!photoBox || !tabListBox) {
                    return Number.POSITIVE_INFINITY;
                }

                return photoBox.y + photoBox.height - tabListBox.y;
            })
            .toBeLessThanOrEqual(0);

        await expect(
            dialog.getByRole('button', {
                name: 'Prikaži dodatne opcije gredice',
            }),
        ).toHaveCount(0);
        await expect(
            dialog.getByRole('button', { name: 'Napusti gredicu' }),
        ).toHaveCount(0);
    });

    test('raised bed info modal cover searches older history pages', async ({
        mount,
        page,
    }) => {
        const scenario = plantedGrowingWithOperationHistoryScenario();
        const baseOperation = scenario.operationHistoryItems?.[0];

        if (!baseOperation) {
            throw new Error('Expected operation history item.');
        }

        const firstPageWithoutPhotos = Array.from({ length: 20 }).map(
            (_, index) => ({
                ...baseOperation,
                id: 1000 + index,
                imageUrls: [],
                completionNotes: null,
                statusHistory: [
                    {
                        status: 'completed' as const,
                        changedAt: `2026-05-${String(12 - Math.floor(index / 2)).padStart(2, '0')}T09:00:00.000Z`,
                    },
                ],
            }),
        );
        const olderOperationWithPhoto = {
            ...baseOperation,
            id: 1099,
            completedAt: '2026-04-20T08:00:00.000Z',
            imageUrls: ['https://example.com/older-watering.jpg'],
            completionNotes: 'Starija fotografija nakon pregleda tla.',
            statusHistory: [
                {
                    status: 'completed' as const,
                    changedAt: '2026-04-20T09:00:00.000Z',
                },
            ],
        };

        await page.route(
            '**/api/gredice/api/gardens/*/operations**',
            async (route) => {
                const url = new URL(route.request().url());
                const cursor = url.searchParams.get('cursor');

                await route.fulfill({
                    body: JSON.stringify({
                        items: cursor === '20' ? [olderOperationWithPhoto] : [],
                        nextCursor: null,
                        total: 21,
                    }),
                    contentType: 'application/json',
                    status: 200,
                });
            },
        );

        await mount(
            <RaisedBedInfoModalStory
                scenario={{
                    ...scenario,
                    operationHistoryItems: firstPageWithoutPhotos,
                    operationHistoryNextCursor: 20,
                }}
            />,
        );

        const dialog = page.getByRole('dialog');
        const photoButton = dialog.getByRole('button', {
            name: /Fotografije gredice Raised Bed 1/u,
        });
        await expect(photoButton).toBeVisible();
        await expect(
            photoButton.locator(
                'img[src="https://example.com/older-watering.jpg"]',
            ),
        ).toBeVisible();
    });

    test('raised bed info modal falls back to the block image without photos', async ({
        mount,
        page,
    }) => {
        await mount(<RaisedBedInfoModalStory scenario={emptyScenario()} />);

        const dialog = page.getByRole('dialog');
        const photoButton = dialog.getByRole('button', {
            name: /Fotografije gredice Raised Bed 1/u,
        });
        await expect(photoButton).toBeVisible();
        await expect(
            photoButton.getByRole('img', { name: 'Raised_Bed' }),
        ).toBeVisible();
        await expect(
            photoButton.locator('[data-raised-bed-photo-count]'),
        ).toHaveCount(0);
    });

    test('mobile drawer dismisses via swipe down on the drag handle', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedGrowingScenario()}
                positionIndex={0}
            />,
        );

        await page.getByRole('button').first().click();

        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        // Wait for the drawer transition to complete before measuring.
        await page.waitForTimeout(700);
        const dialogBox = await dialog.boundingBox();
        if (!dialogBox) {
            throw new Error('Expected drawer to have a bounding box.');
        }

        const startX = dialogBox.x + dialogBox.width / 2;
        const startY = dialogBox.y + 16;
        const endY = MOBILE_VIEWPORT.height + 200;

        await page.mouse.move(startX, startY);
        await page.mouse.down();
        await page.mouse.move(startX, startY + 80, { steps: 5 });
        await page.mouse.move(startX, startY + 240, { steps: 5 });
        await page.mouse.move(startX, endY, { steps: 5 });
        await page.mouse.up();

        await expect(page.getByRole('dialog')).toBeHidden();
    });

    test('mobile drawer can also be dismissed with the inline close button', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedGrowingScenario()}
                positionIndex={0}
            />,
        );

        await page.getByRole('button').first().click();
        await expect(page.getByRole('dialog')).toBeVisible();

        await page.getByRole('button', { name: 'Zatvori' }).click();

        await expect(page.getByRole('dialog')).toBeHidden();
    });

    async function openHistoryAvatarDrawer(page: Page) {
        const stack = page.locator('[data-field-icon-stack]');
        const historyButtons = page.getByRole('button', {
            name: /Povijest biljke /,
        });
        await expect(historyButtons).toHaveCount(2);
        const historyButton = historyButtons.last();
        await historyButton.dispatchEvent('pointerdown', {
            bubbles: true,
            cancelable: true,
            pointerType: 'touch',
        });
        await historyButton.dispatchEvent('click', {
            bubbles: true,
            cancelable: true,
        });
        await expect(stack).toHaveAttribute('data-touch-expanded', 'true');
        await historyButton.dispatchEvent('pointerdown', {
            bubbles: true,
            cancelable: true,
            pointerType: 'touch',
        });
        await historyButton.dispatchEvent('click', {
            bubbles: true,
            cancelable: true,
        });

        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        await expect(
            dialog.locator('[data-modal-drawer-handle]'),
        ).toBeVisible();
        // Let the drawer transition settle so layout measurements are
        // taken against the resting position rather than mid-transform values.
        await page.waitForTimeout(700);
        return dialog;
    }

    test('history avatar drawer dismisses via swipe down on the drag handle', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={emptyWithHistoryScenario(2)}
                positionIndex={0}
            />,
        );

        const dialog = await openHistoryAvatarDrawer(page);

        const dialogBox = await dialog.boundingBox();
        if (!dialogBox) {
            throw new Error('Expected history drawer to have a bounding box.');
        }

        const startX = dialogBox.x + dialogBox.width / 2;
        const startY = dialogBox.y + 16;
        const endY = MOBILE_VIEWPORT.height + 200;

        await page.mouse.move(startX, startY);
        await page.mouse.down();
        await page.mouse.move(startX, startY + 80, { steps: 5 });
        await page.mouse.move(startX, startY + 240, { steps: 5 });
        await page.mouse.move(startX, endY, { steps: 5 });
        await page.mouse.up();

        await expect(dialog).toBeHidden();
    });

    test('history avatar drawer dismisses by tapping the backdrop', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={emptyWithHistoryScenario(2)}
                positionIndex={0}
            />,
        );

        const dialog = await openHistoryAvatarDrawer(page);
        const dialogBox = await dialog.boundingBox();
        if (!dialogBox) {
            throw new Error('Expected history drawer to have a bounding box.');
        }

        const tapX = MOBILE_VIEWPORT.width / 2;
        const tapY = Math.max(20, dialogBox.y - 40);
        await page.mouse.click(tapX, tapY);

        await expect(dialog).toBeHidden();
    });

    async function openPlantDetailsFromAllHistoryModal(page: Page) {
        const stack = page.locator('[data-field-icon-stack]');
        const allHistoryButton = page.getByRole('button', {
            name: 'Prikaži povijest biljaka za polje 1',
        });

        // First tap expands the icon stack on mobile.
        await allHistoryButton.dispatchEvent('pointerdown', {
            bubbles: true,
            cancelable: true,
            pointerType: 'touch',
        });
        await allHistoryButton.dispatchEvent('click', { bubbles: true });
        await expect(stack).toHaveAttribute('data-touch-expanded', 'true');

        // Second tap actually opens the "Povijest polja" list drawer. Use
        // dispatchEvent so we hit the trigger element directly instead of
        // relying on position-based click while CSS transitions are running.
        await allHistoryButton.dispatchEvent('pointerdown', {
            bubbles: true,
            cancelable: true,
            pointerType: 'touch',
        });
        await allHistoryButton.dispatchEvent('click', { bubbles: true });

        const historyListDrawer = page.getByRole('dialog', {
            name: 'Povijest polja',
        });
        await expect(historyListDrawer).toBeVisible();
        // Allow the slide-in animation to settle before sampling layout.
        await page.waitForTimeout(700);

        await historyListDrawer
            .getByRole('button', { name: /Otvori detalje biljke / })
            .first()
            .click();

        const detailsDrawer = page
            .getByRole('dialog')
            .filter({ hasText: /Prethodna biljka/ });
        await expect(detailsDrawer).toBeVisible();
        await expect(
            detailsDrawer.locator('[data-modal-drawer-handle]'),
        ).toBeVisible();
        await page.waitForTimeout(700);
        return { detailsDrawer, historyListDrawer };
    }

    test('[regression] plant details opened from all-history list drawer dismisses via swipe down', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={emptyWithHistoryScenario(4)}
                positionIndex={0}
            />,
        );

        const { detailsDrawer } =
            await openPlantDetailsFromAllHistoryModal(page);

        const dialogBox = await detailsDrawer.boundingBox();
        if (!dialogBox) {
            throw new Error('Expected details drawer to have a bounding box.');
        }

        const startX = dialogBox.x + dialogBox.width / 2;
        const startY = dialogBox.y + 16;
        const endY = MOBILE_VIEWPORT.height + 200;

        await page.mouse.move(startX, startY);
        await page.mouse.down();
        await page.mouse.move(startX, startY + 80, { steps: 5 });
        await page.mouse.move(startX, startY + 240, { steps: 5 });
        await page.mouse.move(startX, endY, { steps: 5 });
        await page.mouse.up();

        await expect(detailsDrawer).toBeHidden();
    });

    test('[regression] plant details opened from all-history list drawer dismisses via backdrop tap', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={emptyWithHistoryScenario(4)}
                positionIndex={0}
            />,
        );

        const { detailsDrawer } =
            await openPlantDetailsFromAllHistoryModal(page);

        const dialogBox = await detailsDrawer.boundingBox();
        if (!dialogBox) {
            throw new Error('Expected details drawer to have a bounding box.');
        }
        const tapX = MOBILE_VIEWPORT.width / 2;
        const tapY = Math.max(20, dialogBox.y - 40);
        await page.mouse.click(tapX, tapY);

        await expect(detailsDrawer).toBeHidden();
    });

    test('[regression] history avatar drawer opened from a planted field dismisses via swipe down', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedWithHistoryScenario(2)}
                positionIndex={0}
            />,
        );

        const dialog = await openHistoryAvatarDrawer(page);
        const dialogBox = await dialog.boundingBox();
        if (!dialogBox) {
            throw new Error('Expected history drawer to have a bounding box.');
        }

        const startX = dialogBox.x + dialogBox.width / 2;
        const startY = dialogBox.y + 16;
        const endY = MOBILE_VIEWPORT.height + 200;

        await page.mouse.move(startX, startY);
        await page.mouse.down();
        await page.mouse.move(startX, startY + 80, { steps: 5 });
        await page.mouse.move(startX, startY + 240, { steps: 5 });
        await page.mouse.move(startX, endY, { steps: 5 });
        await page.mouse.up();

        await expect(dialog).toBeHidden();
    });

    test('[regression] history avatar drawer opened from a planted field dismisses via backdrop tap', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={plantedWithHistoryScenario(2)}
                positionIndex={0}
            />,
        );

        const dialog = await openHistoryAvatarDrawer(page);
        const dialogBox = await dialog.boundingBox();
        if (!dialogBox) {
            throw new Error('Expected history drawer to have a bounding box.');
        }

        const tapX = MOBILE_VIEWPORT.width / 2;
        const tapY = Math.max(20, dialogBox.y - 40);
        await page.mouse.click(tapX, tapY);

        await expect(dialog).toBeHidden();
    });

    // Reproductions for the production bug where dismissal silently failed on
    // real touch input because the icon stack's capture-phase handlers fired
    // for events on the drawer overlay (which lives in a portal but is still a
    // React-tree descendant of the fieldset). Use real `touchscreen.tap` here
    // because the bug only manifests with `pointerType === 'touch'`.
    test('[regression] backdrop tap with real touch dismisses a stacked-plant drawer', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={emptyWithHistoryScenario(2)}
                positionIndex={0}
            />,
        );

        const historyButton = page
            .getByRole('button', { name: /Povijest biljke / })
            .last();
        // First tap expands the stack, second tap activates the avatar.
        await historyButton.tap();
        await historyButton.tap();

        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        // Wait for the drawer transition to settle before sampling layout.
        await page.waitForTimeout(700);

        const dialogBox = await dialog.boundingBox();
        if (!dialogBox) {
            throw new Error('Expected history drawer to have a bounding box.');
        }
        const tapX = dialogBox.x + dialogBox.width / 2;
        const tapY = Math.max(20, dialogBox.y - 50);
        await page.touchscreen.tap(tapX, tapY);

        await expect(dialog).toBeHidden();
    });

    test('[regression] swipe-down with real touch dismisses a stacked-plant drawer', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedFieldHudStory
                scenario={emptyWithHistoryScenario(2)}
                positionIndex={0}
            />,
        );

        const historyButton = page
            .getByRole('button', { name: /Povijest biljke / })
            .last();
        await historyButton.tap();
        await historyButton.tap();

        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        await page.waitForTimeout(700);

        const dialogBox = await dialog.boundingBox();
        if (!dialogBox) {
            throw new Error('Expected history drawer to have a bounding box.');
        }

        // Swipe via CDP touch events so we exercise the real-touch dismissal
        // path that the bug hides behind.
        const cdp = await page.context().newCDPSession(page);
        const startX = dialogBox.x + dialogBox.width / 2;
        const startY = dialogBox.y + 16;
        const endY = MOBILE_VIEWPORT.height + 200;
        await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchStart',
            touchPoints: [{ x: startX, y: startY }],
        });
        const steps = 10;
        for (let i = 1; i <= steps; i += 1) {
            await cdp.send('Input.dispatchTouchEvent', {
                type: 'touchMove',
                touchPoints: [
                    { x: startX, y: startY + ((endY - startY) * i) / steps },
                ],
            });
        }
        await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchEnd',
            touchPoints: [],
        });
        await cdp.detach();

        await expect(dialog).toBeHidden();
    });
});
