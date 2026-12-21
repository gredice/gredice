import assert from 'node:assert/strict';
import test from 'node:test';
import {
    AdditiveBlending,
    MeshBasicMaterial,
    MeshStandardMaterial,
    ShaderMaterial,
    Vector2,
} from 'three';
import { applyGroundPatchMaterial } from '../entities/helpers/groundPatchMaterial';
import { getRainWetSheenColorUniform, rainWetLook } from '../rain/rainWetSheen';
import {
    createLocalSnowCoverUniforms,
    inertLocalSnowCoverUniforms,
    localSnowCoverStyle,
} from '../snow/localSnowCover';
import { snowCoverRules } from '../snow/snowCoverRules';
import { snowPresets } from '../snow/snowPresets';
import {
    getCloudShadowAttenuationMaterialUniforms,
    retainCloudShadowAttenuationMaterial,
} from './cloudShadowAttenuation';
import { createFrostSurfaceUniforms } from './cold/frostSurfaceShader';
import {
    createIntegratedWeatherSurfaceMaterial,
    getWeatherSurfacePluginVariantKey,
    resolveWeatherSurfacePluginMode,
    supportsIntegratedWeatherSurfaceMaterial,
    weatherSnowLightFloor,
    weatherSnowLightTint,
    weatherSnowStrengthRamp,
} from './weatherSurfaceMaterial';

const options = {
    rain: {
        bounds: {
            max: [4, 0.75, 5] as const,
            min: [-2, -0.25, -3] as const,
        },
        darkness: 1,
        enabled: true,
        glossiness: 0.7,
        puddleStrengthUniform: { value: 0.4 },
        topSurfaceBias: 1.8,
        wetnessUniform: { value: 0.75 },
    },
    snow: {
        amountUniform: { value: 0.5 },
        color: '#f7f7ff',
        enabled: true,
        lift: 0.01,
        maxThickness: 0.1,
        noiseInfluence: 0.15,
        noiseScale: 0.2,
        slopeExponent: 2.4,
    },
};

function shaderFixture() {
    return {
        fragmentShader: `
#include <common>
void main() {
    vec4 diffuseColor = vec4(1.0);
    #include <map_fragment>
    #include <color_fragment>
    #include <aomap_fragment>
    #include <roughnessmap_fragment>
    #include <metalnessmap_fragment>
    #include <opaque_fragment>
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
    #include <dithering_fragment>
}`,
        uniforms: {},
        vertexShader: `
#include <common>
void main() {
    vec3 transformed = position;
    #include <project_vertex>
    #include <worldpos_vertex>
}`,
    };
}

