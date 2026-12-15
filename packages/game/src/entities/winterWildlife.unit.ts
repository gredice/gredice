import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
    Box3,
    BoxGeometry,
    Group,
    Mesh,
    MeshBasicMaterial,
    Raycaster,
    Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getLocalSandboxBlockData } from '../localSandboxBlockData';
import {
    getModelLodRadius,
    registerModelLodSource,
} from '../scene/modelLod/modelLod';
import type { Stack } from '../types/Stack';
import { createFaunaWorld } from './animals/faunaWorld';
import { penguinRun, slidePenguin } from './penguinSlide';
import { treeEntityScale } from './treeEntityScale';
import {
    createWinterFlight,
    measureWoodpeckerContacts,
    owlGaze,
    type WoodpeckerContacts,
} from './winterFlight';
import { createWinterRig } from './winterRig';
import {
    isWinterDawn,
    planWinterWalk,
    stoatBound,
    stoatPawPair,
    stoatStanceCenter,
    walkWinterAnimal,
} from './winterWalk';
import {
    chooseWinterPerch,
    getWinterSpecies,
    poseWinterAnimal,
    winterAnimalGeometry,
    winterAnimalModelScales,
    winterPerches,
} from './winterWildlife';

const blocks = getLocalSandboxBlockData();
function stack(x: number, z: number, ...names: string[]): Stack {
    return {
        position: new Vector3(x, 0, z),
        blocks: names.map((name, i) => ({
            name,
            id: `${x}-${z}-${i}`,
            rotation: 0,
        })),
    };
}

test('winter visitors follow their attractors, the garden clock, support height and rotation', () => {
    const feeder = stack(2, 1, 'Block_Grass', 'Block_Snow', 'BirdFeeder');
    feeder.blocks[2].rotation = 1;
    const holly = stack(-1, 0, 'Block_Grass', 'WinterHollyPot');
    const tree = stack(-3, 0, 'Block_Grass', 'WinterHollowTree');
    const garden = [feeder, holly, tree];
    const day = winterPerches(garden, blocks, false);
    assert.deepEqual(
        day.map((target) => target.species),
        ['WinterRobin', 'WinterRobin'],
    );
    assert.ok(day[0].position.distanceTo(new Vector3(2.306, 1.635, 1)) < 0.001);
    const evening = winterPerches(garden, blocks, true);
    assert.deepEqual(
        evening.map((target) => target.species),
        ['WinterOwl'],
    );
    assert.ok(
        evening[0].position.distanceTo(new Vector3(-2.628, 1.03, 0.253)) <
            0.001,
    );
    assert.equal(winterPerches([tree], blocks, false).length, 0);
    assert.equal(winterPerches([feeder, holly], blocks, true).length, 0);
    assert.equal(
        winterPerches(
            [feeder, stack(3, 1, 'Block_Grass', 'WinterHollowTree')],
            blocks,
            false,
        ).length,
        0,
    );
    assert.equal(
        winterPerches([stack(0, 0, 'BirdFeeder', 'Block_Grass')], blocks, false)
            .length,
        0,
    );
});

test('one visitor at a time avoids reserved and occupied perches and releases its slot', () => {
    const world = createFaunaWorld({ publishDebugEntries: () => {} });
    const perches = winterPerches(
        [stack(0, 0, 'BirdFeeder'), stack(3, 0, 'BirdFeeder')],
        blocks,
        false,
    );
    const id = 'winter';
    const target = chooseWinterPerch(perches, 0, world, id);
    assert.equal(target, perches[0]);
    assert.ok(target);
    world.reportPresence({
        id,
        behavior: 'perch',
        species: target.species,
        position: target.position,
        updatedAt: 1,
    });
    assert.equal(chooseWinterPerch(perches, 0, world, id, target), target);
    assert.equal(chooseWinterPerch(perches, 0, world, 'other'), perches[1]);
    world.reportDebug({
        id: 'tit',
        activity: 'idle',
        behavior: 'entity',
        label: 'Bird',
        phase: 'settled',
        species: 'Bird',
        targetId: `entity-${perches[1].blockId}`,
        position: perches[1].position,
        updatedAt: 1,
    });
    assert.equal(chooseWinterPerch(perches, 0, world, 'other'), undefined);
    assert.equal(chooseWinterPerch([], 0, world, id, target), undefined);
    world.removeActor(id);
    assert.equal(world.getStats().actorCount, 0);
    world.dispose();
});

async function loadRig(name: string, geometryOnly = false) {
    const bytes = readFileSync(
        new URL(
            `../../../../apps/garden/public/assets/models/${name}.glb`,
            import.meta.url,
        ),
    );
    const loader = new GLTFLoader();
    if (geometryOnly)
        loader.register(() => ({
            name: 'geometry-only',
            loadMaterial: async () => new MeshBasicMaterial(),
        }));
    return (await loader.parseAsync(Uint8Array.from(bytes).buffer, '')).scene;
}

function mesh(group: Group, name: string) {
    const node = group.getObjectByName(name);
    assert.ok(node instanceof Mesh);
    return node;
}

test('winter rigs keep moving animals out of the directional shadow map', async () => {
    for (const species of [
        'WinterFox',
        'WinterStoat',
        'WinterRoeDeer',
        'WinterReindeer',
        'WinterRobin',
        'WinterOwl',
        'WinterWoodpecker',
        'WinterPenguin',
    ] as const) {
        const rig = createWinterRig(await loadRig(species), species, 'winter');
        assert.equal(rig.primaryCasterCount, 0, species);
        let meshes = 0;
        rig.scene.traverse((node) => {
            if (!(node instanceof Mesh)) return;
            meshes++;
            assert.equal(node.castShadow, false, node.name);
            assert.equal(node.receiveShadow, true, node.name);
        });
        assert.ok(meshes > 0, species);
    }
});

