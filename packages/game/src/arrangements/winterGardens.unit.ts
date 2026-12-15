import assert from 'node:assert/strict';
import test from 'node:test';
import {
    createGardenBlockPlacementValidator,
    type GardenBlockStack,
} from '@gredice/js/gardenBlocks';
import { winterCollectionNames } from '@gredice/js/winterCollection';
import {
    createGardenAvatarCollisionWorld,
    findGardenAvatarSpawnPoint,
    isGardenAvatarOnIce,
    resolveGardenAvatarHorizontalMovement,
} from '../entities/avatar/gardenAvatarMovement';
import {
    readWinterGround,
    winterReach,
    winterTargetBeside,
} from '../entities/winterGround';
import { winterPerches } from '../entities/winterWildlife';
import { getLocalSandboxBlockData } from '../localSandboxBlockData';
import type { Stack } from '../types/Stack';
import {
    createWinterGarden,
    createWinterModelGarden,
    winterGardens,
} from './winterGardens';

const blockData = getLocalSandboxBlockData();
const catalogue = new Map(blockData.map((row) => [row.information.name, row]));

test('the starter gardens show every winter piece and return fresh stacks and positions', () => {
    const seen = new Set<string>();
    for (const { id } of winterGardens) {
        const stacks = createWinterGarden(id);
        const second = createWinterGarden(id);
        assert.deepEqual(stacks, second);
        assert.equal(stacks.length, id === 'lake' ? 21 : 25);
        assert.notEqual(stacks[0].position, second[0].position);
        assert.notEqual(stacks[0].blocks[0], second[0].blocks[0]);
        for (const stack of stacks)
            for (const { name } of stack.blocks) seen.add(name);
    }
    assert.deepEqual(
        winterCollectionNames.filter((name) => !seen.has(name)),
        [],
    );
});

test('the lake supports a playable crossing, a full penguin slide and a robin visit', () => {
    const stacks = createWinterGarden('lake');
    const world = createGardenAvatarCollisionWorld({ blockData, stacks });
    const spawn = findGardenAvatarSpawnPoint(world);
    assert.ok(spawn);
    assert.ok(isGardenAvatarOnIce(world, spawn, spawn.y));
    // Cross the middle row from ordinary ice over magic ice to the bank.
    const glide = resolveGardenAvatarHorizontalMovement({
        position: { x: 1, y: 0.4, z: 0 },
        deltaX: -3,
        deltaZ: 0,
        gliding: true,
        world,
    });
    assert.equal(glide.collided, false);
    assert.ok(Math.abs(glide.position.x + 2) < 1e-6);

    const penguin = stacks.find(
        (s) => s.blocks.at(-1)?.name === 'WinterPenguin',
    );
    const actor = penguin?.blocks.at(-1);
    assert.ok(penguin && actor);
    const { ice } = readWinterGround(stacks, blockData);
    for (let x = -2; x <= 2; x++)
        assert.ok(ice.has(`${x}:${penguin.position.z}`), `ice at ${x}`);
    const pieces = stacks.flatMap((s) => s.blocks);
    const robin = pieces.find((b) => b.name === 'WinterRobin');
    const holly = pieces.find((b) => b.name === 'WinterHollyPot');
    assert.ok(robin && holly);
    const perches = winterPerches(stacks, blockData, false, 'WinterRobin');
    assert.equal(perches[0]?.blockId, holly.id);
});

test('the lake steps connect the ice to the raised shore in both directions', () => {
    const world = createGardenAvatarCollisionWorld({
        blockData,
        stacks: createWinterGarden('lake'),
    });
    const ice = { x: -1, y: 0.4, z: -1 };
    const shore = { x: -3, y: 0.8, z: -1 };
    for (const [from, to] of [
        [ice, shore],
        [shore, ice],
    ]) {
        const walk = resolveGardenAvatarHorizontalMovement({
            position: from,
            deltaX: to.x - from.x,
            deltaZ: 0,
            world,
        });
        assert.equal(walk.collided, false);
        assert.ok(Math.abs(walk.position.x - to.x) < 1e-6);
        assert.equal(walk.position.y, to.y);
    }
});

