import assert from 'node:assert/strict';
import test from 'node:test';
import { ShaderChunk } from 'three';
import {
    getLitSurfacePatchMarker,
    installLitSurfacePatch,
} from './litSurfaceShaderChunks';
import {
    buildSkyRimShaderChunk,
    installSkyRimShaderChunk,
} from './skyRimShaderChunk';
import {
    buildSurfaceGradientShaderChunk,
    installSurfaceGradientShaderChunk,
} from './surfaceGradientShaderChunk';

function withPristineChunk(run: (original: string) => void) {
    const original = ShaderChunk.lights_fragment_end;
    try {
        run(original);
    } finally {
        ShaderChunk.lights_fragment_end = original;
    }
}

test('the surface gradient always runs before the sky rim, whichever module loads first', () => {
    withPristineChunk((original) => {
        installSkyRimShaderChunk();
        installSurfaceGradientShaderChunk();
        const rimFirst = ShaderChunk.lights_fragment_end;

        ShaderChunk.lights_fragment_end = original;
        installSurfaceGradientShaderChunk();
        installSkyRimShaderChunk();
        const gradientFirst = ShaderChunk.lights_fragment_end;

        assert.equal(rimFirst, gradientFirst);
        assert.equal(
            gradientFirst,
            original +
                buildSurfaceGradientShaderChunk() +
                buildSkyRimShaderChunk(),
        );
    });
});

test('a patch installs once and keeps three.js code in front', () => {
    withPristineChunk((original) => {
        installSkyRimShaderChunk();
        installSurfaceGradientShaderChunk();
        const installed = ShaderChunk.lights_fragment_end;
        // A module that loads again (hot reload) finds its patch in place.
        installSkyRimShaderChunk();
        installSurfaceGradientShaderChunk();

        assert.equal(ShaderChunk.lights_fragment_end, installed);
        assert.ok(installed.startsWith(original));
        assert.equal(installed.split('gredice:surface-gradient').length, 2);
        assert.equal(installed.split('gredice:sky-rim').length, 2);
    });
});

test('an entry that loads one module gets only that patch', () => {
    withPristineChunk((original) => {
        installSkyRimShaderChunk();
        assert.equal(
            ShaderChunk.lights_fragment_end,
            original + buildSkyRimShaderChunk(),
        );

        ShaderChunk.lights_fragment_end = original;
        installSurfaceGradientShaderChunk();
        assert.equal(
            ShaderChunk.lights_fragment_end,
            original + buildSurfaceGradientShaderChunk(),
        );
    });
});

test('a patch must start with its marker', () => {
    withPristineChunk((original) => {
        assert.throws(() =>
            installLitSurfacePatch(
                'sky-rim',
                buildSurfaceGradientShaderChunk(),
            ),
        );
        assert.throws(() =>
            installLitSurfacePatch('surface-gradient', '#if 1\n#endif\n'),
        );
        assert.equal(ShaderChunk.lights_fragment_end, original);
        assert.ok(
            buildSkyRimShaderChunk().startsWith(
                getLitSurfacePatchMarker('sky-rim'),
            ),
        );
        assert.ok(
            buildSurfaceGradientShaderChunk().startsWith(
                getLitSurfacePatchMarker('surface-gradient'),
            ),
        );
    });
});
