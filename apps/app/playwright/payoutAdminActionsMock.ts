// Lists the calls on the page, so a test can see what was really sent.
async function record(...call: unknown[]) {
    const { dataset } = document.documentElement;
    dataset.payoutCalls = JSON.stringify([
        ...JSON.parse(dataset.payoutCalls ?? '[]'),
        call,
    ]);
    if (dataset.payoutFails) {
        throw new Error('An error occurred in the server.');
    }
}

export const approvePayoutAction = (...args: unknown[]) =>
    record('approve', ...args);
export const rejectPayoutAction = (...args: unknown[]) =>
    record('reject', ...args);
export const markPayoutAsPaidAction = (...args: unknown[]) =>
    record('paid', ...args);
export const setOperationPriceAction = (...args: unknown[]) =>
    record('setPrice', ...args);
export const deleteOperationPriceAction = (...args: unknown[]) =>
    record('deletePrice', ...args);
