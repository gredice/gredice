import assert from 'node:assert/strict';
import { after, before, describe, it, type TestContext } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { createRoot } from '@react-three/fiber/legacy';
import { act, createElement } from 'react';
import { Scene } from 'three';
import type { GameAssetName } from '../../data/models';
import {
    getGameResourceCache,
    loadGameGLTF,
} from '../../scene/resources/gameGLTFResources';
import { createGameState, GameStateContext } from '../../useGameState';
import { resolveGameAssetModelUrl } from '../../utils/useGameGLTF';
import { useGardenAvatarAsset } from './useGardenAvatarAsset';

// One triangle, enough for GLTFLoader to decode a scene.
function minimalGLB() {
    const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
    const json = Buffer.from(
        JSON.stringify({
            asset: { version: '2.0' },
            buffers: [{ byteLength: 36 }],
            bufferViews: [{ buffer: 0, byteLength: 36 }],
            accessors: [
                {
                    bufferView: 0,
                    componentType: 5126,
                    count: 3,
                    type: 'VEC3',
                    min: [0, 0, 0],
                    max: [1, 1, 0],
                },
            ],
            meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
            nodes: [{ mesh: 0 }],
            scenes: [{ nodes: [0] }],
            scene: 0,
        }),
    );
    const jsonChunk = Buffer.concat([
        json,
        Buffer.alloc((4 - (json.length % 4)) % 4, 0x20),
    ]);
    const binChunk = Buffer.from(positions.buffer);
    const chunk = (body: Buffer, type: number) => {
        const header = Buffer.alloc(8);
        header.writeUInt32LE(body.length, 0);
        header.writeUInt32LE(type, 4);
        return Buffer.concat([header, body]);
    };
    const header = Buffer.alloc(12);
    header.writeUInt32LE(0x46546c67, 0);
    header.writeUInt32LE(2, 4);
    header.writeUInt32LE(12 + 8 + jsonChunk.length + 8 + binChunk.length, 8);
    return Buffer.concat([
        header,
        chunk(jsonChunk, 0x4e4f534a),
        chunk(binChunk, 0x004e4942),
    ]);
}

const glb = minimalGLB();

function requestUrl(input: unknown) {
    if (typeof input === 'string') return input;
    if (input instanceof URL) return input.href;
    if (input instanceof Request) return input.url;
    return '';
}

/**
 * Serves every model except the ones in the returned `failing` set (HTTP
 * 503), which a test may change as it goes.
 */
function serveModels(context: TestContext, failing: readonly GameAssetName[]) {
    const requested: string[] = [];
    const failingNow = new Set(failing);
    context.mock.method(globalThis, 'fetch', async (input: unknown) => {
        const url = requestUrl(input);
        requested.push(url);
        if (
            [...failingNow].some((assetName) =>
                url.includes(`/${assetName}.glb`),
            )
        ) {
            return new Response(null, { status: 503 });
        }
        return new Response(glb, {
            headers: { 'content-type': 'model/gltf-binary' },
        });
    });
    return { failing: failingNow, requested };
}

function AvatarAssetProbe({
    assetName,
    worn,
}: {
    assetName: GameAssetName;
    worn: (GameAssetName | null)[];
}) {
    worn.push(useGardenAvatarAsset(assetName));
    return null;
}

async function renderVisitorAsset(
    appBaseUrl: string,
    initialAssetName: GameAssetName,
) {
    const store = createGameState({
        appBaseUrl,
        freezeTime: new Date('2026-12-08T12:00:00.000Z'),
        isMock: true,
    });
    const root = createRoot(new EventTarget() as OffscreenCanvas);
    // Reconcile without a GPU in Node.
    const renderer = {
        render: () => undefined,
        setPixelRatio: () => undefined,
        setSize: () => undefined,
    };
    await root.configure({
        gl: renderer,
        scene: new Scene(),
        size: { width: 1, height: 1, top: 0, left: 0 },
        dpr: 1,
        frameloop: 'never',
    });
    const worn: (GameAssetName | null)[] = [];
    const render = (assetName: GameAssetName) =>
        act(async () => {
            root.render(
                createElement(
                    GameStateContext.Provider,
                    { value: store },
                    createElement(AvatarAssetProbe, { assetName, worn }),
                ),
            );
        });
    await render(initialAssetName);
    return {
        worn,
        render,
        latest: () => worn.at(-1),
        unmount: () => act(async () => root.unmount()),
    };
}

async function settle(until: () => boolean) {
    // Let the mocked fetch and React's resulting state updates drain.
    for (let attempt = 0; attempt < 100; attempt++) {
        await act(async () => {
            await setImmediate();
        });
        if (until()) return;
    }
    assert.fail('Avatar load did not settle');
}

function restoreGlobal(
    name: string,
    descriptor: PropertyDescriptor | undefined,
) {
    if (descriptor) {
        Object.defineProperty(globalThis, name, descriptor);
    } else {
        Reflect.deleteProperty(globalThis, name);
    }
}

