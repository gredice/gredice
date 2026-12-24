import type { Page } from '@playwright/test';
import { HiddenPageFixture } from './HiddenPageFixture';
import { settleMotion } from './motionTestSupport';
import { RaisedBedCloseupSceneFixture } from './RaisedBedCloseupSceneFixture';
import { RaisedBedNotificationBubbleFixture } from './RaisedBedNotificationBubbleFixture';
import { raisedBedCloseupFixtureImageOrigin } from './raisedBedCloseupFixtureData';
import { routeRaisedBedCloseupRequests } from './raisedBedCloseupTestSupport';
import { expect, test } from './webglComponentTest';

/**
 * Each card grows out of its tail when it appears; wait for it to settle
 * before comparing boxes.
 */
async function waitForCardEntrances(page: Page) {
    await settleMotion(page.locator('body'));
}

test('renders notification media edge-to-edge and follows its raised-bed anchor', async ({
    mount,
    page,
}) => {
    const fixture = await mount(<RaisedBedNotificationBubbleFixture />);
    await expect(fixture).toHaveAttribute('data-render-ready', 'true');
    await waitForCardEntrances(page);

    const bubble = fixture.getByRole('button', {
        name: 'Otvori obavijest za gredicu: Nova fotografija gredice Sjever',
    });
    const image = fixture.getByAltText('Nova fotografija gredice Sjever');
    await expect(image).toBeVisible();
    await expect(bubble).toHaveCSS('padding', '0px');
    await expect(image).toHaveCSS('object-fit', 'cover');
    // The tail opens out of the 6 px bottom rim: only its sides are drawn,
    // and the drawing is cut at the rim's inner edge.
    const arrow = fixture.locator('[data-raised-bed-notification-arrow]');
    await expect(arrow).toHaveCSS('overflow', 'hidden');
    await expect(arrow.locator('path')).toHaveAttribute(
        'd',
        'M-14 -4L0 10L14 -4',
    );
    const [cardBox, arrowBox] = await Promise.all([
        fixture.locator('[data-raised-bed-notification-bubble]').boundingBox(),
        arrow.boundingBox(),
    ]);
    if (!cardBox || !arrowBox) {
        throw new Error('Expected the notification card and its tail');
    }
    expect(
        Math.abs(arrowBox.y - (cardBox.y + cardBox.height - 6)),
    ).toBeLessThanOrEqual(0.5);

    const bubbleBox = await bubble.boundingBox();
    const imageBox = await image.boundingBox();
    expect(bubbleBox).not.toBeNull();
    expect(imageBox).not.toBeNull();
    if (!bubbleBox || !imageBox) {
        return;
    }
    expect(Math.abs(bubbleBox.width - imageBox.width)).toBeLessThanOrEqual(2);
    expect(Math.abs(bubbleBox.height - imageBox.height)).toBeLessThanOrEqual(2);

    await fixture.getByTestId('move-notification-anchor').click();
    await expect(fixture).toHaveAttribute('data-position-x', '1');
    await expect
        .poll(async () => (await bubble.boundingBox())?.x)
        .toBeGreaterThan(bubbleBox.x + 40);
});

test('opens notification images in the viewer, clears the bubble, and does not activate the bed', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 400, height: 320 });
    const fixture = await mount(<RaisedBedNotificationBubbleFixture />);
    await expect(fixture).toHaveAttribute('data-render-ready', 'true');
    const bubble = fixture.getByRole('button', {
        name: 'Otvori obavijest za gredicu: Nova fotografija gredice Sjever',
    });

    await expect(bubble).toBeInViewport();
    await waitForCardEntrances(page);
    const topElementIsBubble = await bubble.evaluate((element) => {
        const bounds = element.getBoundingClientRect();
        return Boolean(
            document
                .elementFromPoint(
                    bounds.left + bounds.width / 2,
                    bounds.top + bounds.height / 2,
                )
                ?.closest('[data-raised-bed-notification-bubble]'),
        );
    });
    expect(topElementIsBubble).toBe(true);

    await bubble.click();
    await expect(fixture).toHaveAttribute('data-image-open-count', '1');
    await expect(fixture).toHaveAttribute('data-bubble-open-count', '0');
    await expect(fixture).toHaveAttribute('data-raised-bed-click-count', '0');
    await expect(bubble).toHaveCount(0);
    await expect(
        page.getByRole('dialog', { name: 'Pregled slike' }),
    ).toBeVisible();
});

