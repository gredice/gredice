import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { settleMotion } from './motionTestSupport';
import { NewYearGameHudFixture, NewYearHudFixture } from './NewYearHudFixture';

const entryName = 'Novogodišnji vatromet';
const rehearsalName = 'Novogodišnji vatromet · proba';
const recapName = 'Tvoja 2026.';

const beforeOpening = new Date('2026-12-31T18:59:30.000Z');
const opened = new Date('2026-12-31T21:00:00.000Z');

type Answer = { status?: number; json?: unknown; abort?: boolean };

/** Answers the New Year API from the page's own clock unless told otherwise. */
async function routeNewYearApi(
    page: Page,
    {
        clockAheadMs = 0,
        start = () => ({ json: { startedAt: opened.toISOString() } }),
        startedAt = null,
        status,
    }: {
        /** How far the device's clock runs ahead of the server's. */
        clockAheadMs?: number;
        start?: (attempt: number) => Answer;
        startedAt?: string | null;
        /** Without an answer of its own the page's clock decides. */
        status?: () => Answer | undefined;
    } = {},
) {
    const requests: string[] = [];
    const attemptIds: unknown[] = [];
    let savedStart = startedAt;
    await page.route('**/api/gredice/**', async (route) => {
        const request = route.request();
        const path = new URL(request.url()).pathname.replace(
            /^\/api\/gredice/u,
            '',
        );
        requests.push(`${request.method()} ${path}`);
        let answer: Answer;
        if (path === '/api/occasions/new-year') {
            const deviceNow = await page
                .evaluate(() => Date.now())
                // The test ended while the page was still asking.
                .catch(() => null);
            if (deviceNow === null) return;
            const now = deviceNow - clockAheadMs;
            const open =
                now >= Date.parse('2026-12-31T19:00:00Z') &&
                now < Date.parse('2027-01-03T19:00:00Z');
            answer = status?.() ?? {
                json: {
                    open,
                    serverTime: new Date(now).toISOString(),
                    startedAt: savedStart,
                },
            };
        } else if (path === '/api/occasions/new-year/start') {
            attemptIds.push(request.postDataJSON().attemptId);
            answer = start(attemptIds.length);
            if (!answer.abort) savedStart = opened.toISOString();
        } else {
            answer = { json: { message: 'Unavailable' }, status: 503 };
        }
        if (answer.abort) await route.abort();
        else await route.fulfill({ json: answer.json, status: answer.status });
    });
    return { attemptIds, requests };
}

const statusRequest = 'GET /api/occasions/new-year';
const startRequest = 'POST /api/occasions/new-year/start';

function entry(page: Page, name = entryName) {
    return page.getByRole('button', { exact: true, name });
}

/** Moves the show to so many seconds, as the 3D scene does. */
function showAt(page: Page, seconds: number) {
    return page.evaluate(
        (at) => window.newYearShow?.getState().advanceTo(at),
        seconds,
    );
}

function readStage(page: Page) {
    return page.evaluate(() => window.newYearShow?.getState().stage);
}

function readLook(page: Page) {
    return page.evaluate(() => {
        const look = window.newYearShow?.getState().look;
        return { pitch: look?.pitch ?? NaN, yaw: look?.yaw ?? NaN };
    });
}

async function openStartDialog(page: Page, name = entryName) {
    await entry(page, name).click();
    const dialog = page.getByRole('dialog', { name: entryName });
    await expect(dialog).toBeVisible();
    await settleMotion(dialog);
    return dialog;
}

test('is offered in an open tab the moment the clock passes 20:00', async ({
    mount,
    page,
}) => {
    await page.clock.install({ time: beforeOpening });
    const { requests } = await routeNewYearApi(page);
    await mount(<NewYearHudFixture />);
    // One look at the server's clock, then silence until the opening.
    await expect.poll(() => requests).toEqual([statusRequest]);
    await page.clock.runFor(20_000);
    await expect(entry(page)).toHaveCount(0);
    expect(requests).toEqual([statusRequest]);

    await page.clock.runFor(15_000);
    await expect(entry(page)).toBeVisible();
    await expect(
        page.getByRole('button', {
            name: 'Sretna nova godina! Pokreni svoj vatromet.',
        }),
    ).toBeVisible();
    expect(requests).toEqual([statusRequest, statusRequest]);
});

