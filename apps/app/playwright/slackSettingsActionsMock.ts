// Lists the saved channels on the page, so a test can see what was really sent.
export async function updateSlackNotificationChannelAction(
    _state: unknown,
    data: FormData,
) {
    const { dataset } = document.documentElement;
    dataset.savedChannels = JSON.stringify([
        ...JSON.parse(dataset.savedChannels ?? '[]'),
        data.get('slackChannelId'),
    ]);
    await new Promise((resolve) => setTimeout(resolve, 400));
    return { success: true, message: 'Kanal je spremljen.' };
}
