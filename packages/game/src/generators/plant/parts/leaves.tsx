'use client';

import { useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import CSM from 'three-custom-shader-material';
import { usePlantDetail } from '../../../hooks/useFoliagePreview';
import { isWebGpuRenderer } from '../../../scene/sceneRenderer';
import { usePlantInstanceBufferMetrics } from '../hooks/usePlantInstanceBufferMetrics';
import { usePlantSway } from '../hooks/usePlantSway';
import type {
    PackedPlantBounds,
    PackedPlantLeafInstances,
} from '../lib/packedPlantRenderData';
import type { PlantCondition, PlantStyle } from '../lib/plant-definition-types';
import type { PlantDefinition } from '../lib/plant-definitions';
import {
    applyPackedPlantBounds,
    copyPackedStaticInstancedAttribute,
    copyPackedStaticInstanceMatrices,
    createPlantGeometryShell,
    createStaticInstancedBufferAttribute,
    disposePlantGeometryShell,
    finalizeStaticInstanceMatrixUpload,
    markStaticInstancedAttributeForUpload,
} from '../lib/plantInstanceBuffers';
import { getPlantLeafGeometry } from '../lib/plantLeafGeometry';
import {
    chunkyLeafColorFragmentShader,
    leafColorFragmentShader,
    leafColorVertexShader,
} from '../lib/plantLeafMaterial';
import {
    PLANT_CHUNKY_FOLIAGE_UP_BEND,
    PLANT_LEAF_ROUGHNESS,
    PLANT_LEAF_SPECULAR_INTENSITY,
    type PlantGeometryDetail,
    resolvePlantPartCastShadow,
} from '../lib/plantPartRendering';
import { NativePlantPartMaterial } from './NativePlantPartMaterial';

interface LeavesProps {
    bounds?: PackedPlantBounds;
    seed: string;
    matrices?: THREE.Matrix4[];
    colors?: THREE.Color[];
    packed?: PackedPlantLeafInstances;
    type: PlantDefinition['leaf']['type'];
    animate?: boolean;
    castShadow?: boolean;
    condition?: PlantCondition;
    debugName?: string;
    geometryDetail?: PlantGeometryDetail;
    style?: PlantStyle;
}

const EMPTY_LEAF_COLORS: THREE.Color[] = [];
const EMPTY_LEAF_MATRICES: THREE.Matrix4[] = [];

export function Leaves({
    bounds,
    seed,
    matrices = EMPTY_LEAF_MATRICES,
    colors = EMPTY_LEAF_COLORS,
    packed,
    type,
    animate = true,
    castShadow,
    condition = 'healthy',
    debugName,
    geometryDetail = 'full',
    style = 'default',
}: LeavesProps) {
    const leafRef = useRef<THREE.InstancedMesh | null>(null);
    const instanceCount = packed?.count ?? matrices.length;
    const instanceCapacity = instanceCount;
    const shouldCastShadow = resolvePlantPartCastShadow(castShadow);
    const native = useThree((state) => isWebGpuRenderer(state.renderer));
    const swayUniforms = usePlantSway(`${seed}-leaves`, {
        breathSeed: seed,
        amplitude: 0.11,
        enabled: animate,
        speed: 1.45,
    });
    const fallbackColor = useMemo(() => new THREE.Color('#ffffff'), []);
    const detail = usePlantDetail('plants');
    const folded = style === 'default' && condition === 'healthy' && detail > 0;
    const sourceGeometry = getPlantLeafGeometry(
        type,
        geometryDetail,
        folded ? 'folded' : style,
        condition,
    );
    // Chunky leaves are closed and wound outward, so their backs never show,
    // and they keep more of their own shading than flat cards.
    const chunky = style === 'chunky';
    const side = chunky ? THREE.FrontSide : THREE.DoubleSide;
    const geometry = useMemo(
        () => createPlantGeometryShell(sourceGeometry),
        [sourceGeometry],
    );
    const leafInstanceColor = useMemo(
        () => createStaticInstancedBufferAttribute(instanceCapacity, 3),
        [instanceCapacity],
    );
    const swayPhase = useMemo(
        () => createStaticInstancedBufferAttribute(instanceCapacity, 1),
        [instanceCapacity],
    );
    usePlantInstanceBufferMetrics({
        extraAllocatedBytes:
            leafInstanceColor.array.byteLength + swayPhase.array.byteLength,
        kind: 'leaf',
        liveCount: instanceCount,
        meshRef: leafRef,
    });

    useLayoutEffect(() => {
        const updateInstances = (
            mesh: THREE.InstancedMesh | null,
            instanceColors: THREE.Color[],
            colorAttribute: THREE.InstancedBufferAttribute,
        ) => {
            if (!mesh) {
                return;
            }

            geometry.setAttribute('leafInstanceColor', colorAttribute);
            geometry.setAttribute('instanceSwayPhase', swayPhase);
            if (packed) {
                copyPackedStaticInstanceMatrices(
                    mesh,
                    packed.matrices,
                    packed.count,
                );
                copyPackedStaticInstancedAttribute(
                    colorAttribute,
                    packed.colors,
                    packed.count,
                );
                copyPackedStaticInstancedAttribute(
                    swayPhase,
                    packed.swayPhases,
                    packed.count,
                );
            } else {
                matrices.forEach((matrix, i) => {
                    mesh.setMatrixAt(i, matrix);
                    const color = instanceColors[i] ?? fallbackColor;
                    colorAttribute.setXYZ(i, color.r, color.g, color.b);
                });
                finalizeStaticInstanceMatrixUpload(mesh, matrices.length);
                markStaticInstancedAttributeForUpload(
                    colorAttribute,
                    matrices.length,
                );
                markStaticInstancedAttributeForUpload(
                    swayPhase,
                    matrices.length,
                );
            }
            if (bounds) {
                applyPackedPlantBounds(mesh, bounds);
            } else {
                mesh.computeBoundingBox();
                mesh.computeBoundingSphere();
            }
        };

        updateInstances(leafRef.current, colors, leafInstanceColor);
    }, [
        bounds,
        colors,
        fallbackColor,
        geometry,
        leafInstanceColor,
        matrices,
        packed,
        swayPhase,
    ]);

    useLayoutEffect(() => {
        return () => {
            disposePlantGeometryShell(geometry, sourceGeometry);
        };
    }, [geometry, sourceGeometry]);

    if (instanceCount === 0) {
        return null;
    }

    return (
        <instancedMesh
            ref={leafRef}
            name={
                debugName ??
                `PlantLeaves:${type}:${geometryDetail}:count:${instanceCount}`
            }
            args={[geometry, undefined, instanceCapacity]}
            castShadow={shouldCastShadow}
        >
            {native ? (
                <NativePlantPartMaterial
                    foliage
                    vertexColors={folded}
                    foliageUpBend={
                        chunky ? PLANT_CHUNKY_FOLIAGE_UP_BEND : undefined
                    }
                    color="#fff"
                    roughness={PLANT_LEAF_ROUGHNESS}
                    side={side}
                    uniforms={swayUniforms}
                />
            ) : (
                <CSM
                    vertexColors={folded}
                    baseMaterial={THREE.MeshPhysicalMaterial}
                    vertexShader={leafColorVertexShader}
                    fragmentShader={
                        chunky
                            ? chunkyLeafColorFragmentShader
                            : leafColorFragmentShader
                    }
                    uniforms={swayUniforms}
                    color="#ffffff"
                    side={side}
                    roughness={PLANT_LEAF_ROUGHNESS}
                    metalness={0}
                    specularIntensity={PLANT_LEAF_SPECULAR_INTENSITY}
                />
            )}
        </instancedMesh>
    );
}
