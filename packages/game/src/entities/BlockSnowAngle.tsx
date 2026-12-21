import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useGameGLTF } from '../utils/useGameGLTF';
import { SnowTile } from './BlockSnow';

export function BlockSnowAngle(props: EntityInstanceProps) {
    const { nodes } = useGameGLTF('BlockSandAngle');
    return <SnowTile {...props} geometry={nodes.Block_Sand_Angle_1.geometry} />;
}
