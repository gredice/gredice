import { expect, test } from '@playwright/experimental-ct-react';
import { ApprovalTaskListHarness } from '../../../playwright/ApprovalTaskListHarness';

test.beforeEach(async ({ page }) => {
    await page.route('**/approval-test-action', (route) =>
        route.fulfill({ json: { success: true } }),
    );
    await page.route(/\/_next\/image\?.*|\/bean\.png$/, (route) =>
        route.fulfill({
            contentType: 'image/svg+xml',
            body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><circle cx="20" cy="20" r="16" fill="green"/></svg>',
        }),
    );
});

test('shows plant and state icons, distinct task icons, and plain dismissal without repeated details', async ({
    mount,
    page,
}) => {
    await mount(<ApprovalTaskListHarness />);
    await page.getByRole('button', { name: 'Proširi · Gredica #118' }).click();
    const rows = page.getByRole('listitem');
    await expect(rows).toHaveCount(4);
    await expect(
        rows.first().getByRole('img', {
            name: 'Polje 15: Grah Borlotto lingua di fuoco nano',
        }),
    ).toBeVisible();
    await expect
        .poll(() =>
            rows
                .first()
                .locator('img')
                .evaluate((image) =>
                    image instanceof HTMLImageElement ? image.naturalWidth : 0,
                ),
        )
        .toBeGreaterThan(0);
    for (const status of ['firstFlowers', 'firstFruitSet']) {
        const icon = rows
            .first()
            .locator(`[data-plant-status-icon="${status}"]`);
        await expect(icon).toBeVisible();
        await expect(icon).toHaveAttribute('aria-hidden', 'true');
        expect(await icon.locator('image').count()).toBeGreaterThan(0);
        await icon.locator('image').evaluateAll(async (artwork) => {
            await Promise.all(
                artwork.map(async (element) => {
                    const image = new Image();
                    image.src = element.getAttribute('href') ?? '';
                    await image.decode();
                }),
            );
        });
    }
    await expect(
        rows.first().getByText('Prvi plodovi', { exact: false }),
    ).toBeVisible();
    await expect(rows.first().locator('svg.lucide-replace')).toBeVisible();
    await expect(rows.nth(2).locator('svg.lucide-badge-check')).toBeVisible();
    await expect(rows.nth(2).locator('svg.lucide-droplet')).toBeVisible();
    await expect(rows.nth(3).locator('svg.lucide-sprout')).toBeVisible();
    await expect(
        rows.first().getByRole('button', { name: 'Detalji' }),
    ).toHaveCount(0);
    const reject = rows
        .first()
        .getByRole('button', { name: 'Odbij', exact: true });
    await expect(reject).toHaveClass(/bg-transparent/);
    await expect(reject).toHaveAttribute('title', 'Odbij');
    await expect(reject).not.toContainText('Odbij');
    await expect(reject.locator('svg')).toHaveCount(1);
    await expect(
        rows
            .first()
            .getByRole('button', { name: 'Odobri', exact: true })
            .locator('svg'),
    ).toHaveCount(1);
});

test('keeps AI evidence inline and opens the remaining note details on click', async ({
    mount,
    page,
}) => {
    await mount(<ApprovalTaskListHarness />);
    const row = page.getByRole('listitem').nth(1);
    await expect(
        row.getByText('Dokaz: Na rajčici su vidljivi prvi žuti cvjetovi.'),
    ).toBeVisible();
    for (const hidden of ['Event ID', 'Izvor:', 'Polje: 18.', 'Promjena:']) {
        await expect(row.getByText(hidden)).toHaveCount(0);
    }
    await row.getByRole('button', { name: 'Detalji' }).click();
    const details = page.getByRole('dialog');
    await expect(details.getByText('Event ID: 86250.')).toBeVisible();
    await expect(details.getByText('Pouzdanost: 98%.')).toBeVisible();
    await expect(details.getByText('Polje: 18.')).toHaveCount(0);
    await expect(details.getByText(/^Promjena:/)).toHaveCount(0);
});