for (const { id } of winterGardens) {
    test(`${id} can be assembled with ordinary sandbox placement rules`, () => {
        assertPlaceable(createWinterGarden(id));
    });
}

test('each model plot centres a placeable piece and leaves room to walk in all four rotations', () => {
    for (const name of winterCollectionNames) {
        for (let turn = 0; turn < 4; turn++) {
            const stacks = createWinterModelGarden(name, turn);
            assertPlaceable(stacks);
            const world = createGardenAvatarCollisionWorld({
                blockData,
                stacks,
            });
            assert.ok(findGardenAvatarSpawnPoint(world), name);
            const home = stacks.find(
                ({ position }) => !position.x && !position.z,
            );
            assert.ok(home);
            const piece = home.blocks.at(-1);
            assert.equal(piece?.name, name);
            assert.equal(piece.rotation, turn);
            switch (name) {
                case 'WinterPenguin':
                    assert.equal(
                        readWinterGround(stacks, blockData).ice.size,
                        3,
                    );
                    break;
                case 'WinterRobin':
                case 'WinterOwl':
                case 'WinterWoodpecker':
                    assert.ok(
                        winterPerches(
                            stacks,
                            blockData,
                            name === 'WinterOwl',
                            name,
                        ).some((perch) => perch.primary),
                        name,
                    );
                    break;
                case 'WinterFox':
                case 'WinterStoat':
                case 'WinterReindeer':
                case 'WinterRoeDeer': {
                    const ground = readWinterGround(stacks, blockData);
                    const start = ground.cells.get('0:0');
                    assert.ok(start);
                    const reach = winterReach(ground, start, 8);
                    assert.ok(reach.length > 15, name);
                    // The prop it visits is there to walk up to.
                    const kinds = {
                        WinterFox: [],
                        WinterStoat: ['log', 'drift'],
                        WinterReindeer: ['gift'],
                        WinterRoeDeer: ['pine'],
                    } as const;
                    for (const kind of kinds[name])
                        assert.ok(
                            reach.some(({ point }) =>
                                winterTargetBeside(ground, point, kind),
                            ),
                            `${name} ${kind}`,
                        );
                    break;
                }
                case 'WinterSledTrack_Angle':
                case 'WinterSnowSteps': {
                    const x = Math.round(Math.cos((turn * Math.PI) / 2));
                    const z = -Math.round(Math.sin((turn * Math.PI) / 2));
                    const walk = resolveGardenAvatarHorizontalMovement({
                        position: { x: -x, y: 0.4, z: -z },
                        deltaX: 2 * x,
                        deltaZ: 2 * z,
                        world,
                    });
                    assert.equal(walk.collided, false, name);
                    assert.equal(walk.position.y, 0.8, name);
                    break;
                }
            }
        }
    }
});

function assertPlaceable(pieces: Stack[]) {
    const stacks: GardenBlockStack[] = pieces.map(({ position }) => ({
        positionX: position.x,
        positionY: position.z,
        blocks: [],
    }));
    const blockNameById = new Map<string, string>();
    const blockRotationById = new Map<string, number>();
    // Place every support before items spanning multiple cells.
    for (
        let level = 0;
        level < Math.max(...pieces.map((p) => p.blocks.length));
        level++
    ) {
        for (const [index, stack] of pieces.entries()) {
            const block = stack.blocks[level];
            if (!block) continue;
            assert.ok(!blockNameById.has(block.id), block.id);
            assert.ok(catalogue.has(block.name), block.name);
            const validator = createGardenBlockPlacementValidator({
                stacks,
                blockNameById,
                blockRotationById,
                blockDataByName: catalogue,
                blockName: block.name,
            });
            const result = validator.validate(
                { x: stack.position.x, y: stack.position.z },
                block.rotation,
            );
            if (!result.valid)
                assert.fail(
                    `${block.id} ${block.name} at ${stack.position.toArray()}: ${result.error}`,
                );
            stacks[index].blocks.push(block.id);
            blockNameById.set(block.id, block.name);
            blockRotationById.set(block.id, block.rotation);
        }
    }
}
