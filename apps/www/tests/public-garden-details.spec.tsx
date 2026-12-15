import { PublicChromeProvider } from '@gredice/ui/PublicChrome';
import { PublicGardenDetails } from '../app/vrtovi/PublicGardenDetails';
import { PublicGardenSummary } from '../app/vrtovi/PublicGardenSummary';
import { expect, test } from './component-fixtures';

const garden = {
    id: 72,
    name: 'Vrt na brijegu',
    createdAt: '2026-03-22T11:00:00Z',
    likeCount: 6,
    previewImage: null,
    previewImages: { day: null, night: null },
};
const scene = {
    ...garden,
    stacks: {
        '0': { '0': [{ id: 'grass', name: 'Block_Grass', rotation: 0 }] },
    },
    raisedBeds: [],
};

test.beforeEach(async ({ page }) => {
    await page.route('**/api/auth/current-claims**', (route) =>
        route.fulfill({ status: 401, json: {} }),
    );
    await page.route('**/api/public-environment/debug', (route) =>
        route.fulfill({ json: { enabled: false } }),
    );
    await page.route('**/api/data/weather/sky', (route) =>
        route.fulfill({
            json: { cloudy: 0, foggy: 0, rainy: 0, snowy: 0, thundery: 0 },
        }),
    );
});

for (const statsFirst of [true, false]) {
    test(`defer scene and visitor presence, open ${statsFirst ? 'statistics' : 'viewer'} first`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({
            width: statsFirst ? 390 : 1280,
            height: 850,
        });
        const requests: string[] = [];
        await page.route('**/api/gardens/72/public', (route) => {
            requests.push('scene');
            return route.fulfill({ json: scene });
        });
        await page.route('**/api/directories/entities/block**', (route) => {
            requests.push('blocks');
            return route.fulfill({
                json: {
                    items: [
                        {
                            information: { name: 'Block_Grass' },
                            attributes: {},
                            prices: { sunflowers: 12 },
                        },
                    ],
                    nextCursor: null,
                },
            });
        });
        await mount(
            <PublicChromeProvider>
                <PublicGardenDetails garden={garden}>
                    <h1>{garden.name}</h1>
                    <PublicGardenSummary
                        garden={garden}
                        activePlantCount={31}
                    />
                </PublicGardenDetails>
            </PublicChromeProvider>,
        );
        const open = page.getByRole('button', { name: 'Prikaži 3D vrt' });
        const stats = page.getByRole('button', { name: /Statistika vrta/ });
        const viewer = page.getByTestId('garden-scene');
        await expect(open).toBeVisible();
        await expect(page.getByText('31', { exact: true })).toBeVisible();
        await expect(viewer).toHaveCount(0);
        expect(requests).toEqual([]);
        if (statsFirst) {
            await stats.click();
            await expect(page.getByText('1 m²')).toBeVisible();
            await expect(viewer).toHaveCount(0);
        }
        await open.focus();
        await page.keyboard.press('Enter');
        await expect(viewer).toHaveAttribute('data-garden-id', '72');
        await expect(viewer).toHaveAttribute('data-has-presence', 'true');
        if (!statsFirst) {
            expect(requests).toEqual(['scene']);
            await stats.click();
        }
        await expect(page.getByText('1 m²')).toBeVisible();
        await expect(page.getByText(/^12\s*Suncokreti$/u)).toBeVisible();
        expect(requests).toEqual(['scene', 'blocks']);
    });
}

test('a scene revoked after preview stays unavailable until a successful retry', async ({
    mount,
    page,
}) => {
    let calls = 0;
    await page.route('**/api/gardens/72/public', (route) => {
        calls++;
        return calls === 1
            ? route.fulfill({
                  status: 404,
                  json: { error: 'Garden not found' },
              })
            : route.fulfill({ json: scene });
    });
    await mount(
        <PublicChromeProvider>
            <PublicGardenDetails garden={garden}>
                <h1>{garden.name}</h1>
            </PublicGardenDetails>
        </PublicChromeProvider>,
    );
    await page.getByRole('button', { name: 'Prikaži 3D vrt' }).click();
    await expect(page.getByRole('alert')).toContainText(
        'Vrt trenutno nije dostupan.',
    );
    await expect(page.getByTestId('garden-scene')).toHaveCount(0);
    expect(calls).toBe(1);
    await page.getByRole('button', { name: 'Pokušaj ponovno' }).click();
    await expect(page.getByTestId('garden-scene')).toBeVisible();
    expect(calls).toBe(2);
});
