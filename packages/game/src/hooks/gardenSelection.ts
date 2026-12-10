import {
    type GardenSelectionCandidate,
    type GardenSelectionGroup,
    resolvePreferredGarden,
} from '@gredice/js/gardenSelection';

export {
    resolveExplicitGarden,
    resolvePreferredGarden,
} from '@gredice/js/gardenSelection';

export function resolveCurrentAccountGardenId<
    TAccountGarden extends GardenSelectionCandidate,
    TCurrentGarden extends GardenSelectionCandidate,
>({
    accountGroups,
    currentAccountGardens,
    selectedGardenId,
}: {
    accountGroups:
        | readonly GardenSelectionGroup<TAccountGarden>[]
        | null
        | undefined;
    currentAccountGardens: readonly TCurrentGarden[] | null | undefined;
    selectedGardenId: number | null;
}) {
    const preferredGarden = resolvePreferredGarden(
        accountGroups,
        selectedGardenId,
    );
    if (preferredGarden?.isCurrent) {
        return preferredGarden.garden.id;
    }

    return (
        currentAccountGardens?.find((garden) => !garden.isSandbox)?.id ??
        currentAccountGardens?.[0]?.id ??
        null
    );
}