test('leaves an open tab when the three nights are over', async ({
    mount,
    page,
}) => {
    await page.clock.install({ time: new Date('2027-01-03T18:59:30.000Z') });
    await routeNewYearApi(page);
    await mount(<NewYearHudFixture />);
    const dialog = await openStartDialog(page);

    // The dialog goes too, or it would offer a rehearsal to everybody.
    await page.clock.runFor(35_000);
    await expect(dialog).toHaveCount(0);
    await expect(entry(page)).toHaveCount(0);
});

test('opens on time on a device whose clock is an hour behind', async ({
    mount,
    page,
}) => {
    await page.clock.install({ time: new Date('2026-12-31T18:05:00.000Z') });
    await routeNewYearApi(page, { clockAheadMs: -60 * 60_000 });
    await mount(<NewYearHudFixture />);
    await expect(entry(page)).toBeVisible();
});

test('is still there on a device whose clock is past the end too early', async ({
    mount,
    page,
}) => {
    await page.clock.install({ time: new Date('2027-01-03T19:30:00.000Z') });
    await routeNewYearApi(page, { clockAheadMs: 60 * 60_000 });
    await mount(<NewYearHudFixture />);
    await expect(entry(page)).toBeVisible();
});

test('asks nothing once the three nights are long over', async ({
    mount,
    page,
}) => {
    await page.clock.install({ time: new Date('2027-01-05T19:00:00.000Z') });
    const { requests } = await routeNewYearApi(page);
    await mount(<NewYearHudFixture />);
    await page.clock.runFor(5_000);
    await expect(entry(page)).toHaveCount(0);
    expect(requests).not.toContain(statusRequest);
});

test('stays while the signed-in user cannot be refreshed', async ({
    mount,
    page,
}) => {
    await page.clock.install({ time: opened });
    const { requests } = await routeNewYearApi(page);
    await mount(<NewYearHudFixture />);
    await expect(entry(page)).toBeVisible();

    await page.clock.runFor(10 * 60_000);
    await page.evaluate(() =>
        window.dispatchEvent(new Event('visibilitychange')),
    );
    await expect
        .poll(() => requests.some((request) => request.includes('/users/')))
        .toBe(true);
    await page.clock.runFor(30_000);
    await expect(entry(page)).toBeVisible();
});

test('follows the server when the device clock runs ahead', async ({
    mount,
    page,
}) => {
    // The device says 20:01, the server 19:59:30.
    await page.clock.install({ time: new Date('2026-12-31T19:01:00.000Z') });
    const { requests } = await routeNewYearApi(page, { clockAheadMs: 90_000 });
    await mount(<NewYearHudFixture />);
    await expect.poll(() => requests).toEqual([statusRequest]);
    await page.clock.runFor(20_000);
    await expect(entry(page)).toHaveCount(0);

    // How well the page knows the server's clock depends on how long the
    // answer took, so it can open a little later here.
    await expect(async () => {
        await page.clock.runFor(5_000);
        await expect(entry(page)).toBeVisible({ timeout: 250 });
    }).toPass();
});

test('keeps asking while the answers come from just before the opening', async ({
    mount,
    page,
}) => {
    await page.clock.install({ time: opened });
    let answers = 0;
    await page.route('**/api/gredice/api/occasions/new-year', (route) => {
        answers += 1;
        const open = answers > 2;
        return route.fulfill({
            json: {
                open,
                // The page thinks it is open already; the server is a moment away.
                serverTime: open
                    ? '2026-12-31T19:00:05.000Z'
                    : '2026-12-31T18:59:59.990Z',
                startedAt: null,
            },
        });
    });
    await mount(<NewYearHudFixture />);
    await expect(async () => {
        await page.clock.runFor(1_000);
        await expect(entry(page)).toBeVisible({ timeout: 250 });
    }).toPass();
});

