import { expect, test } from '@playwright/experimental-ct-react';
import { FarmScheduleListHarness } from '../../playwright/FarmScheduleListHarness';
import '../globals.css';

for (const width of [320, 768, 1280]) {
    test(`keeps bed, field and request through schedule grouping, filtering and completion at ${width}px`, async ({
        page,
        mount,
    }) => {
        await page.setViewportSize({ width, height: 720 });
        const list = await mount(<FarmScheduleListHarness />);
        await expect(
            list.getByRole('heading', { name: 'Gredica 1 · 1' }),
        ).toBeVisible();
        const header = list.locator('header').first();
        const headerBounds = await header.boundingBox();
        expect(headerBounds?.height).toBeLessThan(62);
        const calendar = list.getByRole('navigation', { name: 'Odabir dana' });
        const undersized = await list
            .locator('header button, nav a, nav input')
            .evaluateAll((elements) =>
                elements
                    .filter((element) => {
                        const rect = element.getBoundingClientRect();
                        return rect.width < 44 || rect.height < 44;
                    })
                    .map(
                        (el) => el.getAttribute('aria-label') ?? el.textContent,
                    ),
            );
        expect(undersized).toEqual([]);
        await expect(
            calendar.getByRole('link', { name: 'Prethodni tjedan' }),
        ).toHaveAttribute('href', '/schedule?date=2026-07-08');
        await expect(
            calendar.getByRole('link', { name: 'Sljedeći tjedan' }),
        ).toHaveAttribute('href', '/schedule?date=2026-07-22');
        await calendar.getByRole('link', { name: 'Sljedeći tjedan' }).click();
        await expect(calendar.getByLabel('Odaberi datum')).toHaveValue(
            '2026-07-22',
        );
        await calendar.getByLabel('Odaberi datum').fill('2026-07-15');
        await expect(calendar.locator('[aria-current=date]')).toHaveAttribute(
            'href',
            '/schedule?date=2026-07-15',
        );
        await expect(list.getByText('Preostalo 2 · 45 min')).toBeVisible();
        await list.getByRole('button', { name: /Grupiranje zadataka/ }).click();
        await page.getByRole('menuitemradio', { name: 'Po radnji' }).click();
        await expect(
            list.getByRole('heading', { name: 'Obrezivanje · 2' }),
        ).toBeVisible();
        await list.getByRole('button', { name: 'Filtri' }).click();
        await page
            .getByRole('combobox', { name: 'Zaduženje' })
            .selectOption('mine');
        await page.getByRole('button', { name: 'Prikaži zadatke' }).click();
        await expect(list.getByText('Preostalo 1 · 15 min')).toBeVisible();
        await expect(list.locator('#schedule-task-operation-6')).toHaveCount(0);
        await list.locator('#schedule-task-operation-5').click();
        const details = page.getByRole('dialog', { name: 'Zadatak' });
        await expect(details.getByText('Gredica 1 · Polje 5')).toBeVisible();
        await expect(
            details.getByText('Sačuvajte zdrave listove.'),
        ).toBeVisible();
        await details.getByRole('button', { name: /^Dovrši radnju/ }).click();
        const completion = page.getByRole('dialog', {
            name: 'Potvrda završetka radnje',
        });
        await expect(completion.getByText('Gredica 1 · Polje 5')).toBeVisible();
        await expect(
            completion.getByText('Sačuvajte zdrave listove.'),
        ).toBeVisible();
        await expect(
            completion.getByRole('button', { name: 'Potvrdi' }),
        ).toBeDisabled();
        expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
    });
}