test('filters the queue by raised beds that have requests', async ({
    mount,
    page,
}) => {
    await mount(<ApprovalTaskListHarness />);
    const filter = page.getByRole('combobox', { name: 'Gredica' });
    await filter.click();
    await expect(page.getByRole('option')).toHaveText([
        'Sve gredice',
        'Gredica 2',
        'Gredica #118',
    ]);
    await page.getByRole('option', { name: 'Gredica 2' }).click();
    const queue = page.getByRole('region', { name: 'Zahtjevi za odobrenje' });
    await expect(queue.getByRole('listitem')).toHaveCount(2);
    await expect(
        queue.getByText('Polje 15: Grah Borlotto lingua di fuoco nano'),
    ).toBeVisible();
    const approve = queue.getByRole('button', { name: 'Odobri', exact: true });
    await approve.first().click();
    await approve.click();
    await expect(page.getByRole('status')).toHaveText(
        'Nema zahtjeva za odobrenje za odabranu gredicu.',
    );
    await filter.click();
    await page.getByRole('option', { name: 'Sve gredice' }).click();
    await expect(queue.getByRole('listitem')).toHaveCount(2);
});

test('groups by physical identifier and combines the bed and requester filters', async ({
    mount,
    page,
}) => {
    await mount(<ApprovalTaskListHarness grouped />);

    const queue = page.getByRole('region', { name: 'Zahtjevi za odobrenje' });
    const headings = queue.getByRole('heading', { level: 2 });
    const bedLabels = [
        'Gredica 2',
        'Gredica 10',
        'Gredica #118',
        'Bez gredice',
    ];
    await expect(headings).toHaveCount(bedLabels.length);
    for (const [index, label] of bedLabels.entries()) {
        await expect(headings.nth(index)).toHaveAccessibleName(label);
    }
    const bed = queue.getByRole('list', { name: 'Gredica 2', exact: true });
    const rows = bed.getByRole('listitem');
    await expect(rows).toHaveCount(3);
    await expect(rows.first()).toContainText('Grah Borlotto');
    await expect(rows.last()).toContainText('Špinat matador');
    await expect(rows.last().getByRole('link')).toHaveAttribute(
        'href',
        '/admin/raised-beds/320',
    );
    await expect(
        queue.getByRole('link', { name: 'Gredica 10', exact: true }),
    ).toHaveAttribute('href', '/admin/raised-beds/400');

    const requester = page.getByRole('combobox', { name: 'Zatražio' });
    await requester.click();
    await expect(page.getByRole('option')).toHaveText([
        'Svi podnositelji',
        'AI analiza gredice',
        'Automatizacija nakon berbe',
    ]);
    await page
        .getByRole('option', { name: 'Automatizacija nakon berbe' })
        .click();
    await page.getByRole('button', { name: 'Proširi · Gredica 10' }).click();
    await expect(queue.getByRole('listitem')).toHaveCount(2);
    const bedFilter = page.getByRole('combobox', { name: 'Gredica' });
    await bedFilter.click();
    await page.getByRole('option', { name: 'Gredica 2', exact: true }).click();
    await expect(queue.getByRole('heading', { level: 2 })).toHaveAccessibleName(
        'Gredica 2',
    );
    await expect(
        queue.getByRole('link', { name: 'Gredica 2', exact: true }),
    ).toHaveAttribute('href', '/admin/raised-beds/320');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('Špinat matador');
    await requester.click();
    await page.getByRole('option', { name: 'AI analiza gredice' }).click();
    await expect(rows).toHaveCount(2);
    await expect(bed.getByText('Polje 6: Špinat matador')).toHaveCount(0);
});

