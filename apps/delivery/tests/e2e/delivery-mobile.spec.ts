import { expect, type Page, test } from '@playwright/test';
import { deliverySyncTimeoutMs } from '../../lib/deliverySyncRequest';
import { installGeolocationDouble } from '../deliveryBrowserDoubles';
import {
    customerJourneyDashboard,
    driverActiveDashboard,
    driverHandoffManifest,
    driverPlanningDashboard,
} from './deliveryJourneyFixtures';
import { installQrCamera, showQr } from './deliveryQrCamera';
import { installDeliveryTestSession } from './deliveryTestSession';

test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 375, height: 667 },
});

async function installDriver(page: Page, baseURL: string | undefined) {
    if (!baseURL) throw new Error('Delivery E2E requires a baseURL.');
    const userId = 'driver-quality-4146';
    await installGeolocationDouble(page);
    await installDeliveryTestSession({ page, baseURL, role: 'driver', userId });
    await page.route('**/api/users/current-claims', (route) =>
        route.fulfill({
            json: {
                id: userId,
                userName: 'Vozač Dostavljač',
                role: 'driver',
                accounts: [{ accountId: 'account-delivery-quality-4146' }],
            },
        }),
    );
}

test('replays an offline arrival before bulk completion and retries a lost receipt with the original operation', async ({
    page,
    baseURL,
    context,
}) => {
    await installDriver(page, baseURL);
    await page.route('**/api/dashboard**', (route) =>
        route.fulfill({ json: driverActiveDashboard('driver', 'pending') }),
    );
    await page.route('**/stops/101/handoff/mutations', (route) =>
        route.fulfill({ json: driverHandoffManifest() }),
    );
    const operations: { kind: string; body: unknown }[] = [];
    await page.route(/\/stops\/101\/(arrive|deliver)$/, async (route) => {
        const request = route.request();
        const kind = request.url().endsWith('/arrive') ? 'arrive' : 'deliver';
        const body: unknown = request.postDataJSON();
        if (
            !body ||
            typeof body !== 'object' ||
            !('clientOperationId' in body)
        ) {
            throw new Error('Missing idempotency key');
        }
        operations.push({ kind, body });
        if (kind === 'deliver' && operations.length === 2) {
            // The server accepted this operation, but the client never got its receipt.
            await route.abort('connectionreset');
            return;
        }
        await route.fulfill({
            json: {
                clientOperationId: body.clientOperationId,
                replayed: kind === 'deliver',
                result: {
                    kind,
                    targetStopId: 101,
                    affectedStopIds: [101, 102],
                    routeRevision: kind === 'arrive' ? 2 : 3,
                    reroutePending: false,
                    runCompleted: kind === 'deliver',
                    ...(kind === 'deliver'
                        ? {
                              override: {
                                  reason: 'manual-handoff',
                                  bypassed: ['handoff-review'],
                              },
                          }
                        : {}),
                },
            },
        });
    });
    await page.goto('/');
    const arrive = page.getByRole('button', { name: 'Stigao sam' });
    await expect(arrive).toBeEnabled();
    await context.setOffline(true);
    await expect(page.getByText(/Veza nije dostupna/)).toBeVisible();
    await arrive.tap();
    await expect(
        page.getByRole('button', { name: 'Dolazak čeka potvrdu' }),
    ).toBeDisabled();
    await page.getByRole('button', { name: 'Dostavi 2 · dalje' }).tap();
    const dialog = page.getByRole('dialog', { name: 'Potvrdi dostavu' });
    await dialog
        .getByLabel('Razlog operativne iznimke')
        .selectOption('manual-handoff');
    await dialog
        .getByRole('button', { name: 'Potvrdi iznimku i dostavu' })
        .tap();
    await expect(
        page
            .getByText(
                /Dostava je spremljena na uređaju i čeka potvrdu poslužitelja/,
            )
            .first(),
    ).toBeVisible();
    expect(operations).toEqual([]);

    await context.setOffline(false);
    const retry = page.getByRole('button', {
        name: 'Pokušaj ponovno',
        exact: true,
    });
    await expect(retry).toBeEnabled();
    await expect(
        page.getByText(/Potvrda poslužitelja nije stigla/),
    ).toBeVisible();
    expect(operations).toMatchObject([
        { kind: 'arrive', body: { expectedRouteRevision: 1 } },
        {
            kind: 'deliver',
            body: {
                expectedRouteRevision: 2,
                completionOverride: { reason: 'manual-handoff' },
            },
        },
    ]);
    await expect(page.getByText('Ruta je završena')).toHaveCount(0);
    await retry.tap();
    await expect(page.getByText('Ruta je završena')).toBeVisible();
    expect(operations).toHaveLength(3);
    expect(operations[2]).toEqual(operations[1]);
});

