import { expect, test } from '@playwright/experimental-ct-react';
import type { Locator } from '@playwright/test';
import { OverviewModalStory } from './OverviewModalStory';

const grassInk = 'rgb(22, 59, 6)';

// The narrowest places the overview shows the daily reward (#5930).
const layouts = [
    // The overview is a bottom sheet on phones.
    { name: 'a 320 px phone', width: 320, height: 720 },
    // From md it is a card as wide as the screen with its navigation
    // beside the section, so the section is narrowest at 768 px.
    { name: 'the narrowest overview card at md', width: 768, height: 900 },
    // From xl the card is 60% of the screen, 768 px again at 1280 px.
    { name: 'the narrowest overview card at xl', width: 1280, height: 900 },
] as const;

async function readBox(locator: Locator, name: string) {
    const box = await locator.boundingBox();
    if (!box) {
        throw new Error(`Expected ${name} to be laid out`);
    }
    return box;
}

function expectInside(
    inner: { x: number; y: number; width: number; height: number },
    outer: { x: number; y: number; width: number; height: number },
    message: string,
) {
    expect(inner.x, `${message}: left`).toBeGreaterThanOrEqual(outer.x - 0.5);
    expect(inner.y, `${message}: top`).toBeGreaterThanOrEqual(outer.y - 0.5);
    expect(inner.x + inner.width, `${message}: right`).toBeLessThanOrEqual(
        outer.x + outer.width + 0.5,
    );
    expect(inner.y + inner.height, `${message}: bottom`).toBeLessThanOrEqual(
        outer.y + outer.height + 0.5,
    );
}

for (const theme of ['light', 'dark'] as const) {
    for (const layout of layouts) {
        test(`the daily reward claim label stays on one line on ${layout.name} in the ${theme} theme`, async ({
            mount,
            page,
        }) => {
            await page.setViewportSize({
                width: layout.width,
                height: layout.height,
            });
            // The sheet and the card open without sliding, so their boxes
            // are read at rest.
            await page.emulateMedia({ reducedMotion: 'reduce' });
            if (theme === 'dark') {
                await page.evaluate(() =>
                    document.documentElement.classList.add('dark'),
                );
            }
            await mount(
                <OverviewModalStory dailyRewardDay={3} section="suncokreti" />,
            );

            const dialog = page.getByRole('dialog', { name: 'Profil' });
            const label = dialog.getByText('Preuzmi', { exact: true });
            await expect(label).toBeVisible();
            const html = page.locator('html');
            if (theme === 'dark') {
                await expect(html).toHaveClass(/\bdark\b/);
            } else {
                await expect(html).not.toHaveClass(/\bdark\b/);
            }

            // One line box for the whole word, and nothing cut off.
            const lines = await label.evaluate((element) => {
                const range = document.createRange();
                range.selectNodeContents(element);
                return range.getClientRects().length;
            });
            expect(lines).toBe(1);
            const clipped = await label.evaluate(
                (element) => element.scrollWidth > element.clientWidth,
            );
            expect(clipped).toBe(false);
            await expect(label).toHaveCSS('color', grassInk);

            // The label stays in its 44 px candy button, and the button in
            // the daily reward section of the card, under the day tiles.
            const button = label.locator('xpath=ancestor::button[1]');
            const section = dialog.locator('[data-daily-reward-overview]');
            const [labelBox, buttonBox, sectionBox, dialogBox] =
                await Promise.all([
                    readBox(label, 'the label'),
                    readBox(button, 'the claim button'),
                    readBox(section, 'the daily reward section'),
                    readBox(dialog, 'the overview'),
                ]);
            expectInside(labelBox, buttonBox, 'label in its button');
            expectInside(buttonBox, sectionBox, 'button in its section');
            expect(sectionBox.x).toBeGreaterThanOrEqual(dialogBox.x);
            expect(sectionBox.x + sectionBox.width).toBeLessThanOrEqual(
                dialogBox.x + dialogBox.width,
            );
            expect(buttonBox.height).toBeGreaterThanOrEqual(44);
            await expect(button).toBeEnabled();

            const tiles = section.locator('[data-daily-reward-day]');
            await expect(tiles).toHaveCount(7);
            const lastTileBox = await readBox(tiles.last(), 'the last tile');
            expect(buttonBox.y).toBeGreaterThanOrEqual(
                lastTileBox.y + lastTileBox.height,
            );
            await expect(
                section.locator('[data-daily-reward-day="3"]'),
            ).toHaveAttribute('data-tone', 'grass');
        });
    }
}

