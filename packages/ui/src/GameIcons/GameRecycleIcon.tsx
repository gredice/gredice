import type { SVGProps } from 'react';
import artwork from './assets/recycle.webp';
import { GameIconFrame } from './GameIconFrame';

export function GameRecycleIcon(props: SVGProps<SVGSVGElement>) {
    return <GameIconFrame label="Recikliranje" source={artwork} {...props} />;
}