test('shows operation context and dismisses from the close control without opening', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 400, height: 320 });
    const fixture = await mount(
        <RaisedBedNotificationBubbleFixture imageUrl={null} />,
    );
    await expect(fixture).toHaveAttribute('data-render-ready', 'true');
    const bubble = fixture.locator('[data-raised-bed-notification-bubble]');
    await expect(bubble).toContainText('Održavajuća rezidba');
    await expect(
        bubble.locator('[data-notification-operation] svg'),
    ).toBeVisible();
    await expect(bubble).toContainText('Danas je na gredici Sjever odrađena');

    const dismissButton = fixture.getByRole('button', {
        name: 'Odbaci obavijest: Održavajuća rezidba',
    });
    await settleMotion(bubble);
    // The last item's card shrinks into its tail, inert, and then goes.
    const exit = page.evaluate(
        () =>
            new Promise<{ animation: string; inert: boolean }>((resolve) => {
                const observer = new MutationObserver(() => {
                    const card = document.querySelector(
                        '[data-motion-state="exiting"]',
                    );
                    if (!(card instanceof HTMLElement)) return;
                    observer.disconnect();
                    resolve({
                        animation: getComputedStyle(card).animationName,
                        inert: card.inert,
                    });
                });
                observer.observe(document.body, {
                    attributes: true,
                    subtree: true,
                });
            }),
    );
    await dismissButton.click();

    expect(await exit).toEqual({
        animation: expect.stringContaining('game-pop-card-out'),
        inert: true,
    });
    await expect(fixture).toHaveAttribute('data-dismiss-count', '1');
    await expect(fixture).toHaveAttribute('data-bubble-open-count', '0');
    await expect(fixture).toHaveAttribute('data-raised-bed-click-count', '0');
    await expect(bubble).toHaveCount(0);
});

test('bounds long operation context so the dismiss control stays on screen', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 400, height: 320 });
    const fixture = await mount(
        <RaisedBedNotificationBubbleFixture
            content={`Danas je na gredici Sjever odrađena Održavajuća rezidba. ${'Vrlo duga napomena uz otkazivanje operacije. '.repeat(20)}`}
            imageUrl={null}
        />,
    );
    await expect(fixture).toHaveAttribute('data-render-ready', 'true');

    const bubble = fixture.locator('[data-raised-bed-notification-bubble]');
    const dismissButton = fixture.getByRole('button', {
        name: 'Odbaci obavijest: Održavajuća rezidba',
    });
    const content = bubble.getByText(/^Danas je na gredici/);

    await expect(content).toHaveCSS('-webkit-line-clamp', '3');
    await expect(content).toHaveCSS('text-align', 'left');
    await expect(
        bubble.getByText('Održavajuća rezidba', { exact: true }),
    ).toHaveCSS('text-align', 'left');
    await waitForCardEntrances(page);
    const bubbleBox = await bubble.boundingBox();
    const dismissBox = await dismissButton.boundingBox();
    expect(bubbleBox).not.toBeNull();
    expect(dismissBox).not.toBeNull();
    if (!bubbleBox || !dismissBox) {
        return;
    }

    expect(bubbleBox.height).toBeLessThan(130);
    expect(dismissBox.y).toBeGreaterThanOrEqual(0);
    expect(dismissBox.y).toBeLessThan(bubbleBox.y);
    expect(dismissBox.x + dismissBox.width).toBeGreaterThan(
        bubbleBox.x + bubbleBox.width,
    );
    expect(dismissBox.y + dismissBox.height / 2).toBeGreaterThan(bubbleBox.y);
    expect(dismissBox.x + dismissBox.width / 2).toBeLessThan(
        bubbleBox.x + bubbleBox.width,
    );
});