test('stays hidden until the server answers', async ({ mount, page }) => {
    await page.clock.install({ time: opened });
    let deployed = false;
    const { requests } = await routeNewYearApi(page, {
        status: () =>
            deployed
                ? undefined
                : { json: { message: 'Not found' }, status: 404 },
    });
    await mount(<NewYearHudFixture />);
    await expect.poll(() => requests).toEqual([statusRequest]);
    await page.clock.runFor(30_000);
    await expect(entry(page)).toHaveCount(0);
    expect(requests).toEqual([statusRequest]);

    // The API may be deployed after the garden, so it asks again in a while.
    deployed = true;
    await page.clock.runFor(35_000);
    await expect(entry(page)).toBeVisible();
});

test('asks nothing and shows nothing without a signed-in user', async ({
    mount,
    page,
}) => {
    await page.clock.install({ time: opened });
    const { requests } = await routeNewYearApi(page);
    await mount(<NewYearHudFixture flag userId={null} />);
    await page.clock.runFor(5_000);
    await expect(page.getByRole('button')).toHaveCount(0);
    expect(requests).toEqual([]);
});

test('the flag offers a rehearsal that is never recorded', async ({
    mount,
    page,
}) => {
    await page.clock.install({ time: new Date('2026-12-31T12:00:00.000Z') });
    const { requests } = await routeNewYearApi(page);
    await mount(<NewYearHudFixture flag />);
    const dialog = await openStartDialog(page, rehearsalName);
    await expect(dialog.getByText(/Proba, možeš je ponoviti/u)).toBeVisible();
    await expect(dialog.getByText(/samo jednom/u)).toHaveCount(0);
    // The names of the icons belong to other places and never show here.
    for (const icon of await dialog.locator('svg:has(title)').all())
        await expect(icon).toHaveCSS('pointer-events', 'none');

    await dialog.getByRole('button', { name: 'Pokreni vatromet' }).click();
    await expect.poll(() => readStage(page)).toBe('arrival');
    await page.getByRole('button', { name: 'Izađi iz vatrometa' }).click();
    const recap = page.getByRole('dialog');
    await expect(recap).toBeVisible();
    await settleMotion(recap);
    await page.keyboard.press('Escape');
    // It can be started again, and the recap opens without another show.
    const reopened = await openStartDialog(page, rehearsalName);
    await reopened.getByRole('button', { name: 'Otvori svoju 2026.' }).click();
    await expect
        .poll(() =>
            page.evaluate(() => window.newYearShow?.getState().recapOpen),
        )
        .toBe(true);
    expect(await readStage(page)).toBe('idle');
    expect(new Set(requests)).not.toContain(startRequest);
});

test('a garden without an account offers the rehearsal without requests', async ({
    mount,
    page,
}) => {
    const { requests } = await routeNewYearApi(page);
    await mount(<NewYearHudFixture flag local userId={null} />);
    await expect(entry(page, rehearsalName)).toBeVisible();
    expect(requests).toEqual([]);
});

test('claims the show once, plays it and then opens the recap', async ({
    mount,
    page,
}) => {
    await page.clock.install({ time: opened });
    const { attemptIds, requests } = await routeNewYearApi(page);
    await mount(<NewYearHudFixture />);
    const dialog = await openStartDialog(page);
    await expect(
        dialog.getByText('Pokreće se samo jednom. Ima bljeskova.'),
    ).toBeVisible();
    // The invitation was answered and does not come back.
    await expect(page.getByText(/Sretna nova godina/u)).toHaveCount(0);

    await dialog.getByRole('button', { name: 'Pokreni vatromet' }).click();
    const show = page.locator('[data-new-year-show-hud]');
    await expect(show).toHaveAttribute('data-new-year-show-hud', 'arrival');
    await expect(dialog).toHaveCount(0);
    await expect(show).toBeFocused();
    expect(requests.filter((request) => request === startRequest)).toHaveLength(
        1,
    );
    expect(attemptIds[0]).toMatch(/^[0-9a-f-]{36}$/u);

    const hint = page.getByText(/za pogled uokolo/u);
    await expect(hint).toBeVisible();
    await page.clock.runFor(8_500);
    await expect(hint).toHaveCount(0);

    const count = page.locator('[data-new-year-count]');
    await showAt(page, 9.2);
    await expect(count).toHaveText('10');
    await showAt(page, 18.5);
    await expect(count).toHaveText('1');
    await showAt(page, 19.1);
    await expect(count).toHaveCount(0);
    const greeting = page.getByText('Sretna 2027.!', { exact: true });
    await expect(greeting).toBeVisible();
    await page.clock.runFor(4_000);
    await expect(greeting).toHaveCount(0);
    // Only the way out is left in front of the sky.
    await expect(page.getByRole('button')).toHaveCount(1);

    await showAt(page, 200);
    await expect(show).toHaveAttribute('data-new-year-show-hud', 'finished');
    await expect(
        page.getByRole('button', { name: 'Izađi iz vatrometa' }),
    ).toHaveCount(0);
    const recap = page.getByRole('dialog');
    await expect(recap).toBeVisible();
    await settleMotion(recap);
    await page.keyboard.press('Escape');

    // Back in the garden the same button opens the recap from now on.
    await expect(entry(page, recapName)).toBeVisible();
    await expect(entry(page, recapName)).toBeFocused();
    await entry(page, recapName).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect(await readStage(page)).toBe('idle');
    expect(requests.filter((request) => request === startRequest)).toHaveLength(
        1,
    );
    expect(await page.evaluate(() => window.newYearEvents)).toEqual([
        ['game_new_year_show_started', { rehearsal: false }],
        ['game_new_year_show_finished', undefined],
        ['game_new_year_recap_opened', { source: 'show_finished' }],
        ['game_new_year_recap_opened', { source: 'hud' }],
    ]);
});

