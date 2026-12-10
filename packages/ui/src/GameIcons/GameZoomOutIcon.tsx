import type { SVGProps } from 'react';
import artwork from './assets/zoom-out.webp';
import { GameIconFrame } from './GameIconFrame';

export function GameZoomOutIcon(props: SVGProps<SVGSVGElement>) {
    return <GameIconFrame label="Udalji kameru" source={artwork} {...props} />;
}
