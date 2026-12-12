import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import { Box3, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { useSceneTimeInvalidation } from '../src/scene/SceneTime';
import {
    countAutumnRainDrops,
    countDecorationOverlays,
} from './autumnDecorationProbe';

export function GardenTeaTableProbe({
    onReady,
    weather,
}: {
    onReady: (value: string) => void;
    weather: string;
}) {
    const { scene, camera, size } = useThree();
    const reported = useRef(false);
    useSceneTimeInvalidation('test:garden-tea-table-ready', !reported.current);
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
        const clusters = ['tea-table'].map((id) => {
            const root = scene.getObjectByName(`GardenTeaTable:${id}`);
            const mesh = root?.getObjectByName('GardenTeaTable_Timber');
            const tea = root?.getObjectByName('GardenTeaTable_TeaSet');
            if (
                !root ||
                !(tea instanceof Mesh) ||
                !(mesh instanceof Mesh) ||
                !(mesh.material instanceof MeshStandardMaterial)
            )
                throw new Error('Missing tea table geometry/material');
            const bounds = new Box3().setFromObject(root);
            // The central tabletop is a stable real-geometry ray target in every rotation.
            const point = root
                .localToWorld(new Vector3(0, 0.6432, 0))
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
                        mesh.geometry.getAttribute('position').count) /
                        3 +
                    (tea.geometry.index?.count ??
                        tea.geometry.getAttribute('position').count) /
                        3,
                ...countDecorationOverlays(root),
                x: ((point.x + 1) * size.width) / 2,
                y: ((1 - point.y) * size.height) / 2,
            };
        });
        if (weather === 'snow' && clusters.some((item) => !item.snow)) return;
        const neighbors = [
            { id: 'mushrooms', name: 'WoodlandMushrooms:mushrooms' },
            { id: 'tree', name: 'Autumn:Canopy:tree' },
        ].map(({ id, name }) => {
            const object = scene.getObjectByName(name);
            if (!object) throw new Error(`Missing neighbor ${name}`);
            const point = (
                id === 'mushrooms'
                    ? object.localToWorld(new Vector3(-0.094, 0.38, -0.015))
                    : new Box3().setFromObject(object).getCenter(new Vector3())
            ).project(camera);
            return {
                id,
                x: ((point.x + 1) * size.width) / 2,
                y: ((1 - point.y) * size.height) / 2,
            };
        });
        reported.current = true;
        onReady(JSON.stringify({ rainDrops, cropMeshes, clusters, neighbors }));
    });
    return null;
}
