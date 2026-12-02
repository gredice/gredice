import { expect, test } from '@playwright/experimental-ct-react';
import { AdventRefreshFocusFixture } from './AdventRefreshFocusFixture';

for (const redesign of [false, true]) {
    for (const moveFocus of [false, true]) {
        test(`${redesign ? 'Winter' : 'Legacy'} calendar ${moveFocus ? 'preserves moved focus' : 'restores focus to today'} after a refresh recovers`, async ({
            mount,
            page,
        }) => {
            const component = await mount(
                <AdventRefreshFocusFixture redesign={redesign} refreshFailed />,
            );
            await page
                .getByRole('button', { name: 'Dan 10, propušteno' })
                .press('Enter');
            await page
                .getByRole('button', { name: 'Na današnje polje' })
                .press('Enter');

            const today = page.getByRole('button', {
                name: 'Dan 12 – danas, dostupno za otvaranje',
            });
            const previous = page.getByRole('button', {
                name: 'Dan 11, dostupno za otvaranje do ponoći',
            });
            const refresh = page.getByRole('button', {
                name: 'Osvježi kalendar',
            });
            const lastDay = page.getByRole('button', {
                name: 'Dan 24, još nije dostupno',
            });

            await expect(today).toBeDisabled();
            await expect(previous).toBeDisabled();
            await expect(refresh).toBeFocused();
            await page.keyboard.press('Enter');
            if (moveFocus) {
                await page.keyboard.press('Shift+Tab');
                await expect(lastDay).toBeFocused();
            }

            await component.update(
                <AdventRefreshFocusFixture
                    redesign={redesign}
                    refreshFailed={false}
                />,
            );

            await expect(refresh).toHaveCount(0);
            await expect(today).toBeEnabled();
            await expect(previous).toBeEnabled();
            await expect(moveFocus ? lastDay : today).toBeFocused();
        });
    }
}
