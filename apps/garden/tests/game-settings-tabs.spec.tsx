import { expect, test } from '@playwright/experimental-ct-react';
import { GameSettingsTabsStory } from './GameSettingsTabsStory';
import { settleMotion } from './motionTestSupport';

const grassRim = 'rgb(76, 154, 29)';

test('on/off game settings are switches named by their row label', async ({
    mount,
    page,
}) => {
    await mount(<GameSettingsTabsStory />);

    await expect(page.getByRole('checkbox')).toHaveCount(0);

    for (const [name, description] of [
        [
            'Uvijek dan',
            'Isključi izmjenu dana i noći za stalni dnevni prikaz vrta.',
        ],
        [
            'Uvijek sunčano',
            'Isključi prikaz vremena za stalno sunčani prikaz vrta.',
        ],
    ] as const) {
        const toggle = page.getByRole('switch', { name, exact: true });
        await expect(toggle).toHaveAttribute('aria-checked', 'false');
        await expect(toggle).toHaveAccessibleDescription(description);
        await toggle.click();
        await expect(toggle).toHaveAttribute('aria-checked', 'true');
        await expect(toggle).toHaveCSS('border-top-color', grassRim);
        // The name stays the same in both states.
        await expect(
            page.getByRole('switch', { name, exact: true }),
        ).toBeChecked();
    }

    const shadows = page.getByRole('switch', { name: 'Sjene', exact: true });
    await expect(shadows).toBeChecked();
    await shadows.click();
    await expect(shadows).not.toBeChecked();
    await expect(page.getByLabel('Rezolucija sjena')).toBeDisabled();

    const haptics = page.getByRole('switch', {
        name: 'Vibracija',
        exact: true,
    });
    await expect(haptics).toBeChecked();
    await haptics.focus();
    await page.keyboard.press('Space');
    await expect(haptics).not.toBeChecked();
});

test('the toggle rows share the layout of the notification rows', async ({
    mount,
    page,
}) => {
    await mount(<GameSettingsTabsStory />);

    for (const name of ['Uvijek dan', 'Sjene', 'Vibracija']) {
        const toggle = page.getByRole('switch', { name, exact: true });
        const row = toggle.locator('xpath=..');
        await expect(row).toHaveAttribute('data-game-settings-row', '');
        const [rowBox, toggleBox] = await Promise.all([
            row.boundingBox(),
            toggle.boundingBox(),
        ]);
        if (!rowBox || !toggleBox) {
            throw new Error(`Expected the ${name} row to be laid out`);
        }
        expect(rowBox.height).toBeGreaterThanOrEqual(44);
        // The toggle sits at the end of its row.
        expect(
            Math.round(rowBox.x + rowBox.width - toggleBox.x - toggleBox.width),
        ).toBe(0);
    }
});

for (const viewport of [
    { width: 1280, height: 1400 },
    { width: 390, height: 720 },
]) {
    test(`music stays muted when always-day is switched on immediately afterward at ${viewport.width}px`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize(viewport);
        await mount(<GameSettingsTabsStory />);

        const mute = page.getByRole('button', { name: 'Utišaj zvuk: Glazba' });
        const music = page.getByRole('slider', { name: 'Glazba' });
        const alwaysDay = page.getByRole('switch', { name: 'Uvijek dan' });
        const audio = page.getByTestId('audio-state');
        const paused = page
            .getByRole('alert', { includeHidden: true })
            .filter({ hasText: 'Zvuk je privremeno pauziran.' });
        await expect(audio).toHaveAttribute('data-suspended', 'true');

        // Force Web Audio to resume between pointerdown and pointerup.
        await mute.hover();
        await page.mouse.down();
        await expect(audio).toHaveAttribute('data-suspended', 'false');
        await expect(paused).toBeVisible();
        await page.mouse.up();
        await alwaysDay.click();

        await expect(alwaysDay).toBeChecked();
        await expect(mute).toHaveAttribute('aria-pressed', 'true');
        await expect(music).toHaveValue('0');
        await expect(paused).toHaveCount(0);
    });
}

