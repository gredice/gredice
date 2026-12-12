import type { EntityStandardized } from '@gredice/storage';
import type {
    FarmScheduleDayData,
    FarmScheduleRaisedBedPhotoPreview,
} from './scheduleData';
import type { RaisedBedScheduleGroup } from './scheduleShared';
import type { ScheduleTaskAssignment } from './scheduleTaskAssignment';

export type ScheduleEntryContext = {
    dayData: FarmScheduleDayData;
    multipleFarms: boolean;
    groupById: Map<number, RaisedBedScheduleGroup>;
    photos: Promise<Map<number, FarmScheduleRaisedBedPhotoPreview>>;
    plantSortById: Map<number, EntityStandardized>;
    selectedDateKey: string;
    userId: string;
};

export function getAssignmentText(assignment: ScheduleTaskAssignment) {
    return assignment === 'mine'
        ? 'Dodijeljeno meni'
        : assignment === 'other'
          ? 'Dodijeljeno drugom članu tima'
          : 'Bez dodjele';
}

export function getScheduleLocationLabel(
    multipleFarms: boolean,
    farmId: number | null,
    bed?: string | number,
) {
    const farm = multipleFarms && farmId !== null ? `Farma ${farmId}` : null;
    if (bed == null) return farm ?? 'Cijela farma';
    return farm ? `${farm} · Gredica ${bed}` : `Gredica ${bed}`;
}

export function getScheduleLocation(
    location: string,
    positions: readonly number[],
) {
    if (!positions.length) return location;
    return `${location} · ${positions.length === 1 ? 'Polje' : 'Polja'} ${positions.join(', ')}`;
}

export function getTaskImage(entity?: EntityStandardized) {
    const plant = entity?.information?.plant;
    return (
        entity?.image?.cover?.url ??
        entity?.images?.cover?.url ??
        plant?.image?.cover?.url ??
        plant?.images?.cover?.url
    );
}
