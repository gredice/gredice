import type { RaisedBedFieldPlantHistoryEntry } from '../../utils/raisedBedFields';

/** Status confirms a milestone even when its date is absent in an older record. */
export function plantLifecycleMilestones(
    field: RaisedBedFieldPlantHistoryEntry,
) {
    const status = field.plantStatus ?? '';
    const harvested =
        Boolean(field.plantHarvestedDate) || status === 'harvested';
    const ready =
        Boolean(field.plantReadyDate) || status === 'ready' || harvested;
    const sprouted =
        Boolean(field.plantGrowthDate) ||
        ready ||
        ['sprouted', 'firstFlowers', 'firstFruitSet'].includes(status);
    const sowed =
        Boolean(field.plantSowDate) ||
        sprouted ||
        ['pendingVerification', 'sowed', 'notSprouted', 'died'].includes(
            status,
        );
    return { sowed, sprouted, ready, harvested };
}

export function getRaisedBedFieldPlantingState(
    field: RaisedBedFieldPlantHistoryEntry,
): 'ordered' | 'verification' | 'blocked' | null {
    if (field.toBeRemoved || field.plantDeadDate) return null;
    if (field.plantStatus === 'blocked') return 'blocked';
    if (field.plantStatus === 'pendingVerification') return 'verification';
    if (
        !plantLifecycleMilestones(field).sowed &&
        (field.plantStatus === 'new' ||
            field.plantStatus === 'planned' ||
            (!field.plantStatus && field.plantScheduledDate))
    ) {
        return 'ordered';
    }
    return null;
}

export type RaisedBedFieldPlantingState =
    | 'draft'
    | NonNullable<ReturnType<typeof getRaisedBedFieldPlantingState>>;

export const raisedBedFieldPlantingLabels: Record<
    RaisedBedFieldPlantingState,
    string
> = {
    draft: 'U košari',
    ordered: 'Čeka sijanje',
    verification: 'Provjera',
    blocked: 'Blokirano',
};
