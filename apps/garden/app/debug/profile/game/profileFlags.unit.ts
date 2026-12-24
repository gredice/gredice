import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    getGameProfileSandboxStorageKey,
    highTargetOperationVisualHighlightTarget,
    resolveGameProfileAdaptiveHigh,
    resolveGameProfileControllerEnabled,
    resolveGameProfileFlags,
    resolveGameProfileGardenAvatar,
    resolveGameProfileOperationVisuals,
    resolveGameProfileSandboxEnabled,
    resolveGameProfileStaticIdle,
    resolveGameProfileStaticSceneCache,
    resolveGameProfileStaticSceneCacheEverywhere,
    resolveGameProfileStaticSceneCacheOcclusionFixture,
    resolveGameProfileWeatherSurface,
} from './profileFlags.ts';

describe('editable game profiles', () => {
    const interactive = {
        controls: true,
        debugHud: true,
        hud: true,
        measurement: false,
    };

    it('enables the sandbox for the interactive HUD profile', () => {
        assert.equal(resolveGameProfileSandboxEnabled(interactive), true);
    });

    it('keeps partial HUD, no-controls, and measurement profiles read-only', () => {
        const readOnlyProfiles = [
            { ...interactive, controls: false },
            { ...interactive, debugHud: false },
            { ...interactive, hud: false },
            { ...interactive, measurement: true },
        ];
        for (const profile of readOnlyProfiles) {
            assert.equal(resolveGameProfileSandboxEnabled(profile), false);
        }
    });

    it('isolates each selectable fixture and its winter layout', () => {
        assert.equal(
            getGameProfileSandboxStorageKey(undefined, undefined),
            'gredice.debug.profile.v1.default',
        );
        assert.equal(
            getGameProfileSandboxStorageKey('fauna-heavy', 'summer'),
            'gredice.debug.profile.v1.fauna-heavy',
        );
        assert.equal(
            getGameProfileSandboxStorageKey('high-target', 'summer'),
            'gredice.debug.profile.v1.high-target',
        );
        assert.equal(
            getGameProfileSandboxStorageKey('high-target', 'winter'),
            'gredice.debug.profile.v1.high-target.winter',
        );
    });
});

describe('resolveGameProfileAdaptiveHigh', () => {
    it('keeps adaptive High opt-in', () => {
        assert.equal(resolveGameProfileAdaptiveHigh(undefined), false);
        assert.equal(resolveGameProfileAdaptiveHigh('0'), false);
        assert.equal(resolveGameProfileAdaptiveHigh('unexpected'), false);
        assert.equal(resolveGameProfileAdaptiveHigh('1'), true);
    });
});

describe('resolveGameProfileOperationVisuals', () => {
    it('keeps the high-target workload behind an explicit opt-in', () => {
        assert.equal(resolveGameProfileOperationVisuals(undefined), false);
        assert.equal(resolveGameProfileOperationVisuals('0'), false);
        assert.equal(resolveGameProfileOperationVisuals('unexpected'), false);
        assert.equal(resolveGameProfileOperationVisuals('1'), true);
    });

    it('exposes the deterministic transient highlight target', () => {
        assert.deepEqual(highTargetOperationVisualHighlightTarget, {
            fieldId: 201,
            positionIndex: 0,
            raisedBedId: 2,
        });
    });
});

describe('resolveGameProfileControllerEnabled', () => {
    it('preserves controller opt-ins when the cache witness is absent', () => {
        assert.equal(resolveGameProfileControllerEnabled(undefined), false);
        assert.equal(resolveGameProfileControllerEnabled(false), false);
        assert.equal(resolveGameProfileControllerEnabled(true), true);
        assert.equal(resolveGameProfileControllerEnabled(false, ''), false);
    });

    it('mounts canonical renderer receipts for every cache witness scene without another controller flag', () => {
        for (const mode of [
            'details',
            'cloudy',
            'rain',
            'snow',
            'snow-onset',
        ]) {
            assert.equal(
                resolveGameProfileControllerEnabled(false, mode),
                true,
            );
            assert.equal(
                resolveGameProfileControllerEnabled(undefined, mode),
                true,
            );
        }
    });
});

describe('resolveGameProfileGardenAvatar', () => {
    it('keeps the walkable avatar behind an explicit opt-in', () => {
        assert.equal(resolveGameProfileGardenAvatar(undefined), false);
        assert.equal(resolveGameProfileGardenAvatar('0'), false);
        assert.equal(resolveGameProfileGardenAvatar('unexpected'), false);
        assert.equal(resolveGameProfileGardenAvatar('1'), true);
    });
});

