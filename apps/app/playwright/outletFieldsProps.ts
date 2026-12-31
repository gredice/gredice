/** What the server passes to the offer fields; dates as in a saved offer. */
export const outletFieldsProps = {
    initialValues: {
        plantSortId: '42',
        status: 'draft',
        outletPrice: '2.50',
        comparePrice: '4.00',
        comparePriceCents: 400,
        quantity: 3,
        initialPlantStatus: 'sprouted',
        sowingDate: '2026-12-01',
        startAt: '2026-12-28T07:00:00.000Z',
        endAt: '2027-01-04T07:00:00.000Z',
    },
    plantSortItems: [
        { value: '42', label: 'Rotkvica', comparePriceValue: '4.00' },
    ],
    renderedAt: new Date('2026-12-28T07:00:00Z'),
};