test('falls back to a readable text bubble when notification media fails', async ({
    mount,
}) => {
    const fixture = await mount(
        <RaisedBedNotificationBubbleFixture imageUrl="/missing-notification-image.webp" />,
    );
    await expect(fixture).toHaveAttribute('data-render-ready', 'true');
    const bubble = fixture.getByRole('button', {
        name: 'Otvori obavijest za gredicu: Nova fotografija gredice Sjever',
    });
    await expect(bubble).toContainText('Nova fotografija gredice Sjever');
    await expect(
        fixture.locator('[data-raised-bed-notification-image]'),
    ).toHaveCount(0);
});

test('brings the hovered card above its neighbour and clears its bed outline on leave or dismissal', async ({
    mount,
    page,
}) => {
    const fixture = await mount(<RaisedBedNotificationBubbleFixture overlap />);
    const first = fixture.locator(
        '[data-notification-id="raised-bed-photo-notification"]',
    );
    const second = fixture.locator('[data-notification-id="east"]');
    await expect(first).toBeInViewport();
    await expect(second).toBeInViewport();
    await waitForCardEntrances(page);
    const box = await first.boundingBox();
    if (!box) throw new Error('Missing first card');
    const overlap = { x: box.x + 90, y: box.y + 55 };
    const topCard = () =>
        page.evaluate(
            ({ x, y }) =>
                document
                    .elementFromPoint(x, y)
                    ?.closest<HTMLElement>('[data-notification-id]')?.dataset
                    .notificationId,
            overlap,
        );
    await expect.poll(topCard).toBe('east');
    await first.hover({ position: { x: 16, y: 36 } });
    await expect(fixture).toHaveAttribute('data-hovered', 'bed-north');
    await expect.poll(topCard).toBe('raised-bed-photo-notification');
    await page.mouse.move(overlap.x, overlap.y);
    await expect(fixture).toHaveAttribute('data-hovered', 'bed-north');
    await page.mouse.move(10, 10);
    await expect(fixture).toHaveAttribute('data-hovered', '');
    await expect.poll(topCard).toBe('east');
    await first.hover({ position: { x: 15, y: 35 } });
    await first
        .locator('[data-raised-bed-notification-dismiss]')
        .click({ position: { x: 2, y: 25 } });
    await expect(first).toHaveCount(0);
    await expect(fixture).not.toHaveAttribute('data-hovered', 'bed-north');
});

test('browses without marking items read, then dismisses only the current item', async ({
    mount,
    page,
}) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const fixture = await mount(<RaisedBedNotificationBubbleFixture gallery />);
    const card = fixture.locator('[data-raised-bed-notification-bubble]');
    await expect(card).toContainText('1 / 3');
    const progress = card.locator('[data-notification-progress]');
    const marker = progress.locator('[data-notification-marker]');
    const next = card.getByRole('button', { name: 'Sljedeća obavijest' });
    const previous = card.getByRole('button', { name: 'Prethodna obavijest' });
    await expect(marker).toHaveCSS('transition-property', /transform/);
    await waitForCardEntrances(page);
    const dot = await marker.boundingBox();
    if (!dot) throw new Error('Missing current notification indicator');
    for (const arrow of [previous, next]) {
        const bounds = await arrow.boundingBox();
        if (!bounds) throw new Error('Missing gallery arrow');
        expect(
            Math.abs(bounds.y + bounds.height / 2 - (dot.y + dot.height / 2)),
        ).toBeLessThan(1);
        expect(bounds.height).toBeGreaterThanOrEqual(44);
    }
    await card.hover();
    await page.mouse.wheel(0, 100);
    await expect(card).toHaveAttribute('data-notification-id', 'prune');
    await expect
        .poll(async () => (await marker.boundingBox())?.x)
        .toBeGreaterThan(dot.x);
    await next.click();
    await expect(card).toContainText('3 / 3');
    await next.press('ArrowRight');
    await expect(card).toContainText('1 / 3');
    await previous.click();
    await expect(card).toHaveAttribute('data-notification-id', 'water');
    await page.keyboard.press('ArrowLeft');
    await expect(card).toHaveAttribute('data-notification-id', 'prune');
    await expect(fixture).toHaveAttribute('data-dismiss-count', '0');
    await expect(fixture).toHaveAttribute('data-image-open-count', '0');
    await expect(fixture).toHaveAttribute('data-bubble-open-count', '0');
    await card.getByRole('button', { name: /Odbaci/ }).click();
    await expect(card).toHaveAttribute('data-notification-id', 'water');
    await expect(card).toContainText('2 / 2');
    await card.getByRole('button', { name: /Otvori obavijest/ }).click();
    await expect(fixture).toHaveAttribute('data-bubble-open-count', '1');
    await expect(card).toHaveAttribute(
        'data-notification-id',
        'raised-bed-photo-notification',
    );
    await expect(next).toHaveCount(0);
    await expect(fixture).toHaveAttribute('data-raised-bed-click-count', '0');
});