test('decodes two camera labels in one session and releases the video track', async ({
    page,
    baseURL,
}) => {
    await installDriver(page, baseURL);
    const dashboard = driverPlanningDashboard('driver');
    await page.route('**/api/dashboard**', (route) =>
        route.fulfill({ json: dashboard }),
    );
    await page.goto('/');
    await installQrCamera(page);
    await page.getByRole('button', { name: 'Skeniraj QR kodove' }).tap();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText(/Kamera je aktivna/)).toBeVisible();
    await expect(dialog.getByLabel('Ručni unos')).not.toBeFocused();
    for (const order of dashboard.batches[0].orders.slice(0, 2)) {
        const path = order.harvest.tracePath;
        if (!path) throw new Error('Test label is missing');
        await showQr(page, path);
        await expect(
            dialog.getByText(order.harvest.plantName, { exact: false }),
        ).toBeVisible();
    }
    await dialog.getByRole('button', { name: 'Završi skeniranje' }).tap();
    await expect(page.locator('html')).toHaveAttribute(
        'data-video-track',
        'ended',
    );
    await expect(
        page.getByRole('button', { name: /Pokreni rutu s 2/ }),
    ).toBeEnabled();
});

function scannedHandoffManifest(scanned: ReadonlySet<number>) {
    const manifest = driverHandoffManifest();
    return {
        ...manifest,
        items: manifest.items.map((item) =>
            scanned.has(item.stopId)
                ? {
                      ...item,
                      state: 'scanned',
                      verifiedAt: new Date().toISOString(),
                  }
                : item,
        ),
        scannedCount: scanned.size,
        unverifiedCount: manifest.items.length - scanned.size,
    };
}

function handoffScan(body: unknown) {
    if (
        !body ||
        typeof body !== 'object' ||
        !('mutations' in body) ||
        !Array.isArray(body.mutations) ||
        body.mutations.length !== 1
    )
        throw new Error('Missing handoff operation');
    const mutation: unknown = body.mutations[0];
    if (
        !mutation ||
        typeof mutation !== 'object' ||
        !('tracePath' in mutation) ||
        typeof mutation.tracePath !== 'string' ||
        !('clientOperationId' in mutation) ||
        typeof mutation.clientOperationId !== 'string'
    )
        throw new Error('Invalid handoff scan');
    return {
        clientOperationId: mutation.clientOperationId,
        tracePath: mutation.tracePath,
    };
}

function scanReceipt(clientOperationId: string, stopId: number) {
    return {
        results: [
            {
                clientOperationId,
                retryAttempt: 0,
                replayed: false,
                result: {
                    kind: 'scan',
                    outcome: 'applied',
                    affectedStopIds: [stopId],
                    itemState: 'scanned',
                },
            },
        ],
    };
}

