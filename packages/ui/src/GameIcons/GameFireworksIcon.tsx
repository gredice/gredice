import type { SVGProps } from 'react';
import artwork from './assets/fireworks.webp';
import { GameIconFrame } from './GameIconFrame';

export function GameFireworksIcon(props: SVGProps<SVGSVGElement>) {
    return <GameIconFrame label="Vatromet" source={artwork} {...props} />;
}
