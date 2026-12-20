import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { AdventDateSimulationFixture } from './AdventDateSimulationFixture';

test.use({ timezoneId: 'Europe/Zagreb' });

const previewButton = 'Adventski kalendar · simulacija';

const examples = [
    {
        width: 320,
        date: '2026-12-12T22:00:00+01:00',
        light: 'night',
        columns: 4,
    },
    { width: 390, date: '2026-12-12T12:00:00+01:00', light: 'day', columns: 4 },
    {
        width: 712,
        date: '2026-12-12T07:30:00+01:00',
        light: 'dawn',
        columns: 6,
    },
    {
        width: 1440,
        date: '2026-12-12T17:20:00+01:00',
        light: 'dusk',
        columns: 6,
    },
];

for (const { width, date, light, columns } of examples) {
    test(`Zimski vrt fits at ${width}px in ${light}`, async ({
        mount,
        page,
    }, testInfo) => {
        await page.setViewportSize({ width, height: 900 });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await mount(<AdventDateSimulationFixture previewAt={date} redesign />);
        await page.getByRole('button', { name: previewButton }).click();
        const dialog = page.getByRole('dialog', { name: previewButton });
        const calendar = dialog.locator('[data-advent-calendar-redesign]');
        await expect(calendar).toHaveAttribute('data-advent-light', light);
        const board = calendar.getByRole('group', {
            name: 'Dani adventskog kalendara',
        });
        const cards = board.locator('[data-advent-day]');
        await expect(cards).toHaveCount(24);
        expect(
            await cards.evaluateAll((elements) =>
                elements.map((card) =>
                    Number(card.getAttribute('data-advent-day')),
                ),
            ),
        ).toEqual(Array.from({ length: 24 }, (_, index) => index + 1));
        expect(
            await cards.evaluateAll((elements) => {
                const top = elements[0].getBoundingClientRect().top;
                return elements.filter(
                    (card) =>
                        Math.abs(card.getBoundingClientRect().top - top) < 1,
                ).length;
            }),
        ).toBe(columns);
        expect(
            await cards.evaluateAll((elements) =>
                Math.min(
                    ...elements.map(
                        (card) => card.getBoundingClientRect().width,
                    ),
                ),
            ),
        ).toBeGreaterThanOrEqual(44);
        expect(
            await calendar.evaluate(
                (element) => element.scrollWidth - element.clientWidth,
            ),
        ).toBeLessThanOrEqual(1);
        expect(
            await dialog
                .getByRole('button', { name: 'Zatvori kalendar' })
                .evaluate((element) => element.getBoundingClientRect().width),
        ).toBeGreaterThanOrEqual(44);
        const today = board.getByRole('button', {
            name: 'Dan 12 – danas, dostupno za otvaranje',
        });
        await expect(today).toHaveAttribute('aria-current', 'date');
        await expect(today.getByText('Danas')).toHaveCSS(
            'white-space',
            'nowrap',
        );
        await expect(
            calendar.getByRole('heading', { name: previewButton }),
        ).toBeVisible();
        await expect(
            calendar.getByRole('progressbar', { name: 'Otvorena polja' }),
        ).toHaveAttribute('aria-valuetext', /^\d+ od 24$/);
        const help = await calendar
            .getByRole('button', { name: 'O kalendaru' })
            .boundingBox();
        const close = await dialog
            .getByRole('button', { name: 'Zatvori kalendar' })
            .boundingBox();
        const panel = await calendar.boundingBox();
        expect(close).not.toBeNull();
        expect(help).not.toBeNull();
        expect(panel).not.toBeNull();
        if (close && help && panel) {
            expect(close.x).toBeGreaterThan(panel.x + panel.width / 2);
            expect(close.y - panel.y).toBeLessThan(20);
            // The help medallion stands beside the close one, level with it.
            expect(help.width).toBeGreaterThanOrEqual(44);
            expect(help.x + help.width).toBeLessThanOrEqual(close.x);
            expect(Math.abs(help.y - close.y)).toBeLessThanOrEqual(1);
        }
        await expect(
            calendar.locator('pattern[width="1280"][height="896"] circle'),
        ).toHaveCount(36);
        expect(
            await calendar
                .locator('pattern circle[class]')
                .evaluateAll((stars) =>
                    stars.every(
                        (star) =>
                            getComputedStyle(star).animationName === 'none',
                    ),
                ),
        ).toBe(true);
        await testInfo.attach(`zimski-vrt-${width}-${light}`, {
            body: await page.screenshot({ animations: 'disabled' }),
            contentType: 'image/png',
        });
    });
}

