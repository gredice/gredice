import type { SVGProps } from 'react';
import artwork from './assets/santa-hat.webp';
import { GameIconFrame } from './GameIconFrame';

export function GameSantaHatIcon(props: SVGProps<SVGSVGElement>) {
    return (
        <GameIconFrame label="Adventska kapica" source={artwork} {...props} />
    );
}
