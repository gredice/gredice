import assert from 'node:assert/strict';
import test from 'node:test';
import { canStackBlockOnBlock } from '@gredice/js/gardenBlocks';
import { winterAnimalNames } from '@gredice/js/winterCollection';
import { MathUtils, Vector3 } from 'three';
import { getLocalSandboxBlockData } from '../../localSandboxBlockData';
import { createAnimalMovementSurfaces } from '../animals/animalMovementTerrain';
import {
    createGardenAvatarCollisionWorld,
    getGardenAvatarMoveDamping,
    getGardenAvatarSurfaceY,
    isGardenAvatarOnIce,
    resolveGardenAvatarHorizontalMovement,
} from './gardenAvatarMovement';

const blockData = getLocalSandboxBlockData();

function cell(x: number, z: number, ...names: string[]) {
    return {
        blocks: names.map((name, i) => ({
            id: `${x}:${z}:${i}`,
            name,
            rotation: 0,
        })),
        position: new Vector3(x, 0, z),
    };
}

const start = { x: 0, y: 0.4, z: 0 };
const lake = cell(0, 0, 'WinterLakeIce');
const magic = cell(1, 0, 'WinterMagicIce');
const snow = cell(2, 0, 'Block_Snow');

function glide(stacks: ReturnType<typeof cell>[], deltaX = 2, deltaZ = 0) {
    return resolveGardenAvatarHorizontalMovement({
        position: start,
        deltaX,
        deltaZ,
        gliding: true,
        world: createGardenAvatarCollisionWorld({ blockData, stacks }),
    });
}

test('normal and magic ice share one level with snow, but only ice carries momentum', () => {
    const stacks = [lake, magic, snow];
    const world = createGardenAvatarCollisionWorld({ blockData, stacks });
    const result = glide(stacks);
    assert.equal(result.collided, false);
    assert.ok(Math.abs(result.position.x - 2) < 1e-6);
    assert.equal(result.position.y, 0.4);
    assert.equal(isGardenAvatarOnIce(world, start, 0.4), true);
    assert.equal(isGardenAvatarOnIce(world, magic.position, 0.4), true);
    assert.equal(isGardenAvatarOnIce(world, start, 0.8), false);
    assert.equal(isGardenAvatarOnIce(world, result.position, 0.4), false);
    const surfaces = createAnimalMovementSurfaces({
        blockData,
        stacks,
        groundLift: 0,
        swimDepth: 0,
    });
    assert.deepEqual(
        surfaces.map((s) => [s.sourceBlockName, s.kind, s.y]),
        [
            ['WinterLakeIce', 'ground', 0.4],
            ['WinterMagicIce', 'ground', 0.4],
            ['Block_Snow', 'ground', 0.4],
        ],
    );
});

test('a penguin leaving its home tile keeps the whole ice run open to the avatar', () => {
    const home = cell(1, 0, 'WinterLakeIce', 'WinterPenguin');
    const stacks = [lake, home, cell(2, 0, 'WinterMagicIce')];
    const world = createGardenAvatarCollisionWorld({ blockData, stacks });
    assert.ok(isGardenAvatarOnIce(world, home.position, start.y));
    const result = glide(stacks);
    assert.equal(result.collided, false);
    assert.ok(Math.abs(result.position.x - 2) < 1e-6);
    assert.equal(result.position.y, start.y);
});

test('winter animal home cells keep their snow footing while the log reindeer remains solid', () => {
    for (const name of [...winterAnimalNames, 'WinterLogReindeer']) {
        const world = createGardenAvatarCollisionWorld({
            blockData,
            stacks: [
                cell(0, 0, 'Block_Snow'),
                cell(1, 0, 'Block_Snow', name),
                snow,
            ],
        });
        const result = resolveGardenAvatarHorizontalMovement({
            position: start,
            deltaX: 2,
            deltaZ: 0,
            world,
        });
        assert.equal(result.collided, name === 'WinterLogReindeer', name);
        assert.equal(result.position.y, start.y, name);
    }
});