test('only visible placed bird geometry can take the pointer at home or on a perch', async () => {
    const source = await loadRig('WinterRobin');
    const actor = new Group();
    actor.scale.setScalar(winterAnimalModelScales.WinterRobin);
    actor.add(createWinterRig(source, 'WinterRobin', 'winter').scene);
    const floor = new Mesh(new BoxGeometry(1, 0.1, 1));
    floor.position.y = -0.05;
    const raycaster = new Raycaster(
        new Vector3(0, 3, 0),
        new Vector3(0, -1, 0),
    );
    function firstHit() {
        actor.updateMatrixWorld(true);
        floor.updateMatrixWorld(true);
        return raycaster.intersectObjects([actor, floor])[0]?.object;
    }

    assert.match(firstHit()?.name ?? '', /^WinterRobin_/);
    actor.visible = false;
    assert.equal(firstHit(), floor);
    actor.visible = true;
    actor.scale.setScalar(0);
    assert.equal(firstHit(), floor);
    actor.scale.setScalar(winterAnimalModelScales.WinterRobin);
    actor.position.set(2, 0.8, 0);
    assert.equal(firstHit(), floor);
    raycaster.ray.origin.x = 2;
    assert.match(firstHit()?.name ?? '', /^WinterRobin_/);
    actor
        .clear()
        .add(createWinterRig(source, 'WinterRobin', 'winter', true).scene);
    assert.equal(firstHit(), undefined);
});

test('the exported stoat moults without altering shared geometry, eye shine, nose or tail tip', async () => {
    const source = await loadRig('WinterStoat');
    registerModelLodSource(source);
    const winter = createWinterRig(source, 'WinterStoat', 'winter');
    const warm = createWinterRig(source, 'WinterStoat', 'spring');
    const original = mesh(source, 'WinterStoat_Body').geometry;
    assert.equal(
        winterAnimalGeometry(original, 'WinterFox', 'summer'),
        original,
    );
    for (const part of ['Body', 'Head', 'Tail', 'EyeL', 'EyeR', 'GlintL']) {
        const name = `WinterStoat_${part}`;
        const before = mesh(winter.scene, name).geometry;
        const after = mesh(warm.scene, name).geometry;
        assert.equal(before, mesh(source, name).geometry);
        if (part.startsWith('Eye') || part.startsWith('Glint')) {
            assert.equal(before, after);
            continue;
        }
        assert.notEqual(before, after);
        assert.ok(getModelLodRadius(before));
        assert.equal(getModelLodRadius(after), getModelLodRadius(before));
        assert.equal(
            winterAnimalGeometry(before, 'WinterStoat', 'autumn'),
            after,
        );
        const fur = before.getAttribute('color');
        const brown = after.getAttribute('color');
        assert.deepEqual(
            before.getAttribute('position').array,
            after.getAttribute('position').array,
        );
        let changed = 0,
            black = 0;
        for (let i = 0; i < fur.count; i++) {
            if (fur.getX(i) < 0.06) {
                black++;
                assert.equal(fur.getX(i), brown.getX(i));
            }
            if (fur.getX(i) === brown.getX(i)) continue;
            // linear vertex colours: white fur 0.34 red, the brown coat 0.19
            assert.ok(fur.getX(i) > 0.3 && brown.getX(i) < 0.2);
            changed++;
        }
        assert.ok(changed > 0, name);
        if (part === 'Head' || part === 'Tail') assert.ok(black > 0, name);
    }
    warm.pose(2.4, { moving: true, stride: 1 });
    assert.ok(mesh(warm.scene, 'WinterStoat_EyeL').scale.y < 0.1);
    assert.equal(mesh(warm.scene, 'WinterStoat_GlintL').visible, false);
    assert.equal(mesh(winter.scene, 'WinterStoat_EyeL').scale.y, 1);
    assert.equal(mesh(winter.scene, 'WinterStoat_GlintL').visible, true);
    let derivedDisposed = 0;
    const derived = mesh(warm.scene, 'WinterStoat_Body').geometry;
    derived.addEventListener('dispose', () => derivedDisposed++);
    original.dispose();
    assert.equal(derivedDisposed, 1);
    assert.notEqual(
        winterAnimalGeometry(original, 'WinterStoat', 'summer'),
        derived,
    );
});

test('the fox takes a short circuit then rests, the robin hops, and only ice lets the penguin slide', () => {
    assert.equal(getWinterSpecies('WinterLogReindeer'), undefined);
    const actor = new Group();
    actor.scale.setScalar(winterAnimalModelScales.WinterFox);
    poseWinterAnimal(actor, 'WinterFox', 0, false);
    const start = actor.position.clone();
    poseWinterAnimal(actor, 'WinterFox', 1.9, false);
    assert.ok(actor.position.distanceTo(start) > 0.22);
    poseWinterAnimal(actor, 'WinterFox', 5, false);
    assert.ok(actor.position.distanceTo(start) < 0.001);
    assert.equal(actor.scale.x, winterAnimalModelScales.WinterFox);
    poseWinterAnimal(actor, 'WinterRobin', 0.19, false);
    assert.ok(actor.position.y > 0);
    poseWinterAnimal(actor, 'WinterPenguin', 1, false);
    assert.equal(actor.position.x, 0);
    poseWinterAnimal(actor, 'WinterPenguin', 1, true);
    assert.ok(actor.position.x > 0.1);
});

