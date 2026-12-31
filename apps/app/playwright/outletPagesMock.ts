import type { OutletOfferWithAvailability } from '@gredice/storage';

// The pages import it with the sign-in dialog, which only loads on a server.
export { AdminPageHeader } from '../components/admin/navigation/AdminPageHeader';

const offer = {
    id: 7,
    plantSortId: 42,
    sowingDate: new Date('2026-12-01T12:00:00Z'),
    initialPlantStatus: 'sprouted',
    imageUrls: [],
    outletPriceCents: 250,
    comparePriceCents: 400,
    quantity: 3,
    startAt: new Date('2026-12-28T07:00:00Z'),
    endAt: new Date('2027-07-01T06:00:00Z'),
    status: 'draft',
    adminNotes: 'Stara napomena',
    createdAt: new Date('2026-12-01T12:00:00Z'),
    updatedAt: new Date('2026-12-01T12:00:00Z'),
    isDeleted: false,
    reservedQuantity: 0,
    soldQuantity: 0,
    remainingQuantity: 3,
} satisfies OutletOfferWithAvailability;

export const auth = async () => {};
export const getOutletOffer = async () => offer;
export const getOutletOfferReservationsForOffer = async () => [];
export const getEntitiesFormatted = async () => [
    { id: 42, information: { name: 'Rotkvica' }, prices: { perPlant: 4 } },
];

// Lists the calls on the page, so a test can see what was really sent.
async function record(...call: unknown[]) {
    const { dataset } = document.documentElement;
    dataset.outletCalls = JSON.stringify([
        ...JSON.parse(dataset.outletCalls ?? '[]'),
        call,
    ]);
    await new Promise((resolve) => setTimeout(resolve, 400));
}

export const createOutletOfferAction = (data: FormData) =>
    record('create', Object.fromEntries(data));
export const updateOutletOfferAction = (id: number, data: FormData) =>
    record('update', id, Object.fromEntries(data));
export const updateOutletOfferStatusAction = (id: number, status: string) =>
    record('status', id, status);
export const duplicateOutletOfferAction = (id: number) =>
    record('duplicate', id);
