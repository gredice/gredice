import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Vector3 } from 'three';
import { planWinterLeg, walkWinterAnimal } from '../entities/winterWalk';
import { getLocalSandboxBlockData } from '../localSandboxBlockData';
import type { GardenStack } from '../types/Stack';
import { LocalSnowCoverField } from './localSnowCover';
import {
    createSnowStride,
    createSnowTrackSurfaceReader,
    createSnowTracks,
    hasSnowTrackSurface,
    reducedSnowTrackLimit,
    type SnowContact,
    snowTrackLimit,
    snowTrackSurfaces,
} from './snowTrackState';

const data = getLocalSandboxBlockData();
function tile(name: string, x = 0, rotation = 0): GardenStack {
    return {
        blocks: [{ id: `${name}-${x}`, name, rotation }],
        position: { x, y: 0, z: 0 },
    };
}
const snow = tile('Block_Snow');
const ground = snowTrackSurfaces([snow, tile('Block_Snow', 1)], data);
const boot: SnowContact = { x: 0, z: 0, y: 0.4, dx: 1, dz: 0, kind: 'boot' };
const clear = { cover: 0, snowfall: 0 };

test('ground contacts follow stride, alternate feet and turn with the walker', () => {
    const contacts: SnowContact[] = [];
    const step = createSnowStride('boot', (contact) => contacts.push(contact));
    const start = { x: 0, y: 0, z: 0, grounded: true, time: 0 };
    step(start);
    step({ ...start, x: 0.42, time: 0.1 });
    step({ ...start, x: 0.42, z: 0.42, time: 0.2 });
    const [first, second] = contacts;
    assert.ok(first && first.dx === 1 && first.z < 0);
    assert.ok(second && second.dz === 1 && second.x < 0.42);
    step({ ...start, x: 0.42, z: 0.42, time: 0.3 });
    step({ ...start, x: 0.9, z: 0.42, time: 0.4, grounded: false });
    step({ ...start, x: 1.4, z: 0.42, time: 0.5 });
    step({ ...start, x: 6, z: 0.42, time: 0.6 });
    assert.equal(contacts.length, 2);
    const paw = createSnowStride('paw', (contact) => contacts.push(contact));
    paw(start);
    paw({ ...start, x: 0.23, time: 0.1 });
    assert.equal(contacts.at(-1)?.kind, 'paw');
});

test('bare grass and lake ice reject tracks, covered grass thaws and ramps orient the sole', () => {
    const cells = snowTrackSurfaces(
        [
            tile('Block_Grass'),
            tile('WinterLakeIce', 1),
            tile('Block_Snow_Angle', 2, 1),
        ],
        data,
    );
    const tracks = createSnowTracks(snowTrackLimit);
    tracks.place(boot, cells, clear);
    tracks.place({ ...boot, x: 1 }, cells, { cover: 1, snowfall: 1 });
    assert.equal(tracks.marks.length, 0);
    tracks.place(boot, cells, { cover: 1, snowfall: 0 });
    assert.equal(tracks.marks.length, 1);
    tracks.advance(0.1, cells, clear);
    assert.equal(tracks.marks.length, 0);
    tracks.place({ ...boot, x: 2, y: 0.2 }, cells, clear);
    const mark = tracks.marks[0];
    assert.ok(mark && Math.abs(mark.riseZ + 0.4) < 1e-6);
    assert.ok(mark.top > 0.2 && mark.top < 0.21);
});

test('shared trails stay bounded and retire on support replacement', () => {
    for (const limit of [reducedSnowTrackLimit, snowTrackLimit]) {
        const tracks = createSnowTracks(limit);
        for (let i = 0; i < 1000; i++) {
            tracks.place(
                { ...boot, kind: i % 2 ? 'paw' : 'boot' },
                ground,
                clear,
            );
        }
        assert.equal(tracks.marks.length, limit);
        const replacement = tile('Block_Snow');
        replacement.blocks[0].id = 'replacement';
        tracks.advance(0.01, snowTrackSurfaces([replacement], data), clear);
        assert.equal(tracks.marks.length, 0);
    }
});

test('a print on snow steps stays on one tread and never bridges the riser', () => {
    const cells = snowTrackSurfaces([tile('WinterSnowSteps')], data);
    const tracks = createSnowTracks(snowTrackLimit);
    tracks.place(boot, cells, clear);
    assert.equal(tracks.marks.length, 0);
    tracks.place({ ...boot, x: -0.25, y: 0.2 }, cells, clear);
    tracks.place({ ...boot, x: 0.25 }, cells, clear);
    assert.equal(tracks.marks.length, 2);
    assert.ok(
        tracks.marks.every((mark) => mark.riseX === 0 && mark.riseZ === 0),
    );
    assert.ok(tracks.marks[0].top < tracks.marks[1].top);
});