test('a raised penguin run excludes ice or a snow bank whose foundation is lifted', () => {
    const home = stack(0, 0, 'Block_Grass', 'WinterLakeIce', 'WinterPenguin');
    const bank = stack(0, 0, 'Block_Grass', 'Block_Snow', 'WinterPenguin');
    const first = stack(1, 0, 'Block_Grass', 'WinterLakeIce');
    const middle = stack(2, 0, 'Block_Grass', 'WinterLakeIce');
    const last = stack(3, 0, 'Block_Grass', 'WinterLakeIce');
    const lane = [home, first, middle, last];
    assert.equal(penguinRun(lane, blocks, home, 1)?.length, 3);
    assert.equal(
        penguinRun(lane, blocks, home, 1, home.blocks[0].id),
        undefined,
    );
    assert.equal(
        penguinRun(lane, blocks, home, 1, first.blocks[0].id),
        undefined,
    );
    assert.equal(
        penguinRun(lane, blocks, home, 1, middle.blocks[0].id)?.length,
        1,
    );
    const bankRun = [bank, first, middle, last];
    assert.equal(penguinRun(bankRun, blocks, bank, 1)?.length, 3);
    assert.equal(
        penguinRun(bankRun, blocks, bank, 1, middle.blocks[0].id),
        undefined,
    );
    assert.equal(
        penguinRun(bankRun, blocks, bank, 1, bank.blocks[0].id),
        undefined,
    );
});

test('penguins dive across contiguous level ice and turn before a gap, step, or obstacle', () => {
    const home = stack(0, 0, 'WinterLakeIce', 'WinterPenguin');
    const first = stack(1, 0, 'WinterLakeIce');
    const second = stack(2, 0, 'WinterMagicIce');
    const third = stack(3, 0, 'WinterLakeIce');
    const route = penguinRun([home, first, second, third], blocks, home, 0);
    assert.deepEqual(route, { turn: 1, length: 3, snowStart: false });
    assert.ok(route);
    const actor = new Group();
    let farthest = 0;
    for (let i = 0; i < 500; i++) {
        slidePenguin(actor, route, i / 40);
        assert.ok(Math.abs(actor.position.z) < 1e-5);
        assert.ok(actor.position.x >= -0.01 && actor.position.x <= 3.01);
        farthest = Math.max(farthest, actor.position.x);
        if (Math.abs(actor.position.x - 1.5) < 0.2)
            assert.ok(actor.rotation.x > 1);
    }
    assert.equal(farthest, 3);
    for (const obstacle of [
        stack(2, 0, 'Block_Water'),
        stack(2, 0, 'WinterLakeIce', 'WinterFox'),
        stack(2, 0, 'Block_Grass', 'WinterLakeIce'),
    ]) {
        assert.equal(
            penguinRun([home, first, obstacle, third], blocks, home, 0)?.length,
            1,
        );
    }
    assert.equal(
        penguinRun([home, first, second], blocks, home, 0, first.blocks[0].id),
        undefined,
    );
    const bank = stack(0, 0, 'Block_Snow', 'WinterPenguin');
    assert.equal(penguinRun([bank, first], blocks, bank, 1), undefined);
    assert.deepEqual(penguinRun([bank, first, second], blocks, bank, 1), {
        turn: 0,
        length: 2,
        snowStart: true,
    });
});

test('the exported penguin stays inside both ends and skims the ice through its dive', async () => {
    const rig = createWinterRig(
        await loadRig('WinterPenguin'),
        'WinterPenguin',
        'winter',
    );
    const actor = new Group();
    actor.add(rig.scene);
    const bounds = new Box3();
    const run = { turn: 0, length: 1, snowStart: false };
    for (let i = 0; i < 200; i++) {
        slidePenguin(actor, run, i / 30);
        rig.pose(i / 30, { dive: actor.rotation.x / 1.22 });
        bounds.setFromObject(actor, true);
        const bottom = bounds.min.y;
        assert.ok(
            bounds.min.z >= -0.5 &&
                bounds.max.z <= 1.5 &&
                bounds.max.x <= 0.5 &&
                bounds.min.x >= -0.5,
        );
        assert.ok(
            bottom >= -0.01 && bottom < 0.025,
            `bottom ${bottom} at frame ${i}`,
        );
    }
});

test('a fox follows supported border cells, curls with its chin on the brush and stops at a removed step', async () => {
    const home = stack(0, 0, 'Block_Snow', 'WinterFox');
    const trail = [
        home,
        stack(0, 1, 'Block_Snow'),
        stack(0, 2, 'Block_Snow'),
        stack(1, 2, 'Block_Snow'),
        stack(2, 2, 'Block_Snow'),
    ];
    const walk = planWinterWalk('WinterFox', trail, blocks, home, 0);
    assert.ok(walk);
    assert.equal(walk.points.length, 5);
    const actor = new Group();
    const rig = createWinterRig(
        await loadRig('WinterFox'),
        'WinterFox',
        'winter',
    );
    actor.add(rig.scene);
    const leg = mesh(rig.scene, 'WinterFox_LegFL');
    for (let i = 0; i < 200; i++) {
        const age = i * 0.1;
        const motion = walkWinterAnimal(actor, walk, age);
        rig.pose(age, motion);
        const { x, z } = actor.position;
        assert.ok(
            trail.some(
                (tile) =>
                    tile.position.x === Math.round(x) &&
                    tile.position.z === Math.round(z),
            ),
        );
        if (motion.moving)
            assert.equal(
                leg.rotation.x,
                -mesh(rig.scene, 'WinterFox_LegFR').rotation.x,
            );
        if (motion.rest === 1) {
            assert.equal(motion.moving, false);
            // Asleep, the chin lies on the end of the brush and the nose
            // points up, so the mask shows from every side.
            const head = mesh(rig.scene, 'WinterFox_Head');
            const chin = head.localToWorld(new Vector3(0, -0.06, 0.16));
            const nose = head.localToWorld(new Vector3(0, 0.016, 0.287));
            const tip = mesh(rig.scene, 'WinterFox_TailTip').localToWorld(
                new Vector3(0.18, 0.17, 0.084),
            );
            assert.ok(
                tip.distanceTo(chin) < 0.08,
                `tip distance ${tip.distanceTo(chin)}`,
            );
            const rise = nose.y - head.getWorldPosition(new Vector3()).y;
            assert.ok(rise > 0.17, `nose rise ${rise}`);
            assert.equal(actor.position.x, 2);
            const bottom = new Box3().setFromObject(actor, true).min.y;
            assert.ok(Math.abs(bottom - 0.4) < 0.012, `bottom ${bottom}`);
        }
    }
    for (const obstacle of [
        stack(0, 2, 'Block_Snow', 'FenceGate'),
        stack(0, 2, 'Block_Water'),
        stack(0, 2, 'Block_Snow', 'Block_Snow'),
    ]) {
        assert.equal(
            planWinterWalk(
                'WinterFox',
                [home, trail[1], obstacle, ...trail.slice(3)],
                blocks,
                home,
                0,
            )?.points.length,
            2,
        );
    }
    assert.equal(
        planWinterWalk(
            'WinterFox',
            trail,
            blocks,
            home,
            0,
            trail[1].blocks[0].id,
        ),
        undefined,
    );
});

