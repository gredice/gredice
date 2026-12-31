'use client';

import dynamic from 'next/dynamic';
import { useEffect } from 'react';
import { useGameAnalytics } from '../../analytics/GameAnalyticsContext';
import { useHasOpened } from '../../hooks/useHasOpened';
import { gameMotionExitMs } from '../../shared-ui/game-motion';
import { useNewYearShow, useNewYearShowStore } from '../newYearShowStore';
import { NewYearRecapUnavailable } from './NewYearRecapUnavailable';
import { loadNewYearRecapModal } from './newYearRecapLoader';

const NewYearRecapModal = dynamic(
    () =>
        loadNewYearRecapModal().then(
            (module) => module.NewYearRecapModal,
            // Without this a lost connection would leave the ended show with
            // nothing on the screen and no way back to the garden.
            () => NewYearRecapUnavailable,
        ),
    { loading: () => null },
);

/** Reports the show from its store, so a remounted HUD never counts twice. */
function useNewYearShowAnalytics() {
    const store = useNewYearShowStore();
    const { track } = useGameAnalytics();
    useEffect(
        () =>
            store.subscribe((state, previous) => {
                const left =
                    state.stage === 'idle' && previous.stage !== 'idle';
                if (
                    state.stage === 'finished' &&
                    previous.stage !== 'finished'
                ) {
                    track('game_new_year_show_finished');
                } else if (
                    left &&
                    previous.stage !== 'finished' &&
                    state.recapOpen
                ) {
                    track('game_new_year_show_left', { stage: previous.stage });
                }
                if (state.recapOpen && !previous.recapOpen) {
                    track('game_new_year_recap_opened', {
                        source:
                            state.stage === 'finished'
                                ? 'show_finished'
                                : left
                                  ? 'show_left'
                                  : 'hud',
                    });
                }
            }),
        [store, track],
    );
}

/**
 * After the recap closes, focus goes to the HUD button it belongs to. The
 * button that started the show was removed with the HUD, so the dialog
 * itself finds nothing to give focus back to.
 */
function useFocusEntryAfterRecap(recapOpen: boolean) {
    const store = useNewYearShowStore();
    useEffect(() => {
        if (!recapOpen) return;
        return () => {
            // The closing dialog keeps focus until it is gone, and the sheet
            // on a phone takes longer to leave than the dialog.
            let checksLeft = 20;
            const intervalId = window.setInterval(() => {
                checksLeft -= 1;
                const { recapOpen: reopened } = store.getState();
                const active = document.activeElement;
                const leaving = active?.closest('[role="dialog"]');
                if (leaving && checksLeft > 0 && !reopened) return;
                window.clearInterval(intervalId);
                if (reopened || (active && active !== document.body)) return;
                document
                    .querySelector<HTMLElement>('[data-new-year-entry]')
                    ?.focus({ preventScroll: true });
            }, gameMotionExitMs);
        };
    }, [recapOpen, store]);
}

/**
 * The recap of the year. `GameHud` keeps it at one place in the tree, so it
 * stays open while the HUD under it changes from the show to the garden.
 */
export function NewYearRecapLayer() {
    const recapOpen = useNewYearShow((state) => state.recapOpen);
    const closeRecap = useNewYearShow((state) => state.closeRecap);
    const hasOpened = useHasOpened(recapOpen);
    useNewYearShowAnalytics();
    useFocusEntryAfterRecap(recapOpen);

    return hasOpened ? (
        <NewYearRecapModal onClose={closeRecap} open={recapOpen} />
    ) : null;
}
