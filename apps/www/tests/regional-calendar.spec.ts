import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './fixtures';

const calendarPath = '/biljke?pregled=kalendar';

test('legacy links permanently redirect to the equivalent calendar view', async ({
    request,
}) => {
    for (const [query, expected] of [
        ['', calendarPath],
        ['?mjesec=3', `${calendarPath}&mjesec=3&aktivnost=sve`],
        [
            '?mjesec=4&radnja=planting',
            `${calendarPath}&mjesec=4&aktivnost=presadivanje`,
        ],
    ]) {
        const response = await request.get(`/kalendar-sjetve${query}`, {
            maxRedirects: 0,
        });
        expect(response.status()).toBe(308);
        const destination = new URL(
            response.headers().location,
            response.url(),
        );
        expect(destination.pathname + destination.search).toBe(expected);
    }
    const markdown = await request.get('/kalendar-sjetve.md', {
        maxRedirects: 0,
    });
    expect(markdown.status()).toBe(308);
    expect(markdown.headers().location).toBe('/biljke.md');
});

test.describe('Plants calendar without JavaScript', () => {
    test.use({ javaScriptEnabled: false });
    test.setTimeout(60_000);

    for (const width of [360, 1280]) {
        test(`accessible dates and GET filters at ${width}px`, async ({
            page,
        }) => {
            await page.setViewportSize({ width, height: 900 });
            await page.goto('/kalendar-sjetve#tablica', {
                waitUntil: 'load',
            });
            await expect(page.getByRole('heading', { level: 1 })).toHaveText(
                'Biljke',
            );
            await expect(page.locator('#tablica')).toContainText(
                'kontinentalnu Hrvatsku',
            );
            await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
                'href',
                'https://www.gredice.com/biljke',
            );
            await expect(
                page.locator('a[href^="/kalendar-sjetve"]'),
            ).toHaveCount(0);
            const table = page.getByRole('table', {
                name: 'Kalendar uzgoja za kontinentalnu Hrvatsku',
            });
            expect(await table.getByRole('rowheader').count()).toBeGreaterThan(
                10,
            );
            for (const crop of [
                'salata',
                'spinat',
                'matovilac',
                'cesnjak',
                'rajcica',
            ]) {
                await expect(
                    table.locator(`a[href="/biljke/${crop}"]`),
                ).toHaveCount(1);
            }
            await expect
                .poll(() =>
                    page.evaluate(() => document.documentElement.scrollWidth),
                )
                .toBe(width);
            const region = page.getByRole('region', {
                name: 'Kalendar po mjesecima',
            });
            await region.focus();
            await expect(region).toBeFocused();
            if (width === 360) {
                const firstName = table.getByRole('rowheader').first();
                const namePosition = await firstName.evaluate(
                    (node) => node.getBoundingClientRect().left,
                );
                await page.keyboard.press('ArrowRight');
                await expect
                    .poll(() => region.evaluate((node) => node.scrollLeft))
                    .toBeGreaterThan(0);
                expect(
                    await firstName.evaluate(
                        (node) => node.getBoundingClientRect().left,
                    ),
                ).toBeCloseTo(namePosition, 0);
            }
            await page.locator('#tablica summary').click();
            await expect(page.getByText(/temperaturu tla/)).toBeVisible();
            await expect(
                page.locator('#tablica input[type=checkbox]'),
            ).toHaveCount(0);
            const garlic = table.getByRole('row').filter({
                has: page.locator('a[href="/biljke/cesnjak"]'),
            });
            const calendarText = await garlic.ariaSnapshot();
            expect(calendarText).toContain('Sadnja češnjeva');
            expect(calendarText).toContain('listopad – prosinac');
            await expect(
                garlic.locator('[title^="Sadnja češnjeva"]').first(),
            ).toHaveAttribute('title', /listopad – prosinac/);
            await page
                .getByLabel('Više radnji', { exact: true })
                .selectOption('presadivanje');
            await page.getByLabel('Mjesec', { exact: true }).selectOption('4');
            await page
                .getByRole('button', { name: 'Prikaži', exact: true })
                .click();
            await expect(page).toHaveURL(
                /pregled=kalendar&aktivnost=presadivanje&mjesec=4#tablica/,
            );
            await expect(
                table.locator('a[href="/biljke/rajcica"]'),
            ).toHaveCount(1);
            await expect(
                table.locator('a[href="/biljke/cesnjak"]'),
            ).toHaveCount(0);
        });
    }
});

test('garlic uses the same periods on the archive and mobile plant entry', async ({
    page,
}) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(calendarPath);
    const garlic = page
        .getByRole('row')
        .filter({ has: page.locator('a[href="/biljke/cesnjak"]') });
    const dates = await garlic.getByRole('listitem').allTextContents();
    expect(dates.some((date) => date.startsWith('Sadnja češnjeva · '))).toBe(
        true,
    );
    await garlic.getByRole('link').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Češnjak');
    const chart = page.getByRole('region', { name: 'Kalendar po mjesecima' });
    const description = await chart.ariaSnapshot();
    for (const period of dates) expect(description).toContain(period);
    await expect(chart.getByText('Sijanje vani', { exact: true })).toHaveCount(
        0,
    );
    await expect(
        page.getByRole('heading', { name: 'Vrijeme berbe', exact: true }),
    ).toHaveCount(0);
    if (dates.some((date) => date.startsWith('Berba · '))) {
        const harvest = dates.find((date) => date.startsWith('Berba · '));
        await expect(
            page
                .getByText(harvest?.slice('Berba · '.length) ?? '', {
                    exact: true,
                })
                .first(),
        ).toBeVisible();
    }
    await chart.focus();
    await page.keyboard.press('ArrowRight');
    await expect
        .poll(() => chart.evaluate((element) => element.scrollLeft))
        .toBeGreaterThan(0);
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
});

