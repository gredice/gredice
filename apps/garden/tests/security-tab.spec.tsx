import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { settleMotion } from './motionTestSupport';
import { SecurityTabStory } from './SecurityTabStory';

const path = '**/api/accounts/delete-request*';
const account = {
    email: 'user@example.com',
    accountLabel: '#1234abcd',
    gardenNames: ['Moj vrt', 'Vrt na brdu'],
    hasOtherAccounts: false,
};
const send = 'Pošalji poveznicu';
const start = 'Zatraži brisanje računa';

async function openReview(page: Page) {
    await settleMotion(page.getByRole('dialog', { name: 'Postavke' }));
    await page.getByRole('button', { name: start }).click();
    const dialog = page.getByRole('dialog', { name: 'Brisanje računa' });
    await settleMotion(dialog);
    return dialog;
}

for (const mobile of [false, true]) {
    test(`reviews and requests deletion in ${mobile ? 'dark mobile' : 'desktop'} settings`, async ({
        mount,
        page,
    }) => {
        if (mobile) {
            await page.setViewportSize({ width: 360, height: 640 });
            await page.emulateMedia({ reducedMotion: 'reduce' });
            await page.evaluate(() =>
                document.documentElement.classList.add('dark'),
            );
        }
        const checks: (string | null)[] = [];
        const posts: unknown[] = [];
        const pending = Promise.withResolvers<void>();
        await page.route(path, async (route) => {
            const req = route.request();
            if (req.method() === 'GET') {
                expect(new URL(req.url()).searchParams.has('accountId')).toBe(
                    false,
                );
                checks.push(
                    await req.headerValue('x-gredice-expected-account-id'),
                );
                return route.fulfill({ json: account });
            }
            posts.push(req.postDataJSON());
            await pending.promise;
            return route.fulfill({ json: { success: true } });
        });
        await mount(<SecurityTabStory />);
        expect(checks).toEqual([]);
        const dialog = await openReview(page);
        await expect(dialog).toContainText('Vrt na brdu');
        await expect(dialog).toContainText(account.accountLabel);
        await expect(dialog).toContainText('podatke za prijavu');
        await expect(dialog).toContainText(account.email);
        expect(
            await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
        ).toBe(true);
        await dialog.getByRole('button', { name: 'Odustani' }).click();
        await expect(dialog).toBeHidden();
        expect(posts).toEqual([]);
        await openReview(page);
        await dialog.getByRole('button', { name: send }).click();
        await expect(
            dialog.getByRole('button', { name: /Šaljemo poveznicu/ }),
        ).toBeDisabled();
        await expect(
            dialog.getByRole('button', { name: 'Odustani' }),
        ).toBeDisabled();
        pending.resolve();
        const status = dialog.getByRole('status');
        await expect(status).toContainText('Provjeri email');
        await expect(status).toContainText('72 sata');
        await expect(dialog.getByRole('button', { name: send })).toHaveCount(0);
        await dialog.getByRole('button', { name: 'U redu' }).click();
        await expect(dialog).toBeHidden();
        expect(checks).toEqual(['account-a', 'account-a']);
        expect(posts).toEqual([{ accountId: 'account-a' }]);
    });
}

test('requests login methods without putting the user ID in the URL', async ({
    mount,
    page,
}) => {
    const paths: string[] = [];
    await page.route('**/api/users/*/logins*', (route) => {
        expect(route.request().headers()['x-gredice-expected-user-id']).toBe(
            'user-id',
        );
        const url = new URL(route.request().url());
        paths.push(url.pathname + url.search);
        return route.fulfill({
            json: url.searchParams.has('cursor')
                ? { items: [{ provider: 'password' }], nextCursor: null }
                : { items: [{ provider: 'google' }], nextCursor: 'next' },
        });
    });
    await mount(<SecurityTabStory fetchLogins />);
    await expect(
        page.getByRole('button', { name: 'Promijeni zaporku' }),
    ).toBeVisible();
    expect(paths).toEqual([
        '/api/gredice/api/users/current/logins',
        '/api/gredice/api/users/current/logins?cursor=next',
    ]);
});

test('hides deletion for a temporary user', async ({ mount, page }) => {
    await mount(<SecurityTabStory guest />);
    await expect(
        page.getByRole('heading', { name: 'Sigurnost' }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: start })).toHaveCount(0);
});

test('directs a shared account to support without offering a request', async ({
    mount,
    page,
}) => {
    await page.route(path, (route) =>
        route.fulfill({
            status: 409,
            json: {
                code: 'shared',
                error: 'Na ovom je računu više korisnika.',
            },
        }),
    );
    await mount(<SecurityTabStory />);
    const dialog = await openReview(page);
    await expect(dialog.getByRole('alert')).toContainText('više korisnika');
    await expect(dialog.getByRole('link')).toHaveAttribute(
        'href',
        'mailto:kontakt@gredice.com',
    );
    await expect(dialog.getByRole('button', { name: send })).toHaveCount(0);
});

test('a late payment review replaces the send action with support', async ({
    mount,
    page,
}) => {
    await page.route(path, (route) =>
        route.request().method() === 'GET'
            ? route.fulfill({ json: account })
            : route.fulfill({
                  status: 409,
                  json: {
                      code: 'review',
                      error: 'Prije brisanja računa trebamo provjeriti uplate.',
                  },
              }),
    );
    await mount(<SecurityTabStory />);
    const dialog = await openReview(page);
    await dialog.getByRole('button', { name: send }).click();
    await expect(dialog.getByRole('alert')).toContainText('provjeriti uplate');
    await expect(
        dialog.getByRole('link', { name: 'Javi se podršci' }),
    ).toBeVisible();
    await expect(dialog.getByRole('button', { name: send })).toHaveCount(0);
});

test('retries failures only on demand and handles a changed account on send', async ({
    mount,
    page,
}) => {
    let calls = 0;
    await page.route(path, async (route) => {
        calls++;
        if (calls === 1 || calls === 3) return route.fulfill({ status: 503 });
        if (route.request().method() === 'GET') {
            return route.fulfill({
                json: { ...account, hasOtherAccounts: true },
            });
        }
        return route.fulfill({
            status: 409,
            json: { code: 'changed', error: 'Račun se promijenio.' },
        });
    });
    await mount(<SecurityTabStory />);
    const dialog = await openReview(page);
    await dialog.getByRole('button', { name: 'Pokušaj ponovno' }).click();
    await expect(dialog).toContainText('pristup drugim računima');
    await dialog.getByRole('button', { name: send }).click();
    await expect(dialog.getByRole('alert')).toContainText(
        'Provjeri svoju poštu',
    );
    await dialog.getByRole('button', { name: send }).click();
    await expect(dialog.getByRole('alert')).toContainText(
        'Račun se promijenio.',
    );
    await expect(dialog.getByRole('button', { name: send })).toHaveCount(0);
    expect(calls).toBe(4);
});

test('switching garden accounts closes an open preview and requires a fresh check', async ({
    mount,
    page,
}) => {
    const checks: (string | null)[] = [];
    await page.route(path, async (route) => {
        checks.push(
            await route.request().headerValue('x-gredice-expected-account-id'),
        );
        return route.fulfill({ json: account });
    });
    const component = await mount(<SecurityTabStory />);
    const dialog = await openReview(page);
    await expect(dialog).toContainText('Moj vrt');
    await component.update(<SecurityTabStory accountId="account-b" />);
    await expect(dialog).toBeHidden();
    await openReview(page);
    await expect(dialog).toContainText('Moj vrt');
    expect(checks).toEqual(['account-a', 'account-b']);
});
