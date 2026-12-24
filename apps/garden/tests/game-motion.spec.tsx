import { expect, test } from '@playwright/experimental-ct-react';
import type { Locator, Page } from '@playwright/test';
import {
    GameModalInitialFocusFixture,
    GameModalTitleFixture,
} from './GameModalFixture';
import {
    GameMotionPiecesFixture,
    GameMotionRegionFixture,
} from './GameMotionFixture';
import { GameMotionLoaderFixture } from './GameMotionLoaderFixture';
import { HiddenPageFixture } from './HiddenPageFixture';
import { settleMotion } from './motionTestSupport';

/** The CSS animations on an element: keyframe name, state and delay. */
function readAnimations(locator: Locator) {
    return locator.evaluate((element) =>
        element.getAnimations().flatMap((animation) =>
            animation instanceof CSSAnimation
                ? [
                      {
                          delay: animation.effect?.getTiming().delay ?? 0,
                          name: animation.animationName,
                          state: animation.playState,
                      },
                  ]
                : [],
        ),
    );
}

/**
 * Notes on the page each animation that starts on the element from now on,
 * and whether the element was inert by then. An exit lasts 140 ms and the
 * element is gone after it, too short to read reliably from the test's side.
 */
async function recordAnimationStarts(locator: Locator) {
    await locator.evaluate((element) => {
        element.addEventListener('animationstart', (event) => {
            if (!(event instanceof AnimationEvent) || event.target !== element)
                return;
            const state = element.hasAttribute('inert') ? 'inert' : 'live';
            document.body.dataset.motionStarts = `${
                document.body.dataset.motionStarts ?? ''
            } ${event.animationName}|${state}`;
        });
    });
    return () =>
        locator.page().evaluate(() => document.body.dataset.motionStarts ?? '');
}

/** Records which transitions start, by property, on elements matching `selector`. */
async function recordTransitions(page: Page, selector: string) {
    await page.evaluate((watched) => {
        const started: string[] = [];
        Object.assign(window, { __startedTransitions: started });
        document.addEventListener(
            'transitionrun',
            (event) => {
                if (
                    event.target instanceof Element &&
                    event.target.matches(watched)
                ) {
                    started.push(event.propertyName);
                }
            },
            true,
        );
    }, selector);
    return () =>
        page.evaluate(() =>
            '__startedTransitions' in window &&
            Array.isArray(window.__startedTransitions)
                ? window.__startedTransitions.map(String)
                : [],
        );
}

/** The point a dialog grew from, in viewport pixels. */
function readDialogOrigin(dialog: Locator) {
    return dialog.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const [x, y] = getComputedStyle(element)
            .transformOrigin.split(' ')
            .map(Number.parseFloat);
        return { x: box.left + (x ?? 0), y: box.top + (y ?? 0) };
    });
}

/** Opens the fixture's dialog without a press of its own. */
function openWithoutPress(page: Page) {
    return page
        .getByRole('button', { name: 'Otvori bilješku' })
        .evaluate((element) => {
            if (element instanceof HTMLElement) element.click();
        });
}

test('HUD pieces wait for the garden, then pop in one after another', async ({
    mount,
    page,
}) => {
    await mount(<GameMotionRegionFixture />);
    const tasks = page.locator('[data-piece="tasks"]');
    const inbox = page.locator('[data-piece="inbox"]');
    const backpack = page.locator('[data-piece="backpack"]');

    // Held at the first frame: small, turned and not painted yet.
    for (const piece of [tasks, inbox, backpack]) {
        const [animation] = await readAnimations(piece);
        expect(animation?.name).toContain('game-pop');
        expect(animation?.state).toBe('paused');
        await expect(piece).toHaveCSS('opacity', '0');
        // Not painted yet, so it cannot be pressed either.
        await expect(piece).toHaveCSS('pointer-events', 'none');
    }
    // A badge inside a held piece waits too.
    const [badgeAnimation] = await readAnimations(
        inbox.locator('[data-game-badge]'),
    );
    expect(badgeAnimation?.state).toBe('paused');

    await page.getByRole('button', { name: 'Prikaži vrt' }).click();
    // One after another: 45 ms for each piece before it.
    expect((await readAnimations(tasks))[0]?.delay).toBe(0);
    expect((await readAnimations(inbox))[0]?.delay).toBe(45);
    expect((await readAnimations(backpack))[0]?.delay).toBe(90);

    const region = page.getByTestId('region');
    await settleMotion(region);
    for (const piece of [tasks, inbox, backpack]) {
        await expect(piece).toHaveCSS('opacity', '1');
        await expect(piece).toHaveCSS('transform', 'none');
        await expect(piece).toHaveCSS('pointer-events', 'auto');
    }
});

