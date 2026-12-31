import type { NewYearRecap } from '@gredice/js/newYear';
import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { sampleNewYearRecap } from '../../../packages/game/src/newYear/recap/newYearRecapSample';
import { settleMotion } from './motionTestSupport';
import {
    NewYearRecapDialogFixture,
    NewYearRecapModalFixture,
} from './NewYearRecapFixture';

const nothing: NewYearRecap = {
    year: 2026,
    memberSince: '2026-12-31T09:00:00.000Z',
    topPlant: null,
    busiestMonth: null,
    stats: {
        plantsSown: 0,
        plantKinds: 0,
        raisedBeds: 0,
        harvests: 0,
        waterings: 0,
        weedings: 0,
        careTasks: 0,
        deliveries: 0,
        pickups: 0,
        photos: null,
        sunflowersEarned: null,
        activeDays: null,
        longestStreak: 0,
        blocksPlaced: 0,
        achievements: 0,
        adventDays: 0,
        suncokretQuestions: 0,
        gardenLikes: 0,
        communityEdits: 0,
    },
};

const recapRoute = '**/api/occasions/new-year/recap';

test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.setFixedTime(new Date('2026-12-31T19:30:00Z'));
});

type ShareReply = 'done' | 'AbortError' | 'NotAllowedError';

/** Replaces the share sheet and writes down what it was given. */
async function mockShare(
    page: Page,
    { files, reply }: { files: boolean; reply: ShareReply },
) {
    await page.evaluate(
        ({ files, reply }) => {
            Object.defineProperty(navigator, 'canShare', {
                configurable: true,
                value: (data?: ShareData) => files || !data?.files?.length,
            });
            Object.defineProperty(navigator, 'share', {
                configurable: true,
                value: async (data: ShareData) => {
                    document.documentElement.dataset.shared = JSON.stringify({
                        files: data.files?.map(({ name, size, type }) => ({
                            name,
                            type,
                            hasContent: size > 10_000,
                        })),
                        text: data.text,
                        title: data.title,
                        url: data.url,
                    });
                    if (reply !== 'done') throw new DOMException('', reply);
                },
            });
        },
        { files, reply },
    );
}

async function removeShare(page: Page) {
    await page.evaluate(() => {
        Object.defineProperty(navigator, 'share', {
            configurable: true,
            value: undefined,
        });
    });
}

async function readShared(page: Page) {
    const shared = await page.evaluate(
        () => document.documentElement.dataset.shared,
    );
    return shared ? JSON.parse(shared) : null;
}

function goTo(page: Page, name: string) {
    return page.getByRole('button', { name, exact: true }).click();
}

async function goToLastPage(page: Page) {
    const next = page.getByRole('button', { name: 'Dalje', exact: true });
    for (let step = 0; step < 8 && (await next.isVisible()); step += 1) {
        await next.click();
    }
    await expect(page.locator('[data-new-year-recap="closing"]')).toBeVisible();
}

const cardPicture = (page: Page) => page.getByAltText(/^Slika za dijeljenje/u);

test('pages through the year and back', async ({ mount, page }) => {
    await mount(<NewYearRecapDialogFixture recap={sampleNewYearRecap} />);
    const dialog = page.getByRole('dialog', {
        name: 'Tvoja 2026. u Gredicama',
    });
    await expect(dialog).toContainText('S Gredicama si');
    await expect(dialog.getByRole('button', { name: 'Natrag' })).toHaveCount(0);

    for (const title of [
        'Vrt i sadnja',
        'Njega',
        'Berba i dostava',
        'Igra i zajednica',
        'Hvala ti na godini u Gredicama!',
    ]) {
        await goTo(page, 'Dalje');
        await expect(
            dialog.getByRole('heading', { name: title }),
        ).toBeVisible();
    }
    await expect(dialog).toContainText('Želimo ti još plodniju novu godinu!');

    await goTo(page, 'Natrag');
    await expect(
        dialog.getByRole('heading', { name: 'Igra i zajednica' }),
    ).toBeVisible();

    await goToLastPage(page);
    // Paging back and forth is still one finished recap.
    await expect(page.getByTestId('events')).toHaveText(
        JSON.stringify([{ name: 'game_new_year_recap_finished' }]),
    );
    await goTo(page, 'Gotovo');
    await expect(dialog).toHaveCount(0);
});

