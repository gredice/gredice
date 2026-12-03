import {
    getAppliedRaisedBedOperationSummariesForGarden,
    getCompactRaisedBedOperationSummariesForGarden,
} from '@gredice/storage';

export async function readPublicGardenOperationSummaries(
    accountId: string,
    gardenId: number,
) {
    const start = performance.now();
    const compact = await getCompactRaisedBedOperationSummariesForGarden(
        accountId,
        gardenId,
    ).catch((error: unknown) => {
        console.warn('Compact garden operation summaries unavailable', {
            errorName: error instanceof Error ? error.name : 'UnknownError',
        });
        return undefined;
    });
    const items =
        compact ??
        (await getAppliedRaisedBedOperationSummariesForGarden(
            accountId,
            gardenId,
        ));
    const reader = compact === undefined ? 'TypeScript' : 'SQL';
    return {
        items,
        serverTiming: `garden-operations;dur=${(performance.now() - start).toFixed(1)};desc=${reader}`,
    };
}
