import { expect, test } from '@playwright/experimental-ct-react';
import { AdventDateSimulationFixture } from './AdventDateSimulationFixture';

test('opens an isolated simulated day and resets to live discovery with no simulated progress', async ({
    mount,
    page,
}) => {
    const requests: string[] = [];
    await page.route('**/api/**', async (route) => {
        const request = route.request();
        const path = new URL(request.url()).pathname.replace(
            /^\/api\/gredice(?=\/api\/)/u,
            '',
        );
        requests.push(`${request.method()} ${path}`);
        if (path === '/api/occasions/advent/active') {
            await route.fulfill({ json: { campaign: null } });
            return;
        }
        await route.abort();
    });

    await mount(<AdventDateSimulationFixture />);
    const preview = page.getByRole('button', {
        name: 'Adventski kalendar · simulacija',
    });
    const calendar = page.getByRole('dialog', {
        name: 'Adventski kalendar · simulacija',
    });
    const available = calendar.getByRole('button', {
        name: 'Dan 12 – danas, dostupno za otvaranje',
    });

    await preview.click();
    await available.click();
    await expect(
        calendar.getByText('Ogledna nagrada za provjeru kalendara.'),
    ).toBeVisible();
    await calendar.getByRole('button', { name: 'Natrag na kalendar' }).click();
    await expect(
        calendar.getByRole('button', { name: 'Dan 12 – danas, otvoreno' }),
    ).toBeVisible();
    expect(requests).toEqual([]);

    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Reset time' }).click();
    await expect(preview).toHaveCount(0);
    await expect
        .poll(() => requests)
        .toEqual(['GET /api/occasions/advent/active']);

    await page.getByRole('button', { name: 'Freeze time' }).click();
    await preview.click();
    await expect(available).toBeVisible();
    expect(requests).toEqual(['GET /api/occasions/advent/active']);
});
