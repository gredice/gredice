import { PlantOrSortImage } from '@gredice/ui/plants';
import { cx } from '@gredice/ui/utils';
import {
    RaisedBedFieldPositionLabel,
    raisedBedFieldSplitArtClassName,
    raisedBedFieldTileClassName,
} from './RaisedBedFieldItemButton';

export type RaisedBedAdvancedSowingFieldSegment = {
    coverUrl: string | null;
    label: string;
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

    return (
        <div
            className={cx(
                raisedBedFieldTileClassName,
                disabled
                    ? 'pointer-events-none opacity-60'
                    : 'pointer-events-auto',
            )}
            data-advanced-sowing-field-position={positionIndex}
            data-field-appearance="planted"
            data-tone="grass"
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
            <div
                className="absolute inset-0 z-10 grid overflow-hidden rounded-[inherit]"
                style={{ gridTemplateColumns }}
            >
                {segments.map((segment) => (
                    <button
                        aria-label={`Otvori detalje biljke ${segment.label} na polju ${(positionIndex + 1).toString()}`}
                        className="min-w-0 transition-colors hover:bg-white/30 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#4c9a1d]"
                        data-advanced-sowing-details-trigger={segment.value}
                        data-advanced-sowing-field-plant={segment.value}
                        data-advanced-sowing-field-segment={segment.value}
                        disabled={disabled}
                        key={segment.value}
                        onClick={() => onSelect(segment.value)}
                        title={segment.label}
                        type="button"
                    />
                ))}
            </div>
        </div>
    );
}
