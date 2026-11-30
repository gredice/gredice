import { expect, test } from '@playwright/experimental-ct-react';
import type { Locator, Page } from '@playwright/test';
import { readColors } from './colorContrast';
import { GameSettingsPiecesStory } from './GameSettingsPiecesStory';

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
