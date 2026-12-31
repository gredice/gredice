import { expect, test } from './fixtures';

test.describe('mobile public resources', () => {
    test.use({ viewport: { width: 360, height: 800 } });
    test.setTimeout(60_000);

    test('delivery dates come before the booking instructions', async ({
        page,
    }) => {
        await page.goto('/dostava/termini');
        const main = page.getByRole('main');
        await expect(main.locator('time').first()).toBeInViewport();
        await main.locator('a[href="#rezervacija-termina"]').press('Enter');
        await expect(main.locator('#rezervacija-termina')).toBeInViewport();
        await expect(
            main.getByRole('link', { name: 'Otvori svoj vrt', exact: true }),
        ).toHaveAttribute('href', /^https:\/\/vrt\.gredice\.com\/?$/);
    });

    test('contact channels distinguish orders, enquiries, support and complaints', async ({
        page,
    }) => {
        await page.goto('/kontakt');
        const main = page.getByRole('main');
        const channels = main.getByRole('region', { name: 'Javi nam se' });
        await expect(
            channels.getByRole('link', { name: /WhatsApp/ }),
        ).toHaveAttribute('href', /^https:\/\/wa\.me\//);
        await expect(
            channels.getByRole('link', { name: /Opće informacije/ }),
        ).toHaveAttribute('href', 'mailto:info@gredice.com');
        await expect(
            channels.getByRole('link', { name: /Tehnička podrška/ }),
        ).toHaveAttribute('href', 'mailto:podrska@gredice.com');
        await channels.locator('a[href="#pisani-prigovor"]').press('Enter');
        await expect(
            main.locator('a[href="mailto:kontakt@gredice.com"]'),
        ).toBeInViewport();
    });

    test('FAQ topics fit the screen and open their own group of questions', async ({
        page,
    }) => {
        await page.goto('/cesta-pitanja');
        await expect(page.locator('html')).toHaveAttribute(
            'data-public-environment',
            'on',
        );
        const topics = page.getByRole('navigation', {
            name: 'Kategorije čestih pitanja',
        });
        await expect(topics).toBeVisible();
        expect(
            await topics.evaluate((nav) => nav.scrollWidth <= nav.clientWidth),
        ).toBe(true);
        await topics.locator('a[href="#usage"]').press('Enter');
        const group = page.locator('main #usage');
        await expect(group.locator('h2')).toBeInViewport();
        const question = group.getByRole('button').first();
        await question.press('Enter');
        await expect(question).toHaveAttribute('aria-expanded', 'true');
    });

    test('the garden list or its empty state starts on the first screen', async ({
        page,
    }) => {
        await page.goto('/vrtovi');
        const main = page.getByRole('main');
        const firstGarden = main
            .getByRole('link', { name: /^Otvori vrt / })
            .first();
        await expect(
            firstGarden.or(main.getByText('Trenutno nema vidljivih vrtova.')),
        ).toBeInViewport();
    });
});
