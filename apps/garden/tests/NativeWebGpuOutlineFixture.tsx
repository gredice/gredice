import { useState } from 'react';
import { HoverOutline } from '../../../packages/game/src/entities/helpers/HoverOutline';
import { Scene } from '../../../packages/game/src/scene/Scene';

export function NativeWebGpuOutlineFixture() {
    const [active, setActive] = useState(false);
    return (
        <>
            <button
                type="button"
                onClick={() => setActive((current) => !current)}
            >
                Toggle outline
            </button>
            <div style={{ width: 360, height: 240 }}>
                <Scene
                    nativeWebGpu
                    position={[0, 0, 10]}
                    zoom={80}
                    pixelRatio={2}
                >
                    <color attach="background" args={['#171b24']} />
                    <HoverOutline hovered={active} pop={false} thickness={5}>
                        <mesh position={[0.4, 0.3, 0]}>
                            <planeGeometry args={[1.3, 1.05]} />
                            <meshBasicMaterial
                                color="#3f6585"
                                toneMapped={false}
                            />
                        </mesh>
                    </HoverOutline>
                </Scene>
            </div>
        </>
    );
}
