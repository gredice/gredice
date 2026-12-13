import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { OrthographicCamera, PerspectiveCamera } from 'three';
import { createStore } from 'zustand/vanilla';
import type { GameCameraSnapshot } from '../../controls/GameCameraRigApi';
import {
    createGardenFootprintBlockLookup,
    resolveGardenFootprintVolumes,
} from './gardenFootprint';
import { createWeatherCamera } from './weatherCamera';
import { createWeatherProjection } from './weatherProjection';

const size = { width: 1280, height: 800 };

describe('weather camera', () => {
    it('reprojects the sky once per pan without replacing the particle field', () => {
        const camera = new OrthographicCamera();
        camera.position.set(-100, 100, -100);
        camera.lookAt(0, 0, 0);
        camera.zoom = 100;
        const snapshots = createStore<GameCameraSnapshot | null>(() => null);
        const weather = createWeatherCamera(camera, size, snapshots);
        const updates: ReturnType<typeof weather.readField>[] = [];
        const stop = weather.observeField((value) => updates.push(value));
        const project = createWeatherProjection({
            readView: weather.readView,
            volumes: resolveGardenFootprintVolumes(
                [
                    {
                        position: { x: 0, y: 0, z: 0 },
                        blocks: [
                            { id: 'grass', name: 'Block_Grass', rotation: 0 },
                        ],
                    },
                ],
                createGardenFootprintBlockLookup(undefined),
            ),
            cloudy: 0.6,
            thunder: false,
            storm: 0,
            windClass: 2,
            mistVisible: true,
            mistSkyRollCap: 2,
        });
        const initial = project();
        const field = weather.readField();
        assert.ok(initial.skyLayout && field);
        assert.equal(project(), initial);
        assert.equal(initial.view, weather.readView());

        camera.position.x += 1;
        camera.lookAt(1, 0, 0);
        const snapshot: GameCameraSnapshot = {
            version: 1,
            position: [-99, 100, -100],
            target: [1, 0, 0],
            zoom: 100,
        };
        snapshots.setState(snapshot, true);
        assert.equal(weather.readField(), field);
        assert.deepEqual(updates, [field]);
        const panned = project();
        assert.notEqual(panned, initial);
        assert.notDeepEqual(
            panned.footprint?.hullBounds,
            initial.footprint?.hullBounds,
        );
        assert.equal(panned.view?.basis.origin.x, -99);
        assert.equal(project(), panned);

        camera.zoom = 200;
        snapshots.setState({ ...snapshot, version: 2, zoom: 200 }, true);
        const zoomed = weather.readField();
        assert.equal(updates[1], zoomed);
        assert.equal(zoomed?.basis.right, field.basis.right);
        assert.equal(zoomed?.halfWidth, field.halfWidth / 2);
        assert.equal(project().view?.pixelsPerUnit, 200);

        camera.lookAt(50, 0, 0);
        snapshots.setState(
            { ...snapshot, version: 3, zoom: 200, target: [50, 0, 0] },
            true,
        );
        assert.notDeepEqual(
            weather.readField()?.basis.right,
            zoomed?.basis.right,
        );
        assert.equal(updates[2], weather.readField());
        stop();
        camera.zoom = 300;
        snapshots.setState({ ...snapshot, version: 4, zoom: 300 }, true);
        assert.equal(updates.length, 3);
        assert.equal(weather.readField()?.pixelsPerUnit, 300);
    });

    it('uses the initial pose until the next publication even when the first layer reads late', () => {
        const camera = new OrthographicCamera();
        camera.zoom = 80;
        const snapshots = createStore<GameCameraSnapshot | null>(() => null);
        const weather = createWeatherCamera(camera, size, snapshots);
        camera.zoom = 160;
        camera.lookAt(10, 0, 0);
        const initial = weather.readField();
        assert.equal(initial?.pixelsPerUnit, 80);
        assert.equal(initial?.basis.right.x, 1);
        snapshots.setState(
            { position: [0, 0, 0], target: [10, 0, 0], zoom: 160, version: 1 },
            true,
        );
        assert.equal(weather.readField()?.pixelsPerUnit, 160);
        assert.notEqual(weather.readField()?.basis.right, initial?.basis.right);
    });

    it('leaves orthographic sky props out of avatar views', () => {
        const weather = createWeatherCamera(
            new PerspectiveCamera(),
            size,
            createStore<GameCameraSnapshot | null>(() => null),
        );
        assert.equal(weather.readField(), null);
        assert.equal(weather.readView(), null);
    });
});
