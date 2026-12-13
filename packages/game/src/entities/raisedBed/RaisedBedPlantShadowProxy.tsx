'use client';

import { useStore } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useSceneRenderRequest } from '../../scene/SceneTime';
import { getSceneRootRuntime } from '../../scene/sceneRootRuntime';
import {
    buildRaisedBedPlantShadowProxyMatrices,
    createRaisedBedPlantShadowProxyGeometry,
    createRaisedBedPlantShadowProxyMaterial,
    GENERATED_PLANT_SHADOW_LAYER,
    type RaisedBedPlantShadowProxySource,
} from './plantShadowProxy';

const shadowProxyGeometry = createRaisedBedPlantShadowProxyGeometry();
const shadowProxyMaterial = createRaisedBedPlantShadowProxyMaterial();

export function RaisedBedPlantShadowProxy({
    plants,
}: {
    plants: readonly RaisedBedPlantShadowProxySource[];
}) {
    const meshRef = useRef<THREE.InstancedMesh | null>(null);
    const { geometryUpdates } = getSceneRootRuntime(useStore());
    const requestRender = useSceneRenderRequest();
    const matrices = useMemo(
        () => buildRaisedBedPlantShadowProxyMatrices(plants),
        [plants],
    );

    useLayoutEffect(() => {
        const mesh = meshRef.current;
        if (!mesh) {
            return;
        }

        mesh.layers.set(GENERATED_PLANT_SHADOW_LAYER);
        matrices.forEach((matrix, index) => {
            mesh.setMatrixAt(index, matrix);
        });
        mesh.count = matrices.length;
        mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0, matrices.length * 16);
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingBox();
        mesh.computeBoundingSphere();
        // Switching to near plants can mount several proxies while the bed
        // is still compiling. Let the shadow controller render them together
        // with that geometry instead of forcing a second full shadow pass.
        geometryUpdates.markCommitted('plant');
        requestRender('raised-bed-plant-shadow-proxy');

        return () => {
            geometryUpdates.markCommitted('plant');
            requestRender('raised-bed-plant-shadow-proxy-cleanup');
        };
    }, [geometryUpdates, matrices, requestRender]);

    if (matrices.length === 0) {
        return null;
    }

    return (
        <instancedMesh
            ref={meshRef}
            name={`RaisedBedPlantShadowProxy:count:${matrices.length}`}
            args={[shadowProxyGeometry, shadowProxyMaterial, matrices.length]}
            castShadow
        />
    );
}