for (const decision of ['Odobri', 'Odbij']) {
    test(`${decision} immediately removes its row and keeps processing other rows`, async ({
        mount,
        page,
    }) => {
        let release: (() => void) | undefined;
        const pending = new Promise<void>((resolve) => {
            release = resolve;
        });
        const requests: unknown[] = [];
        await page.route('**/approval-test-action', async (route) => {
            const request = route.request().postDataJSON();
            requests.push(request);
            if (request.id === 'approval:bean') await pending;
            await route.fulfill({ json: { success: true } });
        });
        await mount(<ApprovalTaskListHarness />);
        await page
            .getByRole('button', { name: decision, exact: true })
            .first()
            .click();
        await expect(
            page.getByText('Polje 15: Grah Borlotto lingua di fuoco nano', {
                exact: true,
            }),
        ).toHaveCount(0);
        await expect(page.getByRole('status')).toHaveText('Obrada zahtjeva: 1');
        await expect(
            page.getByRole('button', { name: 'Odobri', exact: true }).first(),
        ).toBeFocused();
        await page
            .getByRole('button', { name: 'Odobri', exact: true })
            .first()
            .click();
        await expect(
            page.getByText('Polje 18: Rajčica saint pierre', { exact: true }),
        ).toHaveCount(0);
        await expect(
            page.getByRole('heading', { name: 'Gredica 2' }),
        ).toHaveCount(0);
        await expect(
            page.getByRole('button', { name: 'Verificiraj' }).first(),
        ).toBeFocused();
        await expect.poll(() => requests.length).toBe(2);
        release?.();
        await expect(page.getByRole('status')).not.toContainText(
            'Obrada zahtjeva',
        );
        await expect(page.getByRole('listitem')).toHaveCount(2);
        expect(requests[0]).toEqual({
            id: 'approval:bean',
            decision: decision === 'Odbij' ? 'reject' : 'approve',
        });
    });
}

for (const width of [390, 1440]) {
    for (const decision of ['Odobri', 'Odbij']) {
        test(`${decision} keeps untouched actions stationary while processing at ${width}px`, async ({
            mount,
            page,
        }) => {
            await page.setViewportSize({ width, height: 900 });
            let release: (() => void) | undefined;
            const pending = new Promise<void>((resolve) => {
                release = resolve;
            });
            await page.route('**/approval-test-action', async (route) => {
                await pending;
                await route.fulfill({ json: { success: true } });
            });
            await mount(<ApprovalTaskListHarness />);
            await page
                .getByRole('button', { name: 'Proširi · Gredica #118' })
                .click();

            const list = page.getByRole('region', {
                name: 'Zahtjevi za odobrenje',
            });
            const untouchedAction = list
                .getByRole('listitem')
                .first()
                .getByRole('button', { name: 'Odobri', exact: true });
            const actionBounds = await untouchedAction.boundingBox();
            const listTop = await list.evaluate(
                (element) => element.getBoundingClientRect().top,
            );
            await list
                .getByRole('listitem')
                .nth(1)
                .getByRole('button', { name: decision, exact: true })
                .click();

            const status = page.getByRole('status');
            await expect(status).toHaveText('Obrada zahtjeva: 1');
            await expect(status).toBeInViewport();
            await expect(list.getByRole('listitem')).toHaveCount(3);
            expect(
                await list.evaluate(
                    (element) => element.getBoundingClientRect().top,
                ),
            ).toBe(listTop);
            expect(await untouchedAction.boundingBox()).toEqual(actionBounds);
            await untouchedAction.click({ trial: true });
            await page.screenshot({
                path: test.info().outputPath('approvals-processing.png'),
            });

            release?.();
            await expect(status).not.toContainText('Obrada zahtjeva');
            expect(await untouchedAction.boundingBox()).toEqual(actionBounds);
            expect(
                await list.evaluate(
                    (element) => element.getBoundingClientRect().top,
                ),
            ).toBe(listTop);
        });
    }
}

test('restores a rejected request after failure and allows retry', async ({
    mount,
    page,
}) => {
    await page.route('**/approval-test-action', (route) =>
        route.fulfill({ status: 500 }),
    );
    await mount(<ApprovalTaskListHarness />);
    await page.getByRole('button', { name: 'Proširi · Gredica #118' }).click();
    await page
        .getByRole('button', { name: 'Odbij', exact: true })
        .first()
        .click();
    await expect(page.getByRole('alert')).toContainText('Zahtjev nije obrađen');
    await expect(page.getByTestId('approval-refresh-count')).toHaveText('0');
    await expect(page.getByRole('listitem')).toHaveCount(4);
    await page.route('**/approval-test-action', (route) =>
        route.fulfill({ json: { success: true } }),
    );
    await page
        .getByRole('button', { name: 'Odbij', exact: true })
        .first()
        .click();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('listitem')).toHaveCount(3);
});

