import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import {
    createWinterGarden,
    winterGardenStorageKey,
    winterGardens,
} from './arrangements/winterGardens';
import {
    createDefaultLocalSandboxGarden,
    createLocalSandboxBlockId,
    defaultLocalSandboxStorageKey,
    loadLocalSandboxGarden,
    persistLocalSandboxGarden,
} from './localSandboxGarden';

function withLocalStorage(testFn: () => void) {
    const storage = new Map<string, string>();
    const originalWindow = Object.getOwnPropertyDescriptor(
        globalThis,
        'window',
    );

    Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: {
            localStorage: {
                getItem: (key: string) => storage.get(key) ?? null,
                removeItem: (key: string) => storage.delete(key),
                setItem: (key: string, value: string) => {
                    storage.set(key, value);
                },
            },
        },
    });

    try {
        testFn();
    } finally {
        if (originalWindow) {
            Object.defineProperty(globalThis, 'window', originalWindow);
        } else {
            Reflect.deleteProperty(globalThis, 'window');
        }
    }
}

test('persists local sandbox stacks in local storage', () => {
    withLocalStorage(() => {
        const garden = createDefaultLocalSandboxGarden();
        const nextGarden = {
            ...garden,
            backgroundPalette: 'purple' as const,
            stacks: [
                {
                    position: new Vector3(3, 0, -1),
                    blocks: [
                        {
                            id: createLocalSandboxBlockId('Tree'),
                            name: 'Tree',
                            rotation: 2,
                            variant: 1,
                        },
                        {
                            id: createLocalSandboxBlockId('WoodenSign'),
                            name: 'WoodenSign',
                            rotation: 0,
                            message: '  ABCDEFGHIJKL\nMNOPQRSTUVWX  ',
                        },
                        {
                            id: createLocalSandboxBlockId('Cow'),
                            name: 'Cow',
                            rotation: 1,
                            variant: 1,
                        },
                        {
                            id: createLocalSandboxBlockId('Horse'),
                            name: 'Horse',
                            rotation: 0,
                            variant: 5,
                        },
                    ],
                },
            ],
        };

        persistLocalSandboxGarden('test-local-sandbox', nextGarden);
        const loadedGarden = loadLocalSandboxGarden('test-local-sandbox');

        assert.equal(loadedGarden.isSandbox, true);
        assert.equal(loadedGarden.backgroundPalette, 'purple');
        assert.equal(loadedGarden.stacks.length, 1);
        assert.equal(loadedGarden.stacks[0]?.position.x, 3);
        assert.equal(loadedGarden.stacks[0]?.position.z, -1);
        assert.equal(loadedGarden.stacks[0]?.blocks[0]?.name, 'Tree');
        assert.equal(loadedGarden.stacks[0]?.blocks[0]?.rotation, 2);
        assert.equal(loadedGarden.stacks[0]?.blocks[0]?.variant, 1);
        assert.equal(
            loadedGarden.stacks[0]?.blocks[1]?.message,
            'ABCDEFGHIJKL\nMNOPQRSTUVWX',
        );
        assert.equal(loadedGarden.stacks[0]?.blocks[2]?.name, 'Cow');
        assert.equal(loadedGarden.stacks[0]?.blocks[2]?.variant, 1);
        assert.equal(loadedGarden.stacks[0]?.blocks[3]?.name, 'Horse');
        assert.equal(loadedGarden.stacks[0]?.blocks[3]?.variant, 5);
    });
});

test('saved sandbox blocks keep their old orientation even if the default changed', () => {
    withLocalStorage(() => {
        window.localStorage.setItem(
            'saved',
            JSON.stringify({
                stacks: [
                    {
                        position: { x: 0, z: 0 },
                        blocks: [0, 1, undefined].map((rotation, index) => ({
                            id: String(index),
                            name: 'LemonadeStand',
                            rotation,
                        })),
                    },
                ],
            }),
        );
        const garden = loadLocalSandboxGarden('saved');
        assert.deepEqual(
            garden.stacks[0].blocks.map((block) => block.rotation),
            [0, 1, 0],
        );
    });
});