test('placed foxes stay apart on one strip even when their patrols launch at different times', () => {
    const left = stack(0, 0, 'Block_Snow', 'WinterFox');
    const right = stack(6, 0, 'Block_Snow', 'WinterFox');
    const lane = [
        left,
        ...[1, 2, 3, 4, 5].map((x) => stack(x, 0, 'Block_Snow')),
        right,
    ];
    const first = new Group();
    const second = new Group();
    for (const stagger of [0, 2.8]) {
        const leftWalk = planWinterWalk('WinterFox', lane, blocks, left, 1);
        const rightWalk = planWinterWalk(
            'WinterFox',
            [...lane].reverse(),
            blocks,
            right,
            3,
        );
        assert.ok(leftWalk || rightWalk, 'the strip stays in use');
        for (let frame = 0; frame < 440; frame++) {
            const age = frame / 20;
            if (leftWalk) walkWinterAnimal(first, leftWalk, age);
            else poseWinterAnimal(first, 'WinterFox', age, false);
            const rightAge = Math.max(0, age - stagger);
            if (rightWalk) walkWinterAnimal(second, rightWalk, rightAge);
            else {
                poseWinterAnimal(second, 'WinterFox', rightAge, false);
                second.position.add(right.position);
            }
            assert.ok(first.position.distanceTo(second.position) >= 0.85);
        }
    }
});

test('gift approaches use a clear adjacent tile, ignore the log figure and leave the box unchanged', () => {
    for (const colour of [
        'BlueWhite',
        'GoldRed',
        'PurpleSilver',
        'GreenGold',
        'RedWhite',
        'WhiteGreen',
    ]) {
        const home = stack(0, 0, 'Block_Snow', 'WinterReindeer');
        const gift = stack(3, 0, 'Block_Snow', `GiftBox_${colour}`);
        const garden = [
            home,
            stack(1, 0, 'Block_Snow'),
            stack(2, 0, 'Block_Snow'),
            gift,
            stack(0, 1, 'Block_Snow', 'WinterLogReindeer'),
        ];
        const before = JSON.stringify(garden);
        const walk = planWinterWalk('WinterReindeer', garden, blocks, home, 0);
        assert.ok(walk);
        assert.equal(walk.points.at(-1)?.x, 2);
        assert.equal(walk.look, Math.PI / 2);
        assert.equal(JSON.stringify(garden), before);
        assert.equal(
            planWinterWalk(
                'WinterReindeer',
                garden,
                blocks,
                home,
                0,
                gift.blocks[1].id,
            ),
            undefined,
        );
    }
});

test('a rotated log changes the stoat cover while blocked timber remains out of the route', () => {
    const home = stack(0, 0, 'Block_Snow', 'WinterStoat');
    const log = stack(3, 1, 'Block_Snow', 'FallenLog');
    const garden = [
        home,
        stack(-1, 0, 'Block_Snow', 'WinterSnowBorder'),
        stack(1, 0, 'Block_Snow'),
        stack(2, 0, 'Block_Snow'),
        stack(3, 0, 'Block_Snow'),
        stack(4, 0, 'Block_Snow'),
        log,
    ];
    const run = planWinterWalk('WinterStoat', garden, blocks, home, 0);
    assert.equal(run?.points.at(-1)?.x, 3);
    home.position.x = 5;
    log.blocks[1].rotation = 1;
    const turn = planWinterWalk('WinterStoat', garden, blocks, home, 0);
    assert.equal(turn?.points.at(-1)?.x, 3);
    log.blocks[1].rotation = 0;
    assert.equal(
        planWinterWalk('WinterStoat', garden, blocks, home, 0)?.points.at(-1)
            ?.x,
        4,
    );
});

