import { expect, type Page, type Route, test } from '@playwright/test';

const path = '/racun/brisanje';
const fragment = `${path}#token=test-link`;
const account = {
    accountLabel: '#1234abcd',
    gardenNames: ['Moj vrt'],
    gardenVersion: 'first',
    hasOtherAccounts: false,
};

type Handler = (route: Route) => Promise<void>;

async function mockDeletionApi(
    page: Page,
    handlers: { preview?: Handler; confirm?: Handler } = {},
) {
    const previews: unknown[] = [];
    const deletions: unknown[] = [];
    await page.route('**/api/gredice/**', async (route) => {
        const request = route.request();
        const { pathname, search } = new URL(request.url());
        if (pathname.endsWith('/api/auth/current-claims')) {
            return route.fulfill({
                status: 401,
                json: { error: 'Unauthorized' },
            });
        }
        if (pathname.endsWith('/api/accounts/delete-preview')) {
            expect(request.method()).toBe('POST');
            expect(search).toBe('');
            expect(await request.headerValue('referer')).toBeNull();
            previews.push(request.postDataJSON());
            return (
                handlers.preview?.(route) ?? route.fulfill({ json: account })
            );
        }
        if (
            pathname.endsWith('/api/accounts') &&
            request.method() === 'DELETE'
        ) {
            expect(search).toBe('');
            expect(await request.headerValue('referer')).toBeNull();
            deletions.push(request.postDataJSON());
            return (
                handlers.confirm?.(route) ??
                route.fulfill({ json: { success: true, deletedUser: true } })
            );
        }
        return route.fulfill({ status: 404, json: { error: 'Not found' } });
    });
    return { previews, deletions };
}

function deleteButton(page: Page) {
    return page.getByRole('button', { name: 'Obriši račun' });
}