test('a fox on packed snow leaves paw prints as it walks and stops stamping at rest', () => {
    const stack = tile('WinterSledTrack');
    stack.blocks.push({ name: 'WinterFox', rotation: 0, id: 'fox' });
    assert.ok(hasSnowTrackSurface([stack]));
    assert.ok(!hasSnowTrackSurface([tile('WinterLakeIce')]));
    const cells = snowTrackSurfaces([stack], data);
    const tracks = createSnowTracks(snowTrackLimit);
    const step = createSnowStride('paw', (contact) =>
        tracks.place(contact, cells, clear),
    );
    const actor = new Group();
    const walk = planWinterLeg(
        'WinterFox',
        [new Vector3(0, 0.4, -0.4), new Vector3(0, 0.4, 0.4)],
        0,
    );
    let walking = 0;
    for (let frame = 0; frame < 180; frame++) {
        const time = frame / 30;
        walkWinterAnimal(actor, walk, time);
        step({
            x: actor.position.x,
            y: 0.4,
            z: actor.position.z,
            time,
            grounded: true,
        });
        if (time === 4) walking = tracks.marks.length;
    }
    assert.ok(walking >= 2);
    assert.equal(tracks.marks.length, walking);
    assert.ok(tracks.marks.every((mark) => mark.kind === 'paw'));
    tracks.advance(23, cells, clear);
    assert.equal(tracks.marks.length, 0);
    assert.equal(stack.blocks[0].name, 'WinterSledTrack');
});

test('new snowfall fills older prints first and stops accelerating expiry when it ends', () => {
    const tracks = createSnowTracks(snowTrackLimit);
    tracks.place(boot, ground, clear);
    tracks.advance(3, ground, { cover: 1, snowfall: 1 });
    tracks.place({ ...boot, x: 1 }, ground, clear);
    tracks.advance(3, ground, clear);
    assert.equal(tracks.marks.length, 2);
    tracks.advance(2, ground, { cover: 1, snowfall: 1 });
    assert.equal(tracks.marks.length, 1);
    assert.equal(tracks.marks[0]?.x, 1);
    assert.equal(tracks.marks[0]?.age, 5);
    tracks.advance(23, ground, clear);
    assert.equal(tracks.marks.length, 0);
});

test('magic snow fills prints only within its patch and overlapping snowfall counts once', () => {
    const tracks = createSnowTracks(snowTrackLimit);
    const local = new LocalSnowCoverField();
    const patch = snowTrackSurfaces(
        [tile('Block_Snow_Falling'), tile('WinterSledTrack', 1)],
        data,
    );
    const owner = {};
    local.setAreas(
        owner,
        [{ key: 'patch', x: 0, z: 0, halfWidth: 0.5, halfDepth: 0.5 }],
        { immediate: true },
    );
    tracks.place(boot, patch, clear);
    tracks.place({ ...boot, x: 1 }, patch, clear);
    tracks.advance(3, patch, { ...clear, local, snowfall: 1 });
    assert.equal(tracks.marks.length, 2);
    assert.equal(tracks.marks[0]?.remaining, tracks.marks[1]?.remaining);
    tracks.advance(2.1, patch, { ...clear, local });
    assert.equal(tracks.marks.length, 1);
    assert.equal(tracks.marks[0]?.x, 1);
    local.setAreas(owner, []);
    assert.ok(local.resolveCover(0, 0) > 0);
    const [remaining] = tracks.marks;
    const before = remaining.remaining;
    tracks.advance(0.1, snowTrackSurfaces([tile('WinterSledTrack', 1)], data), {
        ...clear,
        local,
    });
    assert.ok(before - remaining.remaining < 0.01);
    tracks.advance(0.1, snowTrackSurfaces([], data), clear);
    assert.equal(tracks.marks.length, 0);
});

test('a snow-covered rotated grass ramp and sand corner take prints until thaw', () => {
    const surfaces = snowTrackSurfaces(
        [tile('Block_Grass_Angle', 0, 1), tile('Block_Sand_Corner', 1)],
        data,
    );
    const tracks = createSnowTracks(snowTrackLimit);
    const covered = { cover: 1, snowfall: 0 };
    tracks.place({ ...boot, y: 0.2 }, surfaces, clear);
    assert.equal(tracks.marks.length, 0);
    tracks.place({ ...boot, y: 0.2 }, surfaces, covered);
    tracks.place({ ...boot, x: 0.75, y: 0.1 }, surfaces, covered);
    assert.equal(tracks.marks.length, 2);
    assert.ok(Math.abs(tracks.marks[0].riseZ + 0.4) < 1e-6);
    assert.ok(Math.abs(tracks.marks[1].riseX - 0.4) < 1e-6);
    tracks.advance(0.1, surfaces, clear);
    assert.equal(tracks.marks.length, 0);
});