test('keyboard opens one door, restores focus, and shows it opened without its gift', async ({
    mount,
    page,
}) => {
    await mount(<AdventDateSimulationFixture redesign />);
    const trigger = page.getByRole('button', { name: previewButton });
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: previewButton });
    const calendar = dialog.locator('[data-advent-calendar-redesign]');
    const future = calendar.getByRole('button', {
        name: 'Dan 13, još nije dostupno',
    });
    await expect(future.locator('[data-advent-snow]')).toHaveCount(1);
    await expect(future.locator('[data-advent-gift]')).toHaveCount(1);
    await future.focus();
    await page.keyboard.press('Enter');
    await expect(calendar.getByRole('status')).toContainText(
        'Dan 13 otvara se',
    );

    const today = calendar.getByRole('button', {
        name: 'Dan 12 – danas, dostupno za otvaranje',
    });
    await expect(today.locator('[data-advent-gift]')).toHaveCount(1);
    await expect(today.locator('[data-advent-snow]')).toHaveCount(0);
    await today.focus();
    await page.keyboard.press('Enter');
    await expect(
        dialog.getByText('Ogledna nagrada za provjeru kalendara.'),
    ).toBeVisible();
    const back = dialog.getByRole('button', { name: 'Natrag na kalendar' });
    await back.focus();
    await page.keyboard.press('Enter');
    const opened = calendar.getByRole('button', {
        name: 'Dan 12 – danas, otvoreno',
    });
    await expect(opened).toBeFocused();
    await expect(opened.locator('[data-advent-snow]')).toHaveCount(0);
    await expect(opened.locator('[data-advent-gift]')).toHaveCount(0);
    await expect(opened.locator('[data-advent-opened-mark]')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
});

async function openCalendarWithGiftError(page: Page) {
    await page
        .getByRole('combobox', { name: 'Ogledno stanje kalendara' })
        .click();
    await page
        .getByRole('option', { name: 'Greška pri otvaranju polja' })
        .click();
    await page.getByRole('button', { name: previewButton }).click();
    return page.getByRole('dialog', { name: previewButton });
}

test('Enter retries the failed door without moving focus first', async ({
    mount,
    page,
}) => {
    await mount(<AdventDateSimulationFixture redesign showControls />);
    const dialog = await openCalendarWithGiftError(page);
    // The dialog takes focus a frame after it opens. A door pressed before
    // that is disabled while it opens, and the dialog's own focus then lands
    // on the close button instead.
    await expect(
        dialog.getByRole('button', { name: 'Zatvori kalendar' }),
    ).toBeFocused();
    await dialog
        .getByRole('button', { name: 'Dan 12 – danas, dostupno za otvaranje' })
        .press('Enter');
    await expect(dialog.getByRole('alert')).toContainText(/ponovno/i);
    const retry = dialog.getByRole('button', {
        name: /Dan 12.*pokušaj ponovno/,
    });
    await expect(retry).toHaveText(/Ponovi/);
    await expect(
        dialog.getByRole('button', { name: 'Provjeri ponovno', exact: true }),
    ).toHaveCount(0);
    await expect(retry).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(
        dialog.getByRole('region', { name: '120 suncokreta' }),
    ).toBeFocused();
});