test.describe('Garden account deletion by email', () => {
    test.use({ viewport: { width: 320, height: 640 } });

    test('previews the garden and waits for explicit confirmation even when signed out', async ({
        page,
    }) => {
        const garden = 'Suncokret'.repeat(7);
        const pending = Promise.withResolvers<void>();
        const { previews, deletions } = await mockDeletionApi(page, {
            preview: (route) =>
                route.fulfill({ json: { ...account, gardenNames: [garden] } }),
            confirm: async (route) => {
                await pending.promise;
                await route.fulfill({
                    json: { success: true, deletedUser: true },
                });
            },
        });
        await page.goto(fragment);
        await expect(page.getByText('Račun #1234abcd')).toBeVisible();
        await expect(page.getByText(garden)).toBeVisible();
        await expect(page.getByText(/Ovo je tvoj jedini račun/)).toBeVisible();
        await expect(page.getByText(/preostale suncokrete/)).toBeVisible();
        await expect(page).toHaveURL(path);
        await expect(
            page.getByRole('link', { name: 'Odustani' }),
        ).toHaveAttribute('href', '/');
        expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(320);
        expect(previews).toEqual([{ token: 'test-link' }]);
        expect(deletions).toEqual([]);
        await deleteButton(page).click();
        await expect(
            page.getByRole('button', { name: /Brisanje…/ }),
        ).toBeDisabled();
        pending.resolve();
        await expect(
            page.getByRole('heading', { name: 'Račun je obrisan' }),
        ).toBeVisible();
        await expect(page.getByText(/Obrisani su tvoj profil/)).toBeVisible();
        await expect(
            page.getByRole('link', { name: 'Povratak na početnu' }),
        ).toHaveAttribute('href', '/');
        expect(deletions).toEqual([
            {
                token: 'test-link',
                hasOtherAccounts: false,
                gardenVersion: 'first',
            },
        ]);
    });

    test('supports legacy links and requires a new preview if gardens or memberships change', async ({
        page,
    }) => {
        let changed = false;
        const { previews, deletions } = await mockDeletionApi(page, {
            preview: (route) =>
                route.fulfill({
                    json: changed
                        ? {
                              ...account,
                              gardenNames: ['Moj vrt', 'Novi vrt'],
                              gardenVersion: 'updated',
                              hasOtherAccounts: true,
                          }
                        : account,
                }),
            confirm: (route) => {
                if (changed)
                    return route.fulfill({
                        json: { success: true, deletedUser: false },
                    });
                changed = true;
                return route.fulfill({
                    status: 409,
                    json: { code: 'changed', error: 'Ponovno provjeri račun.' },
                });
            },
        });
        await page.goto(`${path}?token=legacy`);
        await deleteButton(page).click();
        await expect(page).toHaveURL(path);
        await expect(page.getByText('Ponovno provjeri račun.')).toBeVisible();
        await expect(deleteButton(page)).toHaveCount(0);
        await page.getByRole('button', { name: 'Provjeri ponovno' }).click();
        await expect(page.getByText(/Novi vrt/)).toBeVisible();
        await expect(
            page.getByText(/pristup drugim računima ostaju aktivni/),
        ).toBeVisible();
        await deleteButton(page).click();
        await expect(
            page.getByRole('heading', { name: 'Račun je obrisan' }),
        ).toBeVisible();
        await expect(
            page.getByText(/pristup drugim računima ostaju aktivni/),
        ).toBeVisible();
        expect(previews).toEqual([{ token: 'legacy' }, { token: 'legacy' }]);
        expect(deletions).toEqual([
            {
                token: 'legacy',
                hasOtherAccounts: false,
                gardenVersion: 'first',
            },
            {
                token: 'legacy',
                hasOtherAccounts: true,
                gardenVersion: 'updated',
            },
        ]);
    });

    test('never chooses between conflicting or missing tokens', async ({
        page,
    }) => {
        const requests = await mockDeletionApi(page);
        for (const url of [path, `${path}?token=first#token=second`]) {
            await page.goto(url);
            await expect(
                page.getByRole('heading', {
                    name: 'Nedostaje poveznica za brisanje',
                }),
            ).toBeVisible();
            await expect(deleteButton(page)).toHaveCount(0);
        }
        expect(requests).toEqual({ previews: [], deletions: [] });
    });

    test('submits only the currently previewed link after a fragment change', async ({
        page,
    }) => {
        const { deletions } = await mockDeletionApi(page, {
            preview: (route) =>
                route.fulfill({
                    json: {
                        ...account,
                        accountLabel:
                            route.request().postDataJSON().token === 'other'
                                ? '#5678efab'
                                : account.accountLabel,
                    },
                }),
        });
        await page.goto(fragment);
        await expect(page.getByText('Račun #1234abcd')).toBeVisible();
        await page.goto(`${path}#token=other`);
        await expect(page.getByText('Račun #5678efab')).toBeVisible();
        await expect(page).toHaveURL(path);
        await deleteButton(page).click();
        await expect(
            page.getByRole('heading', { name: 'Račun je obrisan' }),
        ).toBeVisible();
        expect(deletions).toEqual([
            { token: 'other', hasOtherAccounts: false, gardenVersion: 'first' },
        ]);
    });

    test('reports expired or reused links before showing a destructive action', async ({
        page,
    }) => {
        await mockDeletionApi(page, {
            preview: (route) => route.fulfill({ status: 400 }),
        });
        await page.goto(fragment);
        await expect(page.getByText(/već je iskorištena/)).toBeVisible();
        await expect(deleteButton(page)).toHaveCount(0);
    });

    test('allows safe preview retries and explains the specific review blocker', async ({
        page,
    }) => {
        let offline = true;
        const error = 'Prije brisanja računa provjeri darove na čekanju.';
        await mockDeletionApi(page, {
            preview: (route) =>
                offline
                    ? route.abort('failed')
                    : route.fulfill({
                          status: 409,
                          json: { code: 'review', error },
                      }),
        });
        await page.goto(fragment);
        await expect(
            page.getByRole('heading', { name: 'Provjera nije uspjela' }),
        ).toBeVisible();
        await expect(deleteButton(page)).toHaveCount(0);
        offline = false;
        await page.getByRole('button', { name: 'Provjeri ponovno' }).click();
        await expect(page.getByText(error)).toBeVisible();
        await expect(
            page.getByRole('link', { name: 'Kontaktiraj podršku' }),
        ).toHaveAttribute('href', 'mailto:kontakt@gredice.com');
        await expect(deleteButton(page)).toHaveCount(0);
    });

    for (const reason of ['404', 'invalid success payload', 'lost response']) {
        test(`handles ${reason} without repeating or claiming deletion`, async ({
            page,
        }) => {
            const { previews, deletions } = await mockDeletionApi(page, {
                confirm: (route) => {
                    if (reason === '404') return route.fulfill({ status: 404 });
                    if (reason === 'lost response')
                        return route.abort('failed');
                    return route.fulfill({
                        json: { success: false, deletedUser: true },
                    });
                },
            });
            await page.goto(fragment);
            await deleteButton(page).click();
            await expect(
                page.getByRole('heading', {
                    name: 'Ne možemo potvrditi brisanje',
                }),
            ).toBeVisible();
            await expect(deleteButton(page)).toHaveCount(0);
            await page.getByRole('button', { name: 'Provjeri status' }).click();
            await expect(deleteButton(page)).toBeEnabled();
            expect(previews).toHaveLength(2);
            expect(deletions).toHaveLength(1);
        });
    }
});
