import assert from 'node:assert/strict';
import test from 'node:test';
import {
    defaultGameQualityCustomProfile,
    gameQualityProfiles,
    isGameQualitySetting,
    readStoredGameQualityCustomProfile,
    resolveAutoCanvasDprCap,
    resolveGameQualityProfile,
    toGameQualityCustomProfile,
} from './gameQuality';

const constrainedDeviceMetrics = {
    coarsePointer: true,
    coreCount: 4,
    dpr: 3,
    memoryGb: 4,
    narrowViewport: true,
};

const standardDeviceMetrics = {
    coarsePointer: false,
    coreCount: 8,
    dpr: 1,
    memoryGb: 8,
    narrowViewport: false,
};

test('custom is a valid game quality setting', () => {
    assert.equal(isGameQualitySetting('custom'), true);
});

test('custom quality profile resolves all adjustable fields', () => {
    const customProfile = {
        ...toGameQualityCustomProfile(gameQualityProfiles.high),
        dpr: 1.75,
        groundDecorationDensity: 0.25,
        modelDetailScale: 1.15,
        rainParticleMultiplier: 0.45,
        shadowMapSize: 2048,
        shadows: false,
        snowOverlayMinCoverage: 0.12,
        snowParticleMultiplier: 0.55,
    };

    assert.deepEqual(
        resolveGameQualityProfile(
            'custom',
            customProfile,
            constrainedDeviceMetrics,
        ),
        {
            ...customProfile,
            tier: 'custom',
        },
    );
});

test('model detail increases across quality presets', () => {
    const constrained = resolveGameQualityProfile(
        'auto',
        undefined,
        constrainedDeviceMetrics,
    );
    assert.ok(
        gameQualityProfiles.low.modelDetailScale < constrained.modelDetailScale,
    );
    assert.ok(
        constrained.modelDetailScale <
            gameQualityProfiles.medium.modelDetailScale,
    );
    assert.ok(
        gameQualityProfiles.medium.modelDetailScale <
            gameQualityProfiles.high.modelDetailScale,
    );
});

test('saved custom settings gain a model detail default and keep player overrides', () => {
    const original = toGameQualityCustomProfile(gameQualityProfiles.high);
    const { modelDetailScale, ...legacy } = original;
    assert.deepEqual(readStoredGameQualityCustomProfile(legacy), {
        ...legacy,
        modelDetailScale: defaultGameQualityCustomProfile.modelDetailScale,
    });
    assert.equal(
        readStoredGameQualityCustomProfile(original).modelDetailScale,
        modelDetailScale,
    );
    for (const invalid of [-1, 0, 100, '1', null, NaN]) {
        assert.equal(
            readStoredGameQualityCustomProfile({
                ...legacy,
                modelDetailScale: invalid,
            }),
            defaultGameQualityCustomProfile,
        );
    }
});

test('manual quality profiles ignore constrained device metrics', () => {
    for (const tier of ['low', 'medium', 'high'] as const) {
        assert.equal(
            resolveGameQualityProfile(
                tier,
                undefined,
                constrainedDeviceMetrics,
            ),
            gameQualityProfiles[tier],
        );
    }
});

test('low quality disables both primary and analytic actor shadows', () => {
    assert.deepEqual(
        {
            shadowMapSize: gameQualityProfiles.low.shadowMapSize,
            shadows: gameQualityProfiles.low.shadows,
        },
        {
            shadowMapSize: 0,
            shadows: false,
        },
    );
});

test('auto quality profile resolves medium for a standard device', () => {
    assert.equal(
        resolveGameQualityProfile('auto', undefined, standardDeviceMetrics),
        gameQualityProfiles.medium,
    );
});

test('Auto bounds high-density rendering by canvas area and preserves native CSS resolution', () => {
    assert.equal(resolveAutoCanvasDprCap(1280, 720), 1.5);
    assert.equal(resolveAutoCanvasDprCap(1920, 1080), 1);
    assert.equal(resolveAutoCanvasDprCap(3840, 2160), 1);
    assert.equal(resolveAutoCanvasDprCap(1600, 900), 1.2);
    assert.equal(resolveAutoCanvasDprCap(900, 1600), 1.2);
    assert.equal(resolveAutoCanvasDprCap(0, 720), 1.5);
    assert.equal(resolveAutoCanvasDprCap(1280, Number.NaN), 1.5);
});

test('auto quality profile reduces expensive work on a constrained device', () => {
    const profile = resolveGameQualityProfile(
        'auto',
        undefined,
        constrainedDeviceMetrics,
    );

    assert.deepEqual(profile, {
        cloudShadowMode: 'hard',
        dpr: 1,
        groundDecorationDensity: 0.25,
        modelDetailScale: 0.8,
        rainParticleMultiplier: 0.5,
        shadowMapSize: 1024,
        shadows: true,
        snowOverlayMinCoverage: 0.18,
        snowParticleMultiplier: 0.45,
        tier: 'auto-constrained',
    });
    assert.ok(profile.rainParticleMultiplier > 0);
    assert.ok(profile.snowParticleMultiplier > 0);
});

test('low core count alone does not constrain a low-DPR device', () => {
    assert.equal(
        resolveGameQualityProfile('auto', undefined, {
            coarsePointer: false,
            coreCount: 4,
            dpr: 1,
            memoryGb: 8,
            narrowViewport: false,
        }),
        gameQualityProfiles.medium,
    );
});