test('refreshes a stale plant conflict, restores its guidance and allows rejection', async ({
    mount,
    page,
}) => {
    const message =
        'Biljka se promijenila nakon slanja zahtjeva. Pregledaj trenutačno stanje i odbij zastarjeli zahtjev. Za novu promjenu potreban je novi zahtjev.';
    await page.route('**/approval-test-action', (route) =>
        route.fulfill({
            json: {
                success: false,
                conflict: true,
                code: 'plant_changed',
                message,
            },
        }),
    );
    await mount(<ApprovalTaskListHarness />);
    await page.getByRole('button', { name: 'Proširi · Gredica #118' }).click();
    await page
        .getByRole('button', { name: 'Odobri', exact: true })
        .first()
        .click();
    await expect(page.getByRole('alert')).toHaveText(message);
    await expect(page.getByRole('listitem')).toHaveCount(4);
    await expect(page.getByTestId('approval-refresh-count')).toHaveText('1');
    await expect(page.getByRole('status')).not.toContainText('Obrada zahtjeva');

    await page.route('**/approval-test-action', (route) =>
        route.fulfill({ json: { success: true } }),
    );
    await page
        .getByRole('button', { name: 'Odbij', exact: true })
        .first()
        .click();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('listitem')).toHaveCount(3);
    await expect(page.getByTestId('approval-refresh-count')).toHaveText('1');
});

test('restores an operation conflict and handles empty, pending and new task versions', async ({
    mount,
    page,
}) => {
    await page.route('**/approval-test-action', (route) =>
        route.fulfill({
            json: {
                success: false,
                message: 'Radnja se u međuvremenu promijenila.',
            },
        }),
    );
    await mount(<ApprovalTaskListHarness single />);
    await page
        .getByRole('button', { name: 'Verificiraj', exact: true })
        .click();
    await expect(page.getByRole('alert')).toHaveText(
        'Radnja se u međuvremenu promijenila.',
    );
    await expect(page.getByRole('listitem')).toHaveCount(1);
    let release: (() => void) | undefined;
    const pending = new Promise<void>((resolve) => {
        release = resolve;
    });
    await page.route('**/approval-test-action', async (route) => {
        await pending;
        await route.fulfill({ json: { success: true } });
    });
    await page
        .getByRole('button', { name: 'Verificiraj', exact: true })
        .click();
    await expect(page.getByRole('status')).toHaveText('Obrada zahtjeva: 1');
    await expect(page.getByRole('status')).toBeFocused();
    await expect(
        page.getByText('Nema zahtjeva za odobrenje.', { exact: true }),
    ).toHaveCount(0);
    release?.();
    await expect(page.getByRole('status')).toHaveText(
        'Nema zahtjeva za odobrenje.',
    );
    await page.getByRole('button', { name: 'Nova verzija radnje' }).click();
    await expect(page.getByRole('listitem')).toHaveCount(1);
});

for (const width of [390, 768, 1440]) {
    test(`keeps the queue readable and verifies sowing at ${width}px`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width, height: 900 });
        if (width === 1440)
            await page.evaluate(() =>
                document.documentElement.classList.add('dark'),
            );

        await mount(<ApprovalTaskListHarness />);
        await page
            .getByRole('button', { name: 'Proširi · Gredica #118' })
            .click();
        await expect
            .poll(() =>
                page
                    .getByRole('listitem')
                    .first()
                    .locator('img')
                    .evaluate((image) =>
                        image instanceof HTMLImageElement
                            ? image.naturalWidth
                            : 0,
                    ),
            )
            .toBeGreaterThan(0);
        await page.screenshot({
            path: test.info().outputPath(`approvals-${width}.png`),
            fullPage: true,
        });
        expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
        await expect(
            page.getByRole('button', { name: 'Odbij', exact: true }).first(),
        ).toBeInViewport();
        await page
            .getByRole('listitem')
            .last()
            .getByRole('button', { name: 'Verificiraj' })
            .click();
        await expect(
            page.getByText('Polje 9: Mrkva chantenay', { exact: true }),
        ).toHaveCount(0);
        await expect(page.getByRole('listitem')).toHaveCount(3);
    });
}

