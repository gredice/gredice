import {
    GameCalendarIcon,
    GameInformationIcon,
    GameSearchIcon,
} from '@gredice/ui/GameIcons';
import { PlantOrSortImage } from '@gredice/ui/plants';
import { cx } from '@gredice/ui/utils';
import {
    type getRaisedBedFieldPlantingState,
    raisedBedFieldPlantingLabels,
} from './plantLifecycleMilestones';
import {
    RaisedBedFieldPlantingLabel,
    RaisedBedFieldPositionLabel,
    raisedBedFieldSplitArtClassName,
    raisedBedFieldTileClassName,
} from './RaisedBedFieldItemButton';

export type RaisedBedAdvancedSowingFieldSegment = {
    coverUrl: string | null;
    label: string;
    plantingState: ReturnType<typeof getRaisedBedFieldPlantingState>;
    value: string;
};

/**
 * A field shared by several plantings: one grass candy tile with the plants
 * side by side, each half opening its own planting.
 */
export function RaisedBedAdvancedSowingFieldItem({
    disabled,
    onSelect,
    positionIndex,
    segments,
}: {
    disabled: boolean;
    onSelect: (value: string) => void;
    positionIndex: number;
    segments: readonly RaisedBedAdvancedSowingFieldSegment[];
}) {
    const gridTemplateColumns = `repeat(${segments.length.toString()}, minmax(0, 1fr))`;
    const firstState = segments[0]?.plantingState;
    const sharedState =
        firstState &&
        segments.every((segment) => segment.plantingState === firstState)
            ? firstState
            : null;

    return (
        <div
            className={cx(
                raisedBedFieldTileClassName,
                disabled
                    ? 'pointer-events-none opacity-60'
                    : 'pointer-events-auto',
            )}
            data-advanced-sowing-field-position={positionIndex}
            data-field-appearance={sharedState ? 'ordered' : 'planted'}
            data-tone={sharedState ? 'cream' : 'grass'}
        >
            <RaisedBedFieldPositionLabel positionIndex={positionIndex} />
            <div
                className={raisedBedFieldSplitArtClassName}
                style={{ gridTemplateColumns }}
            >
                {segments.map((segment) => (
                    <span key={segment.value}>
                        <PlantOrSortImage
                            alt={segment.label}
                            coverUrl={segment.coverUrl}
                            height={52}
                            width={segments.length === 1 ? 52 : 26}
                        />
                    </span>
                ))}
            </div>
            {sharedState && <RaisedBedFieldPlantingLabel state={sharedState} />}
            <div
                className="absolute inset-0 z-10 grid overflow-hidden rounded-[inherit]"
                style={{ gridTemplateColumns }}
            >
                {segments.map((segment) => {
                    const state = segment.plantingState;
                    const status = state
                        ? raisedBedFieldPlantingLabels[state]
                        : null;
                    const Icon =
                        state === 'blocked'
                            ? GameInformationIcon
                            : state === 'verification'
                              ? GameSearchIcon
                              : GameCalendarIcon;
                    return (
                        <button
                            aria-label={`Otvori detalje biljke ${segment.label} na polju ${positionIndex + 1}${status ? ` · ${status}` : ''}`}
                            className="relative min-w-0 transition-colors hover:bg-white/30 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#4c9a1d]"
                            data-advanced-sowing-details-trigger={segment.value}
                            data-advanced-sowing-field-plant={segment.value}
                            data-advanced-sowing-field-segment={segment.value}
                            disabled={disabled}
                            key={segment.value}
                            onClick={() => onSelect(segment.value)}
                            title={
                                status
                                    ? `${segment.label} · ${status}`
                                    : segment.label
                            }
                            type="button"
                        >
                            {state && !sharedState && (
                                <span
                                    aria-hidden
                                    className="absolute bottom-0.5 left-1/2 -translate-x-1/2 rounded-full bg-background p-0.5"
                                >
                                    <Icon className="size-3" />
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
