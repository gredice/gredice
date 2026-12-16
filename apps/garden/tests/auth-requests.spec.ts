import { expect, type Page, test } from '@playwright/test';

async function observePreview(
    page: Page,
    providers: (string | number | Promise<string>)[],
) {
    const requests: string[] = [];
    let guest = false;
    await page.route('**/api/gredice/api/**', async (route) => {
        const path = new URL(route.request().url()).pathname.slice(
            '/api/gredice/api/'.length,
        );
        requests.push(path);
        if (path === 'auth/current-claims') {
            return guest
                ? route.fulfill({
                      json: {
                          id: 'guest',
                          isTemporary: true,
                          userName: 'Guest',
                      },
                  })
                : route.fulfill({
                      status: 401,
                      json: { error: 'Unauthorized' },
                  });
        }
        if (path === 'auth/last-login') {
            const provider = await providers.shift();
            return typeof provider === 'number'
                ? route.fulfill({ status: provider })
                : route.fulfill({ json: { provider } });
        }
        if (path === 'auth/temporary') {
            guest = true;
            return route.fulfill({ status: 201, json: {} });
        }
        if (path === 'data/weather/now') {
            return route.fulfill({ json: { temperature: 20, windSpeed: 0 } });
        }
        return route.fulfill({ json: { items: [], nextCursor: null } });
    });
    return requests;
}

test('cold preview loads one hint and weather, then resolves claims once per session', async ({
    page,
}) => {
    test.setTimeout(45_000);
    const requests = await observePreview(page, ['google']);
    await page.goto('/');
    await expect(page.getByRole('button', { name: /Google/ })).toContainText(
        'Zadnje korišteno',
    );
    await expect(page.locator('canvas').first()).toBeAttached({
        timeout: 15_000,
    });
    await expect.poll(() => requests).toContain('data/weather/now');
    await page.getByRole('button', { name: 'Nastavi kao gost' }).click();
    await expect.poll(() => requests).toContain('accounts/gardens');
    const beforeGuest = requests.slice(0, requests.indexOf('auth/temporary'));
    expect(
        beforeGuest.filter((path) => /^(accounts|users|gardens)\//.test(path)),
    ).toEqual([]);
    expect(requests.filter((path) => path.startsWith('auth/'))).toEqual([
        'auth/current-claims',
        'auth/last-login',
        'auth/temporary',
        'auth/current-claims',
    ]);
    expect(
        beforeGuest.filter((path) => path === 'data/weather/now'),
    ).toHaveLength(1);
});

test('2D preview retries a failed hint without requesting private data', async ({
    page,
}) => {
    const requests = await observePreview(page, [503, 'facebook']);
    await page.goto('/pregled-vrta');
    await expect(page.getByRole('button', { name: /Facebook/ })).toContainText(
        'Zadnje korišteno',
    );
    await expect(page.locator('[data-garden-renderer="2d"]')).toBeVisible();
    expect(
        requests.filter((path) => /^(accounts|users|gardens)\//.test(path)),
    ).toEqual([]);
    expect(requests.filter((path) => path.startsWith('auth/'))).toEqual([
        'auth/current-claims',
        'auth/last-login',
        'auth/last-login',
    ]);
});

test('closing the cross-app dialog reads a fresh hint for the next dialog', async ({
    page,
}) => {
    const oldHint = Promise.withResolvers<string>();
    const requests = await observePreview(page, [oldHint.promise, 'facebook']);
    await page.goto('/?prijava=1');
    await expect.poll(() => requests).toContain('auth/last-login');
    await expect(page.getByRole('button', { name: /Google/ })).toBeVisible();
    await page.getByRole('button', { name: 'Zatvori' }).click();
    await expect(page.getByRole('button', { name: /Facebook/ })).toContainText(
        'Zadnje korišteno',
    );
    const lateResponse = page.waitForResponse('**/api/auth/last-login');
    oldHint.resolve('google');
    await (await lateResponse).finished();
    await expect(
        page.getByRole('button', { name: /Google/ }),
    ).not.toContainText('Zadnje korišteno');
    expect(requests.filter((path) => path === 'auth/last-login')).toHaveLength(
        2,
    );
});
