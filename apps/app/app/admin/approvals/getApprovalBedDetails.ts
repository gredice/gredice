'use server';

import { getRaisedBed, getRaisedBedDiaryEntries } from '@gredice/storage';
import { recentRaisedBedImages } from '../../../components/raised-beds/recentRaisedBedImages';
import { auth } from '../../../lib/auth/auth';
import { RaisedBedStatusDisplayItems } from '../raised-beds/[raisedBedId]/RaisedBedStatusItems';
import { RaisedBedWeedStateItems } from '../raised-beds/[raisedBedId]/RaisedBedWeedStateItems';

export async function getApprovalBedDetails(raisedBedId: number) {
    await auth(['admin']);
    if (!Number.isSafeInteger(raisedBedId) || raisedBedId <= 0) return null;
    const bed = await getRaisedBed(raisedBedId);
    if (!bed) return null;
    const weedLevel = bed.weedState?.level ?? 'none';
    return {
        name: bed.name,
        status:
            RaisedBedStatusDisplayItems.find(
                ({ value }) => value === bed.status,
            )?.label ?? bed.status,
        weeds: RaisedBedWeedStateItems.find(({ value }) => value === weedLevel)
            ?.label,
        images: recentRaisedBedImages(
            await getRaisedBedDiaryEntries(raisedBedId),
            raisedBedId,
        ),
    };
}
