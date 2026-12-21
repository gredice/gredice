import { expect, test } from '@playwright/experimental-ct-react';
import type { Page, Request } from '@playwright/test';
import {
    ItemsHudAlignmentStory,
    ItemsHudTapPlacementStory,
} from './ItemsHudStory';
import { settleMotion } from './motionTestSupport';

const MOBILE_VIEWPORT = { width: 390, height: 844 };
const placeRoute = /\/api(?:\/gredice)?\/gardens\/\d+\/blocks$/u;

type RecordedRequest = { method: string; url: string; body: unknown };

/** Answers the purchase calls and records all writes. */
async function routeGardenBlockWrites(
    page: Page,
    respond?: (
        request: RecordedRequest,
        count: number,
    ) => number | null | Promise<number | null>,
) {
    const requests: RecordedRequest[] = [];
    const record = (request: Request) => {
        const recorded = {
            method: request.method(),
            url: request.url(),
            body: request.postDataJSON(),
        };
        requests.push(recorded);
        return recorded;
    };

    // Fail closed on any unexpected API write, including a wrong endpoint.
    await page.route('**/api/**', async (route) => {
        const request = route.request();
        if (request.method() === 'GET') {
            const path = new URL(request.url()).pathname;
            if (path.endsWith('/accounts/current/sunflowers')) {
                return route.fulfill({
                    json: { amount: 50, items: [], nextCursor: null },
                });
            }
            if (path.endsWith('/accounts/current')) {
                return route.fulfill({ json: { id: 'test-account' } });
            }
            return route.fulfill({ status: 503 });
        }
        record(request);
        await route.abort();
    });

    await page.route(placeRoute, async (route) => {
        const request = record(route.request());
        const status = respond ? await respond(request, requests.length) : 200;
        if (status === null) {
            return route.abort();
        }
        await route.fulfill({
            status,
            json:
                status === 200
                    ? { id: 'placed-block-1', variant: null }
                    : {
                          error: 'Placement rejected',
                          ...(status === 404 || status === 409
                              ? { code: 'ROTATED_BLOCK_PLACEMENT_REJECTED' }
                              : {}),
                      },
        });
    });
    return requests;
}

/** Opens Blokovi → Kamen in the phone sheet and taps the stone socket. */
async function tapStoneInSheet(page: Page) {
    await page.getByRole('button', { name: 'Blokovi', exact: true }).tap();
    await page.getByRole('button', { name: 'Kamen', exact: true }).tap();
    const sheet = page.locator('[data-items-picker-layout="sheet"]');
    const stone = sheet.locator('[data-items-hud-entity="Block_Stone"]');
    await expect(stone).toBeVisible();
    await stone.tap();
    return { sheet, stone };
}

function confirmButton(page: Page) {
    return page.getByRole('button', { name: /Postavi.*5/u });
}

function expectStonePurchase(
    request: RecordedRequest,
    rotation = 0,
    gardenId = 1,
) {
    expect(request.method).toBe('POST');
    expect(new URL(request.url).pathname).toMatch(
        new RegExp(`/gardens/${gardenId.toString()}/blocks$`, 'u'),
    );
    expect(request.body).toEqual({
        blockName: 'Block_Stone',
        expectedExistingBlocks: [],
        operationId: expect.any(String),
        position: { x: 12, y: -8 },
        rotation,
    });
}

