import { cx } from '@gredice/ui/utils';
import type { CSSProperties } from 'react';
import styles from './GameMotion.module.css';

/*
 * The class names of the game's motion (GAME_UI.md "Motion"): put one on
 * an element and it plays once when the element mounts. This file has no
 * hooks, so server components can use it; the hooks and components that
 * replay, exit and count live in `GameMotion.tsx`.
 */

/** A piece pops in: small and turned, past its size, then settled. */
export const gamePopClassName = styles.pop;

/**
 * A card or bubble grows out of what it belongs to. Set `--motion-origin`
 * (a `transform-origin` value) to the point it grows from; the default is
 * the middle of its bottom edge.
 */
export const gamePopCardClassName = styles.popCard;

/**
 * Rises the HUD gap with a bounce, never scaled or transparent: for a bar
 * or card that is measured as it mounts or must work at once.
 */
export const gameRiseClassName = styles.rise;

/** Fades in while rising 8 px: a row, a panel, a message. */
export const gameRiseInClassName = styles.riseIn;

/** Fades in where it stands. */
export const gameFadeInClassName = styles.fadeIn;

/**
 * A HUD region arriving from its edge. Set `data-motion-from` to `top`,
 * `right`, `bottom` or `left`.
 */
export const gameSlideInClassName = styles.slideIn;

/**
 * The next view inside a card: key the element by the view and it slides
 * in from the right, or from the left with
 * `data-motion-direction="backward"`. `none` only fades.
 */
export const gameSwapClassName = styles.swap;

/**
 * On the stable frame around a swap that stands in something scrolling
 * sideways, like a dialog: the view sliding in is cut at the frame's sides
 * instead of widening the dialog for a moment.
 */
export const gameSwapFrameClassName = styles.swapFrame;

/**
 * On a parent: its children arrive one after another. The place in the row
 * (`--motion-index`) is not inherited: the child itself must carry the
 * entrance class.
 */
export const gameStaggerClassName = styles.stagger;

/**
 * On a row of pieces: every direct child pops in, staggered, and so does a
 * child that joins later. A child with its own entrance class keeps that.
 */
export const gamePopEachClassName = cx(styles.stagger, styles.popEach);

/** On a list: every direct child fades in while rising, staggered. */
export const gameRiseEachClassName = cx(styles.stagger, styles.riseEach);

/**
 * Exits, the reverse of the entrances and quicker (140 ms). `GamePresence`
 * applies them; use them directly with `useGamePresence` when a wrapper
 * element is wrong.
 */
export const gamePopOutClassName = styles.popOut;
export const gamePopCardOutClassName = styles.popCardOut;
export const gameRiseOutClassName = styles.riseOut;
export const gameFadeOutClassName = styles.fadeOut;

/** One-shot details; replay them with `useGameMotionReplay`. */
export const gameBumpClassName = styles.bump;
export const gameHopClassName = styles.hop;
export const gameWiggleClassName = styles.wiggle;
export const gameSwingClassName = styles.swing;
export const gameShakeClassName = styles.shake;
export const gameSpinClassName = styles.spin;
export const gameStampClassName = styles.stamp;

/**
 * On artwork inside a control: plays the detail once each time the control
 * is hovered or focused from the keyboard.
 */
export const gameHoverWiggleClassName = styles.hoverWiggle;
export const gameHoverSwingClassName = styles.hoverSwing;
export const gameHoverHopClassName = styles.hoverHop;
export const gameHoverSpinClassName = styles.hoverSpin;

/** How long an exit takes, in ms; matches `--motion-duration-exit`. */
export const gameMotionExitMs = 140;

/** The delay between neighbours in a row, in ms; matches `--motion-stagger`. */
export const gameMotionStaggerMs = 45;

/**
 * The place of an element in a staggered row: spread it into `style` and
 * its entrance waits 45 ms for each element before it.
 */
export function gameMotionIndex(index: number) {
    const style: CSSProperties & { '--motion-index': number } = {
        '--motion-index': index,
    };
    return style;
}