test('a failed gift does not take focus back from another control', async ({
    mount,
    page,
}) => {
    const now = new Date('2026-12-12T12:00:00+01:00');
    await page.clock.install({ time: new Date(now.getTime() - 60_000) });
    await mount(<AdventDateSimulationFixture redesign showControls />);
    const dialog = await openCalendarWithGiftError(page);
    const previous = dialog.getByRole('button', { name: /^Dan 11,/ });
    const help = dialog.getByRole('button', { name: 'O kalendaru' });
    await page.clock.pauseAt(now);
    await previous.press('Enter');
    await expect(dialog.getByRole('status')).toContainText('Provjeravam');
    await help.focus();
    await page.clock.runFor(750);
    await expect(dialog.getByRole('alert')).toContainText(/ponovno/i);
    await expect(help).toBeFocused();
});

test('exposes calendar, rules, retry and reward to assistive technology while zoomed', async ({
    browserName,
    mount,
    page,
}) => {
    test.skip(
        browserName !== 'chromium',
        'Browser pinch zoom uses Chromium CDP',
    );
    await page.setViewportSize({ width: 640, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mount(<AdventDateSimulationFixture redesign showControls />);
    const dialog = await openCalendarWithGiftError(page);

    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
    await expect
        .poll(() =>
            page.evaluate(() => {
                const viewport = window.visualViewport;
                return (
                    viewport && {
                        scale: viewport.scale,
                        width: Math.round(viewport.width),
                    }
                );
            }),
        )
        .toEqual({ scale: 2, width: 320 });

    const calendar = dialog.getByRole('region', { name: 'Zimski vrt' });
    const board = calendar.getByRole('group', {
        name: 'Dani adventskog kalendara',
    });
    expect(await board.ariaSnapshot()).toContain('button "Dan 1, propušteno"');
    expect(await board.ariaSnapshot()).toContain(
        'button "Dan 13, još nije dostupno"',
    );
    const todayName = 'Dan 12 – danas, dostupno za otvaranje';
    const today = board.getByRole('button', { name: todayName });
    await expect(today).toHaveAccessibleDescription('12. prosinca');

    const about = calendar.getByRole('button', { name: 'O kalendaru' });
    await about.focus();
    await page.keyboard.press('Enter');
    const help = dialog.locator('[data-advent-help]');
    await expect(help).toContainText('završni poklon');
    const rules = help.getByRole('navigation', {
        name: 'Dokumenti adventskog darivanja',
    });
    const rulesTree = await rules.ariaSnapshot();
    expect(rulesTree).toContain('link "Pravila darivanja"');
    expect(rulesTree).toContain('link "Obavijest o privatnosti"');
    await expect(
        rules.getByRole('link', { name: 'Pravila darivanja' }),
    ).toHaveAttribute('href', /adventski-kalendar-2026$/);
    await expect(
        rules.getByRole('link', { name: 'Obavijest o privatnosti' }),
    ).toHaveAttribute('href', /#privatnost$/);
    await page.keyboard.press('Escape');
    await expect(help).toHaveCount(0);
    await expect(about).toBeFocused();

    await today.focus();
    await page.keyboard.press('Enter');
    const alert = calendar.getByRole('alert');
    await expect(alert).toContainText('Nagrada je privremeno nedostupna.');
    expect(await alert.ariaSnapshot()).toContain('alert:');
    const retry = board.getByRole('button', {
        name: `${todayName}, pokušaj ponovno`,
    });
    await expect(retry).toHaveAccessibleDescription('12. prosinca');
    await expect(retry).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(
        dialog.getByRole('region', { name: '120 suncokreta' }),
    ).toBeFocused();
    const award = dialog.getByRole('status');
    await expect(
        award.getByRole('heading', { name: '120 suncokreta' }),
    ).toBeVisible();
    expect(await award.ariaSnapshot()).toContain(
        'Ogledna nagrada za provjeru kalendara.',
    );
    await expect(dialog.locator('canvas')).toHaveCount(0);

    await dialog.getByRole('button', { name: 'Natrag na kalendar' }).focus();
    await page.keyboard.press('Enter');
    await expect(
        board.getByRole('button', { name: 'Dan 12 – danas, otvoreno' }),
    ).toBeFocused();
    await cdp.detach();
});
