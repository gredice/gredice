import { expect, test } from './fixtures';

test.use({ locale: 'hr-HR' });

for (const [path, prefix] of [
    ['/blokovi', '/blokovi/'],
    ['/blokovi/kutne-kamene-stube', '/blokovi/'],
    ['/blokovi/biljke', '/blokovi/biljke/'],
    ['/radnje', '/radnje/'],
] as const) {
    test(`${path} keeps the server's catalogue order after hydration`, async ({
        page,
    }) => {
        test.slow();
        const response = await page.goto(path);
        expect(response?.status()).toBe(200);
        await expect(page.locator('html')).toHaveAttribute(
            'data-public-environment',
            'on',
        );
        // Streamed lists can appear outside <main> before React places them.
        const { initial, rendered } = await page.evaluate(
            ({ html, prefix }) => {
                const links = (doc: Document) =>
                    Array.from(
                        doc.querySelectorAll(`a[href^="${prefix}"]`),
                        (link) => link.getAttribute('href'),
                    );
                const server = new DOMParser().parseFromString(
                    html,
                    'text/html',
                );
                return { initial: links(server), rendered: links(document) };
            },
            { html: (await response?.text()) ?? '', prefix },
        );
        expect(initial.length).toBeGreaterThan(0);
        expect(rendered).toEqual(initial);
        expect(await page.pageErrors()).toEqual([]);
    });
}

for (const path of ['/blokovi', '/blokovi/biljke']) {
    test(`${path} opens a filtered URL without replacing the server markup`, async ({
        page,
    }) => {
        test.slow();
        await page.goto(`${path}?pretraga=rajcica`);
        const main = page.getByRole('main');
        await expect(
            main.getByRole('textbox', { name: 'Pretraga' }),
        ).toHaveValue('rajcica');
        await expect(
            main.getByRole('link', { name: 'Rajčica', exact: true }),
        ).toBeVisible();
        const basil = main.locator('a[href="/blokovi/biljke/bosiljak"]');
        await expect(basil).toHaveCount(0);
        await main.getByRole('button', { name: 'Očisti pretragu' }).click();
        await expect(basil).toBeVisible();
        expect(await page.pageErrors()).toEqual([]);
    });
}
