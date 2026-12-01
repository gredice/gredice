import assert from 'node:assert/strict';
import test from 'node:test';
import { createStore } from 'zustand/vanilla';
import { createGameThemeSource } from './gameThemeSource';

test('follows the effective scene time and falls back after unmount', async () => {
    const source = createGameThemeSource();
    const scene = createStore(() => ({
        dayNightCycleDisabled: false,
        timeOfDay: 0.5,
    }));
    const changes: ReturnType<typeof source.getTheme>[] = [];
    const stop = source.subscribe(() => changes.push(source.getTheme()));
    assert.equal(source.getTheme(), undefined);

    const unmount = source.register('foreground', scene);
    await Promise.resolve();
    scene.setState({ timeOfDay: 0.6 });
    await Promise.resolve();
    scene.setState({ timeOfDay: 0.93 });
    await Promise.resolve();
    scene.setState({ dayNightCycleDisabled: true });
    await Promise.resolve();
    unmount();
    await Promise.resolve();
    scene.setState({ dayNightCycleDisabled: false });
    await Promise.resolve();

    assert.deepEqual(changes, ['light', 'dark', 'light', undefined]);
    stop();
});

test('hands off between mounted scenes without briefly publishing the fallback', async () => {
    const source = createGameThemeSource();
    const dayScene = createStore(() => ({
        dayNightCycleDisabled: false,
        timeOfDay: 0.5,
    }));
    const nightScene = createStore(() => ({
        dayNightCycleDisabled: false,
        timeOfDay: 0.95,
    }));
    const changes: ReturnType<typeof source.getTheme>[] = [];
    const stop = source.subscribe(() => changes.push(source.getTheme()));

    const unmountFirst = source.register('foreground', dayScene);
    await Promise.resolve();
    unmountFirst();
    const unmountNight = source.register('viewer', nightScene);
    await Promise.resolve();
    const unmountDay = source.register('foreground', dayScene);
    await Promise.resolve();
    unmountDay();
    await Promise.resolve();
    unmountNight();
    await Promise.resolve();

    assert.deepEqual(changes, ['light', 'dark', 'light', 'dark', undefined]);
    stop();
});

test('keeps the foreground owner when another scene mounts', async () => {
    const source = createGameThemeSource();
    const dayScene = createStore(() => ({
        dayNightCycleDisabled: false,
        timeOfDay: 0.5,
    }));
    const nightScene = createStore(() => ({
        dayNightCycleDisabled: false,
        timeOfDay: 0.95,
    }));
    const unmountViewer = source.register('viewer', dayScene);
    const unmountForeground = source.register('foreground', nightScene);
    const unmountNextViewer = source.register('viewer', nightScene);
    const unmountNextForeground = source.register('foreground', dayScene);
    assert.equal(source.getTheme(), 'dark');

    unmountForeground();
    assert.equal(source.getTheme(), 'light');
    unmountNextForeground();
    assert.equal(source.getTheme(), 'light');
    unmountViewer();
    assert.equal(source.getTheme(), 'dark');
    unmountNextViewer();
    await Promise.resolve();
});
