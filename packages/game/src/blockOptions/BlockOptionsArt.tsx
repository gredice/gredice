import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import {
    gamePopCardClassName,
    gamePopCardOutClassName,
} from '../shared-ui/game-motion';
import {
    GameMedallion,
    gameCandyClassName,
    gameChipClassName,
    gameToneClassName,
} from '../shared-ui/game-pieces/GamePieces';
import { useOptionalGameState } from '../useGameState';
import styles from './BlockOptionsArt.module.css';
import {
    type BlockOptionsArt,
    type BlockOptionsTone,
    blockOptionsArtSrc,
    getBlockOptionsArtTone,
} from './blockOptionsArtwork';

/** Class names for a pop-up tile, so its medallion reacts to the tile. */
export const blockOptionsTileClassName = styles.tile;

/**
 * A chunky candy button in a role colour. Pass `data-tone` with the same
 * tone on the element.
 */
export function blockOptionsCandyClassName(className?: string) {
    return gameCandyClassName(className);
}

/** A sunflower price chip. */
export const blockOptionsChipClassName = gameChipClassName;

/**
 * The item picker as a drop zone while a block is carried, tinted in the
 * tone of its artwork: dashed, then solid and glowing while `active` (the
 * block is over it). Pass `data-tone` with that tone on the element.
 */
export function blockOptionsDropZoneClassName(active: boolean) {
    return cx(
        gameToneClassName,
        styles.dropZone,
        active && styles.dropZoneActive,
    );
}

/**
 * The candy label in the middle of the drop zone, holding its medallion.
 * Pass `data-tone`, and `data-active="true"` while the block is over the
 * drop zone: the label fills with the tone and the medallion tips forward.
 */
export const blockOptionsDropBadgeClassName = cx(
    gameToneClassName,
    styles.dropBadge,
);

const medallionSizes = {
    sm: { box: 'sm', image: 'size-8', pixels: 32 },
    md: { box: 'md', image: 'size-10', pixels: 40 },
    lg: { box: 'xl', image: 'size-14', pixels: 56 },
} as const;

/**
 * A round candy token holding one piece of generated HUD artwork. With
 * `pop` it bounces in when it mounts; `popIndex` staggers a row of them.
 */
export function BlockOptionsMedallion({
    art,
    className,
    pop = false,
    popIndex,
    size = 'md',
    tone = getBlockOptionsArtTone(art),
}: {
    art: BlockOptionsArt;
    className?: string;
    pop?: boolean;
    popIndex?: 0 | 1 | 2 | 3 | 'late';
    size?: keyof typeof medallionSizes;
    tone?: BlockOptionsTone;
}) {
    const appBaseUrl = useOptionalGameState((state) => state.appBaseUrl, '');
    const dimensions = medallionSizes[size];
    return (
        <GameMedallion
            className={cx(pop && styles.pop, className)}
            data-block-options-medallion={art}
            data-pop-index={popIndex}
            size={dimensions.box}
            tone={tone}
        >
            <Image
                alt=""
                className={cx(dimensions.image, 'max-w-none object-contain')}
                draggable={false}
                height={dimensions.pixels}
                loading="eager"
                src={appBaseUrl + blockOptionsArtSrc[art]}
                unoptimized
                width={dimensions.pixels}
            />
        </GameMedallion>
    );
}

/**
 * The confetti ring a pop-up opens with, drawn once from the point it grows
 * out of. Not drawn under reduced motion.
 */
export function BlockOptionsBurst({ className }: { className?: string }) {
    return (
        <span
            aria-hidden
            className={cx(styles.burst, className)}
            data-block-options-burst
        >
            <span className={styles.burstRing} />
            <span className={styles.burstSparkle} />
            <span className={styles.burstSparkle} />
            <span className={styles.burstSparkle} />
            <span className={styles.burstSparkle} />
            <span className={styles.burstSparkle} />
            <span className={styles.burstSparkle} />
            <span className={styles.burstSparkle} />
        </span>
    );
}

/**
 * Bounces an element in when it mounts, like a medallion; set
 * `data-pop-index` on it to stagger it.
 */
export const blockOptionsPopClassName = styles.pop;

/**
 * The carry hint grows out of its tail with a small overshoot: the shared
 * card pop, from the tail's offset.
 */
export const blockOptionsBubblePopClassName = cx(
    gamePopCardClassName,
    styles.bubble,
);

/**
 * A bubble shrinks back into the point it grew from (`--motion-origin`)
 * and fades as it leaves: the shared card exit.
 */
export const blockOptionsBubbleExitClassName = gamePopCardOutClassName;

/**
 * The Expand bar rises with a small bounce, never from transparent and never
 * scaled (its lift and 44 px buttons are measured while it enters).
 */
export const blockOptionsBarPopClassName = styles.barPop;

/**
 * The candy of the Expand knob: it lifts on hover and grows past its size
 * while dragged. Only the candy moves; the knob around it holds the
 * pointer.
 */
export const blockOptionsExpandKnobClassName = styles.expandKnob;
