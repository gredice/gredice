'use client';

import { newYearCelebration } from '@gredice/js/newYear';
import { GameFireworksIcon } from '@gredice/ui/GameIcons';
import { cx } from '@gredice/ui/utils';
import { useEffect, useRef, useState } from 'react';
import { useGameAnalytics } from '../../analytics/GameAnalyticsContext';
import { useHasOpened } from '../../hooks/useHasOpened';
import { HudListItemPresence } from '../../hud/components/HudListItemPresence';
import { HudMessageBubble } from '../../hud/components/HudMessageBubble';
import {
    gameHoverWiggleClassName,
    gamePopCardOutClassName,
    useGamePresence,
} from '../../shared-ui/game-motion';
import { GameMedallionButton } from '../../shared-ui/game-pieces/GamePieces';
import { useGameState } from '../../useGameState';
import { forgetNewYearAttempt } from '../hooks/newYearAttempt';
import { NewYearRequestError } from '../hooks/newYearRequests';
import { useNewYearCelebration } from '../hooks/useNewYearCelebration';
import { useStartNewYearShow } from '../hooks/useStartNewYearShow';
import {
    type NewYearShowStore,
    useNewYearShowStore,
} from '../newYearShowStore';
import { NewYearStartDialog } from './NewYearStartDialog';
import { loadNewYearRecapModal } from './newYearRecapLoader';

/** The 3D scene and its sounds, kept out of the HUD's own bundle. */
async function loadShowScene() {
    const { preloadNewYearShowScene } = await import(
        '../scene/preloadNewYearShowScene'
    );
    await preloadNewYearShowScene();
}

const loadError = 'Vatromet se nije učitao. Provjeri vezu i pokušaj ponovno.';

function describeStartError(error: unknown) {
    if (error instanceof NewYearRequestError) {
        if (error.status === 409) return null;
        if (error.code === 'NEW_YEAR_IMPERSONATED')
            return 'Dok gledaš tuđi račun, vatromet se ne može pokrenuti.';
        if (error.code === 'NEW_YEAR_NOT_OPEN')
            return 'Vatromet sada nije otvoren.';
        if (error.status === 401)
            return 'Prijavi se ponovno pa pokreni vatromet.';
    }
    return 'Vatromet nije krenuo, ali i dalje te čeka. Provjeri vezu i pokušaj ponovno.';
}

/**
 * The attempt lasts until the show ends or the viewer leaves it. A reload, a
 * crash or another garden in the middle then does not use up the one show.
 */
function forgetAttemptAfterShow(store: NewYearShowStore, userId: string) {
    const { showId } = store.getState();
    const unsubscribe = store.subscribe((state) => {
        const isOver =
            state.stage === 'finished' ||
            (state.stage === 'idle' && state.recapOpen);
        if (!isOver && state.showId === showId) return;
        unsubscribe();
        if (isOver) forgetNewYearAttempt(userId);
    });
}

/** The invitation shows until it is pressed or the dialog is opened. */
function useInvitation(userId: string | null, visible: boolean) {
    const key = visible
        ? `gredice:${newYearCelebration.id}:invited:${userId ?? 'local'}`
        : null;
    const [shownKey, setShownKey] = useState<string | null>(null);
    useEffect(() => {
        if (!key) return;
        try {
            setShownKey(localStorage.getItem(key) ? null : key);
        } catch {
            setShownKey(key);
        }
    }, [key]);

    return {
        showInvitation: key !== null && shownKey === key,
        dismissInvitation: () => {
            if (!key) return;
            setShownKey(null);
            try {
                localStorage.setItem(key, 'true');
            } catch {
                // The bubble still leaves for the current page.
            }
        },
    };
}

/**
 * The way into the New Year show: a medallion with an invitation and the
 * dialog that starts it. Once the show was used it opens the recap.
 */