test.describe('phone gallery', () => {
    test.use({
        hasTouch: true,
        viewport: { width: 360, height: 640 },
    });
    test('swipes across a photo without opening it and accepts a tap at the edge of the close target', async ({
        mount,
        page,
    }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        const fixture = await mount(
            <RaisedBedNotificationBubbleFixture gallery />,
        );
        const card = fixture.locator('[data-raised-bed-notification-bubble]');
        await expect(card).toBeInViewport();
        const box = await card.boundingBox();
        if (!box) throw new Error('Missing gallery');
        const session = await page.context().newCDPSession(page);
        const y = box.y + 58;
        await session.send('Input.dispatchTouchEvent', {
            type: 'touchStart',
            touchPoints: [{ x: box.x + 168, y }],
        });
        await session.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [{ x: box.x + 80, y }],
        });
        await session.send('Input.dispatchTouchEvent', {
            type: 'touchEnd',
            touchPoints: [],
        });
        await expect(card).toHaveAttribute('data-notification-id', 'prune');
        await expect(card.locator('[data-notification-marker]')).toHaveCSS(
            'transition-property',
            'none',
        );
        const dismiss = card.getByRole('button', { name: /Odbaci/ });
        await expect(card).toHaveCSS('height', `${box.height}px`);
        const target = await dismiss.boundingBox();
        if (!target) throw new Error('Missing dismiss button');
        expect(target.width).toBeGreaterThanOrEqual(44);
        expect(target.height).toBeGreaterThanOrEqual(44);
        await dismiss.tap({ position: { x: 2, y: target.height - 2 } });
        await expect(fixture).toHaveAttribute('data-dismiss-count', '1');
        await expect(card).toHaveAttribute('data-notification-id', 'water');
        await expect(fixture).toHaveAttribute('data-image-open-count', '0');
        await expect(fixture).toHaveAttribute('data-bubble-open-count', '0');
        await expect(fixture).toHaveAttribute(
            'data-raised-bed-click-count',
            '0',
        );
    });
});

