'use client';

import { temporaryAccountLoginOpenChangedEvent } from '@gredice/game';
import { GamePresence, gameRiseClassName } from '@gredice/game/game-motion';
import { GameCandyButton, gameCardClassName } from '@gredice/game/game-pieces';
import { Row } from '@gredice/ui/Row';
import { Spinner } from '@gredice/ui/Spinner';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import {
    type ReactNode,
    useCallback,
    useEffect,
    useRef,
    useState,
} from 'react';
import { sessionQueries } from '../../lib/auth/sessionQueries';
import LoginModal from './LoginModal';
import styles from './LoginModal.module.css';

let temporaryAccountBootstrapPromise: Promise<void> | null = null;

function bootstrapTemporaryAccount() {
    temporaryAccountBootstrapPromise ??= fetch(
        '/api/gredice/api/auth/temporary',
        {
            method: 'POST',
            credentials: 'include',
        },
    )
        .then((response) => {
            if (!response.ok) {
                throw new Error(
                    `Failed to create temporary account: ${response.status.toString()}`,
                );
            }
        })
        .finally(() => {
            temporaryAccountBootstrapPromise = null;
        });

    return temporaryAccountBootstrapPromise;
}

type BootstrapStatus =
    | 'checking'
    | 'awaiting-login'
    | 'creating'
    | 'failed'
    | 'ready';

export function TemporaryAccountBootstrap({
    children,
}: {
    children: ReactNode;
}) {
    const queryClient = useQueryClient();
    const router = useRouter();
    const [status, setStatus] = useState<BootstrapStatus>('checking');
    const [showLogin, setShowLogin] = useState(false);
    const [crossAppLoginOpen, setCrossAppLoginOpen] = useState(false);
    const mountedRef = useRef(false);

    const runBootstrap = useCallback(async () => {
        setStatus('creating');

        try {
            await bootstrapTemporaryAccount();
            if (!mountedRef.current) {
                return;
            }

            // One invalidation includes claims and precedes the new scene's reads.
            await queryClient.invalidateQueries(sessionQueries);
            if (!mountedRef.current) {
                return;
            }

            setStatus('ready');
            router.refresh();
        } catch (error: unknown) {
            console.error('Temporary account bootstrap failed', { error });
            if (mountedRef.current) {
                setStatus('failed');
            }
        }
    }, [queryClient, router]);

    useEffect(() => {
        mountedRef.current = true;
        setCrossAppLoginOpen(
            new URL(window.location.href).searchParams.get('prijava') === '1',
        );
        setStatus('awaiting-login');

        return () => {
            mountedRef.current = false;
        };
    }, []);

    useEffect(() => {
        function handleCrossAppLoginOpenChanged(event: Event) {
            if (!(event instanceof CustomEvent)) {
                return;
            }

            const detail: unknown = event.detail;
            if (
                typeof detail !== 'object' ||
                detail === null ||
                !('open' in detail) ||
                typeof detail.open !== 'boolean'
            ) {
                return;
            }

            const requestedByUrl =
                new URL(window.location.href).searchParams.get('prijava') ===
                '1';
            if (!detail.open && requestedByUrl) {
                return;
            }
            setCrossAppLoginOpen(detail.open);
        }

        window.addEventListener(
            temporaryAccountLoginOpenChangedEvent,
            handleCrossAppLoginOpenChanged,
        );
        return () =>
            window.removeEventListener(
                temporaryAccountLoginOpenChangedEvent,
                handleCrossAppLoginOpenChanged,
            );
    }, []);

    function handleRetry() {
        void runBootstrap();
    }

    function handleContinueWithoutLogin() {
        void runBootstrap();
    }

    const showStatus =
        status === 'checking' || status === 'creating' || status === 'failed';
    // The pill keeps what it said while it leaves.
    const [shownStatus, setShownStatus] = useState(status);
    if (showStatus && shownStatus !== status) setShownStatus(status);
    // The preview has done its job once an account is on its way, and the
    // player's own garden replaces it a moment later. Dropping it now keeps
    // its startup and GPU work out of the way of that garden. A failed guest
    // bootstrap shows it again behind the retry card.
    const showPreview = status !== 'creating' && status !== 'ready';

    return (
        <>
            {showPreview ? children : null}
            {/* It is drawn before the page is sure to animate, so it rises
                without starting transparent. */}
            <GamePresence
                className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--game-safe-area-bottom,0px)+1rem)] z-[55] flex justify-center px-4"
                motion="rise"
                visible={showStatus}
            >
                {shownStatus === 'checking' || shownStatus === 'creating' ? (
                    <Row
                        spacing={2.5}
                        className={cx(
                            gameCardClassName,
                            styles.statusPill,
                            'pointer-events-auto',
                        )}
                    >
                        <Spinner
                            loading
                            className="size-4 shrink-0"
                            loadingLabel="Pripremamo tvoj vrt..."
                        />
                        <Typography level="body2" className="font-extrabold">
                            Pripremamo tvoj vrt...
                        </Typography>
                    </Row>
                ) : (
                    <div
                        className={cx(
                            gameCardClassName,
                            gameRiseClassName,
                            'pointer-events-auto max-w-md px-4 pt-3 pb-3.5',
                        )}
                        role="alert"
                    >
                        <Stack spacing={3}>
                            <Typography
                                level="body2"
                                className="font-extrabold"
                            >
                                Nismo uspjeli pripremiti privremeni vrt.
                            </Typography>
                            <Row spacing={2} className="flex-wrap">
                                <GameCandyButton
                                    onClick={handleRetry}
                                    tone="grass"
                                >
                                    Pokušaj ponovno
                                </GameCandyButton>
                                <GameCandyButton
                                    onClick={() => setShowLogin(true)}
                                    tone="cream"
                                >
                                    Prijava
                                </GameCandyButton>
                            </Row>
                        </Stack>
                    </div>
                )}
            </GamePresence>
            <LoginModal
                dismissible={status !== 'awaiting-login'}
                onAuthenticated={() => setStatus('ready')}
                onContinueWithoutLogin={
                    status === 'awaiting-login'
                        ? handleContinueWithoutLogin
                        : undefined
                }
                onOpenChange={setShowLogin}
                open={
                    (status === 'awaiting-login' || showLogin) &&
                    !crossAppLoginOpen
                }
            />
        </>
    );
}