export function NewYearHud({
    className,
    enabled = true,
}: {
    className?: string;
    /** Whether the garden is ready to offer it. */
    enabled?: boolean;
} = {}) {
    const store = useNewYearShowStore();
    const isCloseup = useGameState((state) => state.view) === 'closeup';
    const { track } = useGameAnalytics();
    const { rehearsal, used, userId, visible } = useNewYearCelebration(enabled);
    const startShow = useStartNewYearShow(userId);
    const { dismissInvitation, showInvitation } = useInvitation(
        userId,
        visible && !used,
    );
    const invitation = useGamePresence(showInvitation);
    const [dialogOpen, setDialogOpen] = useState(false);
    const dialogMounted = useHasOpened(dialogOpen);
    const [step, setStep] = useState<'ready' | 'loading' | 'asking'>('ready');
    const [error, setError] = useState<string | null>(null);
    const loadingRef = useRef<Promise<void> | null>(null);
    /** Changes when the dialog closes, so a try that still loads gives up. */
    const attemptRef = useRef(0);
    const mountedRef = useRef(false);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);

    /** One load at a time; a failed one is started again. */
    const loadShow = () => {
        loadingRef.current ??= loadShowScene().catch((loadFailure) => {
            loadingRef.current = null;
            throw loadFailure;
        });
        return loadingRef.current;
    };

    const openDialog = () => {
        dismissInvitation();
        setError(null);
        setStep('ready');
        setDialogOpen(true);
        // The start button waits for the scene and says when it fails.
        loadShow().catch(() => undefined);
        loadNewYearRecapModal().catch(() => undefined);
    };

    const closeDialog = () => {
        attemptRef.current += 1;
        setStep('ready');
        setDialogOpen(false);
    };

    const openRecap = () => {
        closeDialog();
        store.getState().openRecap();
    };

    const start = async () => {
        const attempt = ++attemptRef.current;
        setError(null);
        setStep('loading');
        const loaded = await loadShow().then(
            () => true,
            () => false,
        );
        if (attempt !== attemptRef.current || !mountedRef.current) return;
        if (!loaded) {
            setError(loadError);
            setStep('ready');
            return;
        }

        if (!rehearsal) {
            // Only now is the one show claimed.
            setStep('asking');
            const failure = await startShow.mutateAsync().then(
                () => undefined,
                (startFailure: unknown) => ({ reason: startFailure }),
            );
            // The attempt keeps waiting, so the show can still be started.
            if (!mountedRef.current) {
                setStep('ready');
                return;
            }
            if (failure) {
                setError(describeStartError(failure.reason));
                setStep('ready');
                return;
            }
        }

        track('game_new_year_show_started', { rehearsal });
        setDialogOpen(false);
        store.getState().start();
        if (userId && !rehearsal) forgetAttemptAfterShow(store, userId);
    };

    const label = used
        ? `Tvoja ${newYearCelebration.recapYear}.`
        : rehearsal
          ? 'Novogodišnji vatromet · proba'
          : 'Novogodišnji vatromet';

    return (
        <>
            <HudListItemPresence
                className={cx(
                    // On a phone on its side the column has no room left, so
                    // it stands beside it and pushes nothing off the screen.
                    '[@media(max-height:30rem)]:absolute [@media(max-height:30rem)]:top-2 [@media(max-height:30rem)]:left-full [@media(max-height:30rem)]:ml-3',
                    // An open bed has its title there.
                    isCloseup && '[@media(max-height:30rem)]:hidden',
                    className,
                )}
                visible={visible}
            >
                <div className="relative flex items-center">
                    {invitation.present && (
                        // The wrapper takes no room; it only takes the
                        // leaving bubble out of reach.
                        <div className="contents" inert={invitation.exiting}>
                            <HudMessageBubble
                                className={cx(
                                    // On one line it would run off a phone.
                                    'text-left',
                                    invitation.exiting &&
                                        gamePopCardOutClassName,
                                )}
                                onClick={
                                    invitation.exiting ? undefined : openDialog
                                }
                                position="right"
                            >
                                <span>
                                    Sretna nova godina!{' '}
                                    <br className="[@media(min-width:48rem)_and_(min-height:30.01rem)]:hidden" />
                                    Pokreni svoj vatromet.
                                </span>
                            </HudMessageBubble>
                        </div>
                    )}
                    <GameMedallionButton
                        badge={!used || undefined}
                        data-new-year-entry=""
                        icon={
                            <span
                                className={cx(
                                    'pointer-events-none grid size-[88%] place-items-center [&>svg]:size-full [&>svg]:drop-shadow-[0_2px_2px_rgb(15_23_42/0.3)]',
                                    gameHoverWiggleClassName,
                                )}
                            >
                                <GameFireworksIcon />
                            </span>
                        }
                        label={label}
                        medallionClassName="md:size-14"
                        onClick={used ? openRecap : openDialog}
                        size="md"
                        tone="sunflower"
                    />
                </div>
            </HudListItemPresence>
            {dialogMounted && (
                <NewYearStartDialog
                    busy={step !== 'ready'}
                    error={error}
                    locked={step === 'asking'}
                    onClose={closeDialog}
                    onOpenRecap={openRecap}
                    onStart={() => void start()}
                    open={dialogOpen && visible}
                    rehearsal={rehearsal}
                    used={used}
                />
            )}
        </>
    );
}