test('the phone HUD leaves the gallery reachable and opening a photo reads just that item', async ({
    mount,
    page,
}) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 360, height: 640 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await routeRaisedBedCloseupRequests(page);
    const date = '2026-06-10T08:00:00Z';
    const action = {
        id: 'water',
        gardenId: 1,
        raisedBedId: 1,
        header: 'Zalijevanje',
        category: 'garden',
        content: 'Danas je na gredici Zabavna Plaža odrađeno zalijevanje.',
        imageUrl: null,
        iconUrl: null,
        priority: 'high',
        readAt: null,
        createdAt: date,
        timestamp: date,
        linkUrl: null,
        type: 'operation_completed',
        metadata: { operationEntityId: 42 },
    };
    const photo = {
        ...action,
        id: 'photo',
        type: 'raised_bed_photo_completed',
        header: 'Fotografija',
        imageUrl: `${raisedBedCloseupFixtureImageOrigin}/plants/carrot.svg`,
        metadata: {},
    };
    const actions = [
        action,
        ...Array.from({ length: 11 }, (_, i) => ({
            ...action,
            id: `earlier-${i}`,
        })),
    ];
    const receipts: unknown[] = [];
    await page.route('**/raised-bed-notifications', (route) =>
        route.fulfill({
            json: {
                notifications: receipts.length ? actions : [...actions, photo],
            },
        }),
    );
    await page.route('**/raised-bed-notifications/*/dismiss', (route) => {
        receipts.push(route.request().postDataJSON());
        return route.fulfill({ json: { dismissedNotificationIds: ['photo'] } });
    });
    await page.route('**/entities/operation**', (route) =>
        route.fulfill({
            json: {
                items: [
                    {
                        id: 42,
                        attributes: {
                            stage: { information: { name: 'watering' } },
                        },
                        information: { name: 'watering', label: 'Zalijevanje' },
                    },
                ],
                nextCursor: null,
            },
        }),
    );
    await mount(<RaisedBedCloseupSceneFixture startAtOverview renderDetails />);
    const card = page.locator('[data-raised-bed-notification-bubble]');
    await expect(card).toBeInViewport({ timeout: 60_000 });
    const progress = card.locator('[data-notification-progress]');
    await expect(progress).toHaveAttribute('data-notification-progress', 'bar');
    await expect(progress.locator('[data-notification-marker]')).toHaveCSS(
        'transition-property',
        'none',
    );
    await expect(progress).toHaveText(/1 \/ 13/);
    await card.getByRole('button', { name: 'Sljedeća obavijest' }).click();
    await expect(
        card.locator('[data-notification-operation] svg'),
    ).toHaveAttribute('aria-label', 'Vlažnost tla');
    await card.getByRole('button', { name: /Odbaci/ }).click({ trial: true });
    await card.getByRole('button', { name: 'Prethodna obavijest' }).click();
    expect(receipts).toEqual([]);
    await card
        .getByRole('button', {
            name: /Otvori obavijest za gredicu: Fotografija/,
        })
        .click();
    await expect
        .poll(() => receipts, { timeout: 15000 })
        .toEqual([{ scope: 'selected' }]);
    await expect(card).toHaveAttribute('data-notification-id', 'water');
    await expect(progress).toHaveAttribute(
        'data-notification-progress',
        'dots',
    );
    await expect(progress).toHaveText(/1 \/ 12/);
});

test('dismissing the focused last card from the keyboard hands focus to another card', async ({
    mount,
    page,
}) => {
    const fixture = await mount(<RaisedBedNotificationBubbleFixture overlap />);
    await expect(fixture).toHaveAttribute('data-render-ready', 'true');
    await waitForCardEntrances(page);
    const first = fixture.locator(
        '[data-notification-id="raised-bed-photo-notification"]',
    );
    const east = fixture.locator('[data-notification-id="east"]');
    await first.locator('[data-raised-bed-notification-dismiss]').focus();
    await page.keyboard.press('Enter');
    await expect(first).toHaveCount(0);
    // Focus stays in the garden, on the card that is left.
    await expect
        .poll(() =>
            east.evaluate((card) => card.contains(document.activeElement)),
        )
        .toBe(true);
});

