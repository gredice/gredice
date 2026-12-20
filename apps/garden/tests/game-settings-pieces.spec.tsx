import { expect, test } from '@playwright/experimental-ct-react';
import type { Locator, Page } from '@playwright/test';
import { readColors } from './colorContrast';
import {
    GameSettingsPiecesStory,
    GameSettingsSheetSliderStory,
} from './GameSettingsPiecesStory';
import { settleMotion } from './motionTestSupport';

const grassRim = 'rgb(76, 154, 29)';
const ripeRim = 'rgb(157, 31, 21)';

/**
 * The element a tap lands on at an offset from a control's box: outside
 * the painted piece, but inside its 44 px hit target.
 */
async function isHitAt(
    page: Page,
    control: Locator,
    offset: { x: number; y: number },
) {
    const box = await control.boundingBox();
    if (!box) {
        throw new Error('Expected the control to be laid out');
    }
    const handle = await control.elementHandle();
    return page.evaluate(
        ({ element, x, y }) => {
            const hit = document.elementFromPoint(x, y);
            return Boolean(hit && element?.contains(hit));
        },
        {
            element: handle,
            x: box.x + box.width / 2 + offset.x,
            y: box.y + box.height / 2 + offset.y,
        },
    );
}

test('the candy toggle is a switch with a 44 px target and a knob in its track', async ({
    mount,
    page,
}) => {
    await mount(<GameSettingsPiecesStory />);

    const toggle = page.getByRole('switch', {
        name: 'Prikaži widget Što je novo u vrtu',
    });
    await expect(toggle).not.toBeChecked();
    const box = await toggle.boundingBox();
    expect(box?.width).toBe(52);
    expect(box?.height).toBe(30);
    // 21 px above and below the centre is outside the 30 px track.
    expect(await isHitAt(page, toggle, { x: 0, y: -21 })).toBe(true);
    expect(await isHitAt(page, toggle, { x: 0, y: 21 })).toBe(true);

    await toggle.click();
    await expect(toggle).toBeChecked();
    await expect(toggle).toHaveCSS('border-top-color', grassRim);

    await toggle.focus();
    await page.keyboard.press('Space');
    await expect(toggle).not.toBeChecked();

    for (const state of ['off', 'on']) {
        if (state === 'on') {
            await toggle.click();
            await expect(toggle).toBeChecked();
            // Let the knob finish sliding.
            await page.waitForTimeout(250);
        }
        const contained = await toggle.evaluate((control) => {
            const knob = control.querySelector('span');
            if (!knob) {
                return false;
            }
            const track = control.getBoundingClientRect();
            const rect = knob.getBoundingClientRect();
            return (
                rect.left >= track.left &&
                rect.right <= track.right &&
                rect.top >= track.top &&
                rect.bottom <= track.bottom
            );
        });
        expect(contained, `knob inside the track while ${state}`).toBe(true);
    }
});

test('a setting toggle is named by its row label and described by its helper line', async ({
    mount,
    page,
}) => {
    await mount(<GameSettingsPiecesStory />);

    const toggle = page.getByRole('switch', { name: 'Uvijek dan' });
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await expect(toggle).toHaveAccessibleDescription(
        'Isključi izmjenu dana i noći za stalni dnevni prikaz vrta.',
    );
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await expect(toggle).toHaveCSS('border-top-color', grassRim);
});

test('the candy checkbox is named by its label, described by its helper line and toggles from the label', async ({
    mount,
    page,
}) => {
    await mount(<GameSettingsPiecesStory />);

    const checkbox = page.getByRole('checkbox', {
        name: 'Razumijem posljedice brisanja',
    });
    await expect(checkbox).not.toBeChecked();
    await expect(checkbox).toHaveAccessibleDescription(
        'Vrt i sve njegove gredice nestaju iz aplikacije.',
    );
    const box = await checkbox.boundingBox();
    expect(box?.width).toBe(28);
    expect(await isHitAt(page, checkbox, { x: 0, y: -21 })).toBe(true);
    expect(await isHitAt(page, checkbox, { x: -21, y: 0 })).toBe(true);

    await page
        .getByText('Razumijem posljedice brisanja', { exact: true })
        .click();
    await expect(checkbox).toBeChecked();
    await expect(checkbox).toHaveCSS('border-top-color', ripeRim);

    await checkbox.focus();
    await page.keyboard.press('Space');
    await expect(checkbox).not.toBeChecked();
});

