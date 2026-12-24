import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import {
    BoxGeometry,
    DirectionalLight,
    Mesh,
    MeshStandardMaterial,
} from 'three';
import { createFakeWebGlRenderer } from './fakeWebGlRenderer.fixture';
import { GardenStartupShaderLiveRenderer } from './GardenStartupRender';
import { openHidablePage } from './hidablePage.fixture';

test('models wait for their shaders when a garden opens, not when it is shown again', async (t) => {
    const { renderer, state } = createFakeWebGlRenderer();
    const page = await openHidablePage(
        t,
        renderer,
        createElement(GardenStartupShaderLiveRenderer),
    );
    const addModel = () =>
        page.scene.add(new Mesh(new BoxGeometry(), new MeshStandardMaterial()));
    const countDraws = () => {
        const before = state.draws;
        page.drawFrame();
        return state.draws - before;
    };

    page.scene.add(new DirectionalLight());
    addModel();
    assert.equal(countDraws(), 1);
    addModel();
    assert.equal(countDraws(), 1);

    await page.hide();
    await page.show();
    assert.equal(countDraws(), 2);
    addModel();
    assert.equal(countDraws(), 3);
});
