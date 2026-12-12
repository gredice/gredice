import { expect, test } from '@playwright/test';
import type { DeliveryPickupStepSummary } from '../../lib/deliveryDashboardTypes';
import { parseDeliveryPickupMutationRequest } from '../../lib/deliveryPickupMutationRequest';
import { installGeolocationDouble } from '../deliveryBrowserDoubles';
import {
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

test('scans two pickup labels offline and unlocks the destination only after manifest confirmation', async ({
    page,
    baseURL,
    context,
}) => {
    if (!baseURL) throw new Error('Delivery E2E requires a baseURL.');
    const dashboard = driverActiveDashboard('driver', 'pending');
    const run = dashboard.activeRun;
    const destination = run?.routeSteps[0];
    if (!run || destination?.kind !== 'delivery')
        throw new Error('Missing fixture destination');
    const batch = driverPlanningDashboard('driver').batches[0];
    const items = destination.stop.deliveries.map((delivery) => {
        if (!delivery.stopId || !delivery.harvest.tracePath)
            throw new Error('Missing fixture pickup label');
        return {
            id: `item-${delivery.stopId}`,
            stopId: delivery.stopId,
            requestId: delivery.requestId,
            stopKey: batch.orders[0].stopKey,
            harvest: delivery.harvest,
            tracePath: delivery.harvest.tracePath,
        };
    });
    const scanned = new Set<number>();
    const operations: string[] = [];
    let confirmed = false;
    await installGeolocationDouble(page);
    await installDeliveryTestSession({
        page,
        baseURL,
        role: 'driver',
        userId: dashboard.user.id,
    });
    await page.route('**/api/users/current-claims', (route) =>
        route.fulfill({
            json: {
                id: dashboard.user.id,
                userName: dashboard.user.displayName,
                role: 'driver',
                accounts: [{ accountId: 'account-delivery-quality-4146' }],
            },
        }),
    );
    await page.route('**/api/dashboard**', (route) => {
        const counts = {
            expectedCount: items.length,
            scannedCount: scanned.size,
            remainingCount: items.length - scanned.size,
            missingLabelCount: 0,
            notReadyCount: 0,
        };
        const pickup: DeliveryPickupStepSummary = {
            id: 'pickup-hq',
            pickupLocationId: batch.pickupLocationId,
            sequence: 1,
            itinerarySequence: 1,
            name: batch.pickupLocationName ?? 'Gredice HQ',
            address: batch.pickupAddress ?? '',
            estimatedArrivalAt: null,
            estimatedTravelSeconds: null,
            estimatedDistanceMeters: null,
            serviceDurationSeconds: 600,
            state: confirmed
                ? 'confirmed'
                : scanned.size
                  ? 'partial'
                  : 'pending',
            isCurrent: !confirmed,
            ...counts,
            manifests: [
                {
                    id: 'manifest-hq',
                    timeSlotId: batch.slotId,
                    startAt: batch.startAt,
                    endAt: batch.endAt,
                    state: confirmed ? 'confirmed' : 'pending',
                    confirmedAt: confirmed ? new Date().toISOString() : null,
                    ...counts,
                    items: items.map((item) => ({
                        ...item,
                        state: scanned.has(item.stopId) ? 'scanned' : 'ready',
                        resolvedAt: scanned.has(item.stopId)
                            ? new Date().toISOString()
                            : null,
                    })),
                },
            ],
        };
        const actionState = confirmed ? 'current' : 'locked';
        const stop = { ...destination.stop, actionState, isCurrent: confirmed };
        return route.fulfill({
            json: {
                ...dashboard,
                activeRun: {
                    ...run,
                    routePlanVersion: 2,
                    stops: [stop],
                    routeSteps: [
                        {
                            kind: 'pickup',
                            itinerarySequence: 1,
                            actionState: confirmed ? 'completed' : 'current',
                            pickup,
                        },
                        {
                            ...destination,
                            itinerarySequence: 2,
                            actionState,
                            stop,
                        },
                    ],
                },
            },
        });
    });
    await page.route('**/stops/101/handoff/mutations', (route) =>
        route.fulfill({ json: driverHandoffManifest() }),
    );
    await page.route('**/pickups/pickup-hq/mutations', async (route) => {
        const mutations = parseDeliveryPickupMutationRequest(
            route.request().postDataJSON(),
        );
        if (mutations?.length !== 1)
            throw new Error('Expected one pickup mutation');
        const [mutation] = mutations;
        const { clientOperationId } = mutation;
        operations.push(clientOperationId);
        const acknowledge = (result: object) =>
            route.fulfill({
                json: {
                    results: [{ clientOperationId, replayed: false, result }],
                },
            });
        if (mutation.kind === 'scan') {
            const item = items.find(
                (item) => item.tracePath === mutation.traceToken,
            );
            if (!item || scanned.has(item.stopId))
                throw new Error('Unexpected pickup label');
            scanned.add(item.stopId);
            return acknowledge({
                kind: 'scan',
                outcome: 'applied',
                affectedStopIds: [item.stopId],
                itemState: 'scanned',
            });
        }
        expect(mutation).toMatchObject({
            kind: 'confirm-manifest',
            manifestId: 'manifest-hq',
        });
        expect(scanned.size).toBe(2);
        confirmed = true;
        await acknowledge({
            kind: 'confirm-manifest',
            outcome: 'applied',
            affectedStopIds: [...scanned],
            manifestId: 'manifest-hq',
            manifestState: 'confirmed',
        });
    });
    await page.goto('/');
    await installQrCamera(page);
    await page.getByRole('button', { name: 'Skeniraj urode' }).tap();
    const dialog = page.getByRole('dialog', { name: 'Preuzimanje uroda' });
    await expect(dialog.getByText(/Kamera je aktivna/)).toBeVisible();
    await context.setOffline(true);
    await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);
    for (const item of items) {
        await showQr(page, item.tracePath);
        await expect(dialog.getByRole('log')).toContainText(
            item.harvest.plantName,
        );
    }
    await expect(dialog).toContainText('2 preuzeto');
    await dialog.getByRole('button', { name: 'Završi skeniranje' }).tap();
    await expect(page.locator('html')).toHaveAttribute(
        'data-video-track',
        'ended',
    );
    const confirm = page.getByRole('button', {
        name: 'Potvrdi preuzimanje i nastavi',
    });
    const arrive = page.getByRole('button', { name: 'Stigao sam' });
    await expect(confirm).toBeDisabled();
    await expect(arrive).toHaveCount(0);
    expect(operations).toEqual([]);

    await context.setOffline(false);
    await expect(confirm).toBeEnabled();
    expect([...scanned]).toEqual(items.map((item) => item.stopId));
    await expect(arrive).toHaveCount(0);
    await confirm.tap();
    await expect(arrive).toBeEnabled();
    expect(operations).toHaveLength(3);
    expect(new Set(operations).size).toBe(3);
});
