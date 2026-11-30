import { expect, test } from '@playwright/experimental-ct-react';
import { GameSettingsTabsStory } from './GameSettingsTabsStory';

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