test('a double tap does not skip the thanks', async ({ mount, page }) => {
    await mount(<NewYearRecapDialogFixture recap={sampleNewYearRecap} />);
    const next = page.getByRole('button', { name: 'Dalje', exact: true });
    for (let step = 0; step < 4; step += 1) await next.click();
    await next.dblclick();
    const closing = page.locator('[data-new-year-recap="closing"]');
    await expect(closing).toBeVisible();
    await expect(closing).toContainText('Želimo ti još plodniju novu godinu!');
    await goTo(page, 'Gotovo');
    await expect(closing).toHaveCount(0);
});

test('arrow keys turn the pages and each title is announced', async ({
    mount,
    page,
}) => {
    await mount(<NewYearRecapDialogFixture recap={sampleNewYearRecap} />);
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('h2:focus')).toHaveText(
        'Tvoja 2026. u Gredicama',
    );

    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('[data-new-year-recap]')).toHaveAttribute(
        'data-new-year-recap',
        'opening',
    );
    await page.keyboard.press('ArrowRight');
    await expect(
        dialog.getByRole('heading', { name: 'Vrt i sadnja' }),
    ).toBeVisible();
    await expect(dialog.locator('[aria-live="polite"]')).toHaveText(
        'Vrt i sadnja. Stranica 2 od 6.',
    );
    // Focus never falls out of the dialog when a page takes its button away.
    await page.keyboard.press('ArrowLeft');
    await expect(dialog.locator(':focus')).toHaveCount(1);

    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
});

test('a swipe turns the page, a scroll does not', async ({ mount, page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mount(<NewYearRecapDialogFixture recap={sampleNewYearRecap} />);
    const story = page.locator('[data-new-year-recap]');
    await expect(story).toBeVisible();
    const swipe = (x: number, y: number) =>
        story.evaluate(
            (target, end) => {
                const touch = (clientX: number, clientY: number) =>
                    new Touch({ identifier: 1, target, clientX, clientY });
                const options = { bubbles: true };
                target.dispatchEvent(
                    new TouchEvent('touchstart', {
                        ...options,
                        touches: [touch(200, 400)],
                    }),
                );
                target.dispatchEvent(
                    new TouchEvent('touchend', {
                        ...options,
                        changedTouches: [touch(200 + end.x, 400 + end.y)],
                    }),
                );
            },
            { x, y },
        );

    await swipe(-30, 0);
    await swipe(-90, 200);
    await expect(story).toHaveAttribute('data-new-year-recap', 'opening');
    await swipe(-120, 10);
    await expect(story).toHaveAttribute('data-new-year-recap', 'garden');
    await swipe(120, 10);
    await expect(story).toHaveAttribute('data-new-year-recap', 'opening');
});

test('a year without activity is short, warm and shows no zero', async ({
    mount,
    page,
}) => {
    await mount(<NewYearRecapDialogFixture recap={nothing} />);
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Od danas si dio Gredica.');
    await expect(dialog).not.toContainText(/(?<!\d)0(?!\d)/u);

    await goTo(page, 'Dalje');
    await expect(
        dialog.getByRole('heading', { name: /^Hvala ti/u }),
    ).toBeVisible();
    await expect(dialog).toContainText('Želimo ti još plodniju novu godinu!');
    await expect(dialog).not.toContainText(/(?<!\d)0(?!\d)/u);
    await expect(cardPicture(page)).toBeVisible();
    await expect(dialog.locator('[aria-live="polite"]')).toContainText(
        'Stranica 2 od 2.',
    );
});

test('waits for the data, then goes on', async ({ mount, page }) => {
    const component = await mount(<NewYearRecapDialogFixture recap={null} />);
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('status')).toHaveText(
        'Zbrajamo tvoju godinu…',
    );
    await expect(dialog.getByRole('button', { name: 'Dalje' })).toBeDisabled();

    await component.update(
        <NewYearRecapDialogFixture recap={sampleNewYearRecap} />,
    );
    await expect(dialog.getByRole('button', { name: 'Dalje' })).toBeEnabled();
    await expect(dialog).toContainText('S Gredicama si');
});