describe('useGardenAvatarAsset', () => {
    let previousActEnvironment: PropertyDescriptor | undefined;
    let previousProgressEvent: PropertyDescriptor | undefined;
    before(() => {
        previousActEnvironment = Object.getOwnPropertyDescriptor(
            globalThis,
            'IS_REACT_ACT_ENVIRONMENT',
        );
        Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', {
            value: true,
            configurable: true,
        });
        // Node has no ProgressEvent; three's FileLoader reports progress with it.
        previousProgressEvent = Object.getOwnPropertyDescriptor(
            globalThis,
            'ProgressEvent',
        );
        if (!previousProgressEvent) {
            Object.defineProperty(globalThis, 'ProgressEvent', {
                value: class extends Event {},
                configurable: true,
            });
        }
    });
    after(() => {
        restoreGlobal('IS_REACT_ACT_ENVIRONMENT', previousActEnvironment);
        restoreGlobal('ProgressEvent', previousProgressEvent);
        getGameResourceCache().evictIdle();
    });

    it('shows a visitor only once their avatar has loaded', async (context) => {
        serveModels(context, []);
        const visitor = await renderVisitorAsset(
            'https://first.test',
            'BumblebeeAvatar',
        );
        try {
            assert.equal(visitor.worn[0], null);
            await settle(() => visitor.latest() !== null);
            assert.equal(visitor.latest(), 'BumblebeeAvatar');
        } finally {
            await visitor.unmount();
        }
    });

    it('falls back to the default avatar when theirs cannot load', async (context) => {
        serveModels(context, ['LadybugAvatar']);
        const visitor = await renderVisitorAsset(
            'https://fallback.test',
            'LadybugAvatar',
        );
        try {
            await settle(() => visitor.latest() !== null);
            assert.equal(visitor.latest(), 'FarmerAvatar');
        } finally {
            await visitor.unmount();
        }
    });

    it('tries each failing avatar once when nothing can load', async (context) => {
        context.mock.timers.enable({ apis: ['setTimeout'] });
        const { requested } = serveModels(context, [
            'RabbitAvatar',
            'FarmerAvatar',
        ]);
        const visitor = await renderVisitorAsset(
            'https://outage.test',
            'RabbitAvatar',
        );
        try {
            await settle(() => requested.length >= 2);
            // Advance the retry window without sleeping between renders.
            await act(async () => {
                context.mock.timers.tick(1000);
            });
            assert.equal(visitor.latest(), null);
            assert.deepEqual(
                requested.map((url) =>
                    url.includes('/RabbitAvatar.glb') ? 'rabbit' : 'farmer',
                ),
                ['rabbit', 'farmer'],
            );
        } finally {
            await visitor.unmount();
        }
    });

    it('keeps the worn avatar until a changed one has loaded', async (context) => {
        const { requested } = serveModels(context, ['HedgehogAvatar']);
        const visitor = await renderVisitorAsset(
            'https://swap.test',
            'GardenFrogAvatar',
        );
        try {
            await settle(() => visitor.latest() !== null);
            assert.equal(visitor.latest(), 'GardenFrogAvatar');

            // A failing change leaves the frog on.
            await visitor.render('HedgehogAvatar');
            await settle(() =>
                requested.some((url) => url.includes('/HedgehogAvatar.glb')),
            );
            assert.equal(visitor.latest(), 'GardenFrogAvatar');

            await visitor.render('GardenCatAvatar');
            await settle(() => visitor.latest() === 'GardenCatAvatar');
            assert.equal(visitor.latest(), 'GardenCatAvatar');
            // The visitor never vanishes between models: once shown, every
            // render wears a loaded model, the frog until the cat is on.
            const shown = visitor.worn.slice(
                visitor.worn.indexOf('GardenFrogAvatar'),
            );
            assert.ok(!shown.includes(null));
            assert.deepEqual(
                [...new Set(shown)],
                ['GardenFrogAvatar', 'GardenCatAvatar'],
            );
        } finally {
            await visitor.unmount();
        }
    });

    it('tries a failed avatar again when it is picked again', async (context) => {
        const { failing } = serveModels(context, ['BotanistAvatar']);
        const visitor = await renderVisitorAsset(
            'https://repick.test',
            'BotanistAvatar',
        );
        try {
            await settle(() => visitor.latest() !== null);
            assert.equal(visitor.latest(), 'FarmerAvatar');

            failing.clear();
            await visitor.render('GardenCatAvatar');
            await settle(() => visitor.latest() === 'GardenCatAvatar');
            await visitor.render('BotanistAvatar');
            await settle(() => visitor.latest() === 'BotanistAvatar');
            assert.equal(visitor.latest(), 'BotanistAvatar');
        } finally {
            await visitor.unmount();
        }
    });

    it('wears a failed avatar once another avatar has loaded it', async (context) => {
        const appBaseUrl = 'https://resident.test';
        const { failing } = serveModels(context, ['OrchardKeeperAvatar']);
        const visitor = await renderVisitorAsset(
            appBaseUrl,
            'OrchardKeeperAvatar',
        );
        try {
            await settle(() => visitor.latest() !== null);
            assert.equal(visitor.latest(), 'FarmerAvatar');

            // Another visitor wearing it loads it once the CDN recovers.
            failing.clear();
            await act(async () => {
                await loadGameGLTF(
                    resolveGameAssetModelUrl(appBaseUrl, 'OrchardKeeperAvatar'),
                );
            });
            // No re-render from the visitor's side: the cache tells the hook.
            await settle(() => visitor.latest() === 'OrchardKeeperAvatar');
            assert.equal(visitor.latest(), 'OrchardKeeperAvatar');
        } finally {
            await visitor.unmount();
        }
    });
});