test('resuming audio while dragging the music thumb keeps it in place', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 1280, height: 1400 });
    await mount(<GameSettingsTabsStory />);

    const music = page.getByRole('slider', { name: 'Glazba' });
    const thumb = music.locator('xpath=..');
    const track = thumb.locator('xpath=..');
    const audio = page.getByTestId('audio-state');
    const paused = page.getByText('Zvuk je privremeno pauziran.');
    await expect(audio).toHaveAttribute('data-suspended', 'true');
    await thumb.hover();
    const start = await track.boundingBox();
    if (!start) {
        throw new Error('Expected the music slider track');
    }

    await page.mouse.down();
    await expect(audio).toHaveAttribute('data-suspended', 'false');
    await expect(music).toHaveValue('50');
    expect((await track.boundingBox())?.y).toBe(start.y);

    await page.mouse.move(
        start.x + start.width * 0.75,
        start.y + start.height / 2,
        {
            steps: 4,
        },
    );
    await expect(music).toHaveValue('75');
    expect((await track.boundingBox())?.y).toBe(start.y);
    await page.mouse.up();

    await expect(paused).toHaveCount(0);
    await expect(music).toHaveValue('75');
});

test.describe('overlapping pointers', () => {
    test.use({ hasTouch: true, viewport: { width: 1280, height: 1400 } });

    const restingFinger = { x: 800, y: 100, id: 1 };

    test('lifting a finger keeps the notice in place for the mouse mute click', async ({
        mount,
        page,
    }) => {
        await page.clock.install();
        await mount(<GameSettingsTabsStory />);
        // Keep the resting tap from dispatching compatibility mouse events over the held mouse press.
        await page.evaluate(() => {
            window.addEventListener(
                'touchend',
                (event) => event.preventDefault(),
                {
                    once: true,
                    passive: false,
                },
            );
        });

        const mute = page.getByRole('button', { name: 'Utišaj zvuk: Glazba' });
        const music = page.getByRole('slider', { name: 'Glazba' });
        const audio = page.getByTestId('audio-state');
        const paused = page.getByText('Zvuk je privremeno pauziran.');
        const touch = await page.context().newCDPSession(page);

        await expect(audio).toHaveAttribute('data-suspended', 'true');
        await touch.send('Input.dispatchTouchEvent', {
            type: 'touchStart',
            touchPoints: [restingFinger],
        });
        await mute.hover();
        await page.mouse.down();
        await touch.send('Input.dispatchTouchEvent', {
            type: 'touchEnd',
            touchPoints: [],
        });
        await expect(audio).toHaveAttribute('data-suspended', 'false');
        await page.clock.runFor(500);
        await page.mouse.up();
        await touch.detach();

        await expect(mute).toHaveAttribute('aria-pressed', 'true');
        await expect(music).toHaveValue('0');
        await expect(paused).toHaveCount(0);
    });

    test('a later finger lifting first keeps the notice for the earlier mouse mute click', async ({
        mount,
        page,
    }) => {
        await page.clock.install();
        await mount(<GameSettingsTabsStory />);
        // Keep the resting tap from dispatching compatibility mouse events over the held mouse press.
        await page.evaluate(() => {
            window.addEventListener(
                'touchend',
                (event) => event.preventDefault(),
                {
                    once: true,
                    passive: false,
                },
            );
        });

        const mute = page.getByRole('button', { name: 'Utišaj zvuk: Glazba' });
        const music = page.getByRole('slider', { name: 'Glazba' });
        const audio = page.getByTestId('audio-state');
        const paused = page.getByText('Zvuk je privremeno pauziran.');
        const touch = await page.context().newCDPSession(page);

        await expect(audio).toHaveAttribute('data-suspended', 'true');
        await mute.hover();
        await page.mouse.down();
        await expect(audio).toHaveAttribute('data-suspended', 'false');
        await touch.send('Input.dispatchTouchEvent', {
            type: 'touchStart',
            touchPoints: [restingFinger],
        });
        await touch.send('Input.dispatchTouchEvent', {
            type: 'touchEnd',
            touchPoints: [],
        });
        await page.clock.runFor(500);
        await page.mouse.up();
        await touch.detach();

        await expect(mute).toHaveAttribute('aria-pressed', 'true');
        await expect(music).toHaveValue('0');
        await expect(paused).toHaveCount(0);
    });

    test('lifting a finger beside the card does not move a slider held by a second finger', async ({
        mount,
        page,
    }) => {
        await page.clock.install();
        await mount(<GameSettingsTabsStory />);

        const music = page.getByRole('slider', { name: 'Glazba' });
        const track = music.locator('xpath=../..');
        const audio = page.getByTestId('audio-state');
        const paused = page.getByText('Zvuk je privremeno pauziran.');
        const start = await track.boundingBox();
        if (!start) throw new Error('Expected the music slider track');
        const thumbFinger = {
            x: start.x + start.width / 2,
            y: start.y + start.height / 2,
            id: 2,
        };
        const touch = await page.context().newCDPSession(page);

        await expect(audio).toHaveAttribute('data-suspended', 'true');
        await touch.send('Input.dispatchTouchEvent', {
            type: 'touchStart',
            touchPoints: [restingFinger],
        });
        await touch.send('Input.dispatchTouchEvent', {
            type: 'touchStart',
            touchPoints: [restingFinger, thumbFinger],
        });
        const dragFinger = { ...thumbFinger, x: start.x + start.width * 0.75 };
        await touch.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [restingFinger, dragFinger],
        });
        await expect(audio).toHaveAttribute('data-suspended', 'false');
        await expect(music).toHaveValue('75');

        await touch.send('Input.dispatchTouchEvent', {
            type: 'touchEnd',
            touchPoints: [restingFinger],
        });
        await page.clock.runFor(500);
        expect((await track.boundingBox())?.y).toBe(start.y);
        await expect(music).toHaveValue('75');
        await touch.send('Input.dispatchTouchEvent', {
            type: 'touchEnd',
            touchPoints: [],
        });
        await touch.detach();

        await expect(paused).toHaveCount(0);
        await expect(music).toHaveValue('75');
    });
});

