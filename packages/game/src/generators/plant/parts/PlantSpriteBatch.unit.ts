import assert from 'node:assert/strict';
import test from 'node:test';
import { createRoot } from '@react-three/fiber/legacy';
import { act, createElement, useLayoutEffect } from 'react';
import { PerspectiveCamera } from 'three';
import { getGeneratedPlantFieldCards } from '../../../entities/raisedBed/generatedPlantFieldCards';
import { resolveRaisedBedPlantVisualStage } from '../../../entities/raisedBed/raisedBedPlantVisualStatus';
import { createGameState, GameStateContext } from '../../../useGameState';
import { plantTypes } from '../lib/plant-definitions';
import { createPlantSpriteAtlas } from '../lib/plantSpriteAtlas';
import { usePlantCards } from './PlantSpriteBatch';

function Cards({
    items,
    atlas,
    commits,
}: {
    items: ReturnType<typeof getGeneratedPlantFieldCards>;
    atlas: ReturnType<typeof createPlantSpriteAtlas>;
    commits: number[];
}) {
    const batch = usePlantCards({
        atlas,
        sources: items,
        level: 'mid',
        debugName: 'warm',
    });
    useLayoutEffect(() => {
        commits.push(batch.spriteCount);
    });
    return null;
}

test('a same-count warm pan requests a draw without a second sprite commit', async (t) => {
    const root = createRoot(new EventTarget() as OffscreenCanvas);
    const game = createGameState({
        appBaseUrl: '',
        freezeTime: new Date('2026-01-01T12:00:00Z'),
        isMock: true,
    });
    const camera = new PerspectiveCamera();
    const atlas = createPlantSpriteAtlas((receive) => ({
        bake(requests) {
            receive({
                durationMs: 1,
                tiles: requests.map(({ size }) => ({
                    centerX: 0,
                    centerY: 0,
                    extent: 1,
                    pixels: new Uint8Array(size * size * 4),
                })),
            });
        },
        dispose() {},
    }));
    const previous = Reflect.get(globalThis, 'IS_REACT_ACT_ENVIRONMENT');
    Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);
    t.after(async () => {
        await act(async () => root.unmount());
        if (previous === undefined)
            Reflect.deleteProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT');
        else Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', previous);
        atlas.dispose();
        game.getState().audio.dispose();
        game.getState().faunaWorld.dispose();
    });
    const gl = {
        render: () => undefined,
        setPixelRatio: () => undefined,
        setSize: () => undefined,
    };
    await root.configure({
        camera,
        gl,
        size: { width: 1, height: 1, top: 0, left: 0 },
        dpr: 1,
        frameloop: 'never',
    });
    const definition = plantTypes.tomato;
    const sources = getGeneratedPlantFieldCards({
        definition,
        fieldKey: 'bed',
        instances: [0, 1].map((x) => ({
            seed: 'same-template',
            position: [x, 0, 0],
            generation: 9,
            scale: 1,
        })),
        renderVariant: 'tomato',
        visualStage: resolveRaisedBedPlantVisualStage({
            generation: 9,
            plantDefinition: definition,
        }),
    });
    const commits: number[] = [];
    const render = (index: number) =>
        act(async () =>
            root.render(
                createElement(
                    GameStateContext.Provider,
                    { value: game },
                    createElement(Cards, {
                        items: [sources[index]],
                        atlas,
                        commits,
                    }),
                ),
            ),
        );
    const store = await render(0);
    assert.equal(commits.at(-1), 1);
    let draws = 0;
    await act(async () => {
        store.setState({ invalidate: () => draws++ });
    });
    draws = 0;
    commits.length = 0;
    await render(1);
    assert.deepEqual(commits, [1]);
    assert.ok(draws > 0);
    assert.equal(atlas.getStats().baked, 1);
});
