import assert from 'node:assert/strict';
import test from 'node:test';
import {
    setHapticDisabled,
    triggerPickHaptic,
    triggerPlaceHaptic,
    triggerSelectionHaptic,
    withPreviewHaptics,
} from './haptics';

for (const previewDisabled of [true, false]) {
    test(`vibration follows the scene preference with preview vibration ${previewDisabled ? 'off' : 'on'}`, (t) => {
        const originalWindow = Object.getOwnPropertyDescriptor(
            globalThis,
            'window',
        );
        const storage = new Map<string, string>();
        const vibrate = t.mock.fn((_pattern: number | number[]) => true);

        Object.defineProperty(globalThis, 'window', {
            configurable: true,
            value: {
                localStorage: {
                    getItem: (key: string) => storage.get(key) ?? null,
                    setItem: (key: string, value: string) =>
                        storage.set(key, value),
                },
            },
        });
        t.after(() => {
            if (originalWindow) {
                Object.defineProperty(globalThis, 'window', originalWindow);
            } else {
                Reflect.deleteProperty(globalThis, 'window');
            }
        });

        const originalVibrate = Object.getOwnPropertyDescriptor(
            navigator,
            'vibrate',
        );
        Object.defineProperty(navigator, 'vibrate', {
            configurable: true,
            value: vibrate,
        });
        t.after(() => {
            if (originalVibrate) {
                Object.defineProperty(navigator, 'vibrate', originalVibrate);
            } else {
                Reflect.deleteProperty(navigator, 'vibrate');
            }
        });

        setHapticDisabled(!previewDisabled);
        setHapticDisabled(previewDisabled, true);

        const hapticPatterns = [[20], [[12, 20, 28]], [16]];
        for (const isLocalHudPreview of [false, true]) {
            vibrate.mock.resetCalls();
            triggerPickHaptic(isLocalHudPreview);
            triggerPlaceHaptic(isLocalHudPreview);
            triggerSelectionHaptic(isLocalHudPreview);
            assert.deepEqual(
                vibrate.mock.calls.map((call) => call.arguments),
                isLocalHudPreview === previewDisabled ? [] : hapticPatterns,
            );
        }

        vibrate.mock.resetCalls();
        withPreviewHaptics(() => triggerSelectionHaptic())();
        assert.equal(vibrate.mock.callCount(), previewDisabled ? 0 : 1);

        vibrate.mock.resetCalls();
        triggerSelectionHaptic();
        assert.equal(vibrate.mock.callCount(), previewDisabled ? 1 : 0);
    });
}
