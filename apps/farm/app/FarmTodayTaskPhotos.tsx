import { use } from 'react';
import type { getFarmTodayPhotos } from './farmTodayData';
import type { FarmTodayTaskLocation } from './farmTodayModel';
import { RaisedBedScheduleGroupHeader } from './schedule/RaisedBedScheduleGroupHeader';

export function FarmTodayTaskPhotos({
    photos,
    location,
}: {
    photos: ReturnType<typeof getFarmTodayPhotos>;
    location: Exclude<FarmTodayTaskLocation, { kind: 'farm' }>;
}) {
    const previews = use(photos);
    const preview = previews?.get(location.raisedBedId);
    if (!preview?.photoCount) return null;
    return (
        <RaisedBedScheduleGroupHeader
            physicalId={location.physicalId}
            photoPreview={preview}
        />
    );
}
