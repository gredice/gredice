import { expect, test } from '@playwright/experimental-ct-react';
import type { Locator } from '@playwright/test';
import {
    SunflowerPackagesPanelStory,
    SunflowersHudLoadingStory,
    SunflowersHudStory,
    SunflowersPendingDetailsStory,
} from './SunflowersHudStory';

async function expectTagCenteredOnTopEdge(card: Locator) {
    const [cardBox, tagBox] = await Promise.all([
        card.boundingBox(),
        card.locator('[data-package-tag]').boundingBox(),
    ]);
    if (!cardBox || !tagBox) {
        throw new Error('Expected the package card and tag to be visible.');
    }

    const cardCenterX = cardBox.x + cardBox.width / 2;
    const tagCenterX = tagBox.x + tagBox.width / 2;
    const tagCenterY = tagBox.y + tagBox.height / 2;

    expect(Math.abs(tagCenterX - cardCenterX)).toBeLessThanOrEqual(1);
    expect(Math.abs(tagCenterY - cardBox.y)).toBeLessThanOrEqual(1);
}

test.describe('Sunflowers HUD', () => {
    test('offers the daily reward without auto-opening or claiming it', async ({
        mount,
        page,
    }) => {
        let claims = 0;
        await page.route('**/accounts/current/sunflowers/daily', (route) => {
            if (route.request().method() === 'POST') claims += 1;
            return route.fulfill({
                json: {
                    canClaim: claims === 0,
                    current: { amount: 5, day: 1 },
                    next: { amount: 10, day: 2 },
                    streak: [],
                },
            });
        });
        await page.route('**/accounts/current', (route) =>
            route.fulfill({
                json: {
                    id: 'test-account',
                    name: 'Test Account',
                    sunflowers: { amount: 9039, history: [], nextCursor: null },
                },
            }),
        );
        await page.route('**/accounts/current/sunflowers', (route) =>
            route.fulfill({
                json: { amount: 9039, items: [], nextCursor: null },
            }),
        );
        await mount(
            <SunflowersHudStory dailyRewardClaimable cartSunflowers={0} />,
        );

        const hud = page.locator('[data-sunflowers-hud-target]');
        const claim = page.getByRole('button', {
            name: 'Preuzmi dnevnu nagradu',
        });
        await expect(hud).toHaveAccessibleName(/Dnevna nagrada dostupna \+5/u);
        await expect(claim).toHaveCount(0);
        await expect(page.getByRole('dialog')).toHaveCount(0);
        expect(claims).toBe(0);

        await hud.click();
        await claim.click();
        await expect(
            page.getByText('Dnevna nagrada je preuzeta.'),
        ).toBeVisible();
        await expect(hud).toHaveAccessibleName(/Suncokret 9\.039/u);
        await expect(claim).toHaveCount(0);
        expect(claims).toBe(1);
    });

    test('keeps the HUD visible with an amount skeleton while the account loads', async ({
        mount,
        page,
    }) => {
        await mount(<SunflowersHudLoadingStory />);

        const hud = page.locator('[data-sunflowers-hud-target]');
        await expect(hud).toBeVisible();
        await expect(hud).toHaveAttribute('aria-busy', 'true');
        await expect(
            page.locator('[data-sunflowers-hud-amount-skeleton="true"]'),
        ).toBeVisible();
        await expect(hud).toHaveAccessibleName(
            /Suncokret Učitavanje broja suncokreta/u,
        );
    });

    test('deducts sunflower cart total and shows the cart indicator', async ({
        mount,
        page,
    }) => {
        await mount(<SunflowersHudStory />);

        const hud = page.locator('[data-sunflowers-hud-target]');
        await expect(hud).toContainText(/[\u2212-]1\.436/u);
        await expect(
            page.locator('[data-sunflowers-cart-indicator]'),
        ).toBeVisible();
    });

    test('shows pending cart amount in sunflower details', async ({
        mount,
        page,
    }) => {
        await mount(<SunflowersPendingDetailsStory />);

        await expect(page.getByText('U košari')).toBeVisible();
        await expect(page.getByText(/[\u2212-]10\.470/u)).toBeVisible();
    });

    test('shows tutorial reward history as a known activity', async ({
        mount,
        page,
    }) => {
        await mount(
            <SunflowersPendingDetailsStory
                cartSunflowers={0}
                history={[
                    {
                        amount: 25,
                        createdAt: '2026-06-12T08:00:00.000Z',
                        id: 1,
                        reason: 'tutorial:open-cart',
                    },
                ]}
            />,
        );

        await expect(page.getByText('Zadaci za novi vrt')).toBeVisible();
        await expect(page.getByText('+25')).toBeVisible();
        await expect(page.getByText('Nepoznato')).toHaveCount(0);
    });

    test('loads bundled recycling artwork for both history formats', async ({
        mount,
        page,
    }) => {
        await page.route(
            'https://vrt.gredice.com/assets/textures/**',
            (route) => route.abort(),
        );
        await mount(
            <SunflowersPendingDetailsStory
                cartSunflowers={0}
                history={['recycle:Bush', 'gardenBlock:1:recycle:2'].map(
                    (reason, index) => ({
                        amount: 25,
                        createdAt: '2026-10-13T08:00:00.000Z',
                        id: index + 1,
                        reason,
                    }),
                )}
            />,
        );

        await expect(page.getByText('Recikliranje bloka')).toHaveCount(2);
        const artwork = page.locator('image[href*="recycle"]');
        await expect(artwork).toHaveCount(2);
        const sources = await artwork.evaluateAll(async (nodes) =>
            Promise.all(
                nodes.map(async (node) => {
                    const image = new Image();
                    image.src = node.getAttribute('href') ?? '';
                    await image.decode();
                    return image.src;
                }),
            ),
        );
        expect(sources[0]).toBe(sources[1]);
        expect(new URL(sources[0]).origin).toBe(new URL(page.url()).origin);
    });

    for (const reason of [
        'refund:raisedBedField:1:0:100',
        'refund:selectedRaisedBedPlanting:1',
    ]) {
        test(`describes five canceled sowing refunds for ${reason}`, async ({
            mount,
            page,
        }) => {
            await page.setViewportSize({ width: 500, height: 1280 });
            await mount(
                <SunflowersPendingDetailsStory
                    cartSunflowers={0}
                    history={Array.from({ length: 5 }, (_, index) => ({
                        amount: 2990,
                        createdAt: '2026-10-13T08:00:00.000Z',
                        id: index + 1,
                        reason: `${reason}${index}`,
                    }))}
                />,
            );

            await expect(
                page.getByText('Povrat za otkazano sijanje', { exact: true }),
            ).toBeVisible();
            await expect(page.getByText('x5', { exact: true })).toBeVisible();
            await expect(
                page.getByText('+14.950', { exact: true }),
            ).toBeVisible();
            await expect(page.getByText('Nepoznato')).toHaveCount(0);
            await expect(page.locator('image[href*="refund"]')).toHaveCount(1);
        });
    }

    test('keeps equal-value refunds for different reasons in separate groups', async ({
        mount,
        page,
    }) => {
        await mount(
            <SunflowersPendingDetailsStory
                cartSunflowers={0}
                history={[
                    'refund:raisedBedField:1:0:100',
                    'refund:raisedBedField:1:1:101',
                    'refund:selectedRaisedBedPlanting:1',
                    'refund:selectedRaisedBedPlanting:2',
                    'refund:operation:1',
                    'refund:not-sprouted:planting:1',
                ].map((reason, index) => ({
                    amount: 200,
                    createdAt: '2026-10-13T08:00:00.000Z',
                    id: index + 1,
                    reason,
                }))}
            />,
        );

        await expect(page.getByText('Povrat za otkazano sijanje')).toHaveCount(
            2,
        );
        await expect(
            page.getByText('Povrat sredstava za radnju'),
        ).toBeVisible();
        await expect(
            page.getByText('Povrat za neproklijalu biljku'),
        ).toBeVisible();
        await expect(page.getByText('x2', { exact: true })).toHaveCount(2);
        await expect(page.getByText('+400', { exact: true })).toHaveCount(2);
        await expect(page.getByText('+200', { exact: true })).toHaveCount(2);
        await expect(page.getByText('Nepoznato')).toHaveCount(0);
        await expect(page.locator('image[href*="refund"]')).toHaveCount(4);
    });

    for (const reason of ['refund', 'refund:other:1']) {
        test(`identifies an unrecognized refund as a refund for ${reason}`, async ({
            mount,
            page,
        }) => {
            await mount(
                <SunflowersPendingDetailsStory
                    cartSunflowers={0}
                    history={[
                        {
                            amount: 200,
                            createdAt: '2026-10-13T08:00:00.000Z',
                            id: 1,
                            reason,
                        },
                    ]}
                />,
            );

            await expect(
                page.getByText('Povrat sredstava', { exact: true }),
            ).toBeVisible();
            await expect(page.getByText('Nepoznato')).toHaveCount(0);
            await expect(page.locator('image[href*="refund"]')).toHaveCount(1);
        });
    }

    test('keeps grouped spending and earned amounts beside the new artwork', async ({
        mount,
        page,
    }) => {
        await mount(
            <SunflowersPendingDetailsStory
                cartSunflowers={0}
                history={[
                    {
                        id: 1,
                        amount: -3000,
                        createdAt: '2026-09-17T08:00:00.000Z',
                        reason: 'shoppingCart:1',
                    },
                    {
                        id: 2,
                        amount: -3000,
                        createdAt: '2026-09-17T08:00:00.000Z',
                        reason: 'shoppingCart:2',
                    },
                    {
                        id: 3,
                        amount: 200,
                        createdAt: '2026-09-17T08:00:00.000Z',
                        reason: 'refund:operation:1',
                    },
                    {
                        id: 4,
                        amount: 1000,
                        createdAt: '2026-09-17T08:00:00.000Z',
                        reason: 'birthday:2026',
                    },
                ]}
            />,
        );
        await expect(page.getByText('Kupnja')).toBeVisible();
        await expect(page.getByText('x2')).toBeVisible();
        await expect(page.getByText(/[\u2212-]6\.000/u)).toBeVisible();
        await expect(page.getByText('+200', { exact: true })).toBeVisible();
        await expect(page.getByText('+1.000', { exact: true })).toBeVisible();
        await expect(page.locator('image[href*="refund"]')).toHaveCount(1);
        await expect(page.locator('image[href*="birthday"]')).toHaveCount(1);
    });

    test('shows sunflower packages and master upsell in the purchase panel', async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width: 1200, height: 900 });
        await mount(<SunflowerPackagesPanelStory />);

        await expect(page.getByText('Početna ponuda')).toHaveCount(0);
        await expect(
            page.getByText('Puna gredica', { exact: true }),
        ).toBeVisible();
        await expect(page.getByText('Glavni paketi')).toHaveCount(0);
        await expect(
            page.getByText('Mali zalogaj', { exact: true }),
        ).toBeVisible();
        await expect(
            page.getByText('Vrtna košarica', { exact: true }),
        ).toBeVisible();
        await expect(
            page.getByText('Mirna sezona', { exact: true }),
        ).toBeVisible();
        await expect(page.locator('[data-package-cta]')).toHaveCount(4);

        for (const [code, filename] of Object.entries({
            mali_zalogaj: 'package-small',
            vrtna_kosarica: 'package-basket',
            mirna_sezona: 'package-season',
            puna_gredica: 'package-starter',
        })) {
            await expect(
                page.locator(
                    `[data-sunflower-package="${code}"] [data-sunflower-package-artwork="${code}"] image`,
                ),
            ).toHaveAttribute(
                'href',
                new RegExp(`/${filename}(?:-[\\w-]+)?\\.webp$`, 'u'),
            );
        }

        const initialOffer = page.locator(
            '[data-sunflower-package="puna_gredica"]',
        );
        await expectTagCenteredOnTopEdge(initialOffer);
        const [
            initialOfferHeaderBox,
            initialOfferBreakdownBox,
            initialOfferCtaBox,
        ] = await Promise.all([
            initialOffer
                .getByText('Puna gredica', { exact: true })
                .boundingBox(),
            initialOffer
                .locator('[data-package-breakdown="desktop"]')
                .boundingBox(),
            initialOffer.locator('[data-package-cta]').boundingBox(),
        ]);
        expect(initialOfferHeaderBox?.y).toBeLessThan(
            initialOfferBreakdownBox?.y ?? 0,
        );
        expect(initialOfferBreakdownBox?.y).toBeLessThan(
            initialOfferCtaBox?.y ?? 0,
        );

        const mainPackageCards = [
            page.locator('[data-sunflower-package="mali_zalogaj"]'),
            page.locator('[data-sunflower-package="vrtna_kosarica"]'),
            page.locator('[data-sunflower-package="mirna_sezona"]'),
        ];
        const mainPackageBoxes = await Promise.all(
            mainPackageCards.map((card) => card.boundingBox()),
        );
        if (mainPackageBoxes.some((box) => box === null)) {
            throw new Error('Expected every main package card to be visible.');
        }
        const [smallPackageBox, popularPackageBox, bestValuePackageBox] =
            mainPackageBoxes;
        expect(smallPackageBox?.y).toBe(popularPackageBox?.y);
        expect(popularPackageBox?.y).toBe(bestValuePackageBox?.y);
        expect(smallPackageBox?.x).toBeLessThan(popularPackageBox?.x ?? 0);
        expect(popularPackageBox?.x).toBeLessThan(bestValuePackageBox?.x ?? 0);

        const popularPackage = mainPackageCards[1];
        const bestValuePackage = mainPackageCards[2];
        await Promise.all([
            expectTagCenteredOnTopEdge(popularPackage),
            expectTagCenteredOnTopEdge(bestValuePackage),
        ]);
        await expect(popularPackage).toHaveClass(/bg-amber-50\/70/u);
        await expect(bestValuePackage).not.toHaveClass(/bg-amber-50\/70/u);
        await expect(
            popularPackage.locator('[data-package-price]'),
        ).toContainText('39,99');
        await expect(
            bestValuePackage.locator('[data-package-price]'),
        ).toContainText('99,99');

        await page
            .locator('[data-sunflower-package="mirna_sezona"]')
            .getByRole('button', {
                name: /Odaberi Mirna sezona za 99,99/u,
            })
            .click();

        await expect(page.getByText('Želiš veći saldo?')).toBeVisible();
        await expect(page.getByText('Majstor vrtlar')).toBeVisible();
        await expect(
            page.locator(
                '[data-sunflower-package-artwork="majstor_vrtlar"] image',
            ),
        ).toHaveAttribute('href', /\/package-master(?:-[\w-]+)?\.webp$/u);
        await expect(
            page.getByRole('button', { name: 'Odaberi majstor paket' }),
        ).toBeVisible();
    });

    test('keeps mobile package totals compact and reveals only useful breakdowns', async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width: 320, height: 844 });
        await mount(<SunflowerPackagesPanelStory panelWidth={320} />);

        const mainPackageCards = [
            page.locator('[data-sunflower-package="mali_zalogaj"]'),
            page.locator('[data-sunflower-package="vrtna_kosarica"]'),
            page.locator('[data-sunflower-package="mirna_sezona"]'),
        ];
        const mainPackageBoxes = await Promise.all(
            mainPackageCards.map((card) => card.boundingBox()),
        );
        if (mainPackageBoxes.some((box) => box === null)) {
            throw new Error('Expected every main package card to be visible.');
        }
        const [smallPackageBox, popularPackageBox, bestValuePackageBox] =
            mainPackageBoxes;
        expect(smallPackageBox?.y).toBe(popularPackageBox?.y);
        expect(popularPackageBox?.y).toBe(bestValuePackageBox?.y);
        expect(smallPackageBox?.x).toBeLessThan(popularPackageBox?.x ?? 0);
        expect(popularPackageBox?.x).toBeLessThan(bestValuePackageBox?.x ?? 0);

        await Promise.all([
            expectTagCenteredOnTopEdge(
                page.locator('[data-sunflower-package="puna_gredica"]'),
            ),
            expectTagCenteredOnTopEdge(mainPackageCards[1]),
            expectTagCenteredOnTopEdge(mainPackageCards[2]),
        ]);

        const panelOverflow = await page
            .locator('[data-sunflower-packages-panel]')
            .evaluate((panel) => ({
                clientWidth: panel.clientWidth,
                scrollWidth: panel.scrollWidth,
            }));
        expect(panelOverflow.scrollWidth).toBeLessThanOrEqual(
            panelOverflow.clientWidth + 1,
        );

        const smallPackage = mainPackageCards[0];
        await expect(
            smallPackage.locator('[data-package-total]'),
        ).toBeVisible();
        await expect(
            smallPackage.locator('[data-package-breakdown]'),
        ).toHaveCount(0);

        const popularPackage = mainPackageCards[1];
        const mobileBreakdown = popularPackage.locator(
            '[data-package-breakdown="compact"]',
        );
        await expect(mobileBreakdown).not.toHaveClass(/border|bg-/u);
        await expect(mobileBreakdown).not.toHaveAttribute('open', '');
        await expect(
            mobileBreakdown.getByText('42.000 Suncokreti', { exact: true }),
        ).toBeVisible();
        await expect(page.getByText('Prikaži raščlambu')).toHaveCount(0);
        await expect(page.getByText('Sakrij raščlambu')).toHaveCount(0);
        await expect(
            mobileBreakdown.getByText('Osnovni iznos', { exact: true }),
        ).not.toBeVisible();

        await mobileBreakdown.locator('summary').click();

        await expect(mobileBreakdown).toHaveAttribute('open', '');
        await expect(
            mobileBreakdown.getByText('Osnovni iznos', { exact: true }),
        ).toBeVisible();
        await expect(
            mobileBreakdown.getByText('Bonus 5 %', { exact: true }),
        ).toBeVisible();
    });

    test('adapts desktop package cards to the narrow profile column', async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width: 950, height: 760 });
        await mount(<SunflowerPackagesPanelStory panelWidth={400} />);

        const mainPackageCards = [
            page.locator('[data-sunflower-package="mali_zalogaj"]'),
            page.locator('[data-sunflower-package="vrtna_kosarica"]'),
            page.locator('[data-sunflower-package="mirna_sezona"]'),
        ];
        const mainPackageBoxes = await Promise.all(
            mainPackageCards.map((card) => card.boundingBox()),
        );
        if (mainPackageBoxes.some((box) => box === null)) {
            throw new Error('Expected every main package card to be visible.');
        }
        const [smallPackageBox, popularPackageBox, bestValuePackageBox] =
            mainPackageBoxes;
        expect(smallPackageBox?.y).toBe(popularPackageBox?.y);
        expect(popularPackageBox?.y).toBe(bestValuePackageBox?.y);
        expect(smallPackageBox?.x).toBeLessThan(popularPackageBox?.x ?? 0);
        expect(popularPackageBox?.x).toBeLessThan(bestValuePackageBox?.x ?? 0);

        const bestValuePackage = mainPackageCards[2];
        await expect(
            bestValuePackage.locator('[data-package-breakdown="desktop"]'),
        ).not.toBeVisible();
        await expect(
            bestValuePackage.locator('[data-package-breakdown="compact"]'),
        ).toBeVisible();
        await expect(
            bestValuePackage
                .locator('[data-package-breakdown="compact"]')
                .getByText('110.000 Suncokreti', { exact: true }),
        ).toBeVisible();

        const panelOverflow = await page
            .locator('[data-sunflower-packages-panel]')
            .evaluate((panel) => ({
                clientWidth: panel.clientWidth,
                scrollWidth: panel.scrollWidth,
            }));
        expect(panelOverflow.scrollWidth).toBeLessThanOrEqual(
            panelOverflow.clientWidth + 1,
        );
    });

    test('hides the one-time package after it has been used', async ({
        mount,
        page,
    }) => {
        await mount(<SunflowerPackagesPanelStory initialOfferUsed />);

        await expect(
            page.getByText('Puna gredica', { exact: true }),
        ).toHaveCount(0);
        await expect(page.getByText('Jednokratna ponuda')).toHaveCount(0);
        await expect(page.locator('[data-package-cta]')).toHaveCount(3);
    });
});