test('a stoat bounds a quarter tile, tucks its soles in flight and rolls them over the print anchors', async () => {
    const home = stack(0, 0, 'Block_Snow', 'WinterStoat');
    const garden = [
        home,
        stack(0, 1, 'Block_Snow'),
        stack(0, 2, 'Block_Snow'),
        stack(1, 2, 'Block_Snow'),
        stack(2, 2, 'Block_Snow', 'WinterSnowBorder'),
    ];
    const walk = planWinterWalk('WinterStoat', garden, blocks, home, 0);
    assert.ok(walk);
    assert.equal(walk.points.length, 4);
    const actor = new Group();
    const rig = createWinterRig(
        await loadRig('WinterStoat'),
        'WinterStoat',
        'winter',
    );
    actor.add(rig.scene);
    const feet = ['LegFL', 'LegFR', 'LegBL', 'LegBR'].map((name) =>
        mesh(rig.scene, `WinterStoat_${name}`),
    );
    const sides = feet.map((foot) => Math.sign(foot.position.x));
    const time = stoatBound.lead + 0.4;
    const first = walkWinterAnimal(actor, walk, time);
    const start = actor.position.clone();
    const next = walkWinterAnimal(actor, walk, time + 1 / 6);
    assert.ok(Math.abs(start.distanceTo(actor.position) - 0.25) < 1e-8);
    assert.ok(Math.abs(next.stride - first.stride - 2 * Math.PI) < 1e-8);
    const anchors = feet.map((): Vector3 | undefined => undefined);
    const end =
        stoatBound.lead + walk.duration + walk.pause + walk.returnDuration;
    let plantedFrames = 0;
    let plantedAtTurn = false;
    let roundedTurn = false;
    let flightFrames = 0;
    let lowest = 0;
    for (let t = stoatBound.lead; t < end; t += 0.002) {
        const motion = walkWinterAnimal(actor, walk, t);
        rig.pose(t, motion);
        const { stoat } = motion;
        actor.updateMatrixWorld(true);
        for (const foot of feet)
            lowest = Math.min(
                lowest,
                new Box3().setFromObject(foot, true).min.y - actor.position.y,
            );
        if (stoat && !stoat.returning && Math.abs(stoat.distance - 2) < 0.003) {
            assert.ok(actor.position.x > 0.09 && actor.position.z < 1.91);
            roundedTurn = true;
        }
        feet.forEach((foot, index) => {
            if (!stoat || stoat.distance === 0) {
                anchors[index] = undefined;
                return;
            }
            const front = index < 2;
            const pair = front ? stoat.front : stoat.hind;
            const sole = foot.localToWorld(
                new Vector3(0, -stoatBound.legLength, stoatBound.soleForward),
            );
            if (stoat.bodyLift > 0.015) {
                assert.ok(sole.y - actor.position.y >= stoat.bodyLift - 1e-8);
                flightFrames++;
            }
            if (pair.lift > 0) {
                anchors[index] = undefined;
                return;
            }
            const step = Math.round(
                (stoat.distance - stoatStanceCenter(0, front)) /
                    stoatBound.stride,
            );
            const print = stoatPawPair(
                walk,
                stoat.returning,
                stoatStanceCenter(step, front),
                front,
            );
            const side = (sides[index] * stoatBound.pawSpacing) / 2;
            // The paw rolls over the heel or the toe of its sole, and that
            // end stays put on the print.
            const rolled = Math.sign(pair.pitch) * stoatBound.soleHalfLength;
            const edge = foot.localToWorld(
                new Vector3(
                    0,
                    -stoatBound.legLength,
                    stoatBound.soleForward + rolled,
                ),
            );
            const contact = new Vector3(
                print.x + side * Math.cos(print.yaw),
                print.y,
                print.z - side * Math.sin(print.yaw),
            );
            assert.ok(
                edge.distanceTo(
                    new Vector3(
                        contact.x + rolled * Math.sin(print.yaw),
                        contact.y,
                        contact.z + rolled * Math.cos(print.yaw),
                    ),
                ) < 1e-8,
            );
            const anchor = anchors[index];
            if (anchor) {
                assert.ok(contact.distanceTo(anchor) < 1e-8);
                plantedFrames++;
                if (!stoat.returning && Math.abs(stoat.distance - 2) < 0.15)
                    plantedAtTurn = true;
            }
            anchors[index] = contact;
        });
    }
    // No part of a paw tips into the ground, landing or pushing off.
    assert.ok(lowest > -0.001, `lowest paw point ${lowest}`);
    assert.ok(roundedTurn && plantedAtTurn);
    assert.ok(plantedFrames > 100 && flightFrames > 100);
});

test('the dawn visitor approaches from pines and bounds back on the same supported cells', () => {
    assert.equal(isWinterDawn(0.2), true);
    assert.equal(isWinterDawn(0.5), false);
    const pine = stack(0, 0, 'Block_Grass', 'Pine');
    const garden = [
        pine,
        stack(1, 0, 'Block_Grass'),
        stack(2, 0, 'Block_Grass'),
        stack(3, 0, 'Block_Grass'),
    ];
    const walk = planWinterWalk('WinterRoeDeer', garden, blocks, undefined, 0);
    assert.ok(walk);
    const actor = new Group();
    const motion = walkWinterAnimal(
        actor,
        walk,
        0.85 + walk.duration + walk.pause + walk.returnDuration / 4,
    );
    assert.ok(motion.bound > 0.95 && actor.position.y > 0.6);
    garden[2].blocks.push({ name: 'Fence', rotation: 0, id: 'blocker' });
    assert.equal(
        planWinterWalk('WinterRoeDeer', garden, blocks, undefined, 0),
        undefined,
    );
});

test('robin visits three separate supports and releases each, while an owl only turns its head toward a passing gardener', async () => {
    const garden = [
        stack(0, 0, 'Block_Grass', 'BirdFeeder'),
        stack(1, 0, 'Block_Grass', 'WinterHollyPot'),
        stack(4, 0, 'Block_Grass', 'Fence'),
    ];
    const perches = winterPerches(garden, blocks, false);
    assert.equal(perches.length, 3);
    const world = createFaunaWorld({ publishDebugEntries: () => {} });
    const actor = new Group();
    const flight = createWinterFlight(perches, [], world, 'robin');
    const landed = new Set<number>();
    let airborne = false,
        away = false;
    for (let i = 0; i < 250; i++) {
        const sample = flight(actor, i / 10, false);
        if (sample === 'away') {
            away = true;
            continue;
        }
        assert.ok(sample);
        if (sample.flight > 0.92) airborne = true;
        for (const target of perches) {
            if (actor.position.distanceTo(target.position) < 0.0001)
                landed.add(target.position.x);
        }
    }
    assert.deepEqual([...landed], [0, 1, 4]);
    assert.ok(airborne && away);
    const rig = createWinterRig(
        await loadRig('WinterOwl'),
        'WinterOwl',
        'winter',
    );
    const feet = mesh(rig.scene, 'WinterOwl_LegFL');
    const rest = feet.position.clone();
    const gaze = owlGaze(new Vector3(), 0, { x: 1, z: -1 });
    rig.pose(2.4, { gaze });
    assert.equal(mesh(rig.scene, 'WinterOwl_Head').rotation.y, 1.36);
    assert.ok(feet.position.equals(rest) && feet.rotation.x === 0);
    assert.equal(owlGaze(new Vector3(), 0, { x: 10, z: 0 }), undefined);
    world.dispose();
});