test('scanned labels reach the current handoff and a reviewed delivery needs no override', async ({
    page,
    baseURL,
}) => {
    await installDriver(page, baseURL);
    const dashboard = driverActiveDashboard('driver');
    const deliveries = dashboard.activeRun?.stops[0].deliveries;
    if (!deliveries) throw new Error('Missing fixture stop');
    await page.route('**/api/dashboard**', (route) =>
        route.fulfill({ json: dashboard }),
    );
    const scanned = new Set<number>();
    await page.route('**/stops/101/handoff/mutations', async (route) => {
        if (route.request().method() === 'GET') {
            await route.fulfill({ json: scannedHandoffManifest(scanned) });
            return;
        }
        const mutation = handoffScan(route.request().postDataJSON());
        const stopId = deliveries.find(
            (item) => item.harvest.tracePath === mutation.tracePath,
        )?.stopId;
        if (!stopId || scanned.has(stopId))
            throw new Error('Unexpected handoff scan');
        scanned.add(stopId);
        await route.fulfill({
            json: scanReceipt(mutation.clientOperationId, stopId),
        });
    });
    await page.goto('/');
    await installQrCamera(page);
    await page.getByRole('button', { name: 'Provjeri QR kodove' }).tap();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText(/Kamera je aktivna/)).toBeVisible();
    for (const delivery of deliveries) {
        const path = delivery.harvest.tracePath;
        if (!path) throw new Error('Missing handoff label');
        await showQr(page, path);
        await expect(dialog.getByRole('log')).toContainText(
            delivery.harvest.plantName,
        );
    }
    await dialog.getByRole('button', { name: 'Završi provjeru' }).tap();
    await expect.poll(() => scanned.size).toBe(2);
    await page.getByRole('button', { name: 'Dostavi 2 · dalje' }).tap();
    await expect(
        dialog.getByRole('button', { name: 'Potvrdi dostavu i nastavi' }),
    ).toBeEnabled();
    await expect(dialog.getByLabel('Razlog operativne iznimke')).toHaveCount(0);
});

async function installCustomer(page: Page, baseURL: string | undefined) {
    if (!baseURL) throw new Error('Delivery E2E requires a baseURL.');
    await page.clock.install();
    const customer = customerJourneyDashboard().user;
    await installDeliveryTestSession({
        baseURL,
        page,
        role: 'user',
        userId: customer.id,
    });
    await page.route('**/api/users/current-claims', (route) =>
        route.fulfill({
            json: {
                id: customer.id,
                userName: customer.displayName,
                role: customer.role,
                accounts: [{ accountId: 'account-delivery-quality-4146' }],
            },
        }),
    );
    await page.route('**/api/map/run-customer-quality-4146**', (route) =>
        route.fulfill({
            body: Buffer.from('R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=', 'base64'),
            contentType: 'image/gif',
        }),
    );
}

test('a stalled online refresh preserves the customer dashboard and offers a working retry', async ({
    baseURL,
    page,
}) => {
    await installCustomer(page, baseURL);
    let attempts = 0;
    await page.route('**/api/dashboard**', (route) => {
        attempts++;
        // Leave the background request unanswered until the client aborts it.
        if (attempts === 2) return;
        return route.fulfill({ json: customerJourneyDashboard() });
    });
    await page.goto('/');
    const activeDelivery = page.getByRole('heading', {
        name: 'Aktivna rajčica',
    });
    await expect(activeDelivery).toBeVisible();
    await page.clock.fastForward(10_001);
    await expect.poll(() => attempts).toBe(2);
    await page.clock.fastForward(deliverySyncTimeoutMs + 1);
    await expect(page.getByText('Podaci nisu ažurni')).toBeVisible();
    await expect(activeDelivery).toBeVisible();
    await page.getByRole('button', { name: 'Osvježi podatke' }).tap();
    await expect(
        page.getByRole('status', { name: 'Podaci su ponovno ažurni' }),
    ).toBeFocused();
    expect(attempts).toBe(3);
});