test('an error still thanks and can be retried', async ({ mount, page }) => {
    let working = false;
    let requests = 0;
    await page.route(recapRoute, async (route) => {
        requests += 1;
        await (working
            ? route.fulfill({ json: sampleNewYearRecap })
            : route.fulfill({ status: 500, json: {} }));
    });
    await mount(<NewYearRecapModalFixture />);
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('alert')).toBeVisible({ timeout: 15_000 });
    await expect(dialog).toContainText('Hvala ti što si dio Gredica.');
    await expect(dialog).toContainText('Želimo ti još plodniju novu godinu!');
    await expect(
        dialog.getByRole('button', { name: 'Zatvori' }),
    ).not.toHaveCount(0);

    working = true;
    const failedRequests = requests;
    await goTo(page, 'Pokušaj ponovno');
    await expect(dialog.getByRole('button', { name: 'Dalje' })).toBeEnabled();
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    expect(requests).toBe(failedRequests + 1);
});

test('a mock garden shows the sample without a request', async ({
    mount,
    page,
}) => {
    let requests = 0;
    await page.route(recapRoute, async (route) => {
        requests += 1;
        await route.abort();
    });
    await mount(<NewYearRecapModalFixture isMock />);
    await goTo(page, 'Dalje');
    await expect(
        page.getByRole('heading', { name: 'Vrt i sadnja' }),
    ).toBeVisible();
    expect(requests).toBe(0);
});

test('shares the picture with the text and the link', async ({
    mount,
    page,
}) => {
    await mount(<NewYearRecapDialogFixture recap={sampleNewYearRecap} />);
    await mockShare(page, { files: true, reply: 'done' });
    await goToLastPage(page);
    await expect(cardPicture(page)).toBeVisible();
    await expect
        .poll(() =>
            cardPicture(page).evaluate((picture) =>
                picture instanceof HTMLImageElement
                    ? [picture.naturalWidth, picture.naturalHeight]
                    : null,
            ),
        )
        .toEqual([1080, 1350]);
    // The garden stands between the title and the numbers, not empty sky.
    const colors = await cardPicture(page).evaluate((picture) => {
        const context = document.createElement('canvas').getContext('2d');
        if (!context || !(picture instanceof HTMLImageElement)) return 0;
        context.canvas.width = picture.naturalWidth;
        context.canvas.height = picture.naturalHeight;
        context.drawImage(picture, 0, 0);
        const { data } = context.getImageData(340, 420, 400, 160);
        const seen = new Set<number>();
        for (let at = 0; at < data.length; at += 4) {
            seen.add(
                ((data[at] >> 4) << 8) |
                    ((data[at + 1] >> 4) << 4) |
                    (data[at + 2] >> 4),
            );
        }
        return seen.size;
    });
    expect(colors).toBeGreaterThan(60);

    await goTo(page, 'Podijeli');
    await expect(page.getByTestId('events')).toContainText(
        JSON.stringify({
            name: 'game_new_year_recap_shared',
            properties: { method: 'image' },
        }),
    );
    const shared = await readShared(page);
    expect(shared.files).toEqual([
        { name: 'gredice-2026.png', type: 'image/png', hasContent: true },
    ]);
    expect(shared.text).toMatch(
        /^Moja 2026\. u Gredicama: .* https:\/\/www\.gredice\.com$/u,
    );
});

test('shares text and the public garden where files do not work', async ({
    mount,
    page,
}) => {
    await mount(
        <NewYearRecapDialogFixture
            publicGardenUrl="https://www.gredice.com/vrtovi/7"
            recap={sampleNewYearRecap}
        />,
    );
    await mockShare(page, { files: false, reply: 'done' });
    await goToLastPage(page);
    await goTo(page, 'Podijeli');
    await expect(page.getByTestId('events')).toContainText('"method":"text"');
    const shared = await readShared(page);
    expect(shared.files).toBeUndefined();
    expect(shared.url).toBe('https://www.gredice.com/vrtovi/7');
});

