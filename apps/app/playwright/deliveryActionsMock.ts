// Lists the calls on the page, so a test can see what was really sent. With
// `deliveryWaits` a call stays open until the page gets a "delivery-saved" event.
function mockAction(name: string) {
    return async (_previousState: unknown, formData: FormData) => {
        const { dataset } = document.documentElement;
        dataset.deliveryCalls = JSON.stringify([
            ...JSON.parse(dataset.deliveryCalls ?? '[]'),
            [name, Object.fromEntries(formData)],
        ]);
        if (dataset.deliveryWaits) {
            await new Promise((resolve) => {
                window.addEventListener('delivery-saved', resolve, {
                    once: true,
                });
            });
        }
        if (dataset.deliveryBreaks) throw new Error('Lost response');
        return JSON.parse(
            dataset.deliveryResult ?? '{"success":true,"message":"Spremljeno"}',
        );
    };
}

export const updateDeliveryRequestStatusAction = mockAction('status');
export const restoreDeliveryRequestAction = mockAction('restore');
export const changeDeliveryRequestSlotAction = mockAction('changeSlot');
export const createTimeSlotAction = mockAction('createSlot');
export const bulkGenerateSlotsAction = mockAction('generateSlots');
export const updateTimeSlotCloseAtAction = mockAction('closeAt');
