'use client';

import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo } from 'react';
import {
    InstancedBufferAttribute,
    InstancedBufferGeometry,
    PlaneGeometry,
    ShaderMaterial,
    Vector2,
    Vector3,
} from 'three';
import { isWebGpuRenderer } from '../sceneRenderer';
import type { ResolvedWeatherRoles } from '../weather/weatherRoles';
import { nativeGarden } from '../webgpu/nativeGarden';
import {
    snowDiscFragmentShader,
    snowDiscVertexShader,
} from './snowFieldShaders';
import { createSnowFlakeSeeds, snowFieldStyle } from './snowParticles';
import type { SnowFieldUniforms } from './useSnowField';

/**
 * One camera-facing quad per flake, seeds per instance. Fields that show at
 * once take different keys, so they never mirror each other.
 */
export function useSnowFlakeGeometry(capacity: number, key: string) {
    const geometry = useMemo(() => {
        const plane = new PlaneGeometry(1, 1);
        const instanced = new InstancedBufferGeometry();
        instanced.index = plane.index;
        instanced.setAttribute('position', plane.getAttribute('position'));
        instanced.setAttribute('uv', plane.getAttribute('uv'));
        instanced.setAttribute(
            'aSeed',
            new InstancedBufferAttribute(
                createSnowFlakeSeeds(capacity, key),
                4,
            ),
        );
        instanced.instanceCount = 0;
        return instanced;
    }, [capacity, key]);
    useEffect(() => () => geometry.dispose(), [geometry]);
    return geometry;
}

/**
 * Soft two-tone snow discs of 7, 9.5 and 12.5 px (GAME_ART.md "Weather >
 * Snow"): a light core, a tinted edge and a small highlight. One instanced
 * draw, depth-tested, so the garden hides the flakes behind it.
 */
export function SnowDiscs({
    capacity,
    count,
    field,
    name = 'Weather:SnowFlakes',
    roles,
    seedKey = 'weather-snow-discs',
}: {
    capacity: number;
    count: number;
    field: SnowFieldUniforms;
    /** Scene name of the draw, before its count and capacity. */
    name?: string;
    roles: Pick<ResolvedWeatherRoles, 'flakeCore' | 'flakeEdge'>;
    /** Seeds the flakes; a local field passes its own key. */
    seedKey?: string;
}) {
    const native = useThree((state) => isWebGpuRenderer(state.renderer));
    const geometry = useSnowFlakeGeometry(capacity, seedKey);
    // biome-ignore lint/correctness/useExhaustiveDependencies: built once per field; the role colours are copied in below.
    const material = useMemo(() => {
        const uniforms = {
            ...field,
            uSizesPx: {
                value: new Vector3(...snowFieldStyle.discSizesPx),
            },
            uDiscFall: {
                value: new Vector2(...snowFieldStyle.discFallFactor),
            },
            uDiscSway: { value: snowFieldStyle.discSway },
            uCore: { value: roles.flakeCore.clone() },
            uEdge: { value: roles.flakeEdge.clone() },
        };
        if (native) return nativeGarden().createNativeSnowDiscs(uniforms);
        return new ShaderMaterial({
            depthTest: true,
            depthWrite: false,
            fragmentShader: snowDiscFragmentShader,
            name: 'Weather:SnowDiscMaterial',
            toneMapped: false,
            transparent: true,
            uniforms,
            vertexShader: snowDiscVertexShader,
        });
    }, [field, native]);
    useEffect(() => () => material.dispose(), [material]);

    useLayoutEffect(() => {
        material.uniforms.uCore.value.copy(roles.flakeCore);
        material.uniforms.uEdge.value.copy(roles.flakeEdge);
    }, [material, roles.flakeCore, roles.flakeEdge]);

    const visibleCount = Math.max(0, Math.min(capacity, Math.floor(count)));
    useLayoutEffect(() => {
        geometry.instanceCount = visibleCount;
    }, [geometry, visibleCount]);

    return (
        <mesh
            frustumCulled={false}
            geometry={geometry}
            material={material}
            name={`${name}:count:${visibleCount}:capacity:${capacity}`}
            renderOrder={36}
            visible={visibleCount > 0}
        />
    );
}
