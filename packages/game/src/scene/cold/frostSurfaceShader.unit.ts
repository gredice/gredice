import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { snowFieldStyle } from '../Snow/snowParticles';
import {
    bindFrostSurfaceUniforms,
    createFrostSurfaceUniforms,
    frostAlbedo,
    frostSurfaceFragment,
    frostSurfaceFragmentPars,
    frostSurfaceSparkleFragment,
    frostSurfaceStyle,
} from './frostSurfaceShader';

const fragment = frostSurfaceFragment({
    normalY: 'testNormalY',
    wetness: 'testWetness',
    worldPosition: 'testWorld',
});

describe('frost surface shader', () => {
    it('binds the registry-owned uniforms themselves', () => {
        const frost = createFrostSurfaceUniforms();
        const uniforms = {};
        bindFrostSurfaceUniforms(uniforms, frost);
        assert.deepEqual(uniforms, {
            uGrediceFrostIntensity: frost.intensity,
            uGrediceFrostSparkleTime: frost.sparkleTime,
            uGrediceFrostSparkleAmount: frost.sparkleAmount,
        });
        assert.equal(frost.intensity.value, 0);
        assert.equal(frost.sparkleAmount.value, 1);
    });

    it('tints the albedo with see-through patches and no pixel grain', () => {
        assert.match(fragment, /diffuseColor\.rgb = mix\(diffuseColor\.rgb/);
        assert.doesNotMatch(fragment, /gl_FragColor/);
        assert.match(
            fragment,
            /frostTop = smoothstep\(0\.3, 0\.75, testNormalY\)/,
        );
        assert.match(fragment, /frostDry = 1\.0 - clamp\(testWetness/);
        assert.match(fragment, /vec3 frostWorld = testWorld;/);
        // GAME_ART.md "Textures": large soft shapes, no speckle.
        assert.doesNotMatch(
            `${frostSurfaceFragmentPars}${fragment}`,
            /\* 95\.0|sin\(dot/,
        );
        assert.ok(frostSurfaceStyle.patch < 0.5, 'the ground shows through');
        assert.ok(frostSurfaceStyle.veil < frostSurfaceStyle.patch);
    });

    it('keeps rime a light ice-blue neutral', () => {
        for (const albedo of Object.values(frostAlbedo)) {
            const [r, g, b] = albedo;
            assert.ok(b > g && g > r, 'rime leans ice blue');
        }
    });

    it('twinkles the sparkles on the snow sparkle cycle, gated by motion', () => {
        assert.equal(
            frostSurfaceStyle.sparkleCycleSeconds,
            snowFieldStyle.sparkleCycleSeconds,
        );
        assert.match(frostSurfaceFragmentPars, /uGrediceFrostSparkleTime \//);
        assert.match(
            frostSurfaceFragmentPars,
            /smoothstep\(0\.0, 0\.12, phase\) \* \(1\.0 - smoothstep\(0\.16, 0\.32, phase\)\)/,
        );
        assert.match(
            fragment,
            /uGrediceFrostSparkleAmount \* grediceFrostSparkles/,
        );
        assert.match(frostSurfaceSparkleFragment, /outgoingLight = mix/);
    });
});