/** The wet branch only lifts: saturation, lower roughness and a sky sheen. */
function assertWetLookIsRicherNotDarker(fragmentShader: string) {
    assert.match(fragmentShader, /if \(uGrediceRainWetness > 0\.001\)/);
    assert.match(
        fragmentShader,
        new RegExp(
            `1\\.0 \\+ ${rainWetLook.saturation.toFixed(2)} \\* grediceWeatherWet`,
        ),
    );
    assert.match(
        fragmentShader,
        new RegExp(
            `roughnessFactor = mix\\(\\s*roughnessFactor,\\s*${rainWetLook.roughness.toFixed(2)},\\s*grediceWeatherWet`,
        ),
    );
    assert.match(
        fragmentShader,
        new RegExp(
            `outgoingLight \\+= uGrediceRainSheenColor \\* \\(\\s*${rainWetLook.sheen.toFixed(2)} \\*`,
        ),
    );
    assert.equal(rainWetLook.saturation, 0.22);
    assert.equal(rainWetLook.roughness, 0.26);
    assert.equal(rainWetLook.sheen, 0.07);
    // No darkening, no near-black, no hash puddles or speckle.
    assert.doesNotMatch(
        fragmentShader,
        /uGrediceRainDarkness|grediceWeatherPuddle|grediceWeatherRainLocal|grediceWeatherRainAlpha|pow\(\s*max\(gl_FragColor/,
    );
    assert.doesNotMatch(
        fragmentShader,
        /grediceWeatherFragmentNoise\([^)]*Rain/,
    );
}

test('integrated weather material composes existing shader hooks', () => {
    const source = new MeshStandardMaterial();
    let sourceHookCount = 0;
    source.onBeforeCompile = (shader) => {
        sourceHookCount += 1;
        shader.fragmentShader = shader.fragmentShader.replace(
            '#include <color_fragment>',
            `#include <color_fragment>
float grediceGroundPatchApplied = 1.0;`,
        );
    };
    source.customProgramCacheKey = () => 'ground-patch:grass';
    const material = createIntegratedWeatherSurfaceMaterial(source, options);
    const shader = shaderFixture();

    Reflect.apply(material.onBeforeCompile, material, [shader, undefined]);

    assert.equal(sourceHookCount, 1);
    assert.match(shader.fragmentShader, /grediceGroundPatchApplied/);
    assert.match(shader.fragmentShader, /grediceWeatherWet/);
    assert.match(shader.fragmentShader, /grediceWeatherSnowStrength/);
    assert.match(shader.vertexShader, /aSnowTopDistance/);
    assert.match(
        shader.vertexShader,
        /varying vec3 vGrediceWeatherWorldNormal;/,
    );
    assert.doesNotMatch(
        shader.vertexShader,
        /varying float vGrediceWeatherWorldNormalY;/,
    );
    assert.match(
        shader.vertexShader,
        // Pin moved: the snow work used to run on the weather amount
        // alone; it now also runs where only local cover lies.
        /grediceSnowAmount > 0\.001[\s\S]*grediceSnowBaseThickness/,
    );
    assert.match(
        shader.vertexShader,
        /dot\(grediceWeatherWorldNormal, grediceWeatherWorldUp\)/,
    );
    assert.match(
        shader.fragmentShader,
        /mat3\(viewMatrix\) \*[\s\S]*normalize\(vGrediceWeatherWorldNormal\)/,
    );
    // Weather snow lies at one even depth, so tiles merged into one face
    // lift together (greedyBlockGeometry.ts). Its noise only shades the
    // cover, per pixel on the ground plane, so merged faces keep it.
    assert.match(
        shader.vertexShader,
        /float grediceSnowBaseThickness = uGrediceSnowMaxThickness;/,
    );
    assert.doesNotMatch(shader.vertexShader, /Noise/);
    assert.match(
        shader.fragmentShader,
        /grediceSnowShadeNoise\(\s*vGrediceWeatherWorldPosition\.xz \* uGrediceSnowNoiseScale\s*\) \* uGrediceSnowNoiseInfluence/,
    );
    assert.match(
        shader.vertexShader,
        /defined\( USE_SHADOWMAP \)[\s\S]*vGrediceWeatherWorldPosition = worldPosition\.xyz;[\s\S]*#else/,
    );
    assert.ok(
        shader.fragmentShader.indexOf('grediceGroundPatchApplied') <
            shader.fragmentShader.indexOf('float grediceWeatherSnowCoverage'),
        'base ground-patch color must run before the weather blend',
    );
    assert.match(shader.fragmentShader, /if \(uGrediceRainWetness > 0\.001\)/);
    assert.match(
        shader.fragmentShader,
        /normalize\(vGrediceWeatherWorldNormal\)\.y/,
    );
    assert.ok(
        shader.fragmentShader.indexOf('float grediceWeatherWet =') >
            shader.fragmentShader.indexOf('#include <color_fragment>'),
    );
    assert.ok(
        shader.fragmentShader.indexOf('float grediceWeatherWet =') <
            shader.fragmentShader.indexOf('#include <aomap_fragment>'),
        'combined rain computation remains at the color stage',
    );
    // The wet look is richer, never darker (GAME_ART.md "Weather > Rain and
    // heavy rain"): saturation +22%, roughness toward 0.26 and a 7% sky
    // sheen, with no darkening and no per-pixel noise.
    assertWetLookIsRicherNotDarker(shader.fragmentShader);
    assert.equal(
        Reflect.get(shader.uniforms, 'uGrediceRainSheenColor'),
        getRainWetSheenColorUniform(),
    );
    assert.ok(
        shader.fragmentShader.indexOf('#include <color_fragment>') <
            shader.fragmentShader.indexOf('diffuseColor.rgb = max('),
        'wet saturation changes the base colour before lighting',
    );
    assert.ok(
        shader.fragmentShader.indexOf('#include <roughnessmap_fragment>') <
            shader.fragmentShader.indexOf(
                `${rainWetLook.roughness.toFixed(2)},\n    grediceWeatherWet`,
            ),
        'wet roughness follows the material roughness',
    );
    assert.ok(
        shader.fragmentShader.indexOf(
            'outgoingLight += uGrediceRainSheenColor',
        ) < shader.fragmentShader.indexOf('#include <opaque_fragment>'),
        'the sheen is added to the light before the output',
    );
    assert.ok(
        shader.fragmentShader.indexOf('#include <fog_fragment>') <
            shader.fragmentShader.indexOf('#include <dithering_fragment>'),
        'dithering remains the final output step',
    );
    assert.match(
        shader.fragmentShader,
        /uGrediceSnowNoiseInfluence[\s\S]*\),\s*0\.0,\s*1\.0/,
    );
    // The noise is skipped only where it cannot change the shade: below the
    // ramp that sets the snow's strength, and past it on a top. Both
    // strengths use that same ramp.
    const [rampStart, rampEnd] = weatherSnowStrengthRamp.map((value) =>
        value.toFixed(2),
    );
    assert.match(
        shader.fragmentShader,
        new RegExp(
            `cover \\+ uGrediceSnowNoiseInfluence > ${rampStart} &&\\s*\\(\\s*grediceSnowOnSide \\|\\|\\s*cover - uGrediceSnowNoiseInfluence < ${rampEnd}`,
        ),
    );
    assert.equal(
        shader.fragmentShader.match(
            new RegExp(
                `smoothstep\\(\\s*${rampStart},\\s*${rampEnd},\\s*grediceWeather(Early)?SnowCoverage`,
                'g',
            ),
        )?.length,
        2,
    );
    assert.match(
        shader.fragmentShader,
        /grediceWeatherEarlySnowStrength >= 0\.01[\s\S]*vGrediceSnowSurface > 0\.5[\s\S]*return;/,
    );
    const fastSnowPath = shader.fragmentShader.slice(
        shader.fragmentShader.indexOf('float grediceWeatherEarlySnowCoverage'),
        shader.fragmentShader.indexOf('float grediceWeatherSnowCoverage'),
    );
    // Covered snow is lit by the scene lights like every other surface, so
    // it tone maps and converts colour space in the same order as the full
    // path before fog.
    assert.match(
        fastSnowPath,
        /#include <tonemapping_fragment>[\s\S]*#include <colorspace_fragment>[\s\S]*#include <fog_fragment>/,
    );
    assert.match(fastSnowPath, /hemisphereLights\[i\]/);
    assert.doesNotMatch(fastSnowPath, /vec3\(0\.8\)/);
    // Snow keeps only part of the light's tint, so it stays blue-white.
    assert.ok(weatherSnowLightTint > 0 && weatherSnowLightTint < 1);
    assert.ok(
        fastSnowPath.includes(weatherSnowLightTint.toFixed(2)),
        'covered snow mixes the light toward its luminance',
    );
    // GAME_ART.md "Weather > Snow": a light floor of 0.62 keeps it clean.
    assert.equal(weatherSnowLightFloor, 0.62);
    assert.ok(
        fastSnowPath.includes(
            `grediceWeatherEarlySnowColor * ${weatherSnowLightFloor.toFixed(2)}`,
        ),
        'covered snow never drops below its light floor',
    );
    assert.doesNotMatch(
        shader.fragmentShader,
        /uGrediceSnowNoiseInfluence\s*\*\s*uGrediceSnowAmount/,
    );
    assert.doesNotMatch(
        shader.fragmentShader,
        /\bdiscard\b/,
        'opaque terrain must retain early depth testing',
    );
    assert.equal(
        material.customProgramCacheKey(),
        `ground-patch:grass|${getWeatherSurfacePluginVariantKey('combined')}`,
    );
    assert.equal(source.userData.grediceWeatherSurface, undefined);
    assert.equal(material.userData.grediceWeatherSurface, true);
    assert.equal(material.userData.grediceWeatherSurfacePluginMode, 'combined');
    assert.equal(
        material.userData.grediceWeatherSurfacePluginVariantKey,
        getWeatherSurfacePluginVariantKey('combined'),
    );

    material.dispose();
    source.dispose();
});

test('cloud attenuation decorates an integrated clone exactly once', () => {
    const source = new MeshStandardMaterial();
    source.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
            '#include <color_fragment>',
            `#include <color_fragment>
float grediceGroundPatchApplied = 1.0;`,
        );
    };
    source.customProgramCacheKey = () => 'ground-patch:grass';
    const uniforms = getCloudShadowAttenuationMaterialUniforms();
    const sourceCloudLease = retainCloudShadowAttenuationMaterial(
        source,
        uniforms,
    );
    const material = createIntegratedWeatherSurfaceMaterial(source, options);
    const integratedCloudLease = retainCloudShadowAttenuationMaterial(
        material,
        uniforms,
    );
    const shader = shaderFixture();

    Reflect.apply(material.onBeforeCompile, material, [shader, undefined]);

    assert.equal(
        shader.vertexShader.match(
            /varying vec3 vGrediceCloudShadowWorldPosition;/g,
        )?.length ?? 0,
        0,
    );
    assert.equal(
        shader.fragmentShader.match(
            /varying vec3 vGrediceCloudShadowWorldPosition;/g,
        )?.length ?? 0,
        0,
    );
    assert.equal(
        shader.vertexShader.match(/varying vec3 vGrediceWeatherWorldPosition;/g)
            ?.length,
        1,
    );
    assert.match(shader.fragmentShader, /vGrediceWeatherWorldPosition\.xz/);
    assert.match(shader.fragmentShader, /grediceGroundPatchApplied/);
    assert.match(shader.fragmentShader, /grediceCloudShadowAttenuation/);
    assert.equal(
        material.customProgramCacheKey(),
        `ground-patch:grass|${getWeatherSurfacePluginVariantKey('combined')}|gredice-cloud-shadow-ellipses-v1`,
    );

    integratedCloudLease.release();
    sourceCloudLease.release();
    material.dispose();
    source.dispose();
});