test('a piece that joins a settled row pops at once and shrinks away', async ({
    mount,
    page,
}) => {
    await mount(<GameMotionRegionFixture />);
    await page.getByRole('button', { name: 'Prikaži vrt' }).click();
    await page.getByRole('button', { name: 'Smiri' }).click();
    const region = page.getByTestId('region');
    await settleMotion(region);

    await page.getByRole('button', { name: 'Košara' }).click();
    const slot = page.locator('[data-hud-list-item-presence]');
    const [entrance] = await readAnimations(slot);
    expect(entrance?.name).toContain('game-pop');
    // Third in the row, but the row is settled: no wait.
    expect(entrance?.delay).toBe(0);
    await expect(slot).toHaveAttribute(
        'data-hud-list-item-presence',
        'visible',
    );
    await settleMotion(slot);
    await expect(page.locator('[data-piece="basket"]')).toBeVisible();

    const readStarts = await recordAnimationStarts(slot);
    await page.getByRole('button', { name: 'Košara' }).click();
    await expect(slot).toHaveCount(0);
    // It shrank away, out of reach, before it went.
    expect(await readStarts()).toMatch(/game-pop-out\S*\|inert/);
});

test('a piece that leaves plays its exit before it unmounts', async ({
    mount,
    page,
}) => {
    await mount(<GameMotionPiecesFixture />);
    const presence = page.getByTestId('presence');
    await expect(presence).toHaveAttribute('data-motion-state', 'present');
    expect((await readAnimations(presence))[0]?.name).toContain('game-pop');

    const readStarts = await recordAnimationStarts(presence);
    await page.getByRole('button', { name: 'Prikaži ili sakrij' }).click();
    await expect(presence).toHaveCount(0);
    // It shrank away, out of reach, before it went.
    expect(await readStarts()).toMatch(/game-pop-out\S*\|inert/);

    await page.getByRole('button', { name: 'Prikaži ili sakrij' }).click();
    await expect(presence).toHaveAttribute('data-motion-state', 'present');
});

test('a balance rolls to its new value and keeps its text', async ({
    mount,
    page,
}) => {
    await mount(<GameMotionPiecesFixture />);
    const balance = page.getByTestId('balance');
    await expect(balance).toHaveText('2.480');
    const digits = balance.locator('[aria-hidden] > span:not([data-mark])');
    await expect(digits).toHaveCount(4);
    const bump = page.getByTestId('bump');
    expect(await readAnimations(bump)).toHaveLength(0);

    await page.getByRole('button', { name: 'Dodaj' }).click();
    await expect(balance).toHaveText('2.605');
    // The medallion swells because the balance grew.
    expect((await readAnimations(bump))[0]?.name).toContain('game-bump');
    await settleMotion(balance);
    const places = await digits.evaluateAll((elements) =>
        elements.map((element) =>
            getComputedStyle(element).getPropertyValue('--count-digit').trim(),
        ),
    );
    expect(places).toEqual(['2', '6', '0', '5']);

    await settleMotion(bump);
    await page.getByRole('button', { name: 'Potroši' }).click();
    await expect(balance).toHaveText('1.805');
    // Spending is not celebrated.
    expect(
        (await readAnimations(bump)).filter(
            (animation) => animation.state === 'running',
        ),
    ).toHaveLength(0);
});

test('nothing moves under reduced motion', async ({ mount, page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mount(<GameMotionRegionFixture />);
    const backpack = page.locator('[data-piece="backpack"]');
    // Read while the piece is still held, so the short fade cannot be missed.
    const [animation] = await readAnimations(backpack);
    // A fade, with no stagger.
    expect(animation?.name).toContain('game-fade-in');
    expect(animation?.delay).toBe(0);

    await page.getByRole('button', { name: 'Prikaži vrt' }).click();
    await expect(backpack).toHaveCSS('opacity', '1');
});

test('a game modal grows out of the button that opened it', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await mount(<GameModalInitialFocusFixture focusSave={false} />);
    const readStarted = await recordTransitions(page, '[role="dialog"]');
    const opener = page.getByRole('button', { name: 'Otvori bilješku' });
    const openerBox = await opener.boundingBox();
    if (!openerBox) throw new Error('The opener has no box.');

    await opener.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect
        .poll(readStarted)
        .toEqual(expect.arrayContaining(['scale', 'opacity']));
    await settleMotion(dialog);

    // The point it grew from is the middle of the pressed button.
    const origin = await readDialogOrigin(dialog);
    expect(origin.x).toBeCloseTo(openerBox.x + openerBox.width / 2, 0);
    expect(origin.y).toBeCloseTo(openerBox.y + openerBox.height / 2, 0);

    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
});

