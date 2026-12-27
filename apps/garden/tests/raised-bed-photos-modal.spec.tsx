import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { readColors } from './colorContrast';
import { RaisedBedPhotosModalStory } from './RaisedBedPhotosModalStory';
import {
    TEST_GARDEN_ID,
    TEST_RAISED_BED_ID,
} from './raisedBedFieldHudScenarios';

const photoHues = [96, 38, 152, 18, 200, 70, 120, 280, 50];

function photoSvg(seed: number) {
    const hue = photoHues[seed % photoHues.length] ?? 96;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${hue + 100} 70% 78%)"/><stop offset="1" stop-color="hsl(${hue + 60} 60% 88%)"/></linearGradient></defs>
<rect width="800" height="600" fill="url(#s)"/>
<rect y="380" width="800" height="220" fill="hsl(28 42% 34%)"/>
<path d="M400 420 C 380 300 300 260 ${220 + seed * 9} 250 C 300 330 360 360 400 420Z" fill="hsl(${hue} 55% 38%)"/>
<path d="M400 420 C 420 280 520 230 ${600 - seed * 7} 240 C 520 320 440 350 400 420Z" fill="hsl(${hue} 60% 46%)"/>
<path d="M392 430 C 396 300 404 300 408 430Z" fill="hsl(${hue} 45% 30%)"/>
<circle cx="${640 - seed * 30}" cy="110" r="46" fill="hsl(46 96% 62%)"/>
</svg>`;
}

/** The CT build serves no images, so every photo is a drawn stand-in. */
async function servePhotos(page: Page) {
    const seeds = new Map<string, number>();
    await page.route(
        (url) =>
            url.hostname === 'example.com' ||
            url.pathname.startsWith('/_next/image'),
        async (route) => {
            const url = route.request().url();
            const seed = seeds.get(url) ?? seeds.size;
            seeds.set(url, seed);
            await route.fulfill({
                body: photoSvg(seed),
                contentType: 'image/svg+xml',
                status: 200,
            });
        },
    );
}

async function openPlantPhotos(page: Page) {
    await page
        .getByRole('button', { name: /Fotografije biljke Cherry rajčica/u })
        .click();
    const dialog = page.getByRole('dialog', { name: 'Fotografije biljke' });
    await expect(dialog).toBeVisible();
    return dialog.locator('[data-raised-bed-photos-modal]');
}

test.describe('raised bed photos modal', () => {
    test.beforeEach(async ({ page }) => {
        await servePhotos(page);
    });

    test('an empty album invites a photo request', async ({ mount, page }) => {
        await mount(<RaisedBedPhotosModalStory state="empty" />);
        const dialog = await openPlantPhotos(page);

        await expect(
            dialog.getByRole('heading', { name: 'Fotografije biljke' }),
        ).toBeVisible();
        await expect(dialog.getByText('Cherry rajčica')).toBeVisible();
        await expect(dialog.locator('[data-game-medallion]')).toHaveCount(1);

        const empty = dialog.locator('[data-raised-bed-photos-empty]');
        await expect(empty).toContainText('Još nema fotografija');
        await expect(
            dialog.locator('[data-raised-bed-photo-entry]'),
        ).toHaveCount(0);

        const request = empty.getByRole('button', {
            name: /Zatraži fotografiju/u,
        });
        await expect(request).toHaveAttribute('data-tone', 'grass');
        await expect(
            request.locator('[data-raised-bed-photo-price]'),
        ).toHaveText('0.25€');

        // A card sized for its content, not a wide dialog.
        const box = await page
            .getByRole('dialog', { name: 'Fotografije biljke' })
            .boundingBox();
        expect(box?.width).toBeLessThanOrEqual(448);

        await request.click();
        await expect(
            page.getByRole('dialog', {
                name: 'Zakaži radnju: Fotografija biljke',
            }),
        ).toBeVisible();
    });

    test('a confirmed request pops its tag in that opening only', async ({
        mount,
        page,
    }) => {
        // The cart answers the write, then lists what was written.
        let requested: Record<string, unknown> | null = null;
        await page.route('**/shopping-cart', async (route) => {
            if (route.request().method() === 'POST') {
                const body: unknown = route.request().postDataJSON();
                if (typeof body === 'object' && body !== null) {
                    requested = Object.fromEntries(Object.entries(body));
                }
                await route.fulfill({ json: { success: true } });
                return;
            }
            await route.fulfill({
                json: {
                    allowPurchase: true,
                    hasDeliverableItems: false,
                    id: 1,
                    items: requested
                        ? [
                              {
                                  ...requested,
                                  cartId: 1,
                                  currency: 'eur',
                                  id: 77,
                                  isDeleted: false,
                                  status: 'new',
                              },
                          ]
                        : [],
                    notes: [],
                    total: 0,
                    totalSunflowers: 0,
                },
            });
        });
        await mount(<RaisedBedPhotosModalStory state="empty" />);
        let dialog = await openPlantPhotos(page);
        await dialog
            .getByRole('button', { name: /Zatraži fotografiju/u })
            .click();
        const schedule = page.getByRole('dialog', {
            name: 'Zakaži radnju: Fotografija biljke',
        });
        await schedule
            .getByRole('button', { name: 'Potvrdi', exact: true })
            .click();
        const tag = dialog.locator('[data-raised-bed-photo-status="cart"]');
        await expect(tag).toBeVisible();
        await expect(tag).toHaveCSS('animation-name', /game-pop/u);

        // Closed and opened again, the tag waiting in the cart is just there.
        await page.keyboard.press('Escape');
        await expect(
            page.getByRole('dialog', { name: 'Fotografije biljke' }),
        ).toHaveCount(0);
        dialog = await openPlantPhotos(page);
        const reopenedTag = dialog.locator(
            '[data-raised-bed-photo-status="cart"]',
        );
        await expect(reopenedTag).toBeVisible();
        await expect(reopenedTag).toHaveCSS('animation-name', 'none');
    });

    test('the help medallion explains where photos come from', async ({
        mount,
        page,
    }) => {
        await mount(<RaisedBedPhotosModalStory state="empty" />);
        const dialog = await openPlantPhotos(page);

        // No inline explanation: it opens from the help medallion.
        await expect(dialog.getByText(/snima vrtlar/u)).toHaveCount(0);
        await page.getByRole('button', { name: 'O fotografijama' }).click();
        await expect(page.getByText(/snima vrtlar/u)).toBeVisible();
    });

    test('the album shows the newest photo and switches on a thumbnail', async ({
        mount,
        page,
    }) => {
        await mount(<RaisedBedPhotosModalStory state="photos" />);
        const dialog = await openPlantPhotos(page);

        const viewer = dialog.locator('[data-raised-bed-photo-viewer]');
        const entries = dialog.locator('[data-raised-bed-photo-entry]');
        const thumbnails = entries.getByRole('button');
        await expect(entries).toHaveCount(3);
        await expect(thumbnails).toHaveCount(5);
        await expect(
            dialog.locator('[data-raised-bed-photo-total]'),
        ).toHaveText('5 fotografija');

        // The newest photo is picked.
        await expect(thumbnails.first()).toHaveAttribute(
            'aria-pressed',
            'true',
        );
        await expect(viewer).toContainText('11. svibnja 2026.');
        await expect(
            viewer.getByRole('heading', { name: 'Fotografija biljke' }),
        ).toBeVisible();
        await expect(viewer.getByRole('note')).toHaveText(
            'Listovi su zdravi, bez tragova štetnika.',
        );
        await expect(
            viewer.getByRole('button', { name: 'Pitaj suncokret za savjete' }),
        ).toBeVisible();

        await dialog
            .getByRole('button', {
                name: 'Fotografija 2 od 3, 6. svibnja 2026.',
            })
            .click();
        await expect(thumbnails.first()).toHaveAttribute(
            'aria-pressed',
            'false',
        );
        await expect(viewer).toContainText('6. svibnja 2026.');
        await expect(viewer).toContainText('2 / 3');
        await expect(
            viewer.getByRole('heading', {
                name: 'Površinsko zalijevanje gredice (20L)',
            }),
        ).toBeVisible();
        await expect(viewer.getByRole('note')).toHaveText(
            'Biljka je zalivena nakon pregleda tla.',
        );
        await expect(
            viewer.getByRole('button', {
                name: 'Pregledaj savjete suncokreta',
            }),
        ).toBeVisible();

        // With photos the request is a full-width button under the strip.
        await expect(
            dialog.getByRole('button', { name: /Zatraži fotografiju/u }),
        ).toBeVisible();
    });

    test('the large polaroid opens the full-screen viewer', async ({
        mount,
        page,
    }) => {
        await mount(<RaisedBedPhotosModalStory state="photos" />);
        const dialog = await openPlantPhotos(page);

        await dialog
            .getByRole('button', {
                name: 'Otvori sliku u punoj veličini: Fotografija biljke 1',
            })
            .click();
        await expect(
            page.getByRole('button', { name: 'Uvećaj sliku' }),
        ).toBeVisible();
    });

    test('a pending request shows as tags and demotes the button', async ({
        mount,
        page,
    }) => {
        await mount(<RaisedBedPhotosModalStory state="requested" />);
        const dialog = await openPlantPhotos(page);

        await expect(
            dialog.locator('[data-raised-bed-photo-status="cart"]'),
        ).toHaveText('U košari');
        await expect(
            dialog.locator('[data-raised-bed-photo-status="scheduled"]'),
        ).toHaveText('Zakazano · 16. svi');
        // The request without a photo yet is not an album entry.
        await expect(
            dialog.locator('[data-raised-bed-photo-entry]'),
        ).toHaveCount(3);
        await expect(
            dialog.getByRole('button', { name: /Zatraži fotografiju/u }),
        ).toHaveAttribute('data-tone', 'cream');
    });

    test('a requested first photo says it is on its way', async ({
        mount,
        page,
    }) => {
        await mount(<RaisedBedPhotosModalStory state="emptyRequested" />);
        const dialog = await openPlantPhotos(page);

        const empty = dialog.locator('[data-raised-bed-photos-empty]');
        await expect(empty).toContainText('Fotografija stiže');
        await expect(empty).toContainText(
            'Pojavit će se ovdje čim je vrtlar snimi.',
        );
        await expect(
            empty.locator('[data-raised-bed-photo-status="scheduled"]'),
        ).toHaveText('Zakazano · 16. svi');
        // Asking again is still possible, but no longer the main action.
        await expect(
            empty.getByRole('button', { name: /Zatraži fotografiju/u }),
        ).toHaveAttribute('data-tone', 'cream');
    });

    test('raised bed photos have no request button', async ({
        mount,
        page,
    }) => {
        await mount(
            <RaisedBedPhotosModalStory scope="raisedBed" state="photos" />,
        );
        await page
            .getByRole('button', { name: /Fotografije gredice Raised Bed 1/u })
            .click();
        const dialog = page.getByRole('dialog', {
            name: 'Fotografije gredice',
        });

        await expect(dialog.getByText('Raised Bed 1')).toBeVisible();
        await expect(
            dialog.locator('[data-raised-bed-photo-entry]'),
        ).toHaveCount(3);
        await expect(
            dialog.getByRole('button', { name: /Zatraži fotografiju/u }),
        ).toHaveCount(0);
    });

    test('a failed load offers a retry', async ({ mount, page }) => {
        let fail = true;
        await page.route(/\/gardens\/selected\/operations/u, async (route) => {
            const request = route.request();
            expect(new URL(request.url()).searchParams.get('raisedBedId')).toBe(
                'selected',
            );
            expect(request.headers()['x-gredice-garden-id']).toBe(
                String(TEST_GARDEN_ID),
            );
            expect(request.headers()['x-gredice-raised-bed-id']).toBe(
                String(TEST_RAISED_BED_ID),
            );
            if (fail) {
                await route.fulfill({ body: '{}', status: 500 });
                return;
            }
            await route.fulfill({
                body: JSON.stringify({ items: [], nextCursor: null, total: 0 }),
                contentType: 'application/json',
                status: 200,
            });
        });
        await mount(
            <RaisedBedPhotosModalStory historyLoaded={false} state="empty" />,
        );
        const dialog = await openPlantPhotos(page);

        const alert = dialog.getByRole('alert');
        await expect(alert).toContainText(
            'Došlo je do pogreške prilikom učitavanja fotografija.',
        );
        await expect(
            dialog.locator('[data-raised-bed-photos-empty]'),
        ).toHaveCount(0);

        fail = false;
        await alert.getByRole('button', { name: 'Pokušaj ponovno' }).click();
        await expect(alert).toHaveCount(0);
        await expect(
            dialog.locator('[data-raised-bed-photos-empty]'),
        ).toBeVisible();
    });

    for (const theme of ['light', 'dark'] as const) {
        test(`text stays readable in the ${theme} theme`, async ({
            mount,
            page,
        }) => {
            if (theme === 'dark') {
                await page.evaluate(() =>
                    document.documentElement.classList.add('dark'),
                );
            }
            await mount(<RaisedBedPhotosModalStory state="requested" />);
            const dialog = await openPlantPhotos(page);

            const viewer = dialog.locator('[data-raised-bed-photo-viewer]');
            const polaroid = viewer.getByRole('button', {
                name: /Otvori sliku u punoj veličini/u,
            });
            const thumbnail = dialog
                .locator('[data-raised-bed-photo-entry]')
                .getByRole('button')
                .nth(1);
            const readable = [
                polaroid.getByText('11. svibnja 2026.'),
                thumbnail.getByText('6. svi'),
                dialog.locator('[data-raised-bed-photo-total]'),
                dialog.locator('[data-raised-bed-photo-status="cart"]'),
                dialog.locator('[data-raised-bed-photo-status="scheduled"]'),
                dialog.locator('[data-raised-bed-photo-price]'),
            ];
            for (const text of readable) {
                const colors = await readColors(text);
                expect(colors.contrast).toBeGreaterThanOrEqual(4.5);
            }

            if (theme === 'dark') {
                // Night: the paper of a polaroid is lit slate, not white.
                for (const paper of [polaroid, thumbnail]) {
                    const colors = await readColors(paper);
                    expect(colors.surface).toBeLessThan(0.2);
                }
            }
        });
    }

    test.describe('on a phone', () => {
        test.use({ viewport: { height: 844, width: 390 } });

        for (const theme of ['light', 'dark'] as const) {
            test(`the empty line stays readable in the ${theme} theme`, async ({
                mount,
                page,
            }) => {
                if (theme === 'dark') {
                    await page.evaluate(() =>
                        document.documentElement.classList.add('dark'),
                    );
                }
                await mount(<RaisedBedPhotosModalStory state="empty" />);
                const dialog = await openPlantPhotos(page);

                const colors = await readColors(
                    dialog.getByText(
                        'Zatraži prvu i vrtlar će snimiti tvoju biljku.',
                    ),
                );
                expect(colors.contrast).toBeGreaterThanOrEqual(4.5);
            });
        }

        test('the sheet fits the screen with 44 px targets', async ({
            mount,
            page,
        }) => {
            await mount(<RaisedBedPhotosModalStory state="manyPhotos" />);
            const dialog = await openPlantPhotos(page);

            const targets = [
                dialog.getByRole('button', {
                    name: /Otvori sliku u punoj veličini/u,
                }),
                dialog.getByRole('button', { name: /Zatraži fotografiju/u }),
                ...(await dialog
                    .locator('[data-raised-bed-photo-entry]')
                    .getByRole('button')
                    .all()),
            ];
            expect(targets.length).toBeGreaterThan(10);
            for (const target of targets) {
                const box = await target.evaluate((element) => {
                    const rect = element.getBoundingClientRect();
                    return { height: rect.height, width: rect.width };
                });
                expect(box.width).toBeGreaterThanOrEqual(44);
                expect(box.height).toBeGreaterThanOrEqual(44);
            }

            // Only the strip of thumbnails scrolls sideways.
            const overflow = await dialog.evaluate((element) => {
                const content = element.closest('[data-modal-scroll-content]');
                return content
                    ? content.scrollWidth - content.clientWidth
                    : Number.NaN;
            });
            expect(overflow).toBe(0);
        });
    });
});
