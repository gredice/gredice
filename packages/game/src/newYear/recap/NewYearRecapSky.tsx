import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import type { ReactNode } from 'react';
import { gameMotionIndex, gamePopClassName } from '../../shared-ui/game-motion';
import coral from './assets/new-year-burst-coral.webp';
import gold from './assets/new-year-burst-gold.webp';
import mint from './assets/new-year-burst-mint.webp';
import { newYearRecapPalette } from './newYearRecapPalette';

const bursts = { coral, gold, mint };

export type NewYearRecapBurst = keyof typeof bursts;

/**
 * The night panel of the recap. The fireworks on it are cut from its hero
 * artwork; they go off once and stay.
 */
export function NewYearRecapSky({
    children,
    className,
    fireworks,
}: {
    children: ReactNode;
    className?: string;
    /** The one high on the left, and the one low on the right. */
    fireworks?: [NewYearRecapBurst, NewYearRecapBurst];
}) {
    return (
        <div
            className={cx(
                'relative isolate flex min-w-0 flex-1 flex-col overflow-hidden rounded-[1.375rem]',
                className,
            )}
            style={{
                backgroundColor: newYearRecapPalette.sky,
                color: newYearRecapPalette.ink,
            }}
        >
            {fireworks?.map((burst, index) => (
                <Image
                    alt=""
                    className={cx(
                        'pointer-events-none absolute -z-10 max-w-none select-none',
                        index === 0
                            ? '-top-6 -left-7 size-28 md:-top-7 md:-left-5 md:size-52'
                            : '-right-8 -bottom-8 size-26 md:-right-4 md:-bottom-9 md:size-48',
                        gamePopClassName,
                    )}
                    draggable={false}
                    height={256}
                    key={burst}
                    loading="eager"
                    src={bursts[burst]}
                    style={gameMotionIndex(2 + index * 3)}
                    unoptimized
                    width={256}
                />
            ))}
            {children}
        </div>
    );
}