test('opens the first matching bed and inspects a photo without leaving the filtered request', async ({
    mount,
    page,
}) => {
    await mount(<ApprovalTaskListHarness />);
    await expect(page.getByText('Preostalo 4 od 4')).toBeVisible();
    await expect(page.getByRole('listitem')).toHaveCount(2);
    await expect(
        page.getByRole('button', { name: 'Proširi · Gredica #118' }),
    ).toHaveAttribute('aria-expanded', 'false');
    await page.getByRole('combobox', { name: 'Vrsta zahtjeva' }).click();
    await page.getByRole('option', { name: 'Sijanje' }).click();
    await expect(page.getByText('Preostalo 1 od 4')).toBeVisible();
    await page.getByRole('button', { name: 'Detalji i fotografije' }).click();
    await expect(page.getByText('Pokusna gredica #118')).toBeVisible();
    await page.getByRole('button', { name: /Otvori sliku 1/ }).click();
    await page
        .getByRole('button', { name: 'Zatvori pregled galerije' })
        .click();
    await expect(page.getByText('Preostalo 1 od 4')).toBeVisible();
    await expect(page.getByRole('listitem')).toContainText('Mrkva chantenay');
});

test('keeps the filtered request and scroll position when reviewing a photo in a hundred-item queue', async ({
    page,
    mount,
}) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await mount(<ApprovalTaskListHarness longQueue />);
    await expect(page.getByText('Preostalo 100 od 100')).toBeVisible();
    await expect(page.getByRole('listitem')).toHaveCount(4);
    await page.getByRole('combobox', { name: 'Vrsta zahtjeva' }).click();
    await page.getByRole('option', { name: 'Sijanje' }).click();
    await expect(page.getByText('Preostalo 25 od 100')).toBeVisible();
    await page.getByRole('button', { name: 'Proširi · Gredica 22 (' }).click();
    await page
        .getByRole('button', { name: 'Detalji i fotografije' })
        .last()
        .click();
    const open = page.getByRole('button', { name: /Otvori sliku 1/ });
    await open.scrollIntoViewIfNeeded();
    const scrollPosition = await page.evaluate(() => window.scrollY);
    await open.click();
    await page
        .getByRole('button', { name: 'Zatvori pregled galerije' })
        .click();
    await expect(open).toBeInViewport();
    await expect
        .poll(() => page.evaluate(() => window.scrollY))
        .toBe(scrollPosition);
    await expect(
        page.getByRole('list', { name: 'Gredica 22' }).getByRole('listitem'),
    ).toContainText('Mrkva chantenay');
    await expect(page.getByText('Preostalo 25 od 100')).toBeVisible();
});

test('a late failure reopens its bed while keeping the successful decision hidden', async ({
    page,
    mount,
}) => {
    let release: (() => void) | undefined;
    const pending = new Promise<void>((resolve) => {
        release = resolve;
    });
    await page.route('**/approval-test-action', async (route) => {
        if (route.request().postDataJSON().id === 'approval:tomato') {
            await pending;
            await route.fulfill({ status: 500 });
        } else await route.fulfill({ json: { success: true } });
    });
    await mount(<ApprovalTaskListHarness />);
    const approve = page.getByRole('button', { name: 'Odobri', exact: true });
    await approve.first().click();
    await approve.click();
    await expect(
        page.getByRole('button', { name: 'Verificiraj' }).first(),
    ).toBeFocused();
    release?.();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(
        page.getByRole('list', { name: 'Gredica 2' }).getByRole('listitem'),
    ).toHaveCount(1);
    await expect(approve).toBeFocused();
});