test('sends the same attempt again after a lost answer, also after a reload', async ({
    mount,
    page,
}) => {
    await page.clock.install({ time: opened });
    const { attemptIds } = await routeNewYearApi(page, {
        start: (attempt) =>
            attempt < 3
                ? { abort: true }
                : { json: { startedAt: opened.toISOString() } },
    });
    const mounted = await mount(<NewYearHudFixture />);
    const dialog = await openStartDialog(page);
    await dialog.getByRole('button', { name: 'Pokreni vatromet' }).click();
    await expect(dialog.getByRole('alert')).toContainText('i dalje te čeka');
    expect(await readStage(page)).toBe('idle');
    await dialog.getByRole('button', { name: 'Pokušaj ponovno' }).click();
    await expect.poll(() => attemptIds).toHaveLength(2);
    await expect(dialog.getByRole('alert')).toBeVisible();

    await mounted.unmount();
    await mount(<NewYearHudFixture />);
    const reopened = await openStartDialog(page);
    await reopened.getByRole('button', { name: 'Pokreni vatromet' }).click();
    await expect.poll(() => readStage(page)).toBe('arrival');
    expect(new Set(attemptIds).size).toBe(1);
});

for (const status of [401, 404]) {
    test(`keeps an attempt that a ${status} did not judge`, async ({
        mount,
        page,
    }) => {
        await page.clock.install({ time: opened });
        const { attemptIds } = await routeNewYearApi(page, {
            // The first answer gets lost after the server recorded the start.
            start: (attempt) =>
                [
                    { abort: true },
                    { json: { message: 'Not now' }, status },
                    { json: { startedAt: opened.toISOString() } },
                ][attempt - 1] ?? { status: 409 },
        });
        await mount(<NewYearHudFixture />);
        const dialog = await openStartDialog(page);
        await dialog.getByRole('button', { name: 'Pokreni vatromet' }).click();
        const again = dialog.getByRole('button', { name: 'Pokušaj ponovno' });
        await again.click();
        await expect.poll(() => attemptIds).toHaveLength(2);
        await expect(again).toBeEnabled();
        await again.click();
        await expect.poll(() => readStage(page)).toBe('arrival');
        expect(attemptIds).toHaveLength(3);
        expect(new Set(attemptIds).size).toBe(1);
    });
}

