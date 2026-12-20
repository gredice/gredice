'use client';

import { sunflowerMascotArtwork } from '@gredice/ui/SunflowerVisuals';
import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import type { Ref } from 'react';
import { gameHoverWiggleClassName } from '../shared-ui/game-motion';
import {
    GameMedallionButton,
    type GameMedallionSize,
} from '../shared-ui/game-pieces/GamePieces';
import styles from './SuncokretChat.module.css';
import {
    type SuncokretChatTarget,
    useSuncokretChat,
} from './SuncokretChatProvider';

const medallionPixels: Record<GameMedallionSize, number> = {
    xs: 28,
    sm: 36,
    md: 44,
    lg: 56,
    xl: 64,
};

/**
 * Suncokret in a sunflower medallion. The HUD variant is the large closed
 * chat button; the compact one sits in cards next to what it asks about.
 */
export function SuncokretChatTrigger({
    action = 'open',
    className,
    ref,
    size,
    target,
    title,
    variant = 'compact',
}: {
    action?: 'open' | 'toggle-default';
    /** Placement of the trigger; applied to a wrapper around the medallion. */
    className?: string;
    ref?: Ref<HTMLButtonElement>;
    /** Overrides the variant's medallion size. */
    size?: GameMedallionSize;
    target?: SuncokretChatTarget;
    title: string;
    variant?: 'compact' | 'hud';
}) {
    const chat = useSuncokretChat();

    if (!chat || (action === 'open' && !target)) {
        return null;
    }

    const medallionSize = size ?? (variant === 'hud' ? 'xl' : 'sm');
    const artworkSize = medallionPixels[medallionSize];

    function preloadChat() {
        const panel = target?.photoAnalysis
            ? import('./SuncokretPhotoAnalysisChat')
            : import('./SuncokretChatPanel');
        void panel.catch(() => undefined);
    }

    return (
        <span
            className={cx(
                'pointer-events-auto inline-flex shrink-0',
                className,
            )}
        >
            <GameMedallionButton
                ref={ref}
                label={title}
                tone="sunflower"
                size={medallionSize}
                active={action === 'toggle-default' && chat.open}
                aria-expanded={
                    action === 'toggle-default' ? chat.open : undefined
                }
                aria-haspopup="dialog"
                onFocus={preloadChat}
                onPointerEnter={preloadChat}
                onClick={(event) => {
                    if (action === 'toggle-default') {
                        chat.toggleDefaultChat(event.currentTarget);
                        return;
                    }

                    if (target) {
                        chat.openChat(target, event.currentTarget);
                    }
                }}
                icon={
                    <Image
                        src={sunflowerMascotArtwork}
                        alt=""
                        aria-hidden="true"
                        draggable={false}
                        width={artworkSize}
                        height={artworkSize}
                        className={cx(
                            styles.mascotArt,
                            gameHoverWiggleClassName,
                        )}
                    />
                }
            />
        </span>
    );
}
