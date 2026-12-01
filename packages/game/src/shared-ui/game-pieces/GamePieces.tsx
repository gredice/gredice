import { cx } from '@gredice/ui/utils';
import type {
    ButtonHTMLAttributes,
    HTMLAttributes,
    ReactNode,
    Ref,
} from 'react';
import styles from './GamePieces.module.css';

/**
 * Colour role of a game piece (GAME_ART.md role table): sunflower yellow,
 * water blue, grass green, ripe red, carrot orange, and the cream of the
 * HUD cards.
 */
export type GameTone =
    | 'sunflower'
    | 'water'
    | 'grass'
    | 'ripe'
    | 'carrot'
    | 'cream';

/**
 * Exposes `--tone`, `--tone-tint`, `--tone-rim`, `--tone-face` and
 * `--tone-ink` for the `data-tone` set on the same element, for CSS
 * modules that colour their own pieces by role.
 */
export const gameToneClassName = styles.toned;

/** A cream game card with a chunky rim, thicker along the bottom. */
export const gameCardClassName = styles.card;

/** A thin rule between the parts of a card; size it with utilities. */
export const gameCardRuleClassName = styles.cardRule;

/**
 * Corners of a candy button: `rounded` (14 px) by default, `round` for an
 * icon button in a pill card, or `round-on-phones` for one that shows its
 * label only from tablets up. Pass it as `data-shape`.
 */
export type GameCandyShape = 'rounded' | 'round' | 'round-on-phones';

/**
 * A chunky candy button in a role colour. Pass `data-tone` with the tone,
 * and `data-shape` for a round button, on the same element.
 */
export function gameCandyClassName(className?: string) {
    return cx(styles.toned, styles.candy, className);
}

/** A sunflower chip for sunflower counts and prices. */
export const gameChipClassName = styles.chip;

/**
 * A filter chip. It turns into a grass candy while `aria-pressed`,
 * `aria-selected` or `aria-current` is true, or Radix `data-state` is
 * `active` or `on`.
 */
export const gameChipTabClassName = styles.chipTab;

/**
 * A raised socket an item stands in. Set `data-active="true"` on it while
 * its item or category is open.
 */
export const gameSocketClassName = styles.socket;

/** A small cream tag. */
export const gameTagClassName = styles.tag;

/** Box sizes of a medallion. The artwork fills about 80 % of it. */
const medallionSizes = {
    xs: 'size-7',
    sm: 'size-9',
    md: 'size-11',
    lg: 'size-14',
    xl: 'size-16',
} as const;

export type GameMedallionSize = keyof typeof medallionSizes;

/**
 * A round candy token holding one piece of artwork, usually a game icon
 * from `@gredice/ui/GameIcons`. Decorative: name the control around it.
 */
export function GameMedallion({
    children,
    className,
    size = 'md',
    tone = 'cream',
    ...rest
}: {
    children: ReactNode;
    className?: string;
    size?: GameMedallionSize;
    tone?: GameTone;
} & Omit<HTMLAttributes<HTMLSpanElement>, 'children' | 'className'>) {
    return (
        <span
            aria-hidden
            className={cx(
                styles.toned,
                styles.medallion,
                medallionSizes[size],
                className,
            )}
            data-game-medallion=""
            data-tone={tone}
            {...rest}
        >
            {children}
        </span>
    );
}

/**
 * A red count badge pinned to the top right of its (relative) parent.
 * Without children it is a plain dot. Decorative: put the count in the
 * name of the control it sits on.
 */
export function GameBadge({
    children,
    className,
}: {
    children?: ReactNode;
    className?: string;
}) {
    const dot = children === undefined || children === null;
    return (
        <span
            aria-hidden
            className={cx(styles.badge, className)}
            data-dot={dot ? 'true' : undefined}
            data-game-badge=""
        >
            {children}
        </span>
    );
}

export type GameMedallionButtonProps = Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    'children' | 'title'
> & {
    /** The artwork, usually a game icon. */
    icon: ReactNode;
    /** The accessible name, also shown as the tooltip. */
    label: string;
    /** A count for the red badge, or `true` for a dot. */
    badge?: ReactNode;
    /** Draws a soft ring while the control's panel is open. */
    active?: boolean;
    medallionClassName?: string;
    ref?: Ref<HTMLButtonElement>;
    size?: GameMedallionSize;
    tone?: GameTone;
};

/**
 * A round HUD button: a candy medallion that lifts on hover and sinks into
 * its rim on press, with an optional red count badge. Works as a Radix
 * `asChild` trigger.
 */
export function GameMedallionButton({
    active,
    badge,
    className,
    icon,
    label,
    medallionClassName,
    ref,
    size = 'md',
    tone = 'cream',
    type = 'button',
    ...rest
}: GameMedallionButtonProps) {
    const showBadge = badge !== undefined && badge !== null && badge !== false;
    return (
        <button
            aria-label={label}
            className={cx(styles.medallionButton, className)}
            data-active={active ? 'true' : undefined}
            ref={ref}
            title={label}
            type={type}
            {...rest}
        >
            <GameMedallion
                className={medallionClassName}
                size={size}
                tone={tone}
            >
                {icon}
            </GameMedallion>
            {showBadge ? (
                <GameBadge>{badge === true ? undefined : badge}</GameBadge>
            ) : null}
        </button>
    );
}

const candySizes = {
    sm: 'min-h-9 gap-1.5 px-3 text-sm',
    md: 'min-h-11 gap-2 px-4 text-sm',
    lg: 'min-h-12 gap-2 px-5 text-base',
} as const;

export type GameCandyButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
    fullWidth?: boolean;
    ref?: Ref<HTMLButtonElement>;
    shape?: GameCandyShape;
    size?: keyof typeof candySizes;
    startDecorator?: ReactNode;
    endDecorator?: ReactNode;
    tone?: GameTone;
};

/**
 * A chunky candy button in a role colour: green to go ahead, red to
 * remove, yellow for sunflowers, blue for water and weather, cream for
 * secondary actions.
 */
export function GameCandyButton({
    children,
    className,
    endDecorator,
    fullWidth,
    ref,
    shape = 'rounded',
    size = 'md',
    startDecorator,
    tone = 'grass',
    type = 'button',
    ...rest
}: GameCandyButtonProps) {
    return (
        <button
            className={gameCandyClassName(
                cx(
                    'inline-flex items-center justify-center whitespace-nowrap',
                    candySizes[size],
                    fullWidth && 'w-full',
                    className,
                ),
            )}
            data-shape={shape}
            data-tone={tone}
            ref={ref}
            type={type}
            {...rest}
        >
            {startDecorator}
            {children}
            {endDecorator}
        </button>
    );
}
