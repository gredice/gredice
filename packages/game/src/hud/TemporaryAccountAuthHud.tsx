'use client';

import { Button } from '@gredice/ui/Button';
import { GameProfileIcon } from '@gredice/ui/GameIcons';
import { SquareArrowRightEnter } from '@gredice/ui/icons';
import { Row } from '@gredice/ui/Row';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useGameAnalytics } from '../analytics/GameAnalyticsContext';
import {
    gameRiseInClassName,
    gameRiseOutClassName,
    useGamePresence,
} from '../shared-ui/game-motion';
import {
    GameMedallion,
    gameCandyClassName,
} from '../shared-ui/game-pieces/GamePieces';
import {
    isTemporaryAccountLoginOpen,
    requestTemporaryAccountLogin,
    type TemporaryAccountLoginOpenChangedDetail,
    temporaryAccountLoginOpenChangedEvent,
} from '../temporaryAccountAuth';
import { HudCard } from './components/HudCard';

function isLoginOpenChangedDetail(
    value: unknown,
): value is TemporaryAccountLoginOpenChangedDetail {
    return (
        typeof value === 'object' &&
        value !== null &&
        'open' in value &&
        typeof value.open === 'boolean'
    );
}

export function TemporaryAccountAuthHud() {
    const { track } = useGameAnalytics();
    const [portalContainer, setPortalContainer] = useState<HTMLElement | null>(
        null,
    );
    const [loginRequested, setLoginRequested] = useState(
        isTemporaryAccountLoginOpen,
    );

    useEffect(() => {
        setPortalContainer(document.body);

        function handleLoginOpenChanged(event: Event) {
            if (!(event instanceof CustomEvent)) {
                return;
            }

            const detail: unknown = event.detail;
            if (!isLoginOpenChangedDetail(detail)) {
                return;
            }

            setLoginRequested(detail.open);
        }

        window.addEventListener(
            temporaryAccountLoginOpenChangedEvent,
            handleLoginOpenChanged,
        );
        return () =>
            window.removeEventListener(
                temporaryAccountLoginOpenChangedEvent,
                handleLoginOpenChanged,
            );
    }, []);

    // Rises in with the HUD and leaves smoothly once sign-in is requested,
    // instead of vanishing; gone from the page once it has left.
    const banner = useGamePresence(!loginRequested);
    if (!banner.present) {
        return null;
    }

    function handleLoginRequest() {
        track('game_temporary_account_login_opened', {
            source: 'temporary_account_hud',
        });
        setLoginRequested(true);
        requestTemporaryAccountLogin();
    }

    if (!portalContainer) {
        return null;
    }

    return createPortal(
        <div
            className="pointer-events-none fixed top-[calc(var(--game-safe-area-top,0px)+0.5rem)] right-[var(--game-safe-area-right,0px)] left-[var(--game-safe-area-left,0px)] z-[55] flex justify-center px-14 sm:px-4"
            data-game-hud-temporary-auth="true"
        >
            <div
                aria-hidden={banner.exiting || undefined}
                className={cx(
                    'min-w-0 max-w-full',
                    banner.exiting ? gameRiseOutClassName : gameRiseInClassName,
                )}
                inert={banner.exiting || undefined}
            >
                <HudCard
                    className="pointer-events-auto static max-w-full p-1.5 sm:pl-2"
                    open
                    position="floating"
                >
                    <Row spacing={3} className="min-w-0">
                        <span className="hidden shrink-0 sm:block">
                            <GameMedallion size="sm">
                                <GameProfileIcon />
                            </GameMedallion>
                        </span>
                        <Typography
                            className="hidden min-w-0 font-extrabold sm:block"
                            level="body2"
                        >
                            Već imaš Gredice račun?
                        </Typography>
                        <Button
                            className={gameCandyClassName(
                                'min-h-9 whitespace-nowrap px-3',
                            )}
                            data-tone="grass"
                            variant="plain"
                            onClick={handleLoginRequest}
                            size="sm"
                            startDecorator={
                                <SquareArrowRightEnter className="size-4" />
                            }
                            type="button"
                        >
                            Prijava ili registracija
                        </Button>
                    </Row>
                </HudCard>
            </div>
        </div>,
        portalContainer,
    );
}
