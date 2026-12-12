import { Line } from '@react-three/drei/legacy';
import type { ComponentProps } from 'react';

export function EntityDebugEdgesLine(props: ComponentProps<typeof Line>) {
    return <Line {...props} renderOrder={10_001} />;
}