test('ground patches reuse the integrated weather world position varying', () => {
    const source = applyGroundPatchMaterial(
        new MeshStandardMaterial(),
        'grass',
        {},
    );
    const material = createIntegratedWeatherSurfaceMaterial(source, options);
    const shader = shaderFixture();

    Reflect.apply(material.onBeforeCompile, material, [shader, undefined]);

    assert.equal(
        shader.vertexShader.match(/varying vec3 vGrediceWeatherWorldPosition;/g)
            ?.length,
        1,
    );
    assert.equal(
        shader.fragmentShader.match(
            /varying vec3 vGrediceWeatherWorldPosition;/g,
        )?.length,
        1,
    );
    assert.doesNotMatch(shader.vertexShader, /vGroundPatchWorldPosition/);
    assert.doesNotMatch(shader.fragmentShader, /vGroundPatchWorldPosition/);
    assert.doesNotMatch(shader.vertexShader, /vec4 groundPatchWorldPosition/);
    assert.match(
        shader.fragmentShader,
        /applyGroundPatches\(diffuseColor\.rgb, vGrediceWeatherWorldPosition\)/,
    );
    assert.ok(
        shader.fragmentShader.indexOf(
            'diffuseColor.rgb = applyGroundPatches(',
        ) < shader.fragmentShader.indexOf('float grediceWeatherSnowCoverage'),
    );

    material.dispose();
    source.dispose();
});

