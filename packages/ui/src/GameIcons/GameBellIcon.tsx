import type { SVGProps } from 'react';
import artwork from './assets/bell.webp';
import { GameIconFrame } from './GameIconFrame';

export function GameBellIcon(props: SVGProps<SVGSVGElement>) {
    return <GameIconFrame label="Podsjetnici" source={artwork} {...props} />;
}