test('boot and paw bounds reject risers, unsupported edges, bare ground and ice', () => {
    const tracks = createSnowTracks(snowTrackLimit);
    const stairs = snowTrackSurfaces([tile('WinterSnowSteps')], data);
    tracks.place({ ...boot, x: 0.1 }, stairs, clear);
    tracks.place({ ...boot, x: -0.1, y: 0.2 }, stairs, clear);
    tracks.place(
        { ...boot, x: 0.051, dx: 0, dz: 1, kind: 'paw' },
        stairs,
        clear,
    );
    for (const edge of [
        [],
        [tile('Block_Grass', 1)],
        [tile('WinterMagicIce', 1)],
    ]) {
        const cells = snowTrackSurfaces([snow, ...edge], data);
        tracks.place({ ...boot, x: 0.46 }, cells, clear);
        tracks.place({ ...boot, x: 0.46, kind: 'paw' }, cells, clear);
    }
    assert.equal(tracks.marks.length, 0);
    tracks.place({ ...boot, x: 0.46 }, ground, clear);
    tracks.place({ ...boot, x: 0.46, kind: 'paw' }, ground, clear);
    assert.equal(tracks.marks.length, 2);
    tracks.advance(0.1, snowTrackSurfaces([snow], data), clear);
    assert.equal(tracks.marks.length, 0);
});

test('lifting a neighbouring support retires the crossing boot and follows exact drag identity', () => {
    const read = createSnowTrackSurfaceReader(
        [snow, tile('Block_Snow', 1)],
        data,
    );
    const tracks = createSnowTracks(snowTrackLimit);
    const crossing = { ...boot, x: 0.46 };
    const target = {
        blockId: 'Block_Snow-1',
        blockIndex: 0,
        stackPosition: { x: 1, z: 0 },
        hoverHeight: 0.1,
    };
    tracks.place(crossing, read(undefined), clear);
    tracks.advance(0.1, read([{ ...target, blockIndex: 1 }]), clear);
    assert.equal(tracks.marks.length, 1);
    const lifted = read([target]);
    assert.equal(lifted, read([{ ...target, hoverHeight: 0.4 }]));
    tracks.advance(0.1, lifted, clear);
    assert.equal(tracks.marks.length, 0);
    tracks.place(crossing, lifted, clear);
    assert.equal(tracks.marks.length, 0);
    tracks.place(crossing, read(undefined), clear);
    assert.equal(tracks.marks.length, 1);
});

test('a carried magic source fills its new patch and leaves the old lying cover alone', () => {
    const magic = tile('Block_Snow_Falling');
    const read = createSnowTrackSurfaceReader(
        [magic, tile('Block_Snow', 1), tile('Block_Snow', 3)],
        data,
    );
    const local = new LocalSnowCoverField();
    local.setAreas(
        {},
        [{ key: 'patch', x: 0.5, z: 0, halfWidth: 1, halfDepth: 0.5 }],
        { immediate: true },
    );
    const tracks = createSnowTracks(snowTrackLimit);
    const before = read(undefined);
    for (const x of [0, 1, 3])
        tracks.place({ ...boot, x }, before, { ...clear, local });
    const lifted = read([
        {
            blockId: magic.blocks[0].id,
            blockIndex: 0,
            stackPosition: magic.position,
            hoverHeight: 0.1,
        },
    ]);
    tracks.advance(5.1, lifted, { ...clear, local }, { x: 3, z: 0 });
    assert.deepEqual(
        tracks.marks.map((mark) => mark.x),
        [1],
    );
    assert.equal(local.resolveCover(1, 0), 1);
    tracks.advance(5.1, read(undefined), { ...clear, local });
    assert.equal(tracks.marks.length, 0);
});

test('picking up the fox preserves its prints but lifting the supporting snow removes them', () => {
    const stack = tile('Block_Snow');
    stack.blocks.push({ id: 'fox', name: 'WinterFox', rotation: 0 });
    const read = createSnowTrackSurfaceReader([stack], data);
    const tracks = createSnowTracks(snowTrackLimit);
    const target = {
        blockId: 'fox',
        blockIndex: 1,
        stackPosition: stack.position,
        hoverHeight: 0.1,
    };
    tracks.place({ ...boot, kind: 'paw' }, read(undefined), clear);
    tracks.advance(0.1, read([target]), clear);
    assert.equal(tracks.marks.length, 1);
    tracks.advance(
        0.1,
        read([{ ...target, blockIndex: 0, blockId: stack.blocks[0].id }]),
        clear,
    );
    assert.equal(tracks.marks.length, 0);
});