test('closing the share sheet says nothing', async ({ mount, page }) => {
    await mount(<NewYearRecapDialogFixture recap={sampleNewYearRecap} />);
    await mockShare(page, { files: true, reply: 'AbortError' });
    await goToLastPage(page);
    await goTo(page, 'Podijeli');
    await expect.poll(() => readShared(page)).not.toBeNull();
    await expect(page.getByTestId('events')).toHaveText(
        JSON.stringify([{ name: 'game_new_year_recap_finished' }]),
    );
    await expect(page.getByRole('dialog').getByRole('status')).toHaveText('');
});

test('saves the picture when sharing is refused', async ({ mount, page }) => {
    await mount(<NewYearRecapDialogFixture recap={sampleNewYearRecap} />);
    await mockShare(page, { files: true, reply: 'NotAllowedError' });
    await goToLastPage(page);
    const download = page.waitForEvent('download');
    await goTo(page, 'Podijeli');
    expect((await download).suggestedFilename()).toBe('gredice-2026.png');
    await expect(page.getByRole('dialog').getByRole('status')).toHaveText(
        'Dijeljenje ovdje nije uspjelo, pa se slika preuzima.',
    );
});

test('offers only the picture where nothing can be shared', async ({
    mount,
    page,
}) => {
    await mount(<NewYearRecapDialogFixture recap={sampleNewYearRecap} />);
    await removeShare(page);
    await goToLastPage(page);
    await expect(cardPicture(page)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Podijeli' })).toHaveCount(0);
    const download = page.waitForEvent('download');
    await goTo(page, 'Spremi sliku');
    expect((await download).suggestedFilename()).toBe('gredice-2026.png');
    await expect(page.getByTestId('events')).toContainText(
        'game_new_year_recap_saved',
    );
});

test('text can still be shared when the picture fails', async ({
    mount,
    page,
}) => {
    await page.evaluate(() => {
        HTMLCanvasElement.prototype.getContext = () => null;
    });
    await mockShare(page, { files: true, reply: 'done' });
    await mount(<NewYearRecapDialogFixture recap={sampleNewYearRecap} />);
    await goToLastPage(page);
    await expect(
        page.getByText('Slika se na ovom uređaju nije mogla izraditi.'),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Spremi sliku' }),
    ).toHaveCount(0);
    await goTo(page, 'Podijeli');
    await expect(page.getByTestId('events')).toContainText('"method":"text"');
});

for (const [width, height] of [
    [360, 740],
    [390, 844],
    [1280, 800],
] as const) {
    test(`fits ${width}x${height} without clipping or jumping`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width, height });
        await mount(<NewYearRecapDialogFixture recap={sampleNewYearRecap} />);
        const story = page.locator('[data-new-year-recap]');
        const next = page.getByRole('button', { name: 'Dalje', exact: true });
        const heights: number[] = [];
        for (let step = 0; step < 6; step += 1) {
            if (step > 0) await next.click();
            await settleMotion(page.getByRole('dialog'));
            const layout = await story.evaluate((element) => ({
                height: Math.round(element.getBoundingClientRect().height),
                overflow: element.scrollWidth - element.clientWidth,
                clipped: [...element.querySelectorAll('h2, p, li, button')]
                    .filter(
                        (part) =>
                            !part.closest('.sr-only') &&
                            part.scrollWidth > part.clientWidth + 1,
                    )
                    .map((part) => part.textContent),
                small: [...element.querySelectorAll('button')]
                    .map((button) => button.getBoundingClientRect())
                    .filter((box) => box.height < 44 || box.width < 44).length,
            }));
            expect(layout.overflow, `page ${step}`).toBeLessThanOrEqual(0);
            expect(layout.clipped, `page ${step}`).toEqual([]);
            expect(layout.small, `page ${step}`).toBe(0);
            heights.push(layout.height);
        }
        expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(
            1,
        );
    });
}