test('drops malformed wooden sign messages from local storage', () => {
    withLocalStorage(() => {
        window.localStorage.setItem(
            'test-local-sandbox',
            JSON.stringify({
                stacks: [
                    {
                        position: { x: 0, z: 0 },
                        blocks: [
                            {
                                id: 'configured-sign',
                                name: 'WoodenSign',
                                rotation: 0,
                                message: 'ABCDEFGHIJKLM',
                            },
                        ],
                    },
                ],
            }),
        );

        const garden = loadLocalSandboxGarden('test-local-sandbox');

        assert.equal(garden.stacks[0]?.blocks[0]?.message, undefined);
    });
});

test('loads provided default local sandbox stacks when storage is empty', () => {
    withLocalStorage(() => {
        const initialStacks = [
            {
                position: new Vector3(-2, 0, 1),
                blocks: [
                    {
                        id: 'debug-firefly',
                        name: 'FireflyJar',
                        rotation: 1,
                    },
                ],
            },
        ];

        const garden = loadLocalSandboxGarden('test-local-sandbox', {
            stacks: initialStacks,
        });

        assert.equal(garden.stacks.length, 1);
        assert.notEqual(garden.stacks[0], initialStacks[0]);
        assert.equal(garden.stacks[0]?.position.x, -2);
        assert.equal(garden.stacks[0]?.position.z, 1);
        assert.equal(garden.stacks[0]?.blocks[0]?.name, 'FireflyJar');
        assert.equal(garden.stacks[0]?.blocks[0]?.rotation, 1);
    });
});

test('keeps local sandbox background palette when persisting stacks only', () => {
    withLocalStorage(() => {
        const garden = createDefaultLocalSandboxGarden({
            backgroundPalette: 'sunset-red',
        });

        persistLocalSandboxGarden('test-local-sandbox', garden);
        persistLocalSandboxGarden('test-local-sandbox', {
            stacks: garden.stacks,
        });

        const loadedGarden = loadLocalSandboxGarden('test-local-sandbox');
        assert.equal(loadedGarden.backgroundPalette, 'sunset-red');
    });
});

test('falls back to a playable default local sandbox', () => {
    const garden = createDefaultLocalSandboxGarden();

    assert.equal(garden.isSandbox, true);
    assert.equal(garden.backgroundPalette, 'current');
    assert.equal(garden.raisedBeds.length, 0);
    assert.ok(garden.stacks.length >= 9);
    assert.ok(
        garden.stacks.some((stack) =>
            stack.blocks.some((block) => block.name === 'Block_Grass'),
        ),
    );
});

test('edits survive winter garden switches and never replace the default sandbox', () => {
    withLocalStorage(() => {
        const original = loadLocalSandboxGarden(defaultLocalSandboxStorageKey);
        persistLocalSandboxGarden(defaultLocalSandboxStorageKey, original);
        const saved = winterGardens.map(({ id }) => {
            const key = winterGardenStorageKey(id);
            const garden = loadLocalSandboxGarden(key, {
                stacks: createWinterGarden(id),
            });
            const item = garden.stacks
                .flatMap(({ blocks }) => blocks)
                .find(({ name }) => name.startsWith('Winter'));
            assert.ok(item);
            item.rotation = (item.rotation + 1) % 4;
            persistLocalSandboxGarden(key, garden);
            return { key, garden };
        });
        for (const { key, garden } of [
            ...saved,
            { key: defaultLocalSandboxStorageKey, garden: original },
        ]) {
            const loaded = loadLocalSandboxGarden(key);
            // Compare the persisted data, ignoring absent optional properties.
            assert.deepEqual(
                JSON.parse(JSON.stringify(loaded.stacks)),
                JSON.parse(JSON.stringify(garden.stacks)),
            );
        }
    });
});
