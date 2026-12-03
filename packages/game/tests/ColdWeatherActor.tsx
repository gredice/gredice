import { useMemo } from 'react';
import {
    goatModelScale,
    sheepModelScale,
} from '../src/entities/farmAnimals/farmAnimalModelScales';
import { useBreathSource } from '../src/scene/cold/BreathSources';
import { useGameGLTF } from '../src/utils/useGameGLTF';

export function ColdWeatherActor({ index }: { index: number }) {
    const species = index % 2 ? 'Goat' : 'Sheep';
    const gltf = useGameGLTF(species);
    const model = useMemo(() => gltf.scene.clone(true), [gltf.scene]);
    useBreathSource(
        `${species}:${index}`,
        model.getObjectByName(`${species}_HeadPivot`) ?? null,
        true,
    );
    return (
        <group
            position={[(index % 5) - 2, 0.25, Math.floor(index / 5) * 1.5 - 1]}
            // The game's own scales, so the breath sits where it does in play.
            scale={species === 'Goat' ? goatModelScale : sheepModelScale}
        >
            <primitive object={model} />
        </group>
    );
}