test('missing tiles, water, changes in level and solid obstacles stop even a long glide', () => {
    for (const names of [
        [],
        ['Block_Water'],
        ['Block_Snow', 'WinterLakeIce'],
        ['WinterLakeIce', 'WinterGate'],
        ['WinterLakeIce', 'WinterIceBricks'],
    ]) {
        const result = glide([lake, cell(1, 0, ...names), snow]);
        assert.equal(result.collided, true, names.join(' '));
        assert.ok(result.position.x <= 0.5);
        assert.equal(result.position.y, start.y);
    }
    const diagonal = cell(1, 1, 'WinterLakeIce');
    assert.equal(glide([lake, diagonal], 1, 1).collided, true);
    assert.equal(glide([lake, magic, diagonal], 1, 1).collided, false);
});

test('releasing movement on ice coasts briefly at either frame rate and braking restores traction', () => {
    for (const fps of [30, 60, 120]) {
        let speed = 2.15;
        let distance = 0;
        for (let frame = 0; frame < 2 * fps; frame++) {
            speed = MathUtils.damp(
                speed,
                0,
                getGardenAvatarMoveDamping(true, false),
                1 / fps,
            );
            distance += speed / fps;
        }
        assert.ok(distance > 0.45 && distance < 0.56);
        assert.ok(speed < 0.001);
    }
    assert.ok(
        getGardenAvatarMoveDamping(true, false) <
            getGardenAvatarMoveDamping(true, true),
    );
    assert.ok(
        getGardenAvatarMoveDamping(true, true) <
            getGardenAvatarMoveDamping(false, false),
    );
});

test('a quarter turn puts the high end of a sloping sled track at negative Z', () => {
    const track = cell(0, 0, 'WinterSledTrack_Angle');
    track.blocks[0].rotation = 1;
    const { surfaces } = createGardenAvatarCollisionWorld({
        blockData,
        stacks: [track],
    });
    assert.equal(getGardenAvatarSurfaceY({ x: 0, z: 0.5 }, surfaces[0]), 0);
    assert.equal(getGardenAvatarSurfaceY({ x: 0, z: 0 }, surfaces[0]), 0.2);
    assert.equal(getGardenAvatarSurfaceY({ x: 0, z: -0.5 }, surfaces[0]), 0.4);
});

test('snow steps follow the rotated treads and ice bricks stack only on valid supports', () => {
    const steps = cell(0, 0, 'WinterSnowSteps');
    steps.blocks[0].rotation = 1;
    const world = createGardenAvatarCollisionWorld({
        blockData,
        stacks: [steps],
    });
    assert.equal(
        getGardenAvatarSurfaceY({ x: 0, z: 0.2 }, world.surfaces[0]),
        0.2,
    );
    assert.equal(
        getGardenAvatarSurfaceY({ x: 0, z: -0.2 }, world.surfaces[0]),
        0.4,
    );
    const lookup = (name: string) =>
        blockData.find((b) => b.information.name === name);
    const aboveBlockName = 'WinterIceBricks';
    const canStack = (belowBlockName: string) =>
        canStackBlockOnBlock({
            aboveBlockName,
            aboveBlockData: lookup(aboveBlockName),
            belowBlockName,
            belowBlockData: lookup(belowBlockName),
        });
    assert.ok(canStack('WinterLakeIce'));
    assert.ok(canStack('WinterIceBricks'));
    assert.equal(canStack('Block_Water'), false);
    assert.equal(canStack('WinterSnowHare'), false);
});

test('even without momentum a single corner, a missing tile or water cannot support a crossing', () => {
    for (const neighbour of [cell(1, 0), cell(1, 0, 'Block_Water')]) {
        const world = createGardenAvatarCollisionWorld({
            blockData,
            stacks: [lake, neighbour, cell(1, 1, 'WinterLakeIce')],
        });
        const move = resolveGardenAvatarHorizontalMovement({
            position: start,
            deltaX: 1,
            deltaZ: 1,
            world,
        });
        assert.ok(move.collided);
        assert.ok(move.position.x <= 0.5 && move.position.z <= 0.5);
    }
});

