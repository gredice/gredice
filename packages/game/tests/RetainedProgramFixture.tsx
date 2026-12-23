import { useThree } from '@react-three/fiber/legacy';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MeshLambertMaterial } from 'three';
import { Scene } from '../src/scene/Scene';
import {
    createGameState,
    GameStateContext,
    useDisposeGameStateStore,
} from '../src/useGameState';

type Visits = { disposed: number; drawn: number };

declare global {
    interface Window {
        retainedProgram?: () => Visits & { programs: number[] };
    }
}

/** Alone in using its material, like the last tree of a detail level. */
function Visitor({ visits }: { visits: Visits }) {
    const [material] = useState(() => new MeshLambertMaterial());

    useEffect(
        () => () => {
            material.dispose();
            visits.disposed += 1;
        },
        [material, visits],
    );

    return (
        <mesh
            material={material}
            onAfterRender={() => {
                visits.drawn += 1;
            }}
        >
            <boxGeometry />
        </mesh>
    );
}

function RetainedProgramProbe({ visits }: { visits: Visits }) {
    const gl = useThree((state) => state.gl);

    useEffect(() => {
        window.retainedProgram = () => ({
            ...visits,
            programs: gl.info.programs?.map(({ id }) => id) ?? [],
        });
        return () => {
            window.retainedProgram = undefined;
        };
    }, [gl, visits]);

    return null;
}

export function RetainedProgramFixture({ visiting }: { visiting: boolean }) {
    const store = useMemo(
        () =>
            createGameState({
                appBaseUrl: '/',
                freezeTime: null,
                isMock: true,
            }),
        [],
    );
    useDisposeGameStateStore(store);
    const visits = useRef<Visits>({ disposed: 0, drawn: 0 }).current;

    return (
        <GameStateContext.Provider value={store}>
            <div style={{ height: 120, width: 160 }}>
                <Scene position={[-100, 100, -100]} zoom={50}>
                    <ambientLight />
                    {visiting && <Visitor visits={visits} />}
                    <RetainedProgramProbe visits={visits} />
                </Scene>
            </div>
        </GameStateContext.Provider>
    );
}
