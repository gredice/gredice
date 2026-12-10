/// <reference types="next/image-types/global" />

import Image from 'next/image';
import rotateArrow from '../assets/rotate-arrow.webp';

/** Match both rotate directions with a single mirrored piece of artwork. */
export function RotateArrowIcon({
    direction,
}: {
    direction: 'left' | 'right';
}) {
    return (
        <Image
            aria-hidden
            alt=""
            className={direction === 'left' ? '-scale-x-100' : undefined}
            draggable={false}
            height={40}
            src={rotateArrow}
            unoptimized
            width={40}
        />
    );
}