test('the slider keeps its name and keyboard steps, and shows its value', async ({
    mount,
    page,
}) => {
    await mount(<GameSettingsPiecesStory />);

    const slider = page.getByRole('slider', { name: 'Glavno' });
    await expect(slider).toHaveValue('50');
    await slider.focus();
    await page.keyboard.press('ArrowRight');
    await expect(slider).toHaveValue('51');
    await page.keyboard.press('Home');
    await expect(slider).toHaveValue('0');
    await expect(
        page.getByTestId('tray').getByText('0', { exact: true }),
    ).toBeVisible();

    // The 14 px track takes taps across a 44 px band.
    const track = page.locator('[data-game-slider] [class*="sliderTrack"]');
    const trackBox = await track.boundingBox();
    expect(trackBox?.height).toBe(14);
    if (!trackBox) {
        throw new Error('Expected the slider track');
    }
    await page.mouse.click(
        trackBox.x + trackBox.width * 0.75,
        trackBox.y + trackBox.height / 2 - 18,
    );
    await expect(slider).toHaveValue('75');
});

test.describe('a second finger during a slider drag', () => {
    test.use({ hasTouch: true, viewport: { width: 1280, height: 900 } });

    // Where the other finger is, and whether it lands before the drag.
    const secondFingers = [
        { name: 'lands beside the card', onTrack: false, first: false },
        { name: 'lands on the track', onTrack: true, first: false },
        { name: 'rests beside the card', onTrack: false, first: true },
    ];

    for (const theme of ['light', 'dark'] as const) {
        for (const second of secondFingers) {
            test(`a finger that ${second.name} and lifts keeps the drag with the dragging finger in the ${theme} theme`, async ({
                mount,
                page,
            }) => {
                if (theme === 'dark') {
                    await page.evaluate(() =>
                        document.documentElement.classList.add('dark'),
                    );
                }
                await mount(<GameSettingsPiecesStory />);

                const slider = page.getByRole('slider', { name: 'Glavno' });
                const root = page.locator('[data-game-slider]');
                const changes = page.getByTestId('volume-changes');
                const commits = page.getByTestId('volume-commits');
                const track = root.locator('[class*="sliderTrack"]');
                const thumb = root.locator('[class*="sliderThumb"]');
                const pressed = root.locator('[data-pressed]');
                const [trackBox, cardBox] = await Promise.all([
                    track.boundingBox(),
                    page.getByTestId('tray').boundingBox(),
                ]);
                if (!trackBox || !cardBox) {
                    throw new Error('Expected the slider track in its card');
                }
                const y = trackBox.y + trackBox.height / 2;
                const dragging = (fraction: number) => ({
                    id: 1,
                    x: trackBox.x + trackBox.width * fraction,
                    y,
                });
                const other = {
                    id: 2,
                    x: second.onTrack
                        ? trackBox.x + trackBox.width * 0.8
                        : cardBox.x + cardBox.width + 200,
                    y,
                };
                const otherMoved = { ...other, x: other.x + 30 };
                const touch = await page.context().newCDPSession(page);
                const resting = second.first ? [other] : [];

                if (second.first) {
                    await touch.send('Input.dispatchTouchEvent', {
                        type: 'touchStart',
                        touchPoints: [other],
                    });
                }
                await touch.send('Input.dispatchTouchEvent', {
                    type: 'touchStart',
                    touchPoints: [...resting, dragging(0.25)],
                });
                // The thumb squishes on the press, before the finger moves.
                await expect(pressed).toHaveCount(1);
                await expect(thumb).toHaveCSS('scale', '0.96');
                for (const fraction of [0.3, 0.35, 0.4]) {
                    await touch.send('Input.dispatchTouchEvent', {
                        type: 'touchMove',
                        touchPoints: [...resting, dragging(fraction)],
                    });
                }
                await expect(slider).toHaveValue('40');
                await expect(root).toHaveAttribute('data-dragging', '');

                if (!second.first) {
                    await touch.send('Input.dispatchTouchEvent', {
                        type: 'touchStart',
                        touchPoints: [dragging(0.4), other],
                    });
                }
                await touch.send('Input.dispatchTouchEvent', {
                    type: 'touchMove',
                    touchPoints: [dragging(0.4), otherMoved],
                });
                // A touchEnd lifts the fingers it lists.
                await touch.send('Input.dispatchTouchEvent', {
                    type: 'touchEnd',
                    touchPoints: [otherMoved],
                });

                // The drag goes on with the finger that started it.
                await touch.send('Input.dispatchTouchEvent', {
                    type: 'touchMove',
                    touchPoints: [dragging(0.6)],
                });
                await expect(slider).toHaveValue('60');
                await expect(root).toHaveAttribute('data-dragging', '');
                await expect(commits).toHaveText('');

                await touch.send('Input.dispatchTouchEvent', {
                    type: 'touchEnd',
                    touchPoints: [],
                });
                await touch.detach();

                await expect(commits).toHaveText('60');
                await expect(root).not.toHaveAttribute('data-dragging');
                await expect(pressed).toHaveCount(0);
                // The other finger never moved the thumb.
                await expect(changes).toHaveText('25,30,35,40,60');
            });
        }

        test(`a finger's first small moves drag the slider from a pressed thumb in the ${theme} theme`, async ({
            mount,
            page,
        }) => {
            if (theme === 'dark') {
                await page.evaluate(() =>
                    document.documentElement.classList.add('dark'),
                );
            }
            await mount(<GameSettingsPiecesStory />);

            const slider = page.getByRole('slider', { name: 'Glavno' });
            const root = page.locator('[data-game-slider]');
            const thumb = root.locator('[class*="sliderThumb"]');
            const pressed = root.locator('[data-pressed]');
            const changes = page.getByTestId('volume-changes');
            const commits = page.getByTestId('volume-commits');
            const [trackBox, thumbBox] = await Promise.all([
                root.locator('[class*="sliderTrack"]').boundingBox(),
                thumb.boundingBox(),
            ]);
            if (!trackBox || !thumbBox) {
                throw new Error('Expected the slider track and thumb');
            }
            // Steps of 1 % of the track, all within Chromium's 15 px touch
            // slop, where it holds back touchmove unless the slider claims
            // the touch.
            const onePercent = trackBox.width / 100;
            expect(onePercent * 3).toBeLessThan(15);
            const x = thumbBox.x + thumbBox.width / 2;
            const y = thumbBox.y + thumbBox.height / 2;
            const touch = await page.context().newCDPSession(page);

            await touch.send('Input.dispatchTouchEvent', {
                type: 'touchStart',
                touchPoints: [{ id: 1, x, y }],
            });
            await expect(pressed).toHaveCount(1);
            await expect(thumb).toHaveCSS('scale', '0.96');
            await expect(slider).toHaveValue('50');

            for (const step of [1, 2, 3]) {
                await touch.send('Input.dispatchTouchEvent', {
                    type: 'touchMove',
                    touchPoints: [{ id: 1, x: x + onePercent * step, y }],
                });
                await expect(slider).toHaveValue(String(50 + step));
            }
            await expect(commits).toHaveText('');

            await touch.send('Input.dispatchTouchEvent', {
                type: 'touchEnd',
                touchPoints: [],
            });
            await touch.detach();

            await expect(commits).toHaveText('53');
            await expect(changes).toHaveText('51,52,53');
            await expect(pressed).toHaveCount(0);
        });

        test(`a mouse press during a finger drag leaves the drag with the finger in the ${theme} theme`, async ({
            mount,
            page,
        }) => {
            if (theme === 'dark') {
                await page.evaluate(() =>
                    document.documentElement.classList.add('dark'),
                );
            }
            await mount(<GameSettingsPiecesStory />);

            const slider = page.getByRole('slider', { name: 'Glavno' });
            const changes = page.getByTestId('volume-changes');
            const commits = page.getByTestId('volume-commits');
            const trackBox = await page
                .locator('[data-game-slider] [class*="sliderTrack"]')
                .boundingBox();
            if (!trackBox) {
                throw new Error('Expected the slider track');
            }
            const y = trackBox.y + trackBox.height / 2;
            const at = (fraction: number) =>
                trackBox.x + trackBox.width * fraction;
            const touch = await page.context().newCDPSession(page);

            await touch.send('Input.dispatchTouchEvent', {
                type: 'touchStart',
                touchPoints: [{ id: 1, x: at(0.25), y }],
            });
            await touch.send('Input.dispatchTouchEvent', {
                type: 'touchMove',
                touchPoints: [{ id: 1, x: at(0.4), y }],
            });
            await expect(slider).toHaveValue('40');

            // The mouse presses the track elsewhere and lets go.
            await page.mouse.move(at(0.8), y);
            await page.mouse.down();
            await page.mouse.up();
            await expect(slider).toHaveValue('40');
            await expect(commits).toHaveText('');

            await touch.send('Input.dispatchTouchEvent', {
                type: 'touchMove',
                touchPoints: [{ id: 1, x: at(0.6), y }],
            });
            await expect(slider).toHaveValue('60');
            await touch.send('Input.dispatchTouchEvent', {
                type: 'touchEnd',
                touchPoints: [],
            });
            await touch.detach();

            await expect(commits).toHaveText('60');
            await expect(changes).toHaveText('25,40,60');
        });

        test(`a mouse button let go where the page cannot see it releases the slider in the ${theme} theme`, async ({
            mount,
            page,
        }) => {
            if (theme === 'dark') {
                await page.evaluate(() =>
                    document.documentElement.classList.add('dark'),
                );
            }
            await mount(<GameSettingsPiecesStory />);

            const slider = page.getByRole('slider', { name: 'Glavno' });
            const root = page.locator('[data-game-slider]');
            const thumb = root.locator('[class*="sliderThumb"]');
            const pressed = root.locator('[data-pressed]');
            const commits = page.getByTestId('volume-commits');
            const trackBox = await root
                .locator('[class*="sliderTrack"]')
                .boundingBox();
            if (!trackBox) {
                throw new Error('Expected the slider track');
            }
            const y = trackBox.y + trackBox.height / 2;
            const at = (fraction: number) =>
                trackBox.x + trackBox.width * fraction;
            const input = await page.context().newCDPSession(page);

            await page.mouse.move(at(0.5), y);
            await page.mouse.down();
            await page.mouse.move(at(0.6), y);
            await expect(slider).toHaveValue('60');
            await expect(pressed).toHaveCount(1);
            // The button comes up outside the window: the page sees no
            // pointerup, only the next move with no button held.
            await input.send('Input.dispatchMouseEvent', {
                type: 'mouseMoved',
                x: at(0.62),
                y: y + 60,
                button: 'none',
                buttons: 0,
            });
            await expect(commits).toHaveText('60');
            await expect(pressed).toHaveCount(0);
            await expect(thumb).toHaveCSS('scale', 'none');

            // A finger drags the slider again.
            await input.send('Input.dispatchTouchEvent', {
                type: 'touchStart',
                touchPoints: [{ id: 1, x: at(0.2), y }],
            });
            await input.send('Input.dispatchTouchEvent', {
                type: 'touchMove',
                touchPoints: [{ id: 1, x: at(0.25), y }],
            });
            await expect(slider).toHaveValue('25');
            await input.send('Input.dispatchTouchEvent', {
                type: 'touchEnd',
                touchPoints: [],
            });
            await input.detach();
            await expect(commits).toHaveText('60,25');
            await expect(pressed).toHaveCount(0);
        });

        test(`a finger's lift releases the slider when its pointerup is lost in the ${theme} theme`, async ({
            mount,
            page,
        }) => {
            if (theme === 'dark') {
                await page.evaluate(() =>
                    document.documentElement.classList.add('dark'),
                );
            }
            await mount(<GameSettingsPiecesStory />);

            const slider = page.getByRole('slider', { name: 'Glavno' });
            const root = page.locator('[data-game-slider]');
            const pressed = root.locator('[data-pressed]');
            const commits = page.getByTestId('volume-commits');
            const trackBox = await root
                .locator('[class*="sliderTrack"]')
                .boundingBox();
            if (!trackBox) {
                throw new Error('Expected the slider track');
            }
            const y = trackBox.y + trackBox.height / 2;
            const at = (fraction: number) =>
                trackBox.x + trackBox.width * fraction;
            // Something else on the page swallows the next pointerup.
            await page.evaluate(() => {
                function swallow(event: PointerEvent) {
                    event.stopImmediatePropagation();
                    window.removeEventListener('pointerup', swallow, true);
                }
                window.addEventListener('pointerup', swallow, true);
            });
            const touch = await page.context().newCDPSession(page);

            for (const { id, from, to } of [
                { id: 1, from: 0.2, to: 0.3 },
                { id: 2, from: 0.8, to: 0.7 },
            ]) {
                await touch.send('Input.dispatchTouchEvent', {
                    type: 'touchStart',
                    touchPoints: [{ id, x: at(from), y }],
                });
                await touch.send('Input.dispatchTouchEvent', {
                    type: 'touchMove',
                    touchPoints: [{ id, x: at(to), y }],
                });
                await expect(slider).toHaveValue(String(Math.round(to * 100)));
                await touch.send('Input.dispatchTouchEvent', {
                    type: 'touchEnd',
                    touchPoints: [],
                });
                await expect(pressed).toHaveCount(0);
            }
            await touch.detach();

            await expect(commits).toHaveText('30,70');
        });
    }

    test('a single finger and a mouse still drag the slider and commit once', async ({
        mount,
        page,
    }) => {
        await mount(<GameSettingsPiecesStory />);

        const slider = page.getByRole('slider', { name: 'Glavno' });
        const commits = page.getByTestId('volume-commits');
        const track = page.locator('[data-game-slider] [class*="sliderTrack"]');
        const trackBox = await track.boundingBox();
        if (!trackBox) {
            throw new Error('Expected the slider track');
        }
        const y = trackBox.y + trackBox.height / 2;
        const at = (fraction: number) => trackBox.x + trackBox.width * fraction;
        const touch = await page.context().newCDPSession(page);

        await touch.send('Input.dispatchTouchEvent', {
            type: 'touchStart',
            touchPoints: [{ id: 1, x: at(0.2), y }],
        });
        await expect(slider).toHaveValue('20');
        await touch.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [{ id: 1, x: at(0.7), y }],
        });
        await expect(slider).toHaveValue('70');
        await touch.send('Input.dispatchTouchEvent', {
            type: 'touchEnd',
            touchPoints: [],
        });
        await touch.detach();
        await expect(commits).toHaveText('70');

        await page.mouse.move(at(0.7), y);
        await page.mouse.down();
        await page.mouse.move(at(0.45), y, { steps: 4 });
        await expect(slider).toHaveValue('45');
        await page.mouse.up();
        await expect(commits).toHaveText('70,45');
        await expect(slider).toBeFocused();
    });
});