test('gives a show back that a reload cut short, and no other', async ({
    mount,
    page,
}) => {
    await page.clock.install({ time: opened });
    const { attemptIds } = await routeNewYearApi(page);
    let mounted = await mount(<NewYearHudFixture />);
    const dialog = await openStartDialog(page);
    await dialog.getByRole('button', { name: 'Pokreni vatromet' }).click();
    await expect.poll(() => readStage(page)).toBe('arrival');

    await mounted.unmount();
    mounted = await mount(<NewYearHudFixture />);
    const reopened = await openStartDialog(page);
    await reopened.getByRole('button', { name: 'Pokreni vatromet' }).click();
    await expect.poll(() => readStage(page)).toBe('arrival');
    expect(attemptIds).toHaveLength(2);
    expect(new Set(attemptIds).size).toBe(1);

    // Leaving on purpose uses it up.
    await page.getByRole('button', { name: 'Izađi iz vatrometa' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await mounted.unmount();
    await mount(<NewYearHudFixture />);
    await expect(entry(page, recapName)).toBeVisible();
});

test('opens the recap on every later visit once the show is used up', async ({
    mount,
    page,
}) => {
    // Almost at the end of the third night.
    await page.clock.install({ time: new Date('2027-01-03T18:30:00.000Z') });
    const { requests } = await routeNewYearApi(page, {
        startedAt: opened.toISOString(),
    });
    await mount(<NewYearHudFixture />);
    await expect(entry(page, entryName)).toHaveCount(0);
    for (let visit = 0; visit < 2; visit++) {
        await entry(page, recapName).click();
        const recap = page.getByRole('dialog', {
            name: 'Tvoja 2026. u Gredicama',
        });
        await expect(recap).toBeVisible();
        await settleMotion(recap);
        expect(await readStage(page)).toBe('idle');
        await page.keyboard.press('Escape');
        await expect(recap).toHaveCount(0);
    }
    expect(requests).not.toContain(startRequest);
});

test('offers the recap when the show was started on another device', async ({
    mount,
    page,
}) => {
    await page.clock.install({ time: opened });
    await routeNewYearApi(page, {
        start: () => ({
            json: { code: 'NEW_YEAR_ALREADY_STARTED', message: '' },
            status: 409,
        }),
    });
    await mount(<NewYearHudFixture />);
    const dialog = await openStartDialog(page);
    await dialog.getByRole('button', { name: 'Pokreni vatromet' }).click();
    await expect(dialog.getByText(/već pokrenut/u)).toBeVisible();
    await dialog.getByRole('button', { name: 'Otvori svoju 2026.' }).click();
    await expect
        .poll(() =>
            page.evaluate(() => window.newYearShow?.getState().recapOpen),
        )
        .toBe(true);
    expect(await readStage(page)).toBe('idle');
});

test('does not claim the show when its scene cannot be loaded', async ({
    mount,
    page,
}) => {
    await page.clock.install({ time: opened });
    const { requests } = await routeNewYearApi(page);
    await mount(<NewYearHudFixture />);
    await expect(entry(page)).toBeVisible();
    let blocked = true;
    await page.route(/NewYearShowScene/u, (route) =>
        blocked ? route.abort() : route.continue(),
    );
    const dialog = await openStartDialog(page);
    await dialog.getByRole('button', { name: 'Pokreni vatromet' }).click();
    await expect(dialog.getByRole('alert')).toContainText('nije učitao');
    expect(requests).not.toContain(startRequest);
    expect(await readStage(page)).toBe('idle');
    blocked = false;
});

test('Escape leaves early and opens the recap over the garden', async ({
    mount,
    page,
}) => {
    await page.clock.install({ time: opened });
    await routeNewYearApi(page);
    await mount(<NewYearHudFixture />);
    const dialog = await openStartDialog(page);
    await dialog.getByRole('button', { name: 'Pokreni vatromet' }).click();
    await expect.poll(() => readStage(page)).toBe('arrival');
    await showAt(page, 30);
    await page.keyboard.press('Escape');

    expect(await readStage(page)).toBe('idle');
    await expect(page.getByRole('dialog')).toBeVisible();
    expect(await page.evaluate(() => window.newYearEvents)).toEqual([
        ['game_new_year_show_started', { rehearsal: false }],
        ['game_new_year_show_left', { stage: 'fireworks' }],
        ['game_new_year_recap_opened', { source: 'show_left' }],
    ]);
});

test('a drag and the arrow keys look around within limits', async ({
    mount,
    page,
}) => {
    await mount(<NewYearHudFixture flag local />);
    await expect(entry(page, rehearsalName)).toBeVisible();
    await page.evaluate(() => window.newYearShow?.getState().start());
    const layer = page.locator('[data-new-year-look]');
    await expect(layer).toBeVisible();
    await expect(layer).toHaveCSS('touch-action', 'none');

    // Moving without pressing does nothing.
    await page.mouse.move(400, 300);
    await page.mouse.move(500, 300);
    expect(await readLook(page)).toEqual({ pitch: 0, yaw: 0 });

    await page.mouse.down();
    await page.mouse.move(600, 350, { steps: 4 });
    const dragged = await readLook(page);
    expect(dragged.yaw).toBeCloseTo(0.45, 5);
    expect(dragged.pitch).toBeCloseTo(0.225, 5);
    await page.mouse.up();
    await page.mouse.move(200, 100);
    expect(await readLook(page)).toEqual(dragged);

    await page.keyboard.press('ArrowRight');
    expect((await readLook(page)).yaw).toBeLessThan(dragged.yaw);
    for (let press = 0; press < 30; press += 1)
        await page.keyboard.press('ArrowUp');
    const highest = (await readLook(page)).pitch;
    expect(highest).toBeLessThan(1.3);
    await page.keyboard.press('ArrowDown');
    // No dead end at the limit: the first press back already turns.
    expect((await readLook(page)).pitch).toBeLessThan(highest);
});

test('only the first finger looks around', async ({ mount, page }) => {
    await mount(<NewYearHudFixture flag local />);
    await expect(entry(page, rehearsalName)).toBeVisible();
    await page.evaluate(() => window.newYearShow?.getState().start());
    const layer = page.locator('[data-new-year-look]');
    await expect(layer).toBeVisible();
    await layer.evaluate((element) => {
        const send = (
            type: string,
            pointerId: number,
            clientX: number,
            isPrimary: boolean,
        ) =>
            element.dispatchEvent(
                new PointerEvent(type, {
                    bubbles: true,
                    button: type === 'pointermove' ? -1 : 0,
                    clientX,
                    clientY: 200,
                    isPrimary,
                    pointerId,
                    pointerType: 'touch',
                }),
            );
        // A made-up pointer cannot be captured.
        element.setPointerCapture = () => undefined;
        send('pointerdown', 11, 100, true);
        send('pointerdown', 12, 300, false);
        send('pointermove', 12, 500, false);
        send('pointermove', 11, 140, true);
        send('pointerup', 12, 500, false);
        send('pointermove', 11, 200, true);
    });
    expect((await readLook(page)).yaw).toBeCloseTo(0.45, 5);
});

test('a dialog keeps its own Escape and arrow keys', async ({
    mount,
    page,
}) => {
    await mount(<NewYearHudFixture flag local />);
    await expect(entry(page, rehearsalName)).toBeVisible();
    await page.evaluate(() => {
        window.newYearShow?.getState().start();
        const dialog = document.createElement('div');
        dialog.setAttribute('role', 'dialog');
        dialog.innerHTML = '<button id="inside">Inside</button>';
        document.body.append(dialog);
    });
    // The show takes focus first, once.
    await expect(page.locator('[data-new-year-show-hud]')).toBeFocused();
    await page.locator('#inside').focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Escape');
    expect(await readLook(page)).toEqual({ pitch: 0, yaw: 0 });
    expect(await readStage(page)).toBe('arrival');
});

for (const { height, name, width } of [
    { height: 740, name: 'phone', width: 360 },
    { height: 375, name: 'phone on its side', width: 667 },
    { height: 800, name: 'desktop', width: 1280 },
]) {
    test(`fits a ${name}, from the invitation to the recap`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ height, width });
        await page.clock.install({ time: opened });
        await routeNewYearApi(page);
        await mount(<NewYearHudFixture muted />);
        const invitation = page.getByRole('button', {
            name: /Sretna nova godina/u,
        });
        await expect(invitation).toBeVisible();
        await settleMotion(invitation);
        const bubble = await invitation.boundingBox();
        expect((bubble?.x ?? 0) + (bubble?.width ?? width)).toBeLessThan(width);

        await invitation.click();
        const dialog = page.getByRole('dialog', { name: entryName });
        await settleMotion(dialog);
        const unmute = dialog.getByRole('button', { name: 'Uključi zvuk' });
        await unmute.click();
        await expect(unmute).toHaveCount(0);
        const startButton = dialog.getByRole('button', {
            name: 'Pokreni vatromet',
        });
        expect((await startButton.boundingBox())?.height).toBeGreaterThan(43);
        await startButton.click();

        const exit = page.getByRole('button', { name: 'Izađi iz vatrometa' });
        await expect(exit).toBeVisible();
        await settleMotion(page.locator('[data-new-year-show-hud]'));
        const exitBox = await exit.boundingBox();
        expect(exitBox?.width).toBeGreaterThan(43);
        expect(exitBox?.x).toBeLessThan(20);
        // Where the walking mode has its exit.
        if (width < 768) expect(exitBox?.y).toBeLessThan(20);
        else expect(exitBox?.y).toBeGreaterThan(height - 80);

        await showAt(page, 9.5);
        const count = page.locator('[data-new-year-count]');
        await settleMotion(count);
        const digits = await count.boundingBox();
        expect(digits?.x).toBeGreaterThan(0);
        expect(
            Math.abs((digits?.x ?? 0) + (digits?.width ?? 0) / 2 - width / 2),
        ).toBeLessThan(2);
        expect((digits?.x ?? 0) + (digits?.width ?? 0)).toBeLessThan(width);
        await showAt(page, 19.1);
        const greeting = page.getByText('Sretna 2027.!', { exact: true });
        await settleMotion(greeting);
        const words = await greeting.boundingBox();
        expect(words?.x).toBeGreaterThan(8);
        expect((words?.x ?? 0) + (words?.width ?? 0)).toBeLessThan(width - 8);

        await exit.click();
        const recap = page.getByRole('dialog');
        await expect(recap).toBeVisible();
        await settleMotion(recap);
        await page.keyboard.press('Escape');
        await expect(recap).toHaveCount(0);
        await page.clock.runFor(1_000);
        await expect(entry(page, recapName)).toBeFocused();
    });
}

