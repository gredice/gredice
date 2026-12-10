import type { SVGProps } from 'react';
import artwork from './assets/run.webp';
import { GameIconFrame } from './GameIconFrame';

export function GameRunIcon(props: SVGProps<SVGSVGElement>) {
    return <GameIconFrame label="Trči" source={artwork} {...props} />;
}