test.describe('a finger drag on a slider in a phone sheet', () => {
    test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

    // A sheet that does not scroll, and one scrolled to its top, where a
    // downward move could start a swipe that closes the sheet.
    const drags = [
        { name: 'straight across a short sheet', tall: false, drift: 0 },
        { name: 'drifting down in a short sheet', tall: false, drift: 4 },
        {
            name: 'drifting down at the top of a tall sheet',
            tall: true,
            drift: 4,
        },
    ];

    for (const theme of ['light', 'dark'] as const) {
        for (const drag of drags) {
            test(`a finger dragging ${drag.name} moves the slider in the ${theme} theme`, async ({
                mount,
                page,
            }) => {
                await page.emulateMedia({ reducedMotion: 'reduce' });
                if (theme === 'dark') {
                    await page.evaluate(() =>
                        document.documentElement.classList.add('dark'),
                    );
                }
                await mount(<GameSettingsSheetSliderStory tall={drag.tall} />);

                const sheet = page.getByRole('dialog', { name: 'Zvuk' });
                await expect(sheet).toBeVisible();
                await expect(sheet).not.toHaveAttribute('data-starting-style');
                await expect(
                    page.locator('[data-modal-backdrop="mobile"]'),
                ).toHaveCount(1);
                const scroll = await sheet
                    .locator('[data-modal-scroll-content]')
                    .evaluate((element) => ({
                        overflows: element.scrollHeight > element.clientHeight,
                        top: element.scrollTop,
                    }));
                expect(scroll).toEqual({ overflows: drag.tall, top: 0 });

                const slider = page.getByRole('slider', { name: 'Glavno' });
                const root = sheet.locator('[data-game-slider]');
                const changes = page.getByTestId('volume-changes');
                const commits = page.getByTestId('volume-commits');
                const [trackBox, thumbBox] = await Promise.all([
                    root.locator('[class*="sliderTrack"]').boundingBox(),
                    root.locator('[class*="sliderThumb"]').boundingBox(),
                ]);
                if (!trackBox || !thumbBox) {
                    throw new Error('Expected the slider track and thumb');
                }
                const onePercent = trackBox.width / 100;
                const x = thumbBox.x + thumbBox.width / 2;
                const y = thumbBox.y + thumbBox.height / 2;
                const touch = await page.context().newCDPSession(page);

                await touch.send('Input.dispatchTouchEvent', {
                    type: 'touchStart',
                    touchPoints: [{ id: 1, x, y }],
                });
                await expect(slider).toHaveValue('50');
                const targets = [51, 52, 53, 60, 70];
                for (const [index, target] of targets.entries()) {
                    await touch.send('Input.dispatchTouchEvent', {
                        type: 'touchMove',
                        touchPoints: [
                            {
                                id: 1,
                                x: x + onePercent * (target - 50),
                                y: y + drag.drift * (index + 1),
                            },
                        ],
                    });
                    await expect(slider).toHaveValue(String(target));
                }
                await touch.send('Input.dispatchTouchEvent', {
                    type: 'touchEnd',
                    touchPoints: [],
                });
                await touch.detach();

                await expect(commits).toHaveText('70');
                await expect(changes).toHaveText(targets.join(','));
                // The sheet stayed where it was.
                await expect(sheet).toBeVisible();
                await expect(sheet).not.toHaveAttribute('data-swiping');
            });
        }
    }
});