test('digits only fade with reduced motion', async ({ mount, page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mount(<NewYearHudFixture flag local />);
    await expect(entry(page, rehearsalName)).toBeVisible();
    await page.evaluate(() => {
        const show = window.newYearShow?.getState();
        show?.start();
        show?.advanceTo(9.5);
    });
    const count = page.locator('[data-new-year-count]');
    await expect(count).toHaveText('10');
    const frames = await count.evaluate((element) =>
        element
            .getAnimations()
            .flatMap((animation) =>
                animation.effect instanceof KeyframeEffect
                    ? animation.effect.getKeyframes()
                    : [],
            )
            .filter((frame) => 'transform' in frame),
    );
    expect(frames).toEqual([]);
});

test('takes the whole game HUD away and brings it back with the recap', async ({
    mount,
    page,
}) => {
    await routeNewYearApi(page);
    await mount(<NewYearGameHudFixture flag />);
    await expect(entry(page, rehearsalName)).toBeVisible();
    const controls = page.locator('[data-game-hud-bottom-controls]');
    await expect(controls).toBeAttached();

    await page.evaluate(() => window.newYearShow?.getState().start());
    await expect(page.locator('[data-new-year-show-hud]')).toBeAttached();
    await expect(controls).toHaveCount(0);

    await showAt(page, 200);
    const recap = page.getByRole('dialog');
    await expect(recap).toBeVisible();
    await page.evaluate(() => window.newYearShow?.getState().closeRecap());
    await expect(controls).toBeAttached();
    await expect(recap).toHaveCount(0);

    // Leaving early swaps the HUD while the recap stays open.
    await page.evaluate(() => {
        window.newYearShow?.getState().start();
        window.newYearShow?.getState().leave();
    });
    await expect(controls).toBeAttached();
    await expect(recap).toBeVisible();
});

test('waits until the garden has finished opening', async ({ mount, page }) => {
    await routeNewYearApi(page);
    await mount(<NewYearGameHudFixture flag suppressOpeningHud />);
    await expect(
        page.locator('[data-game-hud-bottom-controls]'),
    ).toBeAttached();
    await expect(entry(page, rehearsalName)).toHaveCount(0);
});
