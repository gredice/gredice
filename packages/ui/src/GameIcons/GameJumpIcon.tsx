import type { SVGProps } from 'react';
import artwork from './assets/jump.webp';
import { GameIconFrame } from './GameIconFrame';

export function GameJumpIcon(props: SVGProps<SVGSVGElement>) {
    return <GameIconFrame label="Skoči" source={artwork} {...props} />;
}
