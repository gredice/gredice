import { expect, test } from './fixtures';

for (const path of ['/korisnici', '/vrtovi']) {
    test(`browsing ${path} only requests a profile on activation`, async ({
        page,
    }) => {
        // The signed-in avatar doubles as a hydration signal and a stable
        // profile link even when there are no public gardens or rankings.
        await page.route('**/api/gredice/api/auth/current-claims**', (route) =>
            route.fulfill({
                json: {
                    id: 'test-user',
                    publicId: 'u_test-user',
                    displayName: 'Ana Test',
                    userName: 'ana@example.com',
                    role: 'user',
                },
            }),
        );
        const requests: string[] = [];
        page.on('request', (request) => {
            const { pathname } = new URL(request.url());
            if (pathname.startsWith('/korisnici/')) {
                requests.push(pathname);
            }
        });

        await page.goto(path, { waitUntil: 'domcontentloaded' });
        const avatar = page
            .locator('header')
            .getByRole('link', { name: /Otvori profil: Ana Test/ });
        await expect(avatar).toHaveAttribute('href', '/korisnici/u_test-user');
        await avatar.hover();

        // Wait for the streamed leaderboard to replace its loading state.
        await expect(page.locator('main h1')).toHaveText(
            path === '/korisnici' ? 'Vrtlari koji rastu zajedno' : 'Vrtovi',
        );
        const profiles = page.locator('main a[href^="/korisnici/"]');
        if (await profiles.count()) {
            await profiles.first().hover();
            await profiles.last().scrollIntoViewIfNeeded();
        }
        await avatar.focus();
        await expect(avatar).toBeFocused();
        // Give the production router time to schedule viewport and hover work.
        await page.waitForTimeout(750);
        expect(requests).toEqual([]);

        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(/\/korisnici\/u_test-user$/u);
        expect(requests).toEqual(['/korisnici/u_test-user']);
    });
}
