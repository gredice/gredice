import { useGameSceneDetails } from '../../GameSceneDetailContext';
import type { CurrentGarden } from '../../hooks/useCurrentGarden';
import { useGameState } from '../../useGameState';
import { RaisedBedFieldTargetHighlight } from './RaisedBedFieldTargetHighlight';

export function RaisedBedSegmentHighlight({
    raisedBed,
    blockIndex,
    blockOffset,
}: {
    raisedBed: CurrentGarden['raisedBeds'][number] | null | undefined;
    blockIndex: number;
    blockOffset: number;
}) {
    const { renderDetails } = useGameSceneDetails();
    const localPosition = useGameState(({ gardenTargetHighlight: target }) => {
        if (!raisedBed || target?.raisedBedId !== raisedBed.id) return null;
        const position =
            raisedBed.fields.find(
                (field) =>
                    typeof field.id === 'number' && field.id === target.fieldId,
            )?.positionIndex ?? target.positionIndex;
        return position != null &&
            position >= blockOffset &&
            position < blockOffset + 9
            ? position - blockOffset
            : null;
    });
    if (!renderDetails || localPosition === null) return null;
    return (
        <RaisedBedFieldTargetHighlight
            blockIndex={blockIndex}
            orientation={raisedBed?.orientation ?? 'vertical'}
            positionIndex={localPosition}
        />
    );
}
