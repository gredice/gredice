/// <reference types="next/image-types/global" />

import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import type { CSSProperties } from 'react';
import { useGameMotionReplay } from '../../shared-ui/game-motion';
import rotateArrow from '../assets/rotate-arrow.webp';

/**
 * Match both rotate directions with a single mirrored piece of artwork.
 * Each new `spins` count turns the arrow once, the way it points (the
 * mirrored left arrow turns the other way).
 */
export function RotateArrowIcon({
    className,
    direction,
    spins,
    style,
}: {
    className?: string;
    direction: 'left' | 'right';
    spins?: number;
    style?: CSSProperties;
}) {
    const spin = useGameMotionReplay<HTMLImageElement>(spins, 'spin');
    return (
        <Image
            aria-hidden
            alt=""
            className={cx(
                direction === 'left' && '-scale-x-100',
                className,
                spin.className,
            )}
            draggable={false}
            height={40}
            ref={spin.ref}
            src={rotateArrow}
            style={style}
            unoptimized
            width={40}
        />
    );
}
