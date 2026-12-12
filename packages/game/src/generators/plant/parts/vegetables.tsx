'use client';

import { useThree } from '@react-three/fiber';
import React, { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import CSM from 'three-custom-shader-material';
import { isWebGpuRenderer } from '../../../scene/sceneRenderer';
import { usePlantSway } from '../hooks/usePlantSway';
import type {
    PackedPlantBounds,
    PackedPlantVegetableInstances,
} from '../lib/packedPlantRenderData';
import type { VegetableType } from '../lib/plant-definitions';
import { generatedPlantInstanceBufferMetrics } from '../lib/plantInstanceBufferMetrics';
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
import {
    type PlantGeometryDetail,
    resolvePlantPartCastShadow,
} from '../lib/plantPartRendering';
import { getPlantVegetableGeometry } from '../lib/plantVegetableGeometry';
import {
    vegetableColorFragmentShader,
    vegetableColorVertexShader,
} from '../lib/plantVegetableMaterial';
import {
    type VegetableData,
    vegetableMaterialProps,
} from '../lib/vegetableRenderMetadata';
import { NativePlantPartMaterial } from './NativePlantPartMaterial';

interface VegetablesProps {
    bounds?: PackedPlantBounds;
    geometryDetail?: PlantGeometryDetail;
    seed: string;
    vegetables?: VegetableData[];
    packed?: PackedPlantVegetableInstances[];
    animate?: boolean;
    castShadow?: boolean;
}

interface VegetableInstanceGroup {
    type: VegetableType;
    color: THREE.InstancedBufferAttribute;
    count: number;
    data?: VegetableData[];
    geometry: THREE.BufferGeometry;
    packed?: PackedPlantVegetableInstances;
    ref: React.RefObject<THREE.InstancedMesh | null>;
    swayPhase: THREE.InstancedBufferAttribute;
}

const EMPTY_PACKED_VEGETABLES: PackedPlantVegetableInstances[] = [];
const EMPTY_VEGETABLES: VegetableData[] = [];

export function Vegetables({
    bounds,
    seed,
    geometryDetail = 'full',
    vegetables = EMPTY_VEGETABLES,
    packed = EMPTY_PACKED_VEGETABLES,
    animate = true,
    castShadow,
}: VegetablesProps) {
    const shouldCastShadow = resolvePlantPartCastShadow(castShadow);
    const native = useThree((state) => isWebGpuRenderer(state.renderer));
    const swayUniforms = usePlantSway(`${seed}-vegetables`, {
        breathSeed: seed,
        amplitude: 0.08,
        enabled: animate,
        speed: 1.15,
    });
    const instances = useMemo(() => {
        if (packed.length > 0) {
            return packed.map(
                (data): VegetableInstanceGroup => ({
                    color: createStaticInstancedBufferAttribute(data.count, 3),
                    count: data.count,
                    geometry: createPlantGeometryShell(
                        getPlantVegetableGeometry(data.type, geometryDetail),
                    ),
                    packed: data,
                    ref: React.createRef<THREE.InstancedMesh>(),
                    swayPhase: createStaticInstancedBufferAttribute(
                        data.count,
                        1,
                    ),
                    type: data.type,
                }),
            );
        }

        const instanceMap = new Map<
            VegetableType,
            {
                type: VegetableType;
                count: number;
                data: VegetableData[];
            }
        >();

        for (const veg of vegetables) {
            const group = instanceMap.get(veg.type);
            if (group?.data) {
                group.data.push(veg);
                group.count += 1;
                continue;
            }

            instanceMap.set(veg.type, {
                type: veg.type,
                count: 1,
                data: [veg],
            });
        }

        return Array.from(
            instanceMap.values(),
            (group): VegetableInstanceGroup => ({
                ...group,
                color: createStaticInstancedBufferAttribute(group.count, 3),
                geometry: createPlantGeometryShell(
                    getPlantVegetableGeometry(group.type, geometryDetail),
                ),
                ref: React.createRef<THREE.InstancedMesh>(),
                swayPhase: createStaticInstancedBufferAttribute(group.count, 1),
            }),
        );
    }, [geometryDetail, packed, vegetables]);
    const instanceCount = useMemo(
        () => instances.reduce((total, group) => total + group.count, 0),
        [instances],
    );

    // Create temporary objects to avoid creating new ones in the render loop
    const tempPosition = useMemo(() => new THREE.Vector3(), []);
    const tempQuaternion = useMemo(() => new THREE.Quaternion(), []);
    const tempScale = useMemo(() => new THREE.Vector3(), []);
    const tempMatrix = useMemo(() => new THREE.Matrix4(), []);

    useLayoutEffect(() => {
        const unregisterAllocations: Array<() => void> = [];

        for (const group of instances) {
            const mesh = group.ref.current;
            if (!mesh) {
                continue;
            }

            mesh.geometry.setAttribute('instanceSwayPhase', group.swayPhase);
            mesh.geometry.setAttribute('vegetableInstanceColor', group.color);
            if (group.packed) {
                copyPackedStaticInstancedAttribute(
                    group.color,
                    group.packed.colors,
                    group.packed.count,
                );
            }
            const packedGrowthIsBaked = group.packed?.growth.every(
                (growth) => growth === 1,
            );
            if (group.packed && packedGrowthIsBaked) {
                copyPackedStaticInstanceMatrices(
                    mesh,
                    group.packed.matrices,
                    group.packed.count,
                );
                copyPackedStaticInstancedAttribute(
                    group.swayPhase,
                    group.packed.swayPhases,
                    group.packed.count,
                );
            } else if (group.packed) {
                for (let index = 0; index < group.packed.count; index += 1) {
                    tempMatrix.fromArray(group.packed.matrices, index * 16);
                    tempMatrix.decompose(
                        tempPosition,
                        tempQuaternion,
                        tempScale,
                    );
                    tempScale.multiplyScalar(group.packed.growth[index] ?? 1);
                    tempMatrix.compose(tempPosition, tempQuaternion, tempScale);
                    mesh.setMatrixAt(index, tempMatrix);
                }
                finalizeStaticInstanceMatrixUpload(mesh, group.packed.count);
                copyPackedStaticInstancedAttribute(
                    group.swayPhase,
                    group.packed.swayPhases,
                    group.packed.count,
                );
            } else {
                group.data?.forEach((veg, index) => {
                    const { color, matrix, growth } = veg;
                    matrix.decompose(tempPosition, tempQuaternion, tempScale);
                    tempScale.multiplyScalar(growth);
                    tempMatrix.compose(tempPosition, tempQuaternion, tempScale);
                    mesh.setMatrixAt(index, tempMatrix);
                    group.color.setXYZ(index, color.r, color.g, color.b);
                });
                finalizeStaticInstanceMatrixUpload(mesh, group.count);
                markStaticInstancedAttributeForUpload(group.color, group.count);
                markStaticInstancedAttributeForUpload(
                    group.swayPhase,
                    group.count,
                );
            }
            if (bounds) {
                applyPackedPlantBounds(mesh, bounds);
            } else {
                mesh.computeBoundingBox();
                mesh.computeBoundingSphere();
            }
            unregisterAllocations.push(
                generatedPlantInstanceBufferMetrics.register({
                    allocatedBytes:
                        mesh.instanceMatrix.array.byteLength +
                        group.color.array.byteLength +
                        group.swayPhase.array.byteLength,
                    capacity: mesh.instanceMatrix.count,
                    kind: 'vegetable',
                    liveCount: group.count,
                }),
            );
        }

        return () => {
            unregisterAllocations.forEach((unregister) => {
                unregister();
            });
        };
    }, [
        bounds,
        instances,
        tempPosition,
        tempQuaternion,
        tempScale,
        tempMatrix,
    ]);

    useLayoutEffect(
        () => () => {
            instances.forEach((group) => {
                disposePlantGeometryShell(
                    group.geometry,
                    getPlantVegetableGeometry(group.type, geometryDetail),
                );
            });
        },
        [geometryDetail, instances],
    );

    if (instanceCount === 0) {
        return null;
    }

    return (
        <group>
            {instances.map((group) => (
                <instancedMesh
                    key={group.type}
                    ref={group.ref}
                    args={[group.geometry, undefined, group.count]}
                    castShadow={shouldCastShadow}
                >
                    {native ? (
                        <NativePlantPartMaterial
                            produce
                            color="#fff"
                            roughness={
                                vegetableMaterialProps[group.type].roughness
                            }
                            uniforms={swayUniforms}
                        />
                    ) : (
                        <CSM
                            baseMaterial={THREE.MeshStandardMaterial}
                            fragmentShader={vegetableColorFragmentShader}
                            vertexShader={vegetableColorVertexShader}
                            uniforms={swayUniforms}
                            color="#ffffff"
                            roughness={
                                vegetableMaterialProps[group.type].roughness
                            }
                            metalness={0}
                        />
                    )}
                </instancedMesh>
            ))}
        </group>
    );
}