test('calendar shortcuts, region and inline help share a compact toolbar', async ({
    page,
}) => {
    await page.goto(calendarPath);
    const chart = page.getByRole('tablist', { name: 'Radnja po mjesecima' });
    const sow = chart.getByRole('tab', { name: 'Sijanje' });
    const harvest = chart.getByRole('tab', { name: 'Berba' });
    const calendar = page.locator('#tablica');
    await expect(calendar.getByRole('checkbox')).toHaveCount(0);
    await expect(sow).toHaveAttribute('aria-selected', 'true');
    await harvest.click();
    await expect(harvest).toHaveAttribute('aria-selected', 'true');
    await expect(page).toHaveURL(/aktivnost=berba/);
    await harvest.press('ArrowLeft');
    await expect(sow).toHaveAttribute('aria-selected', 'true');
    await expect(
        calendar.getByText('Kontinentalna Hrvatska', { exact: true }),
    ).toHaveAttribute('aria-current', 'true');
    await expect(
        calendar.getByText('Okvirni termini za kontinentalnu Hrvatsku.'),
    ).toHaveCount(0);
    const guide = calendar.locator('summary');
    await expect(guide).toHaveAccessibleName('Kako čitati kalendar?');
    await guide.focus();
    await guide.press('Enter');
    await expect(calendar.getByText(/temperaturu tla/)).toBeVisible();
    await guide.press('Space');
    await expect(calendar.getByText(/temperaturu tla/)).toBeHidden();
});

test('one click clears a legacy sowing month and keeps the variety search', async ({
    page,
}) => {
    await page.goto('/biljke?vrijemeZaSijanje=1&pretraga=volovsko');
    const chip = page.getByRole('button', { name: /^Ukloni filter:/ });
    await chip.click();
    await expect(chip).toHaveCount(0);
    await expect(page).toHaveURL('/biljke?pretraga=volovsko');
    await expect(page.locator('#plant-search')).toHaveValue('volovsko');
    await expect(page.getByText(/Sorta: .*Volovsko/iu)).toBeVisible();
});

test('legacy activity, typed variety and month survive view changes', async ({
    page,
}) => {
    test.setTimeout(60_000);
    await page.goto('/kalendar-sjetve?radnja=propagating&mjesec=3');
    const activity = page.getByLabel('Više radnji', { exact: true });
    await expect(activity).toHaveValue('sjetva-unutra');
    await page.locator('#plant-search').fill('volovsko');
    const table = page.getByRole('table');
    await expect(table.getByRole('rowheader')).toHaveCount(1);
    await expect(table.locator('a[href="/biljke/rajcica"]')).toBeVisible();
    await activity.selectOption('sjetva-vani');
    await expect(page.getByText('Nema biljaka za ovaj odabir.')).toBeVisible();
    await page.getByRole('button', { name: /^Svibanj/ }).click();
    await expect(table.locator('a[href="/biljke/rajcica"]')).toBeVisible();
    await page.getByRole('tab', { name: 'Popis' }).click();
    await expect(page).toHaveURL(
        /pretraga=volovsko&mjesec=5&aktivnost=sjetva-vani/,
    );
    await page.getByRole('tab', { name: 'Kalendar' }).click();
    await expect(activity).toHaveValue('sjetva-vani');
    await expect(table.getByRole('rowheader')).toHaveCount(1);
    await page.locator('#plant-search').fill('zzzz-no-plant');
    await page
        .getByRole('link', { name: 'Prikaži sve biljke', exact: true })
        .click();
    await expect(page.locator('#plant-search')).toHaveValue('');
    await expect(activity).toHaveValue('sijanje');
    await expect(table.locator('a[href="/biljke/cesnjak"]')).toBeVisible();
});

test('regional calendar has accessible headings, filters, table and breadcrumbs', async ({
    page,
}) => {
    test.setTimeout(60_000);
    // Axe treats the layered night sky as white. The pixel contrast suite
    // measures the rendered sky at night and across the theme transitions.
    await page.clock.setFixedTime(new Date('2026-09-23T11:00:00Z'));
    await page.goto('/kalendar-sjetve', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('html')).toHaveAttribute(
        'data-public-environment',
        'on',
    );
    await expect(page.locator('html')).toHaveClass(/\blight\b/);
    const result = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa'])
        .analyze();
    expect(result.violations).toEqual([]);
    const breadcrumbs = page.locator('script[type="application/ld+json"]');
    expect(await breadcrumbs.allTextContents()).toEqual(
        expect.arrayContaining([expect.stringContaining('BreadcrumbList')]),
    );
});
