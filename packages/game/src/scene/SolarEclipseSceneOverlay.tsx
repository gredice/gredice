'use client';

import { ScreenQuad } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo } from 'react';
import {
    AddEquation,
    Color,
    CustomBlending,
    type MaterialParameters,
    OneFactor,
    OneMinusSrcAlphaFactor,
    ShaderMaterial,
    SrcAlphaFactor,
    ZeroFactor,
} from 'three';
import { useSceneRenderRequest } from './SceneTime';
import { isWebGpuRenderer } from './sceneRenderer';
import { getSolarEclipseVisualScales } from './solarEclipse';
import { createNativeEclipseOverlay } from './webgpu/nativeCelestialMaterials';

const overlayVertexShader = /* glsl */ `
    void main() {
        gl_Position = vec4(position.xy, 1.0, 1.0);
    }
`;

const overlayFragmentShader = /* glsl */ `
    uniform vec3 uTint;
    uniform float uOpacity;

    void main() {
        gl_FragColor = vec4(uTint, uOpacity);
        #include <colorspace_fragment>
    }
`;

export function SolarEclipseSceneOverlay({
    obscuration,
}: {
    obscuration: number;
}) {
    const requestRender = useSceneRenderRequest();
    const sceneScale = getSolarEclipseVisualScales(obscuration).scene;
    const opacity = 1 - sceneScale;
    const native = useThree((state) => isWebGpuRenderer(state.renderer));
    const material = useMemo(() => {
        const uniforms = {
            uOpacity: { value: 0 },
            uTint: { value: new Color('#0b1628') },
        };
        // Preserve the destination alpha, including transparent captures.
        const parameters = {
            blendDst: OneMinusSrcAlphaFactor,
            blendDstAlpha: OneFactor,
            blendEquation: AddEquation,
            blendEquationAlpha: AddEquation,
            blending: CustomBlending,
            blendSrc: SrcAlphaFactor,
            blendSrcAlpha: ZeroFactor,
            depthTest: false,
            depthWrite: false,
            toneMapped: false,
            transparent: true,
        } satisfies MaterialParameters;
        return native
            ? createNativeEclipseOverlay(parameters, uniforms)
            : new ShaderMaterial({
                  ...parameters,
                  fragmentShader: overlayFragmentShader,
                  uniforms,
                  vertexShader: overlayVertexShader,
              });
    }, [native]);

    useLayoutEffect(() => {
        material.uniforms.uOpacity.value = opacity;
        requestRender('solar-eclipse-overlay');
    }, [material, opacity, requestRender]);

    useEffect(() => () => material.dispose(), [material]);

    return (
        <ScreenQuad
            material={material}
            name="Environment:SolarEclipseSceneOverlay"
            raycast={() => null}
            renderOrder={10_000}
        />
    );
}
