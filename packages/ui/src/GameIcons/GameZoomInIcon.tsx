import type { SVGProps } from 'react';
import artwork from './assets/zoom-in.webp';
import { GameIconFrame } from './GameIconFrame';

export function GameZoomInIcon(props: SVGProps<SVGSVGElement>) {
    return (
        <GameIconFrame label="Približi kameru" source={artwork} {...props} />
    );
}
