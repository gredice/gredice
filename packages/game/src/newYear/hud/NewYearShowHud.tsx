'use client';

import { newYearCelebration } from '@gredice/js/newYear';
import { GameLogoutIcon } from '@gredice/ui/GameIcons';
import { cx } from '@gredice/ui/utils';
import { useEffect, useRef, useState } from 'react';
import { HudControlButton } from '../../hud/components/HudControlButton';
import { useGardenAvatarTouchControls } from '../../hud/gardenAvatarTouchControls';
import { GamePresence, gamePopClassName } from '../../shared-ui/game-motion';
import {
    gameCardClassName,
    gameToneClassName,
} from '../../shared-ui/game-pieces/GamePieces';
import {
    type NewYearShowStage,
    useNewYearShow,
    useNewYearShowStore,
} from '../newYearShowStore';
import { newYearArrivalSeconds } from '../newYearShowTimeline';
import { NewYearLookLayer } from './NewYearLookLayer';
import styles from './NewYearShowHud.module.css';
import { pressNewYearLookKey } from './newYearLook';
import { useScreenWakeLock } from './useScreenWakeLock';

const greeting = `Sretna ${newYearCelebration.newYear}.!`;
const greetingMs = 3_000;
/** The hint leaves a moment before the countdown takes the screen. */
const hintMs = (newYearArrivalSeconds - 1) * 1_000;

/** One short line for each part of the show, for screen readers. */
const announcements: Record<NewYearShowStage, string> = {
    idle: '',
    arrival: 'Kamera se spušta u vrt. Uskoro počinje odbrojavanje.',
    countdown: 'Počelo je odbrojavanje od 10.',
    fireworks: `${greeting} Vatromet je počeo.`,
    finished: '',
};

/** Typing and open dialogs keep their own keys. */
function isKeyTaken(event: KeyboardEvent) {
    return (
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        (event.target instanceof Element &&
            event.target.closest(
                'input, textarea, select, [contenteditable="true"], [role="dialog"]',
            ) !== null)
    );
}

/** True for a while after `active` turns on. */
function useShownFor(active: boolean, durationMs: number) {
    const [over, setOver] = useState(false);
    if (!active && over) setOver(false);
    useEffect(() => {
        if (!active) return;
        const timeoutId = window.setTimeout(() => setOver(true), durationMs);
        return () => window.clearTimeout(timeoutId);
    }, [active, durationMs]);
    return active && !over;
}

/**
 * The whole HUD while the New Year show runs: the exit button, a hint on
 * arrival, the countdown and a greeting. Nothing else stands in front of
 * the sky. Once the show is over only the recap is left.
 */
export function NewYearShowHud() {
    const store = useNewYearShowStore();
    const stage = useNewYearShow((state) => state.stage);
    const count = useNewYearShow((state) => state.count);
    const touch = useGardenAvatarTouchControls();
    const rootRef = useRef<HTMLElement>(null);
    const running = stage !== 'idle' && stage !== 'finished';
    useScreenWakeLock(running);

    const showHint = useShownFor(stage === 'arrival', hintMs);
    // A show that is started in the middle, for testing, has no New Year.
    const [counted, setCounted] = useState(false);
    if (stage === 'countdown' && !counted) setCounted(true);
    const showGreeting = useShownFor(
        stage === 'fireworks' && counted,
        greetingMs,
    );

    useEffect(() => {
        if (!running) return;
        // The button that started the show is gone. Focus lands on the show
        // and not on the exit, so a stray Space or Enter cannot end it. The
        // closing dialog hands focus back first, hence the next frame.
        const frameId = window.requestAnimationFrame(() =>
            rootRef.current?.focus({ preventScroll: true }),
        );
        const handleKeyDown = (event: KeyboardEvent) => {
            if (isKeyTaken(event) || rootRef.current?.closest('[inert]')) {
                return;
            }
            if (event.key === 'Escape') {
                event.preventDefault();
                store.getState().leave();
            } else if (pressNewYearLookKey(store.getState().look, event.key)) {
                event.preventDefault();
            }
        };
        // On the document, so a page that closes on Escape itself, such as
        // the garden on the landing page, sees that the key was used.
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            window.cancelAnimationFrame(frameId);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [running, store]);

    return (
        <section
            aria-label="Novogodišnji vatromet"
            className="pointer-events-none absolute inset-0 z-[60] select-none outline-hidden"
            data-new-year-show-hud={stage}
            ref={rootRef}
            tabIndex={-1}
        >
            <p aria-live="polite" className="sr-only">
                {announcements[stage]}
            </p>
            {running ? (
                <>
                    <NewYearLookLayer />
                    <div
                        aria-hidden
                        className={cx(styles.countdown, gameToneClassName)}
                        data-tone="sunflower"
                    >
                        {count === null ? null : (
                            <span
                                className={cx(styles.digit, gamePopClassName)}
                                data-new-year-count=""
                                key={count}
                            >
                                {count}
                            </span>
                        )}
                    </div>
                    <div
                        aria-hidden
                        className={cx(styles.newYear, gameToneClassName)}
                        data-tone="sunflower"
                    >
                        <GamePresence visible={showGreeting}>
                            <span className={styles.greeting}>{greeting}</span>
                        </GamePresence>
                    </div>
                    <GamePresence
                        className={cx(
                            'absolute bottom-[calc(var(--game-safe-area-bottom,0px)+1.5rem)] left-1/2 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 px-4 py-2 text-center text-sm font-bold text-balance',
                            gameCardClassName,
                        )}
                        motion="riseIn"
                        visible={showHint}
                    >
                        {touch
                            ? 'Povuci za pogled uokolo.'
                            : 'Povuci ili pritisni strelice za pogled uokolo. Esc za izlaz.'}
                    </GamePresence>
                    {/* Where the walking mode has it. */}
                    <div
                        className={cx(
                            'absolute left-[calc(var(--game-safe-area-left,0px)+0.75rem)] flex items-center gap-2.5',
                            touch
                                ? 'top-[calc(var(--game-safe-area-top,0px)+0.75rem)]'
                                : 'top-[calc(var(--game-safe-area-top,0px)+0.75rem)] md:top-auto md:bottom-[calc(var(--game-safe-area-bottom,0px)+1rem)] md:left-[calc(var(--game-safe-area-left,0px)+1rem)]',
                        )}
                    >
                        <HudControlButton
                            className="touch-none"
                            icon={<GameLogoutIcon />}
                            label="Izađi iz vatrometa"
                            onClick={() => store.getState().leave()}
                        />
                    </div>
                </>
            ) : null}
        </section>
    );
}