test('the select well opens its list as a game card with 44 px options', async ({
    mount,
    page,
}) => {
    await mount(<GameSettingsPiecesStory />);

    const select = page.getByLabel('Kvaliteta prikaza');
    await expect(select).toHaveText('Automatski');
    const triggerBox = await select.boundingBox();
    expect(triggerBox?.height).toBeGreaterThanOrEqual(44);

    await select.click();
    const option = page.getByRole('option', { name: 'Visoka' });
    await expect(option).toBeVisible();
    // The list is painted through the host the select adds.
    await expect(
        page.locator('[data-game-select-list]').getByRole('option'),
    ).toHaveCount(3);
    // The card grows out of the well; measure once it has settled.
    await settleMotion(page.getByRole('listbox').locator('..'));
    const optionBox = await option.boundingBox();
    expect(optionBox?.height).toBeGreaterThanOrEqual(44);
    // The card around the list stands on a thicker bottom rim.
    await expect(page.getByRole('listbox').locator('..')).toHaveCSS(
        'border-bottom-width',
        '4px',
    );

    await option.click();
    await expect(select).toHaveText('Visoka');
});

test('the input well is 44 px tall, named by its label and described by its helper line', async ({
    mount,
    page,
}) => {
    await mount(<GameSettingsPiecesStory />);

    const input = page.getByLabel('Naziv vrta');
    await expect(input).toHaveValue('Moj vrt');
    await expect(input).toHaveAccessibleDescription(
        'Ovo ime će biti prikazano i drugim korisnicima.',
    );
    const well = page.locator('[data-game-input] [class*="fieldWell"]');
    const wellBox = await well.boundingBox();
    expect(wellBox?.height).toBe(44);
    await input.fill('Vrt kraj mora');
    await expect(input).toHaveValue('Vrt kraj mora');
});

