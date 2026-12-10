import { animated, useSpring } from '../../scene/sceneSpring';
import type { RaisedBedOrientation } from '../../utils/raisedBedOrientation';
import { getRaisedBedFieldSurfacePosition } from './raisedBedSoilWetPatches';

export function RaisedBedFieldTargetHighlight({
    blockIndex,
    orientation,
    positionIndex,
}: {
    blockIndex: number;
    orientation: RaisedBedOrientation;
    positionIndex: number;
}) {
    const pulse = useSpring({
        from: { opacity: 0.85, scale: 0.82 },
        to: [
            { opacity: 0.3, scale: 1.18 },
            { opacity: 0.85, scale: 0.82 },
        ],
        loop: true,
        duration: 1200,
    });
    const position = getRaisedBedFieldSurfacePosition({
        blockIndex,
        orientation,
        positionIndex,
        y: -0.682,
    });

    return (
        <animated.group position={position} scale={pulse.scale}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={24}>
                <ringGeometry args={[0.155, 0.205, 48]} />
                <animated.meshBasicMaterial
                    color="#f6c445"
                    depthWrite={false}
                    opacity={pulse.opacity}
                    polygonOffset
                    polygonOffsetFactor={-8}
                    transparent
                />
            </mesh>
            <mesh
                position={[0, 0.006, 0]}
                rotation={[-Math.PI / 2, 0, 0]}
                renderOrder={23}
            >
                <circleGeometry args={[0.18, 48]} />
                <meshBasicMaterial
                    color="#f6c445"
                    depthWrite={false}
                    opacity={0.12}
                    polygonOffset
                    polygonOffsetFactor={-7}
                    transparent
                />
            </mesh>
        </animated.group>
    );
}