test('resuming audio by keyboard removes the paused notice', async ({
    mount,
    page,
}) => {
    await mount(<GameSettingsTabsStory />);

    const paused = page.getByText('Zvuk je privremeno pauziran.');
    const music = page.getByRole('slider', { name: 'Glazba' });
    await expect(paused).toBeVisible();
    await music.press('ArrowRight');

    await expect(music).toHaveValue('51');
    await expect(page.getByTestId('audio-state')).toHaveAttribute(
        'data-suspended',
        'false',
    );
    await expect(paused).toHaveCount(0);
});

for (const { eventType, endsPress } of [
    { eventType: 'pointercancel', endsPress: true },
    { eventType: 'pointermove', endsPress: true },
    { eventType: 'pointerover', endsPress: true },
    { eventType: 'lostpointercapture', endsPress: false },
    { eventType: 'pointerout', endsPress: false },
]) {
    test(`the resumed audio notice ${endsPress ? 'clears' : 'stays until release'} after ${eventType}`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width: 1280, height: 1400 });
        await page.clock.install();
        await mount(<GameSettingsTabsStory />);

        const mute = page.getByRole('button', { name: 'Utišaj zvuk: Glazba' });
        const paused = page.getByText('Zvuk je privremeno pauziran.');
        const dispatchPointer = await page.evaluateHandle(
            ({ type, buttons }) => {
                let pointerId: number | undefined;
                window.addEventListener(
                    'pointerdown',
                    (event) => {
                        pointerId = event.pointerId;
                    },
                    { once: true },
                );
                return () =>
                    window.dispatchEvent(
                        new PointerEvent(type, { pointerId, buttons }),
                    );
            },
            { type: eventType, buttons: endsPress ? 0 : 1 },
        );

        await mute.hover();
        await page.mouse.down();
        await expect(page.getByTestId('audio-state')).toHaveAttribute(
            'data-suspended',
            'false',
        );
        await expect(paused).toBeVisible();
        await dispatchPointer.evaluate((dispatch) => dispatch());

        if (!endsPress) {
            await page.clock.runFor(500);
            await expect(paused).toBeVisible();
            await page.mouse.up();
            await expect(mute).toHaveAttribute('aria-pressed', 'true');
        }

        await expect(paused).toHaveCount(0);
    });
}

