import type { HarvestTraceLinkAdminDetail } from '@gredice/storage';

// The page imports it with the sign-in dialog, which only loads on a server.
export { AdminPageHeader } from '../components/admin/navigation/AdminPageHeader';

const createdAt = new Date('2026-12-01T12:00:00Z');

const trace = {
    id: 7,
    publicToken: 'made-up-trace-token',
    status: 'active',
    publicPath: '/trag/made-up-trace-token',
    plantSortName: 'Rotkvica',
    raisedBedName: 'Gredica 1',
    raisedBedPhysicalId: '12',
    fieldLabel: '3',
    harvestLabel: 'Berba',
    harvestOperationId: 21,
    raisedBedId: 4,
    raisedBedFieldId: 5,
    gardenId: 6,
    accountId: 'account-test',
    createdAt,
    updatedAt: createdAt,
    printedAt: null,
    revokedAt: null,
    scanCount: 0,
    firstScannedAt: null,
    lastScannedAt: null,
    plantPlaceEventId: null,
    plantingId: null,
    plantSortId: 42,
    fieldPositionIndex: 2,
    timeline: {
        token: 'made-up-trace-token',
        title: 'Rotkvica',
        subtitle: 'Gredica 1',
        plantSortName: 'Rotkvica',
        context: {
            raisedBedPhysicalId: '12',
            raisedBedName: 'Gredica 1',
            fieldLabel: '3',
            harvestLabel: 'Berba',
        },
        statistics: {
            wateringCount: 0,
            imageCount: 0,
            images: [],
            otherOperationCount: 0,
            otherOperationNames: [],
            statusDates: [],
        },
        timeline: [
            {
                id: 'sowing',
                kind: 'lifecycle',
                // Already the 28th in Zagreb.
                occurredAt: '2026-12-27T23:30:00.000Z',
                title: 'Sijanje',
            },
        ],
    },
} satisfies HarvestTraceLinkAdminDetail;

export const auth = async () => {};
export const getHarvestTraceLinkAdminDetail = async () => trace;

// Lists the calls on the page, so a test can see what was really sent.
export async function updateHarvestTraceStatusAction(data: FormData) {
    const { dataset } = document.documentElement;
    dataset.traceCalls = JSON.stringify([
        ...JSON.parse(dataset.traceCalls ?? '[]'),
        Object.fromEntries(data),
    ]);
    await new Promise((resolve) => setTimeout(resolve, 400));
}