test('the daily reward tiles follow the width of the card, not the screen', async ({
    mount,
    page,
}) => {
    // Tiles in the first row. The modal swaps between the sheet and the card
    // as the screen changes, so the count is polled until it settles.
    const columns = () =>
        page.locator('[data-daily-reward-day]').evaluateAll((elements) => {
            const tops = elements.map((element) =>
                Math.round(element.getBoundingClientRect().top),
            );
            return tops.filter((top) => top === tops[0]).length;
        });

    await page.setViewportSize({ width: 768, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mount(<OverviewModalStory dailyRewardDay={3} section="suncokreti" />);
    await expect(page.locator('[data-daily-reward-day]')).toHaveCount(7);

    // The narrow md card has room for four a row, a wide one for all seven.
    await expect.poll(columns).toBe(4);
    await page.setViewportSize({ width: 1920, height: 900 });
    await expect.poll(columns).toBe(7);
    await page.setViewportSize({ width: 320, height: 900 });
    await expect.poll(columns).toBe(4);
});

test('the claim button claims the reward and waits on one line', async ({
    mount,
    page,
}) => {
    let releaseClaim: () => void = () => undefined;
    const claimHeld = new Promise<void>((resolve) => {
        releaseClaim = resolve;
    });
    let claims = 0;
    let rewardReads = 0;
    await page.route(
        /\/api\/gredice\/api\/accounts\/current(?:\/sunflowers(?:\/daily)?)?(?:\?|$)/,
        async (route) => {
            const { pathname } = new URL(route.request().url());
            if (pathname.endsWith('/daily')) {
                if (route.request().method() === 'POST') {
                    claims += 1;
                    await claimHeld;
                } else {
                    rewardReads += 1;
                }
                return route.fulfill({
                    json: {
                        canClaim: false,
                        current: { amount: 15, day: 3 },
                        expiresAt: '2026-12-02T23:00:00.000Z',
                        next: { amount: 20, day: 4 },
                        streak: [5, 10, 15].map((amount, index) => ({
                            amount,
                            claimedAt: '2026-12-01T08:00:00.000Z',
                            day: index + 1,
                        })),
                    },
                });
            }
            if (pathname.endsWith('/sunflowers')) {
                return route.fulfill({
                    json: { amount: 9049, items: [], nextCursor: null },
                });
            }
            return route.fulfill({
                json: { id: 'test-account', name: 'Test Account' },
            });
        },
    );
    await page.setViewportSize({ width: 320, height: 720 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mount(<OverviewModalStory dailyRewardDay={3} section="suncokreti" />);

    const section = page.locator('[data-daily-reward-overview]');
    // The only button of the section; its name follows the label.
    const button = section.getByRole('button');
    await expect(button).toHaveAccessibleName(/^Preuzmi \+15/);
    await button.click();

    const pending = section.getByText('Preuzimam...', { exact: true });
    await expect(pending).toBeVisible();
    await expect(button).toBeDisabled();
    await expect(button).toHaveAttribute('aria-busy', 'true');
    expect(
        await pending.evaluate((element) => {
            const range = document.createRange();
            range.selectNodeContents(element);
            return range.getClientRects().length;
        }),
    ).toBe(1);

    releaseClaim();
    await expect(section.getByRole('button')).toHaveCount(0);
    await expect(
        section.locator('[data-daily-reward-day="3"]'),
    ).toHaveAttribute('data-tone', 'sunflower');
    expect(claims).toBe(1);
    expect(rewardReads).toBe(0);
});