for (const theme of ['light', 'dark'] as const) {
    test(`the sound sliders are grass and the muted medallion is cream in the ${theme} theme`, async ({
        mount,
        page,
    }) => {
        if (theme === 'dark') {
            await page.evaluate(() =>
                document.documentElement.classList.add('dark'),
            );
        }
        await mount(<GameSettingsTabsStory />);

        const sliders = page.locator('[data-game-slider]');
        const music = page.getByRole('slider', { name: 'Glazba' });
        await expect(music).toBeVisible();
        for (const slider of await sliders.all()) {
            await expect(slider).toHaveAttribute('data-tone', 'grass');
        }

        const mute = page.getByRole('button', { name: 'Utišaj zvuk: Glazba' });
        const medallion = mute.locator('[data-tone]').first();
        await expect(mute).toHaveAttribute('aria-pressed', 'false');
        await expect(medallion).toHaveAttribute('data-tone', 'grass');
        const unmutedBorder = await medallion.evaluate(
            (element) => getComputedStyle(element).borderTopColor,
        );

        await mute.click();
        await expect(mute).toHaveAttribute('aria-pressed', 'true');
        await expect(medallion).toHaveAttribute('data-tone', 'cream');
        await expect(music).toHaveValue('0');
        const mutedBorder = await medallion.evaluate(
            (element) => getComputedStyle(element).borderTopColor,
        );
        expect(mutedBorder).not.toBe(unmutedBorder);
    });
}

test('muting eases the music fill and thumb, keys move them at once', async ({
    mount,
    page,
}) => {
    await mount(<GameSettingsTabsStory />);

    const music = page.getByRole('slider', { name: 'Glazba' });
    await expect(music).toBeVisible();
    const slider = page.locator('[data-game-slider]').filter({ has: music });
    const thumb = slider.locator('[data-index]');
    const mute = page.getByRole('button', { name: 'Utišaj zvuk: Glazba' });
    // Which of the thumb and the fill (the element before the thumb) are
    // easing along the track right now. Chromium reports the thumb's start
    // inset as `left`.
    const easing = () =>
        thumb.evaluate((element) => {
            const moving = (target: Element | null, properties: string[]) =>
                Boolean(
                    target
                        ?.getAnimations()
                        .some(
                            (animation) =>
                                animation instanceof CSSTransition &&
                                animation.playState === 'running' &&
                                properties.includes(
                                    animation.transitionProperty,
                                ),
                        ),
                );
            return {
                fill: moving(element.previousElementSibling, ['width']),
                thumb: moving(element, ['inset-inline-start', 'left']),
            };
        });

    await mute.click();
    await expect(music).toHaveValue('0');
    expect(await easing()).toEqual({ fill: true, thumb: true });
    await settleMotion(slider);

    await mute.click();
    await expect(music).not.toHaveValue('0');
    expect(await easing()).toEqual({ fill: true, thumb: true });
    await settleMotion(slider);

    // From muted, End unmutes the channel with a key: the thumb and fill
    // jump with it, and so they do for the next key right after.
    await mute.click();
    await settleMotion(slider);
    await music.focus();
    await music.press('End');
    await expect(music).toHaveValue('100');
    expect(await easing()).toEqual({ fill: false, thumb: false });
    await music.press('Home');
    await expect(music).toHaveValue('0');
    expect(await easing()).toEqual({ fill: false, thumb: false });
});