test.describe('phone tap-then-confirm placement', () => {
    test.use({ hasTouch: true, viewport: MOBILE_VIEWPORT });

    test('a tapped item waits in the garden and Postavi buys and places it once', async ({
        mount,
        page,
    }) => {
        const requests = await routeGardenBlockWrites(page);
        await mount(<ItemsHudTapPlacementStory />);

        const { sheet } = await tapStoneInSheet(page);
        const state = page.getByTestId('pending-placement-state');
        await expect(state).toHaveText('Block_Stone@12,-8:r0');
        await expect(sheet).toBeHidden();
        await expect(page.locator('[data-items-hud]')).toBeHidden();
        await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
            'idle',
        );

        const hint = page.locator('[data-pending-placement-hint]');
        await expect(hint.locator('[aria-live="polite"]')).toHaveText(
            'Povuci Kamen ili dodirni mjesto',
        );
        await expect(hint).toHaveAttribute(
            'data-pending-placement-hint',
            'ready',
        );
        const bar = page.getByRole('group', { name: 'Postavljanje predmeta' });
        const controls = [
            bar.getByRole('button', { name: 'Odustani' }),
            bar.getByRole('button', { name: 'Okreni predmet lijevo' }),
            bar.getByRole('button', { name: 'Okreni predmet desno' }),
            confirmButton(page),
        ];
        for (const control of controls) {
            await expect(control).toBeEnabled();
            const box = await control.boundingBox();
            expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
            expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
        }
        // Showing the item buys nothing.
        expect(requests).toEqual([]);

        await confirmButton(page).tap();

        await expect.poll(() => requests.length).toBe(1);
        expect(requests[0]).toMatchObject({
            method: 'POST',
            body: {
                blockName: 'Block_Stone',
                position: { x: 12, y: -8 },
            },
        });
        await expect(state).toHaveText('idle');
        await expect(page.locator('[data-pending-placement-hud]')).toHaveCount(
            0,
        );
        await expect(page.locator('[data-items-hud]')).toBeVisible();
        await expect(sheet).toBeHidden();
        // The entire placement is one write.
        await page.waitForTimeout(300);
        expect(requests).toHaveLength(1);
    });

    for (const reduced of [false, true]) {
        test(
            reduced
                ? 'reduced motion fades the placement bars without waiting'
                : 'placement bars wait for the sheet and take no taps while hidden',
            async ({ mount, page }) => {
                if (reduced)
                    await page.emulateMedia({ reducedMotion: 'reduce' });
                await routeGardenBlockWrites(page);
                await mount(<ItemsHudTapPlacementStory />);
                // The settled HUD disables its opening stagger.
                await page.locator('[data-items-hud]').evaluate((tray) => {
                    tray.parentElement?.style.setProperty(
                        '--motion-stagger',
                        '0ms',
                    );
                    const observer = new MutationObserver(() => {
                        const bars = document.querySelector(
                            '[data-pending-placement-hud]',
                        );
                        if (!bars) return;
                        observer.disconnect();
                        const entrances = [
                            ...bars.querySelectorAll(
                                'fieldset,[data-pending-placement-hint]',
                            ),
                        ].map((bar) => ({
                            animation: bar
                                .getAnimations()
                                .flatMap((animation) =>
                                    animation instanceof CSSAnimation &&
                                    !animation.animationName.includes(
                                        'game-wait',
                                    )
                                        ? [
                                              {
                                                  name: animation.animationName,
                                                  delay: animation.effect?.getTiming()
                                                      .delay,
                                              },
                                          ]
                                        : [],
                                ),
                            opacity: getComputedStyle(bar).opacity,
                            pointerEvents: getComputedStyle(bar).pointerEvents,
                        }));
                        Reflect.set(window, '__placementEntrances', entrances);
                    });
                    observer.observe(document.body, {
                        childList: true,
                        subtree: true,
                    });
                });
                await tapStoneInSheet(page);
                expect(
                    await page.evaluate(() =>
                        Reflect.get(window, '__placementEntrances'),
                    ),
                ).toEqual(
                    [180, 135].map((delay) => ({
                        animation: [
                            {
                                name: expect.stringContaining(
                                    reduced ? 'game-fade-in' : 'game-rise-in',
                                ),
                                delay: reduced ? 0 : delay,
                            },
                        ],
                        opacity: '0',
                        pointerEvents: reduced ? 'auto' : 'none',
                    })),
                );
                await expect(confirmButton(page)).toBeEnabled();
            },
        );
    }
    test('Odustani sinks the bars over the tray and its sockets start popping at once', async ({
        mount,
        page,
    }) => {
        await routeGardenBlockWrites(page);
        await mount(<ItemsHudTapPlacementStory />);
        await tapStoneInSheet(page);
        const bars = page.locator('[data-pending-placement-hud]');
        await expect(bars).toHaveAttribute(
            'data-pending-placement-hud',
            'true',
        );

        await settleMotion(bars);

        // Every transition that starts, ends or is cut short on artwork
        // inside a tray slot, with the slot's place in the tray.
        await page.evaluate(() => {
            const started: string[] = [];
            Object.assign(window, { __trayMotion: started });
            for (const type of [
                'transitionrun',
                'transitionend',
                'transitioncancel',
            ]) {
                document.addEventListener(type, (event) => {
                    if (!(event instanceof TransitionEvent)) return;
                    const slot =
                        event.target instanceof Element
                            ? event.target.closest('[data-items-hud] button')
                            : null;
                    if (!slot) return;
                    const slots = [
                        ...document.querySelectorAll('[data-items-hud] button'),
                    ];
                    const place =
                        slots.indexOf(slot) === slots.length - 1
                            ? 'last'
                            : 'other';
                    started.push(`${type}:${event.propertyName}:${place}`);
                });
            }
        });

        // In the game the tray sits in a HUD region that, once revealed,
        // sets the shared stagger to 0 so late pieces pop at once.
        await page
            .locator('[data-items-hud]')
            .evaluate((tray) =>
                tray.parentElement?.style.setProperty(
                    '--motion-stagger',
                    '0ms',
                ),
            );

        // The exit lasts 140 ms: read it in the same task as the press.
        const leaving = await page
            .getByRole('button', { name: 'Odustani' })
            .evaluate(async (button) => {
                if (!(button instanceof HTMLElement))
                    throw new Error('Not a button');
                button.click();
                await new Promise<void>((resolve) => {
                    requestAnimationFrame(() =>
                        requestAnimationFrame(() => resolve()),
                    );
                });
                const frame = document.querySelector(
                    '[data-pending-placement-hud]',
                );
                const tray = document.querySelector('[data-items-hud]');
                // The leaving bars, drawn over the tray, take no press: with
                // the category sheet Odustani brings back set aside, a
                // press on a socket lands on its slot.
                const slot = tray?.querySelector('button');
                const box = slot?.getBoundingClientRect();
                const sheets = [
                    ...document.querySelectorAll<HTMLElement>(
                        '[data-items-picker-content]',
                    ),
                ];
                for (const sheet of sheets) sheet.style.visibility = 'hidden';
                const hit = box
                    ? document.elementFromPoint(
                          box.left + box.width / 2,
                          box.top + box.height / 2,
                      )
                    : null;
                for (const sheet of sheets)
                    sheet.style.removeProperty('visibility');
                // The sockets pop in one after another, first to last.
                const sockets = [
                    ...(tray?.querySelectorAll(
                        'button > span > span:first-child',
                    ) ?? []),
                ];
                const delay = (socket: Element | undefined) =>
                    socket
                        ?.getAnimations()
                        .find(
                            (animation) =>
                                animation instanceof CSSTransition &&
                                animation.transitionProperty === 'scale',
                        )
                        ?.effect?.getTiming().delay ?? Number.NaN;
                return {
                    hitOnSlot: Boolean(hit && slot?.contains(hit)),
                    firstSocketDelay: delay(sockets[0]),
                    rippleSpread:
                        delay(sockets.at(-1)) - delay(sockets[0]) > 40,
                    trayOpacity: tray ? getComputedStyle(tray).opacity : null,
                    frame: frame?.getAttribute('data-pending-placement-hud'),
                    inert: frame?.hasAttribute('inert'),
                    position: frame ? getComputedStyle(frame).position : null,
                    exit:
                        frame
                            ?.getAnimations()
                            .flatMap((animation) =>
                                animation instanceof CSSAnimation
                                    ? [animation.animationName]
                                    : [],
                            ) ?? [],
                    trayDisplay: tray ? getComputedStyle(tray).display : null,
                    trayInert: tray?.hasAttribute('inert'),
                };
            });
        expect(leaving).toEqual({
            frame: 'leaving',
            inert: true,
            position: 'absolute',
            exit: [expect.stringContaining('game-rise-out')],
            trayDisplay: expect.not.stringMatching(/^none$/u),
            hitOnSlot: true,
            firstSocketDelay: 0,
            rippleSpread: true,
            trayInert: false,
            trayOpacity: '1',
        });

        await expect(bars).toHaveCount(0);
        await expect
            .poll(() =>
                page.evaluate(() => {
                    const started: unknown = Reflect.get(
                        window,
                        '__trayMotion',
                    );
                    return Array.isArray(started) ? started.map(String) : [];
                }),
            )
            .toEqual(
                expect.arrayContaining([
                    'transitionrun:scale:last',
                    'transitionrun:rotate:last',
                    'transitionrun:opacity:last',
                    // The last socket's pop plays to its end after the
                    // bars are gone, nothing cut short.
                    'transitionend:scale:last',
                    'transitionend:rotate:last',
                    'transitionend:opacity:last',
                ]),
            );
        const motion = await page.evaluate(() => {
            const started: unknown = Reflect.get(window, '__trayMotion');
            return Array.isArray(started) ? started.map(String) : [];
        });
        expect(
            motion.filter((entry) => entry.startsWith('transitioncancel')),
        ).toEqual([]);
    });

    test('the chosen rotation is sent in one POST without a PUT', async ({
        mount,
        page,
    }) => {
        const requests = await routeGardenBlockWrites(page);
        await mount(<ItemsHudTapPlacementStory />);

        await tapStoneInSheet(page);
        const state = page.getByTestId('pending-placement-state');
        const rotateLeft = page.getByRole('button', {
            name: 'Okreni predmet lijevo',
        });
        const rotateRight = page.getByRole('button', {
            name: 'Okreni predmet desno',
        });

        await rotateRight.tap();
        await expect(state).toHaveText('Block_Stone@12,-8:r-1');
        await rotateLeft.tap();
        await rotateLeft.tap();
        await expect(state).toHaveText('Block_Stone@12,-8:r1');
        await expect(confirmButton(page)).toHaveAttribute(
            'data-pending-placement-rotation',
            '1',
        );
        expect(requests).toEqual([]);

        await confirmButton(page).tap();

        await expect(state).toHaveText('idle');
        expect(requests.map((request) => request.method)).toEqual(['POST']);
        expectStonePurchase(requests[0], 1);
        await expect(state).toHaveText('idle');
    });

    test('three turns right are saved as the one turn left they make', async ({
        mount,
        page,
    }) => {
        const requests = await routeGardenBlockWrites(page);
        await mount(<ItemsHudTapPlacementStory />);

        await tapStoneInSheet(page);
        const rotateRight = page.getByRole('button', {
            name: 'Okreni predmet desno',
        });
        await rotateRight.tap();
        await rotateRight.tap();
        await rotateRight.tap();
        await expect(page.getByTestId('pending-placement-state')).toHaveText(
            'Block_Stone@12,-8:r-3',
        );

        await confirmButton(page).tap();

        await expect.poll(() => requests.length).toBe(1);
        expectStonePurchase(requests[0], 1);
    });

    for (const delay of ['optimistic update', 'purchase response']) {
        test(`switching gardens during the ${delay} keeps the POST in the confirmed garden`, async ({
            mount,
            page,
        }) => {
            const purchase = Promise.withResolvers<number>();
            const waitForOptimisticUpdate = delay === 'optimistic update';
            const requests = await routeGardenBlockWrites(page, (request) =>
                request.method === 'POST' && !waitForOptimisticUpdate
                    ? purchase.promise
                    : 200,
            );
            await mount(<ItemsHudTapPlacementStory raceControls />);

            try {
                await tapStoneInSheet(page);
                await page
                    .getByRole('button', { name: 'Okreni predmet lijevo' })
                    .tap();
                if (waitForOptimisticUpdate) {
                    await page
                        .getByRole('button', {
                            name: 'Zadrži optimističko ažuriranje',
                        })
                        .click();
                }
                await confirmButton(page).tap();
                if (waitForOptimisticUpdate) {
                    expect(requests).toEqual([]);
                } else {
                    await expect.poll(() => requests.length).toBe(1);
                }

                await page.getByRole('button', { name: 'Drugi vrt' }).click();
                await expect(page.getByTestId('selected-garden')).toHaveText(
                    '2',
                );
                await expect(
                    page.getByTestId('pending-placement-state'),
                ).toHaveText('idle');
                if (waitForOptimisticUpdate) {
                    await page
                        .getByRole('button', {
                            name: 'Pusti optimističko ažuriranje',
                        })
                        .click();
                }
                purchase.resolve(200);

                await expect.poll(() => requests.length).toBe(1);
                expectStonePurchase(requests[0], 1);
            } finally {
                purchase.resolve(200);
            }
        });
    }

    test('a missing catalogue entry restores the preview and reports that nothing was charged', async ({
        mount,
        page,
    }) => {
        const requests = await routeGardenBlockWrites(page, (_, count) =>
            count === 1 ? 404 : 200,
        );
        await mount(<ItemsHudTapPlacementStory />);
        await tapStoneInSheet(page);
        await page.getByRole('button', { name: 'Okreni predmet lijevo' }).tap();
        await confirmButton(page).tap();

        await expect(
            page
                .getByRole('alert')
                .filter({ hasText: 'Suncokreti nisu naplaćeni.' }),
        ).toBeVisible();
        await expect(page.getByTestId('pending-placement-state')).toHaveText(
            'Block_Stone@12,-8:r1',
        );
        await expect(confirmButton(page)).toBeEnabled();
        await expect(
            page.getByRole('button', { name: 'Pokušaj ponovno' }),
        ).toHaveCount(0);
        expect(requests).toHaveLength(1);
        expectStonePurchase(requests[0], 1);

        await confirmButton(page).tap();
        await expect.poll(() => requests.length).toBe(2);
        expectStonePurchase(requests[1], 1);
    });

    test('an unconfirmed purchase survives HUD unmounting and a fresh game after a 401', async ({
        mount,
        page,
    }) => {
        const firstResponse = Promise.withResolvers<null>();
        const requests = await routeGardenBlockWrites(page, (_, count) => {
            if (count === 1) return firstResponse.promise;
            if (count === 2) return 401;
            if (count === 3) return 503;
            return 200;
        });
        const story = await mount(<ItemsHudTapPlacementStory />);
        await tapStoneInSheet(page);
        await page.getByRole('button', { name: 'Okreni predmet lijevo' }).tap();
        await confirmButton(page).tap();
        await expect.poll(() => requests.length).toBe(1);

        await story.update(<ItemsHudTapPlacementStory showHud={false} />);
        await expect(page.locator('[data-pending-placement-hud]')).toHaveCount(
            0,
        );
        firstResponse.resolve(null);
        await story.update(<ItemsHudTapPlacementStory />);
        const notice = page.getByRole('alert').filter({
            hasText: 'Nismo sigurni je li kupnja prošla.',
        });
        const retry = notice.getByRole('button', { name: 'Pokušaj ponovno' });

        await expect(notice).toBeVisible();
        await retry.tap();
        await expect(notice).toContainText('Prijavi se ponovno');

        // Signing in through OAuth reloads the app. A new game store has to
        // recover the submitted payload from this tab.
        await story.unmount();
        await mount(<ItemsHudTapPlacementStory />);
        await expect(notice).toBeVisible();
        await retry.tap();
        await expect(notice).toBeVisible();
        await expect(notice).not.toContainText('Prijavi se ponovno');
        await expect(
            page.getByText('Suncokreti nisu naplaćeni.', { exact: false }),
        ).toHaveCount(0);

        await retry.tap();
        await expect(notice).toHaveCount(0);
        expect(requests).toHaveLength(4);
        expectStonePurchase(requests[0], 1);
        expect(requests.slice(1)).toEqual([
            requests[0],
            requests[0],
            requests[0],
        ]);
    });

    test('a pack layout clears the preview and a carried block refuses a new preview without closing the sheet', async ({
        mount,
        page,
    }) => {
        const requests = await routeGardenBlockWrites(page);
        await mount(<ItemsHudTapPlacementStory raceControls />);
        const state = page.getByTestId('pending-placement-state');
        const pack = page.getByRole('button', {
            name: 'Promijeni raspored paketa',
        });
        const pickup = page.getByRole('button', {
            name: 'Promijeni nošenje bloka',
        });
        await tapStoneInSheet(page);
        await pack.click();
        await expect(state).toHaveText('idle');
        await expect(confirmButton(page)).toHaveCount(0);
        expect(requests).toEqual([]);
        await pack.click();

        await page.getByRole('button', { name: 'Blokovi', exact: true }).tap();
        await page.getByRole('button', { name: 'Kamen', exact: true }).tap();
        const sheet = page.locator('[data-items-picker-layout="sheet"]');
        const stone = sheet.locator('[data-items-hud-entity="Block_Stone"]');
        await pickup.dispatchEvent('click');
        await stone.tap();
        await expect(state).toHaveText('idle');
        await expect(sheet).toBeVisible();
        await expect(page.locator('[data-items-hud]')).toHaveAttribute(
            'data-items-hud-drop-target',
            'true',
        );
        expect(requests).toEqual([]);

        await pickup.dispatchEvent('click');
        await stone.tap();
        await confirmButton(page).tap();
        await expect.poll(() => requests.length).toBe(1);
        expectStonePurchase(requests[0]);
    });

    test('a 3 × 2 lemonade stand cannot be confirmed when the rotated footprint is occupied', async ({
        mount,
        page,
    }) => {
        const requests = await routeGardenBlockWrites(page);
        await mount(
            <ItemsHudTapPlacementStory occupiedCells={[{ x: 12, z: -6 }]} />,
        );
        const confirm = page.getByRole('button', { name: /Postavi.*10/u });
        await page
            .getByRole('button', { name: 'Dekoracija', exact: true })
            .tap();
        await page.getByRole('button', { name: 'Ljeto', exact: true }).tap();
        await page
            .locator(
                '[data-items-picker-layout="sheet"] [data-items-hud-entity="LemonadeStand"]',
            )
            .tap();
        await expect(confirm).toBeEnabled();
        await expect(page.getByTestId('pending-placement-state')).toHaveText(
            'LemonadeStand@12,-8:r2',
        );
        await page.getByRole('button', { name: 'Okreni predmet lijevo' }).tap();
        await expect(confirm).toBeDisabled();
        expect(requests).toEqual([]);

        await page.getByRole('button', { name: 'Okreni predmet desno' }).tap();
        await confirm.tap();
        await expect.poll(() => requests.length).toBe(1);
        expect(requests[0].body).toMatchObject({
            blockName: 'LemonadeStand',
            rotation: 2,
        });
    });

    test('Odustani brings the sheet back and closing it places and charges nothing', async ({
        mount,
        page,
    }) => {
        const requests = await routeGardenBlockWrites(page);
        await mount(<ItemsHudTapPlacementStory />);

        const { sheet, stone } = await tapStoneInSheet(page);
        const state = page.getByTestId('pending-placement-state');
        await expect(state).toHaveText('Block_Stone@12,-8:r0');
        await page.getByRole('button', { name: 'Okreni predmet lijevo' }).tap();

        await page.getByRole('button', { name: 'Odustani' }).tap();

        await expect(state).toHaveText('idle');
        await expect(page.locator('[data-pending-placement-hud]')).toHaveCount(
            0,
        );
        // The sheet comes back in the group the item was tapped in.
        await expect(sheet).toBeVisible();
        await expect(sheet).toHaveAttribute(
            'data-active-items-picker',
            'Kamen',
        );
        await expect(stone).toBeVisible();

        await sheet.getByRole('button', { name: 'Zatvori' }).tap();
        await expect(sheet).toBeHidden();
        await expect(state).toHaveText('idle');
        await page.waitForTimeout(300);
        expect(requests).toEqual([]);
    });

    test('Escape drops the waiting item and nothing is charged', async ({
        mount,
        page,
    }) => {
        const requests = await routeGardenBlockWrites(page);
        await mount(<ItemsHudTapPlacementStory />);

        const { sheet } = await tapStoneInSheet(page);
        const state = page.getByTestId('pending-placement-state');
        await expect(state).toHaveText('Block_Stone@12,-8:r0');

        await page.keyboard.press('Escape');
        await expect(state).toHaveText('idle');
        await expect(sheet).toBeVisible();

        await page.keyboard.press('Escape');
        await expect(sheet).toBeHidden();
        await page.waitForTimeout(300);
        expect(requests).toEqual([]);
    });

    test('the hint card info medallion shows the item details and Escape closes them first', async ({
        mount,
        page,
    }) => {
        const requests = await routeGardenBlockWrites(page);
        await mount(<ItemsHudTapPlacementStory />);

        await tapStoneInSheet(page);
        const state = page.getByTestId('pending-placement-state');
        await expect(state).toHaveText('Block_Stone@12,-8:r0');

        const info = page.getByRole('button', { name: 'Detalji o predmetu' });
        const details = page.getByRole('region', { name: 'Kamen' });
        await expect(info).toHaveAttribute('aria-expanded', 'false');
        await expect(details).toHaveCount(0);
        const infoBox = await info.boundingBox();
        expect(infoBox?.width).toBeGreaterThanOrEqual(44);
        expect(infoBox?.height).toBeGreaterThanOrEqual(44);

        await info.tap();
        await expect(info).toHaveAttribute('aria-expanded', 'true');
        await expect(details).toBeVisible();
        await expect(
            details.getByRole('link', { name: 'Više informacija' }),
        ).toHaveAttribute('href', 'https://www.gredice.com/blokovi/kamen');
        // The item keeps waiting, and the hint keeps its text.
        await expect(state).toHaveText('Block_Stone@12,-8:r0');
        await expect(
            page.locator('[data-pending-placement-hint] [aria-live="polite"]'),
        ).toHaveText('Povuci Kamen ili dodirni mjesto');

        await info.tap();
        await expect(details).toHaveCount(0);

        await info.tap();
        await expect(details).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(details).toHaveCount(0);
        await expect(state).toHaveText('Block_Stone@12,-8:r0');

        await page.keyboard.press('Escape');
        await expect(state).toHaveText('idle');
        await page.waitForTimeout(300);
        expect(requests).toEqual([]);
    });

    test('a blocked spot shows the blocked state and disables Postavi', async ({
        mount,
        page,
    }) => {
        const requests = await routeGardenBlockWrites(page);
        await mount(
            <ItemsHudTapPlacementStory
                moveTarget={{ x: 12, z: -8 }}
                occupiedCells={[{ x: 12, z: -8 }]}
            />,
        );

        await tapStoneInSheet(page);
        const state = page.getByTestId('pending-placement-state');
        // The middle of the view is taken, so the item starts beside it.
        await expect(state).toHaveText(/^Block_Stone@/u);
        await expect(state).not.toHaveText('Block_Stone@12,-8:r0');
        await expect(confirmButton(page)).toBeEnabled();

        // A garden tap moves the item onto the tree.
        await page.getByTestId('pending-placement-move').tap();
        await expect(state).toHaveText('Block_Stone@12,-8:r0');

        const hint = page.locator('[data-pending-placement-hint]');
        await expect(hint).toHaveAttribute(
            'data-pending-placement-hint',
            'blocked',
        );
        await expect(hint.locator('[aria-live="polite"]')).toHaveText(
            'Ovdje se ne može postaviti. Dodirni drugo mjesto.',
        );
        await expect(confirmButton(page)).toBeDisabled();
        await confirmButton(page).tap({ force: true });
        await expect(state).toHaveText('Block_Stone@12,-8:r0');
        await page.waitForTimeout(300);
        expect(requests).toEqual([]);
    });

    test('without a garden preview, as in the 2D overview, a tap opens the details', async ({
        mount,
        page,
    }) => {
        const requests = await routeGardenBlockWrites(page);
        await mount(<ItemsHudAlignmentStory />);

        const { stone } = await tapStoneInSheet(page);

        await expect(stone).toHaveAttribute('aria-expanded', 'true');
        await expect(page.locator('[data-pending-placement-hud]')).toHaveCount(
            0,
        );
        expect(requests).toEqual([]);
    });

    test('an item the balance cannot cover opens its details instead', async ({
        mount,
        page,
    }) => {
        const requests = await routeGardenBlockWrites(page);
        await mount(<ItemsHudTapPlacementStory accountSunflowers={2} />);

        const { stone } = await tapStoneInSheet(page);

        await expect(stone).toHaveAttribute('aria-expanded', 'true');
        await expect(page.getByTestId('pending-placement-state')).toHaveText(
            'idle',
        );
        expect(requests).toEqual([]);
    });
});