test('three frosted path sections use the walkway top rather than the ice slide plane', () => {
    const stacks = [0, 1, 2].map((x) =>
        cell(x, 0, 'Block_Snow', 'WinterSteppingStones'),
    );
    const world = createGardenAvatarCollisionWorld({ blockData, stacks });
    const animals = createAnimalMovementSurfaces({
        blockData,
        stacks,
        groundLift: 0,
        swimDepth: 0,
    });
    for (const surface of animals) {
        assert.ok(Math.abs(surface.y - 0.486) < 1e-5);
        assert.equal(isGardenAvatarOnIce(world, surface, surface.y), false);
    }
    const walk = resolveGardenAvatarHorizontalMovement({
        position: { ...start, y: 0.486 },
        deltaX: 2,
        deltaZ: 0,
        world,
    });
    assert.ok(!walk.collided);
    assert.ok(Math.abs(walk.position.y - 0.486) < 1e-5);
    assert.ok(
        canStackBlockOnBlock({
            belowBlockName: 'WinterSteppingStones',
            belowBlockData: undefined,
            aboveBlockName: 'WinterGate',
            aboveBlockData: undefined,
        }),
    );
});

test('snow stairs connect both terraces in both directions and never lead sideways or into a gap', () => {
    for (let turn = 0; turn < 4; turn++) {
        const x = Math.round(Math.cos((turn * Math.PI) / 2));
        const z = -Math.round(Math.sin((turn * Math.PI) / 2));
        const steps = cell(0, 0, 'Block_Snow', 'WinterSnowSteps');
        steps.blocks[1].rotation = turn;
        const low = cell(-x, -z, 'Block_Snow');
        const high = cell(x, z, 'Block_Snow', 'Block_Snow');
        const walk = (stacks: ReturnType<typeof cell>[], direction: number) =>
            resolveGardenAvatarHorizontalMovement({
                position: {
                    x: -x * direction,
                    y: direction > 0 ? 0.4 : 0.8,
                    z: -z * direction,
                },
                deltaX: x * 2 * direction,
                deltaZ: z * 2 * direction,
                world: createGardenAvatarCollisionWorld({ blockData, stacks }),
            });
        assert.equal(walk([low, steps, high], 1).position.y, 0.8);
        assert.equal(walk([low, steps, high], -1).position.y, 0.4);
        assert.ok(walk([low, steps], 1).collided);
        steps.blocks[1].rotation += 1;
        assert.ok(walk([low, steps, high], 1).collided);
    }
});

test('a one-course ice wall blocks ordinary walking from the bank', () => {
    const world = createGardenAvatarCollisionWorld({
        blockData,
        stacks: [
            cell(0, 0, 'Block_Snow'),
            cell(1, 0, 'Block_Snow', 'WinterIceBricks'),
            snow,
        ],
    });
    const result = resolveGardenAvatarHorizontalMovement({
        position: start,
        deltaX: 2,
        deltaZ: 0,
        world,
    });
    assert.ok(result.collided);
    assert.ok(result.position.x < 0.5);
    assert.equal(result.position.y, start.y);
});

test('both ends of a sled ramp meet a flat track at the same height in all rotations', () => {
    for (let turn = 0; turn < 4; turn++) {
        const x = Math.round(Math.cos((turn * Math.PI) / 2));
        const z = -Math.round(Math.sin((turn * Math.PI) / 2));
        const ramp = cell(0, 0, 'Block_Snow', 'WinterSledTrack_Angle');
        ramp.blocks[1].rotation = turn;
        const low = cell(-x, -z, 'WinterSledTrack');
        const high = cell(x, z, 'Block_Snow', 'WinterSledTrack');
        low.blocks[0].rotation = turn + 1;
        high.blocks[1].rotation = turn + 1;
        const world = createGardenAvatarCollisionWorld({
            blockData,
            stacks: [low, ramp, high],
        });
        for (const direction of [-1, 1]) {
            const result = resolveGardenAvatarHorizontalMovement({
                position: {
                    x: -x * direction,
                    y: direction > 0 ? 0.4 : 0.8,
                    z: -z * direction,
                },
                deltaX: 2 * x * direction,
                deltaZ: 2 * z * direction,
                world,
            });
            assert.ok(!result.collided);
            assert.equal(result.position.y, direction > 0 ? 0.8 : 0.4);
        }
    }
});
