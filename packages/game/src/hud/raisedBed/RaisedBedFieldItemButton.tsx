import { GameSeedPacketIcon } from '@gredice/ui/GameIcons';
import { Spinner } from '@gredice/ui/Spinner';
import { cx } from '@gredice/ui/utils';
import type { ButtonHTMLAttributes, CSSProperties } from 'react';
import {
    gameHoverWiggleClassName,
    gameMotionIndex,
    gamePopClassName,
} from '../../shared-ui/game-motion';
import {
    type GameTone,
    gameToneClassName,
} from '../../shared-ui/game-pieces/GamePieces';
import {
    type RaisedBedFieldPlantingState,
    raisedBedFieldPlantingLabels,
} from './plantLifecycleMilestones';
import styles from './RaisedBedFieldTile.module.css';
import { raisedBedFieldGrowthLabel } from './raisedBedFieldGrowth';

/**
 * A field's appearance shows whether its crop is a draft, awaits farm
 * work, is growing or is ready. An empty field shows the soil.
 */
export type RaisedBedFieldTileAppearance =
    | 'empty'
    | 'draft'
    | 'ordered'
    | 'planted'
    | 'ready';

const appearanceTones: Record<RaisedBedFieldTileAppearance, GameTone | null> = {
    empty: null,
    draft: 'cream',
    ordered: 'cream',
    planted: 'grass',
    ready: 'sunflower',
};

/** The plant artwork standing on a tile, at about two thirds of it. */
export const raisedBedFieldArtClassName = styles.art;

/** Plants sharing one field, side by side; set their grid columns inline. */
export const raisedBedFieldSplitArtClassName = styles.splitArt;

/** A grass candy tile for a field that is not a button. */
export const raisedBedFieldTileClassName = cx(gameToneClassName, styles.tile);

/**
 * A round badge in a field's corner stack. Pass `data-tone` with its tone;
 * see `raisedBedFieldCreamBadgeClassName` for one that stays cream.
 */
export const raisedBedFieldBadgeClassName = cx(
    gameToneClassName,
    styles.stackBadge,
);

/** A cream badge in a field's corner stack, cream on the soil in any theme. */
export const raisedBedFieldCreamBadgeClassName = cx(
    styles.stackBadge,
    styles.stackBadgeCream,
);

/** Generated artwork (a game icon) inside a corner badge. */
export const raisedBedFieldBadgeArtClassName = styles.badgeArt;

/** A line icon inside a corner badge. */
export const raisedBedFieldBadgeGlyphClassName = styles.badgeGlyph;

/** An earlier plant's picture filling a corner badge. */
export const raisedBedFieldBadgeAvatarClassName = styles.badgeAvatar;

/** A good or bad neighbour mark; pass `data-tone` with its tone. */
export const raisedBedFieldRelationBadgeClassName = cx(
    gameToneClassName,
    styles.relationBadge,
);

/** The heart or lightning inside a neighbour mark. */
export const raisedBedFieldRelationArtClassName = styles.relationArt;

export function RaisedBedFieldPositionLabel({
    positionIndex,
}: {
    positionIndex: number;
}) {
    return (
        <span
            className={styles.positionLabel}
            data-raised-bed-field-position-label
        >
            {positionIndex + 1}
        </span>
    );
}

/**
 * The seed packet medallion and its label in the middle of an empty field.
 * Decorative: the field button carries the name.
 */
export function RaisedBedFieldEmptyContent({
    label = 'Posadi',
    plantingRow,
}: {
    label?: string | null;
    plantingRow?: number;
}) {
    return (
        <span aria-hidden className={styles.emptyContent}>
            {/* Two grid steps per row let the seed follow the tile's fade. */}
            <span
                className={cx(
                    styles.emptyMedallion,
                    plantingRow !== undefined && gamePopClassName,
                )}
                data-raised-bed-seed-medallion
                style={
                    plantingRow !== undefined
                        ? gameMotionIndex(plantingRow * 2)
                        : undefined
                }
            >
                <GameSeedPacketIcon
                    className={cx(styles.emptyArt, gameHoverWiggleClassName)}
                />
            </span>
            {label ? <span className={styles.emptyLabel}>{label}</span> : null}
        </span>
    );
}

/**
 * The growth bar along the bottom edge of a growing field. Its text gives
 * the percentage; a plant that died or waits for removal gets a full red
 * bar named by `stoppedLabel` instead.
 */
export function RaisedBedFieldGrowthBar({
    progress,
    stoppedLabel,
}: {
    progress: number;
    stoppedLabel?: string;
}) {
    const isStopped = Boolean(stoppedLabel);
    const width = isStopped ? 100 : Math.min(100, Math.max(0, progress));
    const fillStyle: CSSProperties & { '--field-growth': string } = {
        '--field-growth': `${width.toString()}%`,
    };

    return (
        <span
            className={styles.growth}
            data-field-growth-progress={isStopped ? 'stopped' : width}
            data-growth-state={isStopped ? 'stopped' : 'growing'}
        >
            <span aria-hidden className={styles.growthFill} style={fillStyle} />
            <span className="sr-only">
                {stoppedLabel ?? raisedBedFieldGrowthLabel(width)}
            </span>
        </span>
    );
}

/** The "Spremno" pill centred on the bottom edge of a field ready to harvest. */
export function RaisedBedFieldReadyPill() {
    return (
        <span
            className={cx(styles.readyPill, gamePopClassName)}
            data-field-ready-pill
        >
            Spremno
        </span>
    );
}

export function RaisedBedFieldPlantingLabel({
    state,
}: {
    state: RaisedBedFieldPlantingState;
}) {
    return (
        <span
            className={styles.plantingLabel}
            data-field-planting-state={state}
        >
            {raisedBedFieldPlantingLabels[state]}
        </span>
    );
}

type RaisedBedFieldItemButtonProps = Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    'color'
> & {
    appearance?: RaisedBedFieldTileAppearance;
    isLoading?: boolean;
    positionIndex: number;
};

/** A field of the raised bed close-up as a game tile. */
export function RaisedBedFieldItemButton({
    appearance = 'empty',
    isLoading,
    children,
    className,
    positionIndex,
    type = 'button',
    ...rest
}: RaisedBedFieldItemButtonProps) {
    const tone = appearanceTones[appearance];

    return (
        <button
            className={cx(raisedBedFieldTileClassName, className)}
            data-field-appearance={appearance}
            data-tone={tone ?? undefined}
            type={type}
            {...rest}
        >
            <RaisedBedFieldPositionLabel positionIndex={positionIndex} />
            {isLoading && (
                <span className="absolute right-1 top-1">
                    <Spinner loadingLabel={'Učitavanje...'} />
                </span>
            )}
            {children}
        </button>
    );
}