test.describe('narrow screen with a mouse', () => {
    test.use({ viewport: MOBILE_VIEWPORT });

    test('a mouse click on a sheet item still opens its details', async ({
        mount,
        page,
    }) => {
        await mount(<ItemsHudTapPlacementStory />);

        await page
            .getByRole('button', { name: 'Blokovi', exact: true })
            .click();
        await page.getByRole('button', { name: 'Kamen', exact: true }).click();
        const stone = page.locator(
            '[data-items-picker-layout="sheet"] [data-items-hud-entity="Block_Stone"]',
        );
        await stone.click();

        await expect(stone).toHaveAttribute('aria-expanded', 'true');
        await expect(page.getByTestId('pending-placement-state')).toHaveText(
            'idle',
        );
    });

    test('Enter on a sheet item still opens its details', async ({
        mount,
        page,
    }) => {
        await mount(<ItemsHudTapPlacementStory />);

        await page
            .getByRole('button', { name: 'Blokovi', exact: true })
            .click();
        await page
            .getByRole('button', { name: 'Kamen', exact: true })
            .press('Enter');
        const sheet = page.locator('[data-items-picker-layout="sheet"]');
        const stone = sheet.locator('[data-items-hud-entity="Block_Stone"]');
        await expect(stone).toBeFocused();
        await settleMotion(sheet);
        await expect(stone).toBeFocused();
        await page.keyboard.press('Enter');

        await expect(stone).toHaveAttribute('aria-expanded', 'true');
        await expect(page.getByTestId('pending-placement-state')).toHaveText(
            'idle',
        );
    });
});