test('rain-only specialization omits every snow shader input and operation', () => {
    const source = new MeshStandardMaterial();
    source.customProgramCacheKey = () => 'base';
    const material = createIntegratedWeatherSurfaceMaterial(source, {
        rain: options.rain,
        snow: {
            ...options.snow,
            enabled: false,
        },
    });
    const shader = shaderFixture();

    Reflect.apply(material.onBeforeCompile, material, [shader, undefined]);

    assert.match(
        shader.vertexShader,
        /varying float vGrediceWeatherWorldNormalY;/,
    );
    assert.match(
        shader.fragmentShader,
        /varying float vGrediceWeatherWorldNormalY;/,
    );
    assert.doesNotMatch(
        shader.vertexShader,
        /varying vec3 vGrediceWeatherWorldNormal;/,
    );
    assert.doesNotMatch(
        shader.fragmentShader,
        /varying vec3 vGrediceWeatherWorldNormal;/,
    );
    assert.match(
        shader.vertexShader,
        /vGrediceWeatherWorldNormalY = normalize\(\s*inverseTransformDirection\(transformedNormal, viewMatrix\)\s*\)\.y;/,
    );
    assert.match(shader.vertexShader, /vGrediceWeatherWorldPosition/);
    assert.doesNotMatch(
        shader.fragmentShader,
        /normalize\(vGrediceWeatherWorldNormal/,
    );
    assertWetLookIsRicherNotDarker(shader.fragmentShader);
    // Rain-only computes the wetness once, from the varying normal, right
    // before the roughness it changes.
    const rainComputationIndex = shader.fragmentShader.indexOf(
        'float grediceWeatherWet =',
    );
    assert.equal(
        shader.fragmentShader.match(/float grediceWeatherWet =/g)?.length,
        1,
    );
    assert.match(
        shader.fragmentShader,
        /grediceWeatherNormalY = max\(vGrediceWeatherWorldNormalY, 0\.0\);/,
    );
    assert.ok(
        rainComputationIndex >
            shader.fragmentShader.indexOf('#include <color_fragment>'),
    );
    assert.ok(
        rainComputationIndex <
            shader.fragmentShader.indexOf('#include <roughnessmap_fragment>'),
    );
    assert.equal(
        shader.fragmentShader.match(/roughnessFactor\s*=\s*mix/g)?.length,
        2,
        'only the wet and frost roughness, no snow roughness',
    );
    assert.doesNotMatch(
        shader.vertexShader,
        /aSnow|aWeather|uGrediceSnow|vGrediceSnow|grediceSnow|grediceWeatherNoise/,
    );
    assert.doesNotMatch(
        shader.fragmentShader,
        /uGrediceSnow|vGrediceSnow|grediceWeatherSnow|grediceWeatherEarlySnow/,
    );
    assert.doesNotMatch(shader.fragmentShader, /metalnessFactor\s*=\s*mix/);
    assert.equal(
        Object.keys(shader.uniforms).some((key) =>
            key.startsWith('uGrediceSnow'),
        ),
        false,
    );
    assert.equal(
        material.customProgramCacheKey(),
        `base|${getWeatherSurfacePluginVariantKey('rain-only')}`,
    );

    material.dispose();
    source.dispose();
});

test('snow-only specialization omits every rain shader input and operation', () => {
    const source = new MeshStandardMaterial();
    source.customProgramCacheKey = () => 'base';
    const material = createIntegratedWeatherSurfaceMaterial(source, {
        rain: {
            ...options.rain,
            enabled: false,
        },
        snow: options.snow,
    });
    const shader = shaderFixture();

    Reflect.apply(material.onBeforeCompile, material, [shader, undefined]);

    assert.match(shader.vertexShader, /aSnowTopDistance/);
    assert.match(shader.fragmentShader, /grediceSnowShadeNoise/);
    assert.doesNotMatch(shader.vertexShader, /vGrediceWeatherWorldNormal/);
    assert.doesNotMatch(shader.fragmentShader, /vGrediceWeatherWorldNormal/);
    assert.doesNotMatch(
        shader.vertexShader,
        /varying float vGrediceWeatherWorldNormalY;/,
    );
    assert.match(shader.vertexShader, /dot\(vNormal, viewMatrix\[1\]\.xyz\)/);
    assert.doesNotMatch(
        shader.vertexShader,
        /inverseTransformDirection\(transformedNormal, viewMatrix\)/,
    );
    assert.match(
        shader.fragmentShader,
        /vec3 grediceWeatherEarlyNormal = normalize\(vNormal\);/,
    );
    assert.doesNotMatch(shader.fragmentShader, /mat3\(viewMatrix\)/);
    assert.match(shader.fragmentShader, /grediceWeatherEarlySnowStrength/);
    assert.match(shader.fragmentShader, /grediceWeatherSnowStrength/);
    assert.match(shader.fragmentShader, /roughnessFactor\s*=\s*mix/);
    assert.match(shader.fragmentShader, /metalnessFactor\s*=\s*mix/);
    assert.doesNotMatch(shader.vertexShader, /uGrediceRain|grediceWeatherRain/);
    assert.doesNotMatch(
        shader.fragmentShader,
        /uGrediceRain|grediceWeatherRain|grediceWeatherWet|grediceWeatherPuddle|grediceWeatherFragmentNoise/,
    );
    assert.equal(
        Object.keys(shader.uniforms).some((key) =>
            key.startsWith('uGrediceRain'),
        ),
        false,
    );
    assert.equal(
        material.customProgramCacheKey(),
        `base|${getWeatherSurfacePluginVariantKey('snow-only')}`,
    );

    material.dispose();
    source.dispose();
});

test('snow-only flat shading retains the custom world-normal fallback', () => {
    const source = new MeshStandardMaterial({ flatShading: true });
    source.customProgramCacheKey = () => 'base-flat';
    const material = createIntegratedWeatherSurfaceMaterial(source, {
        rain: {
            ...options.rain,
            enabled: false,
        },
        snow: options.snow,
    });
    const shader = shaderFixture();

    Reflect.apply(material.onBeforeCompile, material, [shader, undefined]);

    assert.match(
        shader.vertexShader,
        /varying vec3 vGrediceWeatherWorldNormal;/,
    );
    assert.match(
        shader.fragmentShader,
        /varying vec3 vGrediceWeatherWorldNormal;/,
    );
    assert.match(
        shader.vertexShader,
        /inverseTransformDirection\(transformedNormal, viewMatrix\)/,
    );
    assert.match(
        shader.vertexShader,
        /dot\(grediceWeatherWorldNormal, grediceWeatherWorldUp\)/,
    );
    assert.match(
        shader.vertexShader,
        /vGrediceWeatherWorldNormal = grediceWeatherWorldNormal;/,
    );
    assert.match(
        shader.fragmentShader,
        /mat3\(viewMatrix\) \*[\s\S]*normalize\(vGrediceWeatherWorldNormal\)/,
    );
    assert.doesNotMatch(
        shader.vertexShader,
        /dot\(vNormal, viewMatrix\[1\]\.xyz\)/,
    );
    assert.doesNotMatch(
        shader.fragmentShader,
        /grediceWeatherEarlyNormal = normalize\(vNormal\)/,
    );
    assert.equal(
        material.customProgramCacheKey(),
        `base-flat|${getWeatherSurfacePluginVariantKey('snow-only')}`,
    );

    material.dispose();
    source.dispose();
});

test('snow tiles and tracks lift alike but only tracks read the painted grooves', () => {
    const source = new MeshStandardMaterial();
    const keys = new Set<string>();
    for (const terrainTint of [false, true]) {
        const material = createIntegratedWeatherSurfaceMaterial(source, {
            rain: { ...options.rain, enabled: false },
            snow: { ...options.snow, ...snowPresets.snow, terrainTint },
        });
        const shader = shaderFixture();
        Reflect.apply(material.onBeforeCompile, material, [shader, undefined]);
        assert.match(
            shader.vertexShader,
            /grediceSnowOnTop \? 1\.0 : grediceSnowSideFactor/,
        );
        assert.equal(
            shader.vertexShader.includes('aSnowTerrainTint'),
            terrainTint,
        );
        assert.equal(
            shader.fragmentShader.includes('vGrediceSnowTerrainTint'),
            terrainTint,
        );
        keys.add(material.customProgramCacheKey());
        material.dispose();
    }
    assert.equal(keys.size, 2);
    source.dispose();
});

test('weather plugin modes have three distinct bounded program keys', () => {
    assert.equal(
        resolveWeatherSurfacePluginMode({
            rainEnabled: true,
            snowEnabled: false,
        }),
        'rain-only',
    );
    assert.equal(
        resolveWeatherSurfacePluginMode({
            rainEnabled: false,
            snowEnabled: true,
        }),
        'snow-only',
    );
    assert.equal(
        resolveWeatherSurfacePluginMode({
            rainEnabled: true,
            snowEnabled: true,
        }),
        'combined',
    );
    assert.throws(
        () =>
            resolveWeatherSurfacePluginMode({
                rainEnabled: false,
                snowEnabled: false,
            }),
        /requires rain, snow, or both/,
    );
    assert.equal(
        new Set(
            (['rain-only', 'snow-only', 'combined'] as const).map(
                getWeatherSurfacePluginVariantKey,
            ),
        ).size,
        3,
    );
});

test('weather values stay uniforms instead of multiplying program variants', () => {
    const source = new MeshStandardMaterial();
    source.customProgramCacheKey = () => 'base';
    const clear = createIntegratedWeatherSurfaceMaterial(source, options);
    const storm = createIntegratedWeatherSurfaceMaterial(source, {
        rain: {
            ...options.rain,
            darkness: 0.6,
            wetnessUniform: { value: 1 },
        },
        snow: {
            ...options.snow,
            amountUniform: { value: 0 },
            maxThickness: 0.4,
        },
    });

    assert.equal(clear.customProgramCacheKey(), storm.customProgramCacheKey());

    clear.dispose();
    storm.dispose();
    source.dispose();
});

test('weather integration accepts only opaque depth-writing standard materials', () => {
    const standard = new MeshStandardMaterial();
    assert.equal(supportsIntegratedWeatherSurfaceMaterial(standard), true);

    standard.transparent = true;
    assert.equal(supportsIntegratedWeatherSurfaceMaterial(standard), false);
    standard.transparent = false;
    standard.depthWrite = false;
    assert.equal(supportsIntegratedWeatherSurfaceMaterial(standard), false);
    standard.depthWrite = true;
    standard.blending = AdditiveBlending;
    assert.equal(supportsIntegratedWeatherSurfaceMaterial(standard), false);

    assert.equal(
        supportsIntegratedWeatherSurfaceMaterial(new MeshBasicMaterial()),
        false,
    );
    assert.equal(
        supportsIntegratedWeatherSurfaceMaterial(new ShaderMaterial()),
        false,
    );
});

test('frost shares the rain surface program and preserves source materials and geometry', () => {
    const source = new MeshStandardMaterial();
    const frost = createFrostSurfaceUniforms();
    frost.intensity.value = 0.5;
    const material = createIntegratedWeatherSurfaceMaterial(source, {
        ...options,
        frost,
        snow: { ...options.snow, enabled: false },
    });
    const shader = shaderFixture();
    Reflect.apply(material.onBeforeCompile, material, [shader, undefined]);
    assert.equal(
        Reflect.get(shader.uniforms, 'uGrediceFrostIntensity'),
        frost.intensity,
    );
    assert.equal(
        Reflect.get(shader.uniforms, 'uGrediceFrostSparkleTime'),
        frost.sparkleTime,
    );
    assert.equal(
        Reflect.get(shader.uniforms, 'uGrediceFrostSparkleAmount'),
        frost.sparkleAmount,
    );
    assert.match(
        shader.fragmentShader,
        /if \(uGrediceFrostIntensity > 0.001\)/,
    );
    // Frost tints the albedo before lighting, washes away with the rain
    // wetness, and its sparkles join the light before the opaque output.
    const frostIndex = shader.fragmentShader.indexOf(
        'float grediceFrostAmount',
    );
    assert.ok(
        frostIndex > shader.fragmentShader.indexOf('float grediceWeatherWet'),
    );
    assert.ok(
        frostIndex <
            shader.fragmentShader.indexOf('#include <roughnessmap_fragment>'),
    );
    assert.match(
        shader.fragmentShader,
        /frostDry = 1\.0 - clamp\(grediceWeatherWet/,
    );
    assert.ok(
        shader.fragmentShader.indexOf('grediceFrostSparkle);') <
            shader.fragmentShader.indexOf('#include <opaque_fragment>'),
    );
    // No per-pixel grain (GAME_ART.md "Textures": no noise, no speckle) and
    // no colour work after tone mapping.
    assert.doesNotMatch(shader.fragmentShader, /grediceWeatherFragmentNoise/);
    assert.doesNotMatch(shader.fragmentShader, /gl_FragColor\.rgb = mix/);
    assert.doesNotMatch(shader.vertexShader, /Frost/);
    assert.equal(source.userData.grediceWeatherSurface, undefined);
    frost.intensity.value = 0;
    assert.equal(
        Reflect.get(shader.uniforms, 'uGrediceFrostIntensity').value,
        0,
    );
    material.dispose();
    source.dispose();
});

test('integrated snow takes the larger of the weather snow and the local cover', () => {
    const localCoverUniforms = createLocalSnowCoverUniforms();
    const material = createIntegratedWeatherSurfaceMaterial(
        new MeshStandardMaterial(),
        {
            ...options,
            snow: {
                ...options.snow,
                localCover: { multiplier: 1.5, uniforms: localCoverUniforms },
                settleRange: [0.025, 0.175],
                weather: false,
            },
        },
    );
    const shader = shaderFixture();
    Reflect.apply(material.onBeforeCompile, material, [shader, undefined]);

    // The weather's snow counts in full only while this material draws it.
    assert.match(
        shader.vertexShader,
        /float grediceSnowWeatherAmount = uGrediceSnowAmount \* uGrediceSnowWeather;/,
    );
    // Sparse weather snow drawn here as a dusting has the legacy overlay's
    // depth: none while a slow-settling surface is see-through, all of it
    // by the end of the settle range.
    assert.match(
        shader.vertexShader,
        /float grediceSnowSparseAmount =\s*uGrediceSnowAmount \* \(1\.0 - uGrediceSnowWeather\);/,
    );
    assert.match(
        shader.vertexShader,
        /if \(uGrediceSnowSettle\.y > 0\.00001\) \{\s*grediceSnowSparseAmount \*= smoothstep\(\s*mix\(\s*uGrediceSnowSettle\.x,\s*uGrediceSnowSettle\.y,\s*0\.800\s*\),\s*uGrediceSnowSettle\.y,\s*grediceSnowSparseAmount\s*\);/,
    );
    assert.match(shader.vertexShader, /uniform vec2 uGrediceSnowSettle;/);
    // The magic snow block's cover, from the vertex's place in the world,
    // times the surface's coverage multiplier, like the weather amount.
    assert.match(
        shader.vertexShader,
        /float grediceSnowLocalCover = grediceLocalSnowCover\(\s*\(grediceWeatherObjectMatrix \* vec4\(transformed, 1\.0\)\)\.xz\s*\);/,
    );
    assert.match(
        shader.vertexShader,
        /float grediceSnowLocalAmount = clamp\(\s*grediceSnowLocalCover \* uGrediceSnowLocalMultiplier,\s*0\.0,\s*1\.0\s*\);/,
    );
    // Depth and colour follow the same amount, as weather snow does.
    assert.match(
        shader.vertexShader,
        /float grediceSnowAmount = max\(\s*max\(grediceSnowWeatherAmount, grediceSnowSparseAmount\),\s*grediceSnowLocalAmount\s*\);/,
    );
    assert.match(
        shader.vertexShader,
        /grediceSnowCoverage = clamp\(\s*grediceSnowAmount \* grediceSnowShape,/,
    );

    // What shows is worked out per pixel, so the cover's edge is round.
    assert.match(
        shader.fragmentShader,
        /grediceLocalSnowCover\(vGrediceWeatherWorldPosition\.xz\) \*\s*uGrediceSnowLocalMultiplier/,
    );
    // A little local cover is a dusting: an even share of snow on faces
    // that look up, mixed over the lit ground. Weather snow never is.
    assert.match(
        shader.fragmentShader,
        new RegExp(
            `bool grediceWeatherSnowDusting =\\s*grediceWeatherSnowLocalAmount < ${localSnowCoverStyle.thinBelow.toFixed(3)} &&\\s*\\(\\s*grediceWeatherSnowLocalAmount > grediceWeatherSnowWeatherAmount \\|\\|\\s*uGrediceSnowWeather < 0\\.5\\s*\\);`,
        ),
    );
    // While the weather's snow is sparse, the ground draws that dusting
    // too (the overlay's ramp and settling), so nothing hides it round the
    // patch; once the weather's snow is drawn here, none of it remains.
    assert.match(
        shader.fragmentShader,
        /float grediceWeatherSnowSparse =\s*uGrediceSnowAmount \* \(1\.0 - uGrediceSnowWeather\);/,
    );
    assert.match(
        shader.fragmentShader,
        /\(grediceWeatherSnowSparse - uGrediceSnowSettle\.x\) \/\s*max\(uGrediceSnowSettle\.y - uGrediceSnowSettle\.x, 0\.0001\)/,
    );
    assert.match(
        shader.fragmentShader,
        new RegExp(
            `smoothstep\\(\\s*${snowCoverRules.ramp[0].toFixed(3)},\\s*${snowCoverRules.ramp[1].toFixed(3)},\\s*grediceWeatherSnowLocalAmount \\* grediceWeatherSnowUp\\s*\\)`,
        ),
    );
    // A face deep snow would cover takes the dusting of its top, so the
    // two rules meet without a step and no line runs along a tile joint.
    assert.match(
        shader.fragmentShader,
        /step\(0\.5, vGrediceSnowSurface\)\s*\),\s*clamp\(vGrediceSnowShape, 0\.0, 1\.0\)\s*\);/,
    );
    // Past the fade no snow lies, and the noise of a neighbouring vertex
    // paints none.
    assert.match(
        shader.fragmentShader,
        /\} else if \([^{}]*grediceWeatherSnowAmount > 0\.001\s*\) \{/,
    );
    assert.match(
        shader.fragmentShader,
        /grediceWeatherSnowDusting \|\| grediceWeatherSnowAmount <= 0\.001\s*\? 0\.0/,
    );
    assert.match(
        shader.fragmentShader,
        /#include <opaque_fragment>\s*gl_FragColor\.rgb = mix\(\s*gl_FragColor\.rgb,\s*grediceWeatherSnowLit,\s*grediceWeatherSnowShare\s*\);/,
    );
    // Still one opaque pass with early depth rejection.
    assert.doesNotMatch(shader.fragmentShader, /discard/);

    // The scene's uniforms are shared, never copied, so one update per
    // frame reaches every ground material.
    const uniforms: Record<string, unknown> = shader.uniforms;
    assert.equal(
        uniforms.uGrediceLocalSnowAreas,
        localCoverUniforms.uGrediceLocalSnowAreas,
    );
    assert.equal(
        uniforms.uGrediceLocalSnowAmounts,
        localCoverUniforms.uGrediceLocalSnowAmounts,
    );
    assert.equal(
        uniforms.uGrediceLocalSnowAreaCount,
        localCoverUniforms.uGrediceLocalSnowAreaCount,
    );
    assert.deepEqual(uniforms.uGrediceSnowWeather, { value: 0 });
    assert.deepEqual(uniforms.uGrediceSnowLocalMultiplier, { value: 1.5 });
    assert.deepEqual(uniforms.uGrediceSnowSettle, {
        value: new Vector2(0.025, 0.175),
    });
    // Local cover is a value, not a program variant.
    assert.equal(
        material.customProgramCacheKey(),
        createIntegratedWeatherSurfaceMaterial(
            new MeshStandardMaterial(),
            options,
        ).customProgramCacheKey(),
    );
});

test('full cover keeps the snow that the dusting before it laid on a rim', () => {
    const material = createIntegratedWeatherSurfaceMaterial(
        new MeshStandardMaterial(),
        options,
    );
    const shader = shaderFixture();
    Reflect.apply(material.onBeforeCompile, material, [shader, undefined]);
    const [from, to] = snowCoverRules.lyingSlope.map((value) =>
        value.toFixed(3),
    );
    const [thin, full] = snowCoverRules.ramp.map((value) => value.toFixed(3));

    // Light snow and full cover lie on the same faces that look up, rounded
    // rims included.
    assert.match(
        shader.fragmentShader,
        new RegExp(
            `float grediceWeatherSnowLying = smoothstep\\(\\s*${from},\\s*${to},`,
        ),
    );
    assert.match(
        shader.fragmentShader,
        /float grediceWeatherSnowUp = max\(\s*max\(grediceWeatherSnowLying,/,
    );
    // A rim the full cover is not yet deep enough to fold over keeps the
    // dusting's share instead of showing as a line of bare ground.
    assert.match(
        shader.fragmentShader,
        new RegExp(
            `grediceWeatherEarlySnowStrength >= 0\\.01 \\|\\| vGrediceSnowSurface > 0\\.5\\s*\\? 1\\.0\\s*: smoothstep\\(\\s*${thin},\\s*${full},\\s*grediceWeatherSnowAmount \\* grediceWeatherSnowLying\\s*\\);`,
        ),
    );
    // Grass reaches the full share before full cover takes over, so the
    // rim is as white as the top beside it.
    assert.ok(snowCoverRules.ramp[1] < snowCoverRules.opaqueFrom);
});

test('a weather surface outside a scene has no local cover', () => {
    const material = createIntegratedWeatherSurfaceMaterial(
        new MeshStandardMaterial(),
        options,
    );
    const shader = shaderFixture();
    Reflect.apply(material.onBeforeCompile, material, [shader, undefined]);
    const uniforms: Record<string, unknown> = shader.uniforms;
    assert.equal(
        uniforms.uGrediceLocalSnowAreaCount,
        inertLocalSnowCoverUniforms.uGrediceLocalSnowAreaCount,
    );
    // And it always draws the weather's snow.
    assert.deepEqual(uniforms.uGrediceSnowWeather, { value: 1 });
    assert.deepEqual(uniforms.uGrediceSnowSettle, {
        value: new Vector2(-1, 0),
    });
    assert.equal(
        inertLocalSnowCoverUniforms.uGrediceLocalSnowAreaCount.value,
        0,
    );
});