test('a woodpecker climbs a raised trunk in steps and taps without shifting its feet', async () => {
    const tree = stack(2, 1, 'Block_Grass', 'Block_Snow', 'Tree');
    const targets = winterPerches([tree], blocks, false, 'WinterWoodpecker');
    assert.equal(targets.length, 1);
    const world = createFaunaWorld({ publishDebugEntries: () => {} });
    const flight = createWinterFlight(targets, [], world, 'pecker');
    const actor = new Group();
    actor.scale.setScalar(winterAnimalModelScales.WinterWoodpecker);
    flight(actor, 0, false);
    flight(actor, 1.15, false);
    const base = actor.position.y;
    assert.ok(Math.abs(base - 0.99) < 0.001);
    flight(actor, 4.9, false);
    assert.ok(Math.abs(actor.position.y - base - 0.36) < 0.001);
    const rig = createWinterRig(
        await loadRig('WinterWoodpecker'),
        'WinterWoodpecker',
        'winter',
    );
    const head = mesh(rig.scene, 'WinterWoodpecker_Head');
    const feet = mesh(rig.scene, 'WinterWoodpecker_LegFL');
    rig.pose(0, { climb: true });
    const first = head.rotation.x;
    const planted = feet.position.clone();
    rig.pose(0.15, { climb: true });
    assert.ok(head.rotation.x - first > 0.5);
    assert.ok(feet.position.equals(planted));
    assert.deepEqual(
        winterPerches(
            [tree],
            blocks,
            false,
            'WinterWoodpecker',
            tree.blocks[2].id,
        ),
        [],
    );
    world.dispose();
});

test('both woodpecker feet reach the rendered bark at every climbing height and rotation', async () => {
    const bird = await loadRig('WinterWoodpecker');
    const rig = createWinterRig(bird, 'WinterWoodpecker', 'winter');
    const actor = new Group();
    actor.add(rig.scene);
    actor.rotation.order = 'YXZ';
    actor.scale.setScalar(winterAnimalModelScales.WinterWoodpecker);
    const ray = new Raycaster();
    const vertex = new Vector3();

    for (const name of ['Tree', 'WinterHollowTree'] as const) {
        const source = await loadRig(name, true);
        const contacts = measureWoodpeckerContacts(bird, source, name);
        assert.ok(contacts);
        const contactsByTrunk: WoodpeckerContacts = { [name]: contacts };
        assert.equal(measureWoodpeckerContacts(bird, source, name), contacts);
        if (name === 'WinterHollowTree') {
            const narrowerBark = source.clone(true);
            narrowerBark.position.z += 0.025;
            const measured = measureWoodpeckerContacts(
                bird,
                narrowerBark,
                name,
            );
            assert.ok(measured);
            for (const [step, contact] of measured.entries())
                assert.ok(contact.inset - contacts[step].inset > 0.014);
        }
        const trunk = new Group();
        if (name === 'Tree') {
            const bark = mesh(source, 'Tree_1_1');
            trunk.add(new Mesh(bark.geometry, bark.material));
            trunk.position.y = 0.5;
            trunk.scale.set(...treeEntityScale);
        } else {
            trunk.add(source);
        }
        for (let rotation = 0; rotation < 4; rotation++) {
            const support = stack(0, 0, name);
            support.blocks[0].rotation = rotation;
            trunk.rotation.y = (rotation * Math.PI) / 2;
            trunk.updateMatrixWorld(true);
            const perches = winterPerches(
                [support],
                blocks,
                false,
                'WinterWoodpecker',
            );
            const world = createFaunaWorld({ publishDebugEntries: () => {} });
            const visit = createWinterFlight(perches, [], world, 'woodpecker');
            const yaw = perches[0].yaw;
            const inward = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
            visit(actor, 0, false);
            for (const age of [1.12, 1.65, 2.82, 4.9]) {
                const motion: ReturnType<typeof visit> = visit(
                    actor,
                    age,
                    false,
                    age,
                    contactsByTrunk,
                );
                assert.ok(motion && motion !== 'away');
                rig.pose(age, motion);
                actor.updateMatrixWorld(true);
                for (const leg of ['LegFL', 'LegFR']) {
                    const foot = mesh(rig.scene, `WinterWoodpecker_${leg}`);
                    const positions = foot.geometry.getAttribute('position');
                    let clearance = Infinity;
                    for (let i = 0; i < positions.count; i++) {
                        vertex
                            .fromBufferAttribute(positions, i)
                            .applyMatrix4(foot.matrixWorld);
                        ray.set(vertex.addScaledVector(inward, -1), inward);
                        const hit = ray.intersectObject(trunk)[0];
                        if (hit)
                            clearance = Math.min(clearance, hit.distance - 1);
                    }
                    assert.ok(
                        Math.abs(clearance) < 0.012,
                        `${name} ${rotation} ${age} ${leg}: ${clearance}`,
                    );
                }
            }
            world.dispose();
        }
    }
});

test('two arrivals reserve different perches, release on removal, and stay still with reduced motion', () => {
    const world = createFaunaWorld({ publishDebugEntries: () => {} });
    const garden = [
        stack(0, 0, 'Block_Grass', 'WinterHollyPot'),
        stack(3, 0, 'Block_Grass', 'BirdFeeder'),
    ];
    const perches = winterPerches(garden, blocks, false);
    const a = new Group(),
        b = new Group();
    const first = createWinterFlight(perches, [], world, 'first');
    const second = createWinterFlight(perches, [], world, 'second');
    first(a, 0, false);
    second(b, 0, false);
    assert.equal(
        new Set(world.getDebugEntries().map((entry) => entry.targetId)).size,
        2,
    );
    first(a, 1.3, true);
    second(b, 1.3, true);
    const position = a.position.clone();
    first(a, 40, true);
    assert.ok(a.position.equals(position));
    assert.ok(a.position.distanceTo(b.position) > 2);
    world.removeActor('first');
    world.removeActor('second');
    assert.equal(world.getStats().actorCount, 0);
    const remount = createWinterFlight(perches, [], world, 'first');
    remount(a, 0, true);
    assert.ok(a.position.equals(position));
    world.removeActor('first');
    world.dispose();
});