describe('resolveGameProfileFlags', () => {
    const terrainOff = {
        enableGardenSwampDetailsFlag: false,
        enableGardenSandDetailsFlag: false,
        enableGardenSoilDetailsFlag: false,
        enableGardenStoneDetailsFlag: false,
        enableGardenChunkyPlantsFlag: false,
    };
    it('opts into each garden detail independently using only 1', () => {
        for (const [key, flag] of [
            ['swamp', 'enableGardenSwampDetailsFlag'],
            ['sand', 'enableGardenSandDetailsFlag'],
            ['soil', 'enableGardenSoilDetailsFlag'],
            ['trees', 'enableGardenTreeDetailsFlag'],
            ['plants', 'enableGardenPlantDetailsFlag'],
            ['stone', 'enableGardenStoneDetailsFlag'],
        ]) {
            for (const value of ['0', '1', 'true']) {
                assert.deepEqual(
                    resolveGameProfileFlags(
                        undefined,
                        undefined,
                        true,
                        undefined,
                        { [key]: value },
                    ),
                    {
                        ...resolveGameProfileFlags(undefined),
                        [flag]: value === '1',
                    },
                );
            }
        }
    });
    it('defaults production-profile weather surfaces to the integrated path', () => {
        assert.deepEqual(resolveGameProfileFlags(undefined), {
            enableDebugHudFlag: true,
            enableGardenAvatarFlag: false,
            enableGardenMeadowFlag: false,
            ...terrainOff,
            enableIntegratedWeatherSurfacesFlag: true,
        });
        assert.deepEqual(resolveGameProfileFlags('integrated'), {
            enableDebugHudFlag: true,
            enableGardenAvatarFlag: false,
            enableGardenMeadowFlag: false,
            ...terrainOff,
            enableIntegratedWeatherSurfacesFlag: true,
        });
    });

    it('allows explicit legacy weather-surface comparisons', () => {
        assert.deepEqual(resolveGameProfileFlags('legacy'), {
            enableDebugHudFlag: true,
            enableGardenAvatarFlag: false,
            enableGardenMeadowFlag: false,
            ...terrainOff,
            enableIntegratedWeatherSurfacesFlag: false,
        });
    });

    it('spawns the walkable avatar when the profile asks for it', () => {
        assert.deepEqual(resolveGameProfileFlags(undefined, '1'), {
            enableDebugHudFlag: true,
            enableGardenAvatarFlag: true,
            enableGardenMeadowFlag: false,
            ...terrainOff,
            enableIntegratedWeatherSurfacesFlag: true,
        });
    });

    it('can disable the Debug HUD feature flag for fauna profiles', () => {
        assert.deepEqual(resolveGameProfileFlags(undefined, undefined, false), {
            enableDebugHudFlag: false,
            enableGardenAvatarFlag: false,
            enableGardenMeadowFlag: false,
            ...terrainOff,
            enableIntegratedWeatherSurfacesFlag: true,
        });
    });
});

describe('resolveGameProfileFlags chunky plants', () => {
    it('keeps chunky crops behind an exact profiler opt-in', () => {
        for (const value of [undefined, '0', 'true']) {
            assert.equal(
                resolveGameProfileFlags(
                    undefined,
                    undefined,
                    true,
                    undefined,
                    {},
                    value,
                ).enableGardenChunkyPlantsFlag,
                false,
            );
        }
        assert.deepEqual(
            resolveGameProfileFlags(
                undefined,
                undefined,
                true,
                undefined,
                {},
                '1',
            ),
            {
                ...resolveGameProfileFlags(undefined),
                enableGardenChunkyPlantsFlag: true,
            },
        );
    });
});

describe('resolveGameProfileStaticSceneCache', () => {
    it('accepts only the exact legacy override', () => {
        assert.equal(resolveGameProfileStaticSceneCache('legacy'), 'legacy');
        assert.equal(resolveGameProfileStaticSceneCache('cache'), 'cache');
        assert.equal(resolveGameProfileStaticSceneCache(undefined), 'cache');
        assert.equal(resolveGameProfileStaticSceneCache('unexpected'), 'cache');
    });
});

describe('resolveGameProfileStaticSceneCacheEverywhere', () => {
    it('is on only when asked for by name, which keeps the cache on', () => {
        assert.equal(
            resolveGameProfileStaticSceneCacheEverywhere('everywhere'),
            true,
        );
        assert.equal(resolveGameProfileStaticSceneCache('everywhere'), 'cache');
        for (const value of [undefined, 'cache', 'legacy', '1']) {
            assert.equal(
                resolveGameProfileStaticSceneCacheEverywhere(value),
                false,
            );
        }
    });
});

describe('resolveGameProfileStaticSceneCacheOcclusionFixture', () => {
    it('keeps the depth fixture behind an exact profiler opt-in', () => {
        assert.equal(
            resolveGameProfileStaticSceneCacheOcclusionFixture(undefined),
            false,
        );
        assert.equal(
            resolveGameProfileStaticSceneCacheOcclusionFixture('0'),
            false,
        );
        assert.equal(
            resolveGameProfileStaticSceneCacheOcclusionFixture('unexpected'),
            false,
        );
        assert.equal(
            resolveGameProfileStaticSceneCacheOcclusionFixture('1'),
            true,
        );
    });
});

describe('resolveGameProfileStaticIdle', () => {
    it('keeps the zero-work fixture behind an exact profiler opt-in', () => {
        assert.equal(resolveGameProfileStaticIdle(undefined), false);
        assert.equal(resolveGameProfileStaticIdle('0'), false);
        assert.equal(resolveGameProfileStaticIdle('unexpected'), false);
        assert.equal(resolveGameProfileStaticIdle('1'), true);
    });
});

describe('resolveGameProfileWeatherSurface', () => {
    it('accepts only the exact legacy override', () => {
        assert.equal(resolveGameProfileWeatherSurface('legacy'), 'legacy');
        assert.equal(
            resolveGameProfileWeatherSurface('integrated'),
            'integrated',
        );
        assert.equal(resolveGameProfileWeatherSurface(undefined), 'integrated');
        assert.equal(
            resolveGameProfileWeatherSurface('unexpected'),
            'integrated',
        );
    });
});

it('meadow profiling requires an explicit opt-in', () => {
    for (const value of [undefined, '0', 'true', '1']) {
        assert.equal(
            resolveGameProfileFlags(undefined, undefined, true, value)
                .enableGardenMeadowFlag,
            value === '1',
        );
    }
});