test('the customer map expires offline and a confirmed receipt replaces it on reconnect', async ({
    baseURL,
    page,
    context,
}) => {
    await installCustomer(page, baseURL);
    let delivered = false;
    await page.route('**/api/dashboard**', (route) =>
        route.fulfill({ json: customerJourneyDashboard(delivered) }),
    );
    await page.goto('/');
    const map = page.getByRole('img', {
        name: /lokacija vozača i moja dostava/i,
    });
    await expect(map).toBeVisible();
    await context.setOffline(true);
    await expect(page.getByText(/Uređaj je izvan mreže/)).toBeVisible();
    await page.clock.fastForward(25_000);
    await expect(page.getByText('Lokacija vozača kasni.')).toBeVisible();
    await expect(map).toBeVisible();
    await page.clock.fastForward(90_000);
    await expect(
        page.getByText('Praćenje je trenutačno izvan mreže.'),
    ).toBeVisible();
    await expect(map).toHaveCount(0);
    delivered = true;
    await context.setOffline(false);
    await expect(
        page.getByRole('region', {
            name: 'Potvrda o dostavi · Aktivna rajčica',
        }),
    ).toContainText('QR etiketa provjerena je pri predaji.');
    await expect(page.getByText('Podaci nisu ažurni')).toHaveCount(0);
    await expect(map).toHaveCount(0);
});

test('two tabs retry a failed handoff only on a deliberate rescan with the original operation', async ({
    page,
    context,
    baseURL,
}) => {
    const peer = await context.newPage();
    await context.route('**/api/dashboard**', (route) =>
        route.fulfill({ json: driverActiveDashboard('driver') }),
    );
    const attempts: unknown[] = [];
    const scanned = new Set<number>();
    let repeatRequested = false;
    let manifestReadAfterReceipt = false;
    await context.route('**/stops/101/handoff/mutations', async (route) => {
        if (route.request().method() === 'GET') {
            if (scanned.size) manifestReadAfterReceipt = true;
            return route.fulfill({ json: scannedHandoffManifest(scanned) });
        }
        const body: unknown = route.request().postDataJSON();
        const mutation = handoffScan(body);
        attempts.push(body);
        if (repeatRequested && attempts.length === 2) {
            scanned.add(101);
            return route.fulfill({
                json: scanReceipt(mutation.clientOperationId, 101),
            });
        }
        // Bound requests even if the feedback loop regresses.
        await route.fulfill({
            status: attempts.length === 1 ? 503 : 409,
            json: { code: 'test-failure' },
        });
    });
    for (const tab of [peer, page]) {
        await installDriver(tab, baseURL);
        await tab.goto('/');
        await expect(
            tab.getByRole('button', { name: 'Provjeri QR kodove' }),
        ).toBeEnabled();
    }
    await page.evaluate(() =>
        Object.defineProperty(navigator, 'mediaDevices', { value: undefined }),
    );
    async function scanTomato() {
        await page.getByRole('button', { name: 'Provjeri QR kodove' }).tap();
        await page
            .getByLabel('Ručni unos')
            .fill('https://www.gredice.com/trag/tomato-quality-4146');
        repeatRequested = attempts.length === 1;
        await page.getByRole('button', { name: 'Dodaj kod' }).tap();
        // The new scan entry moves the finish button down in the dialog.
        await expect(page.getByRole('log')).toContainText('Rajčica Roma');
        await page.getByRole('button', { name: 'Završi provjeru' }).tap();
        await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    await scanTomato();
    for (const tab of [peer, page]) {
        await expect(
            tab.getByText('Slanje nije uspjelo', { exact: true }),
        ).toBeVisible();
        await expect(
            tab.getByRole('button', { name: 'Dostavi 2 · dalje' }),
        ).toBeEnabled();
    }
    expect(attempts).toHaveLength(1);
    expect(handoffScan(attempts[0]).tracePath).toBe(
        '/trag/tomato-quality-4146',
    );
    await scanTomato();
    await expect.poll(() => manifestReadAfterReceipt).toBe(true);
    for (const tab of [peer, page]) {
        const item = tab
            .getByRole('list', { name: 'Urodi na ovoj stanici' })
            .getByRole('listitem')
            .filter({ hasText: 'Rajčica Roma' });
        await expect(
            item.getByText('Provjereno', { exact: true }),
            tab === peer ? 'peer tab' : 'scanning tab',
        ).toBeVisible();
        await expect(item).not.toContainText(
            /Slanje nije uspjelo|Čeka slanje|Šalje se/,
        );
    }
    expect(attempts).toHaveLength(2);
    expect(attempts[1]).toEqual(attempts[0]);
});
