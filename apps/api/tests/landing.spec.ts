import { expect, test } from '@playwright/test';
import { installCiOptimizerFixtures } from '../../../scripts/blob-test-fixtures.mjs';

test.beforeEach(async ({ context }) => {
    await installCiOptimizerFixtures(context);
});

test('identifies the canonical Gredice API documentation', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle('Gredice API Documentation');
    await expect(
        page.getByRole('heading', {
            level: 1,
            name: 'Gredice API Documentation',
        }),
    ).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        'href',
        'https://api.gredice.com/',
    );
});

test('allows crawlers to reach the API documentation homepage', async ({
    request,
}) => {
    const response = await request.get('/robots.txt');
    expect(response.ok()).toBe(true);
    expect(await response.text()).toMatch(
        /User-Agent: \*\r?\nAllow: \/\$\r?\nAllow: \/_next\/static\/\r?\nDisallow: \//iu,
    );
});

test('keeps the API header inside mobile safe areas', async ({
    page,
    request,
}) => {
    const safeArea = { bottom: 24, left: 12, right: 12, top: 32 };
    await page.setViewportSize({ height: 844, width: 390 });
    const session = await page.context().newCDPSession(page);
    await session.send('Emulation.setSafeAreaInsetsOverride', {
        insets: {
            bottom: safeArea.bottom,
            bottomMax: safeArea.bottom,
            left: safeArea.left,
            leftMax: safeArea.left,
            right: safeArea.right,
            rightMax: safeArea.right,
            top: safeArea.top,
            topMax: safeArea.top,
        },
    });

    await page.goto('/');

    await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
        'content',
        /viewport-fit=cover/u,
    );
    const logoBounds = await page
        .getByRole('img', { name: 'Gredice Logotype' })
        .boundingBox();
    expect(logoBounds).not.toBeNull();
    expect(logoBounds?.x).toBeGreaterThanOrEqual(safeArea.left);
    expect(logoBounds?.y).toBeGreaterThanOrEqual(safeArea.top);
    expect((logoBounds?.x ?? 0) + (logoBounds?.width ?? 0)).toBeLessThanOrEqual(
        390 - safeArea.right,
    );

    const firstApiLinkBounds = await page
        .locator('a[href="/test"]')
        .boundingBox();
    expect(firstApiLinkBounds).not.toBeNull();
    expect(firstApiLinkBounds?.x).toBeGreaterThanOrEqual(safeArea.left + 16);

    await page.goto('/docs/auth');
    await expect(page.getByTestId('api-reference')).toHaveCSS(
        '--scalar-custom-header-height',
        `calc(62px + ${safeArea.top}px)`,
    );

    const manifestResponse = await request.get('/manifest.json');
    expect(manifestResponse.ok()).toBe(true);
    const manifest = await manifestResponse.json();
    expect(manifest).toMatchObject({
        background_color: '#111111',
        display: 'minimal-ui',
        start_url: '/',
        theme_color: '#111111',
    });
});

test('links to the Gredice MCP server docs and test console', async ({
    page,
}) => {
    await page.goto('/');
    await expect(
        page.getByRole('link', { name: 'Gredice MCP server' }),
    ).toHaveAttribute('href', 'https://www.gredice.com/mcp');
    await expect(page.locator('a[href="/test"]')).toContainText('/api/mcp');
});

test('serves MCP test console', async ({ page }) => {
    await page.goto('/test');
    await expect(
        page.getByRole('heading', {
            name: 'Gredice MCP docs and test console',
        }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: /public read tool/ }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: /authenticated read tool/ }),
    ).toBeVisible();
});

test('MCP console keeps the draft and allows one explicit retry after a failed request', async ({
    page,
}) => {
    const calls: string[] = [];
    const pending = Promise.withResolvers<void>();
    await page.route('**/api/mcp', async (route) => {
        calls.push(route.request().postData() ?? '');
        if (calls.length === 1) {
            await pending.promise;
            await route.fulfill({
                status: 503,
                json: { error: 'Unavailable' },
            });
        } else {
            await route.fulfill({ status: 200, json: { result: 'Recovered' } });
        }
    });

    await page.goto('/test');
    const body = page.getByLabel('JSON request body');
    const form = page.getByRole('form', { name: 'Run MCP request' });
    const account = page.getByLabel('Account ID');
    await account.fill('42');
    await account.press('Enter');
    await body.fill('[]');
    await form.getByRole('button', { name: 'Run' }).click();
    await expect(body).toHaveAccessibleDescription(
        'Request body must be a JSON object.',
    );
    expect(calls).toHaveLength(0);

    const draft = '{"method":"tools/list"}';
    await body.fill(draft);
    await form.getByRole('button', { name: 'Run' }).click();
    await expect(page.getByRole('status')).toHaveText('Running request');
    await expect(body).toBeDisabled();
    await expect(account).toBeDisabled();
    await expect(form.getByRole('button')).toBeDisabled();
    await form.evaluate((element) => {
        if (element instanceof HTMLFormElement) element.requestSubmit();
    });
    pending.resolve();
    const failure = page.getByRole('alert').filter({ hasText: 'HTTP 503' });
    await expect(failure).toBeVisible();
    await expect(body).toHaveValue(draft);
    await form.getByRole('button', { name: 'Retry' }).press('Enter');
    await expect(page.getByRole('status')).toHaveText('Received HTTP 200');
    await expect(failure).toHaveCount(0);
    await expect(body).toBeEnabled();
    expect(calls).toEqual([draft, draft]);
});
