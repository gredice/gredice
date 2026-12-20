'use client';

import { cx } from '@gredice/ui/utils';
import { type ReactNode, useEffect, useState } from 'react';
import {
    gamePopClassName,
    gamePopOutClassName,
} from '../../shared-ui/game-motion';

const hudListItemTransitionMs = 300;

/**
 * A piece of a HUD column that comes and goes, like the basket medallion.
 * The column makes room for it while it pops in (GAME_UI.md "Motion"), and
 * closes the gap after it has shrunk away.
 */
export function HudListItemPresence({
    children,
    className,
    visible,
}: {
    children: ReactNode;
    className?: string;
    visible: boolean;
}) {
    const [isPresent, setIsPresent] = useState(visible);
    const [isEntered, setIsEntered] = useState(false);

    useEffect(() => {
        if (visible) {
            setIsPresent(true);
            const frameId = window.requestAnimationFrame(() => {
                setIsEntered(true);
            });
            return () => window.cancelAnimationFrame(frameId);
        }

        setIsEntered(false);
        if (!isPresent) {
            return;
        }

        const timeoutId = window.setTimeout(() => {
            setIsPresent(false);
        }, hudListItemTransitionMs);
        return () => window.clearTimeout(timeoutId);
    }, [isPresent, visible]);

    if (!isPresent) {
        return null;
    }

    const isInteractive = visible && isEntered;

    return (
        <div
            aria-hidden={!isInteractive}
            data-hud-list-item-presence={
                isInteractive ? 'visible' : 'transitioning'
            }
            inert={isInteractive ? undefined : true}
            className={cx(
                'grid transition-[grid-template-rows,margin] duration-300 ease-out motion-reduce:transition-none',
                isEntered ? 'mt-0 grid-rows-[1fr]' : '-mt-3 grid-rows-[0fr]',
                visible ? gamePopClassName : gamePopOutClassName,
                className,
            )}
        >
            <div className="min-h-0 overflow-visible">{children}</div>
        </div>
    );
}
