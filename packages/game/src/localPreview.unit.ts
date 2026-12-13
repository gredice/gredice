import assert from 'node:assert/strict';
import test from 'node:test';
import {
    isLocalHudPreviewEnabled,
    keepLocalPreviewPreferencesInMemory,
} from './localPreview';
import { createGameState } from './useGameState';

test('the preview requires an explicit request and a local garden', () => {
    assert.equal(isLocalHudPreviewEnabled(true, undefined), false);
    for (const key of [
        'gredice.debug.sandbox.garden.v1',
        'gredice.debug.matrix.8',
        'gredice.debug.autumn-launch.v1.small',
    ]) {
        assert.equal(isLocalHudPreviewEnabled(undefined, key), false);
    }
    assert.equal(
        isLocalHudPreviewEnabled(true, 'gredice.debug.profile.v1.default'),
        true,
    );
});

test('local settings update the scene and audio without saving browser preferences', (t) => {
    const originalWindow = Object.getOwnPropertyDescriptor(
        globalThis,
        'window',
    );
    const writePreference = t.mock.fn();
    Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: {
            localStorage: {
                getItem: () => null,
                removeItem: writePreference,
                setItem: writePreference,
            },
            dispatchEvent: () => true,
        },
    });
    t.after(() => {
        if (originalWindow) {
            Object.defineProperty(globalThis, 'window', originalWindow);
        } else {
            Reflect.deleteProperty(globalThis, 'window');
        }
    });

    for (const localHudPreview of [true, false]) {
        const store = createGameState({
            appBaseUrl: '',
            dayNightCycleDisabled: false,
            freezeTime: new Date('2026-11-30T00:00:00Z'),
            isMock: false,
            initialQualitySetting: 'high',
            localSandboxStorageKey: localHudPreview
                ? 'gredice.debug.profile.v1.default'
                : 'gredice.debug.winter.v1.lake',
        });
        t.after(() => store.getState().audio.dispose());

        const originalViewAction = store.getState().setView;
        keepLocalPreviewPreferencesInMemory(store, localHudPreview);
        const state = store.getState();
        assert.equal(state.setView === originalViewAction, !localHudPreview);
        state.audio.setEnabled(false);
        state.setDayNightCycleDisabled(true);
        state.setWeatherVisualizationDisabled(true);
        state.setGameQualitySetting('medium');
        assert.equal(store.getState().gameQualitySetting, 'medium');

        const customProfile = {
            ...state.gameQualityCustomProfile,
            shadows: false,
        };
        state.setGameQualityCustomProfile(customProfile);
        state.audio.setMasterMuted(true);

        assert.equal(store.getState().timeOfDay, 0.5);
        assert.equal(store.getState().dayNightCycleDisabled, true);
        assert.equal(store.getState().weatherVisualizationDisabled, true);
        assert.equal(store.getState().gameQualitySetting, 'custom');
        assert.deepEqual(
            store.getState().gameQualityCustomProfile,
            customProfile,
        );
        assert.equal(state.audio.getState().master.isMuted, true);
        assert.equal(writePreference.mock.callCount(), 0);
    }
});
