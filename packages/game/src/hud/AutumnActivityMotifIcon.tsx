/// <reference types="next/image-types/global" />

import Image from 'next/image';
import collected from './assets/action-confirm.webp';
import acorn from './assets/autumn-activity-acorn.webp';
import leaf from './assets/autumn-activity-leaf.webp';

const motifArtwork = {
    leaf,
    acorn,
    collected,
};

export function AutumnActivityMotifIcon({
    kind,
}: {
    kind: keyof typeof motifArtwork;
}) {
    return (
        <Image
            aria-hidden
            alt=""
            className="size-6 shrink-0 object-contain"
            draggable={false}
            height={24}
            src={motifArtwork[kind]}
            unoptimized
            width={24}
        />
    );
}