test('a lifted robin releases its only perch and replans after placement or cancellation', () => {
    const world = createFaunaWorld({ publishDebugEntries: () => {} });
    const perches = winterPerches([stack(0, 0, 'BirdFeeder')], blocks, false);
    const first = createWinterFlight(perches, [], world, 'first');
    const second = createWinterFlight(perches, [], world, 'second');
    const a = new Group();
    const b = new Group();
    first(a, 0, false);
    first(a, 1.2, false);
    world.reportPresence({
        id: 'first',
        behavior: 'perch',
        species: 'WinterRobin',
        position: a.position,
        updatedAt: 1.2,
    });
    assert.equal(second(b, 1.2, false), undefined);

    first.release();
    assert.equal(world.hasActor('first'), false);
    assert.ok(second(b, 1.6, false));
    assert.deepEqual(
        world.getDebugEntries().map(({ id }) => id),
        ['second'],
    );
    assert.equal(first(a, 0, false, 1.7), undefined);

    second.release();
    const next = first(a, 0.3, false, 2);
    assert.ok(next && next !== 'away' && next.flight === 1);
    assert.deepEqual(
        world.getDebugEntries().map(({ id }) => id),
        ['first'],
    );
    world.dispose();
});

test('the eight rigs restore their unposed transforms for fixed scenes and previews', async () => {
    for (const species of [
        'WinterFox',
        'WinterRoeDeer',
        'WinterRobin',
        'WinterOwl',
        'WinterWoodpecker',
        'WinterPenguin',
        'WinterStoat',
        'WinterReindeer',
    ] as const) {
        const source = await loadRig(species);
        const rig = createWinterRig(source, species, 'winter');
        const foot = mesh(rig.scene, `${species}_LegFL`);
        const body = mesh(rig.scene, `${species}_Body`);
        const planted = foot.getWorldPosition(new Vector3());
        rig.pose(0.9, {}, 0);
        assert.ok(body.scale.y > 1.02, species);
        assert.ok(
            foot.getWorldPosition(new Vector3()).equals(planted),
            species,
        );
        rig.pose(0.9, {}, 0.5);
        assert.ok(body.scale.y < 0.98, species);
        rig.pose(2.4, {
            stride: 1,
            moving: true,
            flight: 0.85,
            rest: 0.91,
            dive: 0.82,
        });
        rig.reset();
        rig.scene.traverse((part) => {
            if (!(part instanceof Mesh)) return;
            const authored = mesh(source, part.name);
            assert.ok(part.position.equals(authored.position));
            assert.ok(part.quaternion.angleTo(authored.quaternion) < 0.0001);
            assert.ok(part.scale.equals(authored.scale));
            assert.equal(part.geometry, authored.geometry);
            assert.equal(part.material, authored.material);
        });
    }
});

test('placed birds stay away throughout departure cooldown and distinguish a blocked destination', () => {
    for (const species of [
        'WinterRobin',
        'WinterOwl',
        'WinterWoodpecker',
    ] as const) {
        const world = createFaunaWorld({ publishDebugEntries: () => {} });
        const night = species === 'WinterOwl';
        const support = species === 'WinterWoodpecker' ? 'Tree' : 'WhiteFence';
        const targets = winterPerches(
            [stack(3, 2, 'Block_Grass', support)],
            blocks,
            night,
            species,
        );
        const actor = new Group();
        actor.scale.setScalar(winterAnimalModelScales[species]);
        const route = createWinterFlight(targets, [], world, species);
        const duration = night ? 7.4 : 5.2;
        route(actor, 0, false);
        const leaving = route(actor, duration + 0.9, false);
        assert.ok(leaving && leaving !== 'away' && leaving.flight > 0.8);
        world.reportPresence({
            id: 'other',
            behavior: 'perch',
            species: 'Bird',
            position: targets[0].position,
            updatedAt: duration + 1,
        });
        for (const offset of [1.1, 1.3, 1.9, 2.4, 2.99]) {
            assert.equal(route(actor, duration + offset, false), 'away');
            assert.equal(world.hasActor(species), false);
        }
        assert.equal(route(actor, duration + 3.01, false), undefined);
        world.removeActor('other');
        const arrival = route(actor, duration + 3.4, false);
        assert.ok(arrival && arrival !== 'away' && arrival.flight === 1);
        assert.equal(arrival.appearance, 0);
        assert.equal(actor.scale.x, winterAnimalModelScales[species]);
        assert.ok(actor.position.equals(targets[0].approach));
        assert.ok(world.hasActor(species));
        world.dispose();
    }
});

test('robin and owl feet rest on the shoulders of a raised white picket in each rotation', async () => {
    for (const species of ['WinterRobin', 'WinterOwl'] as const) {
        const source = await loadRig(species);
        const actor = new Group();
        actor.scale.setScalar(winterAnimalModelScales[species]);
        actor.add(source);
        const night = species === 'WinterOwl';
        const support = stack(0, 0, 'Block_Grass', 'Block_Snow', 'WhiteFence');
        const world = createFaunaWorld({ publishDebugEntries: () => {} });
        for (let turn = 0; turn < 4; turn++) {
            support.blocks[2].rotation = turn;
            const targets = winterPerches([support], blocks, night, species);
            const flight = createWinterFlight(targets, [], world, species);
            flight(actor, 0, true);
            actor.updateMatrixWorld(true);
            const shoulderY = 0.8 + (night ? 0.665 : 0.705);
            for (const foot of ['LegFL', 'LegFR']) {
                const bottom = new Box3().setFromObject(
                    mesh(source, `${species}_${foot}`),
                    true,
                ).min.y;
                assert.ok(
                    Math.abs(bottom - shoulderY) < 0.002,
                    `${species} ${foot} at ${bottom}`,
                );
            }
            world.removeActor(species);
        }
        world.dispose();
    }
});

