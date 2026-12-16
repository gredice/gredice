import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import { Box3, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { useSceneTimeInvalidation } from '../src/scene/SceneTime';
import {
    countAutumnRainDrops,
    countDecorationOverlays,
} from './autumnDecorationProbe';

export function AutumnGrassesProbe({
    onReady,
    weather,
}: {
    onReady: (value: string) => void;
    weather: string;
}) {
    const { scene, camera, size } = useThree();
    const reported = useRef(false);
    useSceneTimeInvalidation('test:grasses-ready', !reported.current);
    useLayoutEffect(() => {
        camera.lookAt(-0.4, 0.65, -0.4);
        camera.updateProjectionMatrix();
    }, [camera]);
    useFrame(() => {
        if (reported.current) return;
        let cropMeshes = 0;
        scene.getObjectByName('review-crops')?.traverse((node) => {
            if (node instanceof Mesh) cropMeshes++;
        });
        if (!cropMeshes) return;
        const rainDrops = countAutumnRainDrops(scene);
        if (weather === 'rain' && !rainDrops) return;
        scene.updateMatrixWorld(true);
        const clusters = ['grass-tuft', 'seed-heads'].map((id) => {
            const root = scene.getObjectByName(`AutumnGrass:${id}`);
            const mesh = root?.getObjectByName(
                id === 'grass-tuft'
                    ? 'AutumnGrassTuft_Foliage'
                    : 'AutumnSeedHeads_Foliage',
            );
            if (
                !root ||
                !(mesh instanceof Mesh) ||
                !(mesh.material instanceof MeshStandardMaterial)
            )
                throw new Error('Missing grass cluster geometry/material');
            const bounds = new Box3().setFromObject(root);
            const anchor = root.getObjectByName(`AutumnGrass:selection:${id}`);
            if (!anchor) throw new Error('Missing static selection anchor');
            const anchorPosition = anchor.getWorldPosition(new Vector3());
            const point = anchorPosition.clone().project(camera);
            return {
                id,
                rotation: root.rotation.y,
                minY: bounds.min.y,
                height: bounds.max.y - bounds.min.y,
                width: bounds.max.x - bounds.min.x,
                depth: bounds.max.z - bounds.min.z,
                materialId: mesh.material.uuid,
                anchor: anchor.position.toArray(),
                vertexColors: mesh.material.vertexColors,
                colorCount: mesh.geometry.getAttribute('color')?.count,
                triangles:
                    (mesh.geometry.index?.count ??
                        mesh.geometry.getAttribute('position').count) / 3,
                ...countDecorationOverlays(root),
                x: ((point.x + 1) * size.width) / 2,
                y: ((1 - point.y) * size.height) / 2,
            };
        });
        if (weather === 'snow' && clusters.some((item) => !item.snow)) return;
        reported.current = true;
        onReady(JSON.stringify({ rainDrops, cropMeshes, clusters }));
    });
    return null;
}
