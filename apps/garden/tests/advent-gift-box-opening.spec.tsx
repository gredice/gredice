import { expect, test } from '@playwright/experimental-ct-react';
import { GiftBoxModalFixture } from './GiftBoxModalFixture';

test('a placed gift selected in the 2D garden opens only after the server unlocks it', async ({
    mount,
    page,
}) => {
    // The device already says January. The API still says it is December.
    await page.clock.setFixedTime(new Date('2027-01-02T00:00:00Z'));
    const unlocksAt = '2026-12-24T23:00:00.000Z';
    let status = 'locked';
    let openings = 0;
    await page.route('**/api/**', async (route) => {
        const request = route.request();
        const path = new URL(request.url()).pathname.replace(
            /^\/api\/gredice(?=\/api\/)/u,
            '',
        );
        if (path === '/api/gardens/1/blocks/advent-test-gift/open-gift-box') {
            if (request.method() === 'GET') {
                return route.fulfill({
                    json: {
                        status,
                        unlocksAt,
                        timeZone: 'Europe/Zagreb',
                        serverTime:
                            status === 'locked'
                                ? '2026-12-01T10:00:00.000Z'
                                : unlocksAt,
                    },
                });
            }
            expect(request.method()).toBe('POST');
            expect(status).toBe('available');
            openings += 1;
            return route.fulfill({
                json: {
                    reward: {
                        entityId: '42',
                        entityTypeName: 'operation',
                        kind: 'operation',
                        title: 'Priprema gredice',
                    },
                },
            });
        }
        if (path === '/api/gardens/selected') {
            return route.fulfill({
                json: { id: 1, name: 'Testni vrt', raisedBeds: [], stacks: {} },
            });
        }
        return route.fulfill({ json: [] });
    });
    await mount(<GiftBoxModalFixture />);

    const placedGift = page.getByRole('button', {
        name: 'Pregledaj poklon kutiju',
    });
    const dialog = page.getByRole('dialog', { name: 'Poklon kutija' });
    const openGift = dialog.getByRole('button', { name: 'Otvori poklon' });
    await placedGift.click();
    const unlockDate = dialog.locator('time');
    await expect(unlockDate).toHaveAttribute('datetime', unlocksAt);
    await expect(unlockDate).toHaveText(/25\. prosinca.*00:00/u);
    await expect(openGift).toBeDisabled();
    expect(openings).toBe(0);

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    status = 'available';
    await placedGift.click();
    await expect(openGift).toBeEnabled();
    await openGift.click();
    await expect(dialog.getByText('Priprema gredice')).toBeVisible();
    await expect(
        dialog.getByText('Poklon je dodan u tvoj ruksak.'),
    ).toBeVisible();
    expect(openings).toBe(1);
});
