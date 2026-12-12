import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import { Box3, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { useSceneTimeInvalidation } from '../src/scene/SceneTime';
import {
    countAutumnRainDrops,
    countDecorationOverlays,
    decorationNeighborTargets,
} from './autumnDecorationProbe';

export function HedgehogShelterProbe({
    onReady,
    weather,
    closeUp = false,
}: {
    onReady: (value: string) => void;
    weather: string;
    closeUp?: boolean;
}) {
    const { scene, camera, size } = useThree();
    const reported = useRef(false);
    useSceneTimeInvalidation('test:hedgehog-shelter-ready', !reported.current);
    useLayoutEffect(() => {
        if (closeUp) camera.lookAt(-1, 0.55, -2);
        else camera.lookAt(-0.4, 0.65, -0.4);
        camera.updateProjectionMatrix();
    }, [camera, closeUp]);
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
        const clusters = ['shelter'].map((id) => {
            const root = scene.getObjectByName(`HedgehogShelter:${id}`);
            const mesh = root?.getObjectByName('HedgehogShelter_Arrangement');
            if (
                !root ||
                !(mesh instanceof Mesh) ||
                !(mesh.material instanceof MeshStandardMaterial)
            )
                throw new Error('Missing hedgehog shelter geometry/material');
            const bounds = new Box3().setFromObject(root);
            // Aim at the crown of the shelter, above its opening in every rotation.
            const point = root
                .localToWorld(new Vector3(0, 0.46, 0))
                .project(camera);
            return {
                id,
                rotation: root.rotation.y,
                minY: bounds.min.y,
                minX: bounds.min.x,
                maxX: bounds.max.x,
                minZ: bounds.min.z,
                maxZ: bounds.max.z,
                height: bounds.max.y - bounds.min.y,
                width: bounds.max.x - bounds.min.x,
                depth: bounds.max.z - bounds.min.z,
                materialId: mesh.material.uuid,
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
        const neighbors = decorationNeighborTargets(scene, camera, size);
        let actorCount = 0,
            actorTriangles = 0,
            actorMeshes = 0,
            actorShadowCasters = 0;
        const actorPositions: number[][] = [];
        scene.traverse((node) => {
            if (node.name.startsWith('Hedgehog:')) {
                actorCount++;
                actorPositions.push(node.position.toArray());
                node.traverse((child) => {
                    if (child instanceof Mesh) {
                        actorMeshes++;
                        actorTriangles +=
                            (child.geometry.index?.count ??
                                child.geometry.getAttribute('position').count) /
                            3;
                        if (child.castShadow) actorShadowCasters++;
                    }
                });
            }
        });
        reported.current = true;
        onReady(
            JSON.stringify({
                rainDrops,
                cropMeshes,
                clusters,
                neighbors,
                actorCount,
                actorTriangles,
                actorMeshes,
                actorShadowCasters,
                actorPositions,
            }),
        );
    });
    return null;
}
