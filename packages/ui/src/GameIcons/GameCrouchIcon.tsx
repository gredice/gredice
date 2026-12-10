import type { SVGProps } from 'react';
import artwork from './assets/crouch.webp';
import { GameIconFrame } from './GameIconFrame';

export function GameCrouchIcon(props: SVGProps<SVGSVGElement>) {
    return <GameIconFrame label="Čučni" source={artwork} {...props} />;
}