for (const { device, viewport } of [
    { device: 'desktop', viewport: { width: 1280, height: 800 } },
    { device: 'phone', viewport: { width: 360, height: 640 } },
]) {
    test(`dismissing the only card from the keyboard hands focus to a control you can see on ${device}`, async ({
        mount,
        page,
    }) => {
        test.setTimeout(120_000);
        await page.setViewportSize(viewport);
        await routeRaisedBedCloseupRequests(page);
        const date = '2026-06-10T08:00:00Z';
        let dismissed = false;
        await page.route('**/raised-bed-notifications', (route) =>
            route.fulfill({
                json: {
                    notifications: dismissed
                        ? []
                        : [
                              {
                                  id: 'water',
                                  gardenId: 1,
                                  raisedBedId: 1,
                                  header: 'Zalijevanje',
                                  category: 'garden',
                                  content:
                                      'Danas je na gredici Zabavna Plaža odrađeno zalijevanje.',
                                  imageUrl: null,
                                  iconUrl: null,
                                  priority: 'high',
                                  readAt: null,
                                  createdAt: date,
                                  timestamp: date,
                                  linkUrl: null,
                                  type: 'operation_completed',
                                  metadata: {},
                              },
                          ],
                },
            }),
        );
        await page.route('**/raised-bed-notifications/*/dismiss', (route) => {
            dismissed = true;
            return route.fulfill({
                json: { dismissedNotificationIds: ['water'] },
            });
        });
        await mount(
            <RaisedBedCloseupSceneFixture startAtOverview renderDetails />,
        );
        const card = page.locator('[data-raised-bed-notification-bubble]');
        await expect(card).toBeInViewport({ timeout: 60_000 });
        await waitForCardEntrances(page);
        await card.locator('[data-raised-bed-notification-dismiss]').focus();
        await page.keyboard.press('Enter');
        await expect(card).toHaveCount(0);
        // Focus stays in the garden, on a bottom control the player sees.
        await expect
            .poll(() =>
                page.evaluate(() => {
                    const active = document.activeElement;
                    return (
                        active instanceof HTMLElement &&
                        active.closest('[data-game-hud-bottom-controls]') !==
                            null &&
                        active.checkVisibility({ visibilityProperty: true })
                    );
                }),
            )
            .toBe(true);
    });
}

test("each card's exit keeps its own time when another bed's card leaves", async ({
    mount,
    page,
}) => {
    const fixture = await mount(<RaisedBedNotificationBubbleFixture overlap />);
    await expect(fixture).toHaveAttribute('data-render-ready', 'true');
    await waitForCardEntrances(page);
    // Dismiss one card, the other 100 ms later; note when each has gone.
    const times = await page.evaluate(async () => {
        const dismiss = (id: string) => {
            const button = document.querySelector(
                `[data-notification-id="${id}"] [data-raised-bed-notification-dismiss]`,
            );
            if (!(button instanceof HTMLElement)) {
                throw new Error(`Missing ${id}`);
            }
            button.click();
            return performance.now();
        };
        const gone = (id: string) =>
            new Promise<number>((resolve) => {
                const check = () => {
                    if (
                        document.querySelector(`[data-notification-id="${id}"]`)
                    ) {
                        requestAnimationFrame(check);
                        return;
                    }
                    resolve(performance.now());
                };
                check();
            });
        const firstDismissed = dismiss('raised-bed-photo-notification');
        const firstGone = gone('raised-bed-photo-notification');
        await new Promise((resolve) => setTimeout(resolve, 100));
        dismiss('east');
        return { firstDismissed, firstGone: await firstGone };
    });
    // The exit takes 140 ms; the second dismissal must not restart it.
    expect(times.firstGone - times.firstDismissed).toBeLessThan(220);
});

test('a card is back over its bed when a hidden garden is shown again', async ({
    mount,
    page,
}) => {
    const garden = (
        <HiddenPageFixture>
            <RaisedBedNotificationBubbleFixture />
        </HiddenPageFixture>
    );
    const component = await mount(garden);
    const card = component.locator('[data-raised-bed-notification-bubble]');
    await expect(card).toBeInViewport();
    await waitForCardEntrances(page);
    const place = await card.boundingBox();

    await component.update(
        <HiddenPageFixture hidden>
            <RaisedBedNotificationBubbleFixture />
        </HiddenPageFixture>,
    );
    await expect(card).toHaveCount(0);
    await component.update(garden);

    await expect(card).toBeInViewport();
    await waitForCardEntrances(page);
    expect(await card.boundingBox()).toEqual(place);
});