test('all four walking rigs stay grounded through changes of stride, crouching and settling', async () => {
    for (const species of [
        'WinterFox',
        'WinterStoat',
        'WinterReindeer',
        'WinterRoeDeer',
    ] as const) {
        const actor = new Group();
        const rig = createWinterRig(await loadRig(species), species, 'winter');
        actor.add(rig.scene);
        const walk = {
            species,
            points: [new Vector3(), new Vector3(0, 0, 1), new Vector3(0, 0, 2)],
            heading: 0,
            look: 0,
            pause: 4,
            duration: 2,
            returnDuration: 2,
        };
        const bounds = new Box3();
        for (let i = 0; i < 360; i++) {
            const t = i / 30;
            const motion = walkWinterAnimal(actor, walk, t);
            rig.pose(t, motion);
            bounds.setFromObject(actor, true);
            if (!motion.bound)
                assert.ok(
                    Math.abs(bounds.min.y) < 0.009,
                    `${species} ground contact ${bounds.min.y} at ${t}`,
                );
            assert.ok(
                bounds.min.z >= -0.5 &&
                    bounds.max.z <= 2.5 &&
                    bounds.min.x >= -0.5 &&
                    bounds.max.x <= 0.5,
                species,
            );
        }
    }
});

test('the dawn visitor avoids a fox patrol before either actor leaves home', () => {
    const fox = stack(-2, -2, 'Block_Snow', 'WinterFox');
    const lane = (x: number) => [
        stack(x, 2, 'Block_Snow', 'Pine'),
        stack(x, 1, 'Block_Snow'),
        stack(x, 0, 'Block_Snow'),
        stack(x, -1, 'Block_Snow'),
    ];
    const shared = [fox, ...lane(-2)];
    assert.equal(
        planWinterWalk('WinterFox', shared, blocks, fox, 0)?.points.length,
        4,
    );
    assert.equal(
        planWinterWalk('WinterRoeDeer', shared, blocks, undefined, 0),
        undefined,
    );
    const open = [...shared, ...lane(0)];
    const deer = planWinterWalk('WinterRoeDeer', open, blocks, undefined, 0);
    assert.deepEqual(
        deer?.points.map((point) => point.x),
        [0, 0, 0],
    );
    const moved = planWinterWalk(
        'WinterRoeDeer',
        shared,
        blocks,
        undefined,
        0,
        fox.blocks[1].id,
    );
    assert.ok(moved?.points.every((point) => point.x === -2));
});

test('the hollow frames an evening peek then the owl lands on the cut branch through every rotation', async () => {
    const world = createFaunaWorld({ publishDebugEntries: () => {} });
    const tree = stack(-2, 3, 'Block_Grass', 'Block_Snow', 'WinterHollowTree');
    const actor = new Group();
    actor.scale.setScalar(winterAnimalModelScales.WinterOwl);
    const rig = createWinterRig(
        await loadRig('WinterOwl'),
        'WinterOwl',
        'winter',
    );
    actor.add(rig.scene);
    const branch = [
        [0.372, 0.253],
        [0.253, -0.372],
        [-0.372, -0.253],
        [-0.253, 0.372],
    ];
    const facing = [
        [0, 1],
        [1, 0],
        [0, -1],
        [-1, 0],
    ];
    const id = 'owl';
    for (let i = 0; i < 4; i++) {
        tree.blocks[2].rotation = i;
        const [dx, dz] = facing[i];
        const perches = winterPerches([tree], blocks, true);
        const [{ lookout, position }] = perches;
        assert.ok(lookout);
        assert.ok(
            lookout.distanceTo(
                new Vector3(-2 + dx * 0.239, 1.65, 3 + dz * 0.239),
            ) < 0.0001,
        );
        assert.ok(
            position.distanceTo(
                new Vector3(-2 + branch[i][0], 1.43, 3 + branch[i][1]),
            ) < 0.0001,
        );
        const visit = createWinterFlight(perches, [], world, id);
        visit(actor, 0, false);
        const peek = visit(actor, 0.9, false);
        assert.ok(peek && peek !== 'away');
        rig.pose(0.9, peek);
        const eyes = mesh(rig.scene, 'WinterOwl_EyeL')
            .getWorldPosition(new Vector3())
            .lerp(
                mesh(rig.scene, 'WinterOwl_EyeR').getWorldPosition(
                    new Vector3(),
                ),
                0.5,
            );
        assert.ok(Math.abs(eyes.y - lookout.y) < 0.02);
        const offset = eyes.sub(lookout);
        assert.ok(
            offset.length() < 0.065 && offset.dot(new Vector3(dx, 0, dz)) > 0,
        );
        const hop = visit(actor, 1.67, false);
        assert.ok(
            hop &&
                hop !== 'away' &&
                hop.flight > 0.6 &&
                actor.position.y > position.y,
        );
        visit(actor, 2.1, false);
        assert.ok(actor.position.equals(position));
        visit(actor, 0, true);
        assert.ok(actor.position.equals(position));
        world.removeActor(id);
        world.reportPresence({
            id: 'another',
            species: 'Bird',
            position: lookout,
            updatedAt: 0,
            behavior: 'idle',
        });
        assert.equal(chooseWinterPerch(perches, 0, world, id), undefined);
        world.removeActor('another');
        const obstruction = stack(
            -2 + dx,
            3 + dz,
            'Block_Snow',
            'Block_Snow',
            'WinterHollowTree',
        );
        assert.equal(
            winterPerches([tree, obstruction], blocks, true).some(
                (p) => p.blockId === tree.blocks[2].id,
            ),
            false,
        );
    }
    assert.equal(
        winterPerches([tree], blocks, true, 'WinterOwl', tree.blocks[2].id)
            .length,
        0,
    );
    world.dispose();
});
