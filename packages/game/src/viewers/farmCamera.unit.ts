import assert from 'node:assert/strict';
import { it } from 'node:test';
import { OrthographicCamera, Vector3 } from 'three';
import { getCameraQuarterTurns } from '../scene/atmosphereLighting';
import { getFarmCameraView } from './farmCamera';

for (const [width, height] of [
    [1444, 1069],
    [1024, 768],
    [720, 900],
    [375, 667],
    [320, 568],
]) {
    it(`opens Farm with bed 1 on the right and bed 3 nearest at ${width} × ${height}`, () => {
        const view = getFarmCameraView(width, height);
        const camera = new OrthographicCamera(
            -width / 2,
            width / 2,
            height / 2,
            -height / 2,
            0.1,
            500,
        );
        camera.position.set(...view.cameraPosition);
        camera.lookAt(...view.cameraTarget);
        camera.zoom = view.cameraZoom;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        assert.equal(
            getCameraQuarterTurns(camera.getWorldDirection(new Vector3())),
            (view.initialWorldRotation + 4) % 4,
        );

        const project = (x: number, z: number) =>
            new Vector3(x, view.cameraTarget[1], z).project(camera);
        const first = project(-2, -0.5);
        const second = project(0, -0.5);
        const third = project(2, -0.5);
        const fourth = project(-2, 2.5);
        assert.ok(first.x > second.x && second.x > third.x);
        assert.ok(first.y > second.y && second.y > third.y);
        assert.ok(fourth.x < first.x && fourth.y > first.y);
        assert.ok(project(-2.5, -1.5).x < 1 && project(2.5, 0.5).x > -1);
        const narrow = width < 720;
        const sceneHeight = height - (narrow ? 140 : 102);
        const trayTop = sceneHeight - (narrow ? 125 : 145);
        const nearCorner = (1 - project(2.5, -1.5).y) * (height / 2);
        assert.ok(nearCorner - (height - sceneHeight) / 2 <= trayTop + 0.01);
        if (width === 1444) {
            assert.ok(first.x > 0.65 && first.x < 0.72);
            assert.ok(Math.abs(first.y) < 0.1);
        }
    });
}