for (const theme of ['light', 'dark'] as const) {
    test(`the settings pieces stay readable in the ${theme} theme`, async ({
        mount,
        page,
    }) => {
        if (theme === 'dark') {
            await page.evaluate(() =>
                document.documentElement.classList.add('dark'),
            );
        }
        await mount(<GameSettingsPiecesStory />);

        const tray = page.getByTestId('tray');
        const label = tray.getByText('Što je novo u vrtu', { exact: true });
        const hint = tray.getByText(
            'Prikaži mali widget s najnovijom objavom u igri.',
        );
        const dangerLabel = page
            .getByTestId('danger-tray')
            .getByText('Brisanje vrta', { exact: true });
        const dangerHint = page
            .getByTestId('danger-tray')
            .getByText('Ova radnja se ne može poništiti.');
        const notice = tray.getByText('Postavke su spremljene.');
        const input = page.getByLabel('Naziv vrta');
        const select = page.getByLabel('Kvaliteta prikaza');

        for (const [name, locator] of [
            ['label', label],
            ['hint', hint],
            ['danger label', dangerLabel],
            ['danger hint', dangerHint],
            ['notice', notice],
            ['input', input],
            ['select', select],
        ] as const) {
            const { contrast } = await readColors(locator);
            expect(contrast, `${name} contrast`).toBeGreaterThanOrEqual(4.5);
        }

        const traySurface = (await readColors(label)).surface;
        const wellSurface = (await readColors(input)).surface;
        if (theme === 'dark') {
            // Night: a lit slate tray with wells cut darker into it.
            expect(traySurface).toBeLessThan(0.1);
            expect(wellSurface).toBeLessThan(traySurface);
        } else {
            // Day: a tinted tray with white wells standing out of it.
            expect(traySurface).toBeGreaterThan(0.8);
            expect(wellSurface).toBeGreaterThan(traySurface);
        }
    });
}