test('a game modal opened by a drag grows out of where it was dropped', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await mount(<GameModalInitialFocusFixture focusSave={false} />);

    await page.mouse.move(200, 700);
    await page.mouse.down();
    await page.mouse.move(900, 500, { steps: 4 });
    await page.mouse.up();
    await openWithoutPress(page);

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await settleMotion(dialog);
    const origin = await readDialogOrigin(dialog);
    expect(origin.x).toBeCloseTo(900, 0);
    expect(origin.y).toBeCloseTo(500, 0);
});

test('a press the browser took over gives a game modal no origin', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await mount(<GameModalInitialFocusFixture focusSave={false} />);

    await page.evaluate(() => {
        document.addEventListener(
            'pointerdown',
            (event) => {
                document.documentElement.dataset.pressedPointer = String(
                    event.pointerId,
                );
            },
            { once: true },
        );
    });
    await page.mouse.move(200, 700);
    await page.mouse.down();
    const pointerId = Number(
        await page.locator('html').getAttribute('data-pressed-pointer'),
    );
    await page.evaluate((id) => {
        document.dispatchEvent(
            new PointerEvent('pointercancel', { bubbles: true, pointerId: id }),
        );
    }, pointerId);
    await page.mouse.up();
    await openWithoutPress(page);

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await settleMotion(dialog);
    const box = await dialog.boundingBox();
    if (!box) throw new Error('The dialog has no box.');
    const origin = await readDialogOrigin(dialog);
    expect(origin.x).toBeCloseTo(box.x + box.width / 2, 0);
    expect(origin.y).toBeCloseTo(box.y + box.height / 2, 0);
});

test('a help card grows out of its "?" medallion', async ({ mount, page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await mount(<GameModalTitleFixture title="Očitanja" withHelp />);
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await settleMotion(dialog);

    const readStarted = await recordTransitions(
        page,
        '[data-game-modal-help-tip]',
    );
    await page.locator('[data-game-modal-help]').click();
    const tip = page.locator('[data-game-modal-help-tip]');
    await expect(tip).toBeVisible();
    await expect
        .poll(readStarted)
        .toEqual(expect.arrayContaining(['scale', 'opacity']));
    await settleMotion(tip);
    await expect(tip).toHaveCSS('scale', 'none');
    await expect(tip).toHaveCSS('opacity', '1');
});

test('a game modal only fades under reduced motion', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mount(<GameModalInitialFocusFixture focusSave={false} />);
    const readStarted = await recordTransitions(page, '[role="dialog"]');
    await page.getByRole('button', { name: 'Otvori bilješku' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await settleMotion(dialog);
    expect(await readStarted()).not.toContain('scale');
});

test('the loader stays away when a hidden garden is shown again', async ({
    mount,
    page,
}) => {
    // Every frame in which somebody could see the loader.
    await page.evaluate(() => {
        const look = () => {
            if (
                document
                    .querySelector('[data-testid="loader"]')
                    ?.checkVisibility()
            )
                document.body.dataset.loaderSeen = 'true';
            requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
    });
    const garden = (
        <HiddenPageFixture>
            <GameMotionLoaderFixture />
        </HiddenPageFixture>
    );
    const component = await mount(garden);
    await expect(component.getByTestId('garden')).toBeAttached();

    await component.update(
        <HiddenPageFixture hidden>
            <GameMotionLoaderFixture />
        </HiddenPageFixture>,
    );
    // The hidden garden is no longer ready, so its loader waits with it.
    await expect(component.getByTestId('loader')).toBeAttached();
    await expect(component.getByTestId('loader')).toBeHidden();
    await component.update(garden);

    await expect(component.getByTestId('loader')).toHaveCount(0);
    await expect(page.locator('body')).not.toHaveAttribute('data-loader-seen');
});
