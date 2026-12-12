import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { OrthographicCamera, PerspectiveCamera } from 'three';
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
        let snapshot: GameCameraSnapshot | null = null;
        const weather = createWeatherCamera(camera, size, () => snapshot);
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
        snapshot = {
            version: 1,
            position: [-99, 100, -100],
            target: [1, 0, 0],
            zoom: 100,
        };
        assert.equal(weather.readField(), field);
        const panned = project();
        assert.notEqual(panned, initial);
        assert.notDeepEqual(
            panned.footprint?.hullBounds,
            initial.footprint?.hullBounds,
        );
        assert.equal(panned.view?.basis.origin.x, -99);
        assert.equal(project(), panned);

        camera.zoom = 200;
        snapshot = { ...snapshot, version: 2, zoom: 200 };
        const zoomed = weather.readField();
        assert.equal(zoomed?.halfWidth, field.halfWidth / 2);
        assert.equal(project().view?.pixelsPerUnit, 200);

        camera.lookAt(50, 0, 0);
        snapshot = { ...snapshot, version: 3, target: [50, 0, 0] };
        assert.notDeepEqual(
            weather.readField()?.basis.right,
            zoomed?.basis.right,
        );
        assert.equal(weather.readField(), weather.readField());
    });

    it('leaves orthographic sky props out of avatar views', () => {
        const weather = createWeatherCamera(
            new PerspectiveCamera(),
            size,
            () => null,
        );
        assert.equal(weather.readField(), null);
        assert.equal(weather.readView(), null);
    });
});
