export const getAccountData = async () => ({ users: [], gardens: [] });
export const getGardenRaisedBeds = async () => [];

// Lists the times on the page, so a test can see what was really sent.
export async function createNotificationAction(
    _state: unknown,
    data: FormData,
) {
    const { dataset } = document.documentElement;
    dataset.sentTimes = JSON.stringify([
        ...JSON.parse(dataset.sentTimes ?? '[]'),
        data.get('timestamp'),
    ]);
    await new Promise((resolve) => setTimeout(resolve, 400));
    return dataset.refusedTime
        ? { success: false, message: dataset.refusedTime }
        : { success: true };
}
