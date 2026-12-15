import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Box3, Group, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
    createWinterGarden,
    winterGardens,
} from '../arrangements/winterGardens';
import { getLocalSandboxBlockData } from '../localSandboxBlockData';
import type { Stack } from '../types/Stack';
import { createFaunaWorld } from './animals/faunaWorld';
import { createWinterBirdRoam } from './winterBirdRoam';
import {
    createWinterClaims,
    readWinterGround,
    type WinterClaims,
    winterCellKey,
    winterClaimsOf,
    winterTargetBeside,
} from './winterGround';
import { createWinterGroundRoam } from './winterGroundRoam';
import { createWinterRig } from './winterRig';
import {
    createActDeck,
    createWinterRandom,
    type WinterMoment,
    type WinterRoamSample,
    winterActs,
} from './winterRoutine';
import type { WinterWalker } from './winterWalk';
import {
    getWinterSpecies,
    isWinterBird,
    type WinterSpecies,
    winterAnimalModelScales,
    winterFlightObstacles,
    winterPerches,
} from './winterWildlife';

const blocks = getLocalSandboxBlockData();
const frame = 1 / 30;
const walkers: WinterWalker[] = [
    'WinterFox',
    'WinterRoeDeer',
    'WinterReindeer',
    'WinterStoat',
    'WinterPenguin',
];

function stack(x: number, z: number, ...names: string[]): Stack {
    return {
        position: new Vector3(x, 0, z),
        blocks: names.map((name, i) => ({
            name,
            id: `${x}:${z}:${i}`,
            rotation: 0,
        })),
    };
}

/** A square field of snow, except where another stack stands. */
function field(size: number, ...others: Stack[]) {
    const taken = new Set(
        others.map(({ position }) => winterCellKey(position)),
    );
    const stacks = [...others];
    for (let x = 0; x < size; x++)
        for (let z = 0; z < size; z++)
            if (!taken.has(`${x}:${z}`)) stacks.push(stack(x, z, 'Block_Snow'));
    return stacks;
}

/** One winter animal of a garden, wired up the way `WinterAnimal` does it. */
function place(
    stacks: Stack[],
    species: WinterSpecies,
    {
        world = createFaunaWorld({ publishDebugEntries: () => {} }),
        claims = winterClaimsOf(world),
        night = false,
        lifted,
        home = stacks.find(({ blocks: pile }) => pile.at(-1)?.name === species),
    }: {
        world?: ReturnType<typeof createFaunaWorld>;
        claims?: WinterClaims;
        night?: boolean;
        lifted?: string;
        home?: Stack;
    } = {},
) {
    const block = home?.blocks.at(-1);
    assert.ok(home && block);
    const id = `${species}:${block.id}`;
    const actor = new Group();
    actor.scale.setScalar(winterAnimalModelScales[species]);
    const read = (from: Stack[], at: Stack, without = lifted) => {
        const ground = readWinterGround(from, blocks, without);
        const top = ground.cells.get(winterCellKey(at.position));
        return {
            ground,
            claims,
            heading: (block.rotation * Math.PI) / 2,
            home: new Vector3(at.position.x, top?.y ?? 0.4, at.position.z),
        };
    };
    const garden = read(stacks, home);
    // The component puts the actor back on its home tile before every frame,
    // so a roam has to remember by itself where its animal is.
    const goHome = () => {
        actor.position.copy(garden.home);
        actor.rotation.set(0, garden.heading, 0, 'YXZ');
        return actor;
    };
    if (!isWinterBird(species)) {
        const roam = createWinterGroundRoam(species, id);
        roam.update(garden);
        return {
            species,
            id,
            actor,
            garden,
            release: roam.release,
            sample: (age: number, moment?: WinterMoment) =>
                roam.sample(goHome(), age, moment),
            edit: (next: Stack[], at = home, without?: string) =>
                roam.update(read(next, at, without)),
        };
    }
    const roam = createWinterBirdRoam(species, id, world);
    const bird = (from: Stack[], at: Stack, without = lifted) => ({
        ...read(from, at, without),
        night,
        perches: winterPerches(
            from,
            blocks,
            species === 'WinterOwl',
            species,
            without,
        ),
        obstacles: winterFlightObstacles(from, blocks),
    });
    roam.update(bird(stacks, home));
    return {
        species,
        id,
        actor,
        garden,
        release: roam.release,
        sample: (age: number, moment?: WinterMoment) =>
            roam.sample(goHome(), age, moment),
        edit: (next: Stack[], at = home, without?: string) =>
            roam.update(bird(next, at, without)),
    };
}
type Animal = ReturnType<typeof place>;

function play(
    animal: Animal,
    from: number,
    to: number,
    each: (sample: WinterRoamSample, age: number) => boolean | undefined,
    moment?: (age: number) => WinterMoment,
) {
    for (let i = Math.round(from / frame); i < to / frame; i++) {
        const age = i * frame;
        const sample = animal.sample(age, { now: age, ...moment?.(age) });
        assert.ok(sample);
        if (each(sample, age)) return age;
    }
    return undefined;
}

async function loadRig(species: WinterSpecies) {
    const bytes = readFileSync(
        new URL(
            `../../../../apps/garden/public/assets/models/${species}.glb`,
            import.meta.url,
        ),
    );
    const { scene } = await new GLTFLoader().parseAsync(
        Uint8Array.from(bytes).buffer,
        '',
    );
    return createWinterRig(scene, species, 'winter');
}

test('every animal of the winter gardens keeps moving, varies what it does and never jumps or meets another', () => {
    for (const { id } of winterGardens)
        for (const night of [false, true]) {
            const stacks = createWinterGarden(id);
            const world = createFaunaWorld({ publishDebugEntries: () => {} });
            const animals = stacks.flatMap((home) => {
                const species = getWinterSpecies(
                    home.blocks.at(-1)?.name ?? '',
                );
                if (!species) return [];
                const animal = place(stacks, species, { world, night, home });
                return [
                    {
                        animal,
                        last: undefined as Vector3 | undefined,
                        acts: new Set<string>(),
                        cells: new Set<string>(),
                        movedAt: 0,
                        rest: 0,
                    },
                ];
            });
            for (let i = 0; i < 600 / frame; i++) {
                const age = i * frame;
                for (const seen of animals) {
                    const { animal, last } = seen;
                    const { actor, garden, species } = animal;
                    const sample = animal.sample(age, { now: age });
                    assert.ok(sample);
                    const label = `${id} ${species} ${sample.behavior} at ${age.toFixed(2)}`;
                    if (sample.act) seen.acts.add(sample.behavior);
                    if (sample.moving || sample.flight) seen.movedAt = age;
                    seen.rest = Math.max(seen.rest, age - seen.movedAt);
                    const key = winterCellKey(actor.position);
                    seen.cells.add(key);
                    if (last && !sample.hidden)
                        assert.ok(
                            last.distanceTo(actor.position) < 0.24,
                            `${label} jumped`,
                        );
                    seen.last = sample.hidden
                        ? undefined
                        : actor.position.clone();
                    // A tunnel may lead under a log.
                    if (
                        ['graze', 'dig', 'lie', 'sleep'].includes(
                            sample.behavior,
                        )
                    )
                        assert.ok(!garden.ground.ice.has(key), label);
                    if (!isWinterBird(species) && !sample.hidden)
                        assert.ok(
                            garden.ground.cells.has(key),
                            `${label} off the ground at ${key}`,
                        );
                }
                const afoot = animals.filter(
                    ({ animal }) => !isWinterBird(animal.species),
                );
                for (const [n, { animal: a }] of afoot.entries())
                    for (const { animal: b } of afoot.slice(n + 1))
                        assert.ok(
                            a.actor.position.distanceTo(b.actor.position) > 0.6,
                            `${id}: ${a.id} met ${b.id} at ${age}`,
                        );
            }
            for (const { animal, acts, cells, rest } of animals) {
                const label = `${id} ${animal.species} at ${night ? 'night' : 'noon'}`;
                // The owl's hollow and the woodpecker's trunk are houses.
                const housed =
                    animal.species === 'WinterOwl'
                        ? !night
                        : animal.species === 'WinterWoodpecker' && night;
                if (housed) {
                    assert.ok(acts.has('doze') && rest > 200, label);
                    continue;
                }
                assert.ok(acts.size >= 3, `${label}: ${[...acts]}`);
                assert.ok(cells.size >= 5, `${label}: ${cells.size} cells`);
                assert.ok(rest < 45, `${label} stood still for ${rest} s`);
            }
            world.dispose();
        }
});

test('every act of every animal starts on request and keeps its feet on the ground', async () => {
    for (const species of [
        ...walkers,
        'WinterRobin',
        'WinterOwl',
        'WinterWoodpecker',
    ] satisfies WinterSpecies[]) {
        const rig = await loadRig(species);
        const home = stack(
            4,
            4,
            species === 'WinterPenguin' ? 'WinterLakeIce' : 'Block_Snow',
            species,
        );
        const stacks = field(
            9,
            home,
            ...[0, 1, 2, 3, 5, 6].map((x) => stack(x, 4, 'WinterLakeIce')),
            stack(6, 6, 'Block_Snow', 'GiftBox_RedWhite'),
            stack(2, 6, 'Block_Snow', 'Pine'),
            stack(6, 2, 'Block_Snow', 'WinterSnowBorder'),
            stack(2, 2, 'Block_Snow', 'WinterHollowTree'),
        );
        for (const act of winterActs[species]) {
            const animal = place(stacks, species, { night: true });
            const { actor, garden } = animal;
            actor.add(rig.scene);
            const bounds = new Box3();
            let lowest = Infinity;
            let highest = -Infinity;
            let seen = 0;
            const ended = play(
                animal,
                0,
                60,
                (sample, age) => {
                    rig.pose(age, sample);
                    if (sample.behavior !== act) return seen > 0;
                    seen++;
                    if (sample.perched) return;
                    const { y } = garden.home;
                    bounds.setFromObject(actor, true);
                    if (sample.hidden) {
                        assert.ok(bounds.max.y < y + 0.02, 'under the snow');
                        return;
                    }
                    lowest = Math.min(lowest, bounds.min.y - y);
                    if (!sample.air)
                        highest = Math.max(highest, bounds.min.y - y);
                    return;
                },
                (age) => ({ command: age === frame ? act : undefined }),
            );
            assert.ok(ended, `${species} never finished ${act}`);
            assert.ok(seen > 1 / frame, `${species} ${act}: ${seen} frames`);
            // Only these go into the snow: a nose, a hoof, a whole stoat.
            const dug = { pounce: 0.4, burrow: 0.7, dig: 0.06 };
            const depth = Object.entries(dug).find(([name]) => name === act);
            assert.ok(
                lowest > -(depth?.[1] ?? 0.025),
                `${species} ${act} sinks to ${lowest}`,
            );
            assert.ok(
                // The ring of hops and the twirl leave the ground a little.
                highest < 0.09 || act === 'burrow',
                `${species} ${act} floats at ${highest}`,
            );
            actor.remove(rig.scene);
        }
        // Nothing of an act stays behind on the rig.
        rig.reset();
        const before = new Box3().setFromObject(rig.scene, true);
        const fresh = await loadRig(species);
        fresh.reset();
        assert.deepEqual(new Box3().setFromObject(fresh.scene, true), before);
    }
});

test('a deck deals every act once before it repeats and skips what the garden lacks', () => {
    const take = createActDeck(['a', 'b', 'c', 'd'], createWinterRandom(7));
    let last = '';
    const dealt: string[] = [];
    for (let round = 0; round < 40; round++) {
        const name = take((option) => option);
        assert.ok(name && name !== last);
        dealt.push(name);
        last = name;
    }
    for (const name of ['a', 'b', 'c', 'd']) {
        const count = dealt.filter((other) => other === name).length;
        assert.ok(count >= 9 && count <= 11, `${name} ${count}`);
    }
    for (let round = 0; round < 10; round++)
        assert.notEqual(
            take((option) => (option === 'b' ? undefined : option)),
            'b',
        );
    const only = createActDeck(['a', 'b'], createWinterRandom(1));
    for (let round = 0; round < 5; round++)
        assert.equal(
            only((option) => (option === 'a' ? option : undefined)),
            'a',
        );
});

test('the ground leaves out props, water and lifted supports but not the homes of other animals', () => {
    const gift = stack(3, 0, 'Block_Snow', 'GiftBox_BlueWhite');
    const raised = stack(0, 2, 'Block_Snow', 'Block_Snow', 'WinterStoat');
    const stacks = [
        stack(0, 0, 'Block_Snow', 'WinterFox'),
        stack(1, 0, 'WinterLakeIce', 'WinterPenguin'),
        stack(2, 0, 'Block_Grass'),
        gift,
        stack(0, 1, 'Block_Water'),
        stack(1, 1, 'Block_Snow', 'FenceGate'),
        raised,
        stack(1, 2, 'Block_Snow', 'WinterLogReindeer'),
    ];
    const ground = readWinterGround(stacks, blocks);
    assert.deepEqual([...ground.cells.keys()].sort(), [
        '0:0',
        '0:2',
        '1:0',
        '2:0',
    ]);
    assert.ok(ground.snow.has('0:0') && !ground.snow.has('2:0'));
    assert.deepEqual([...ground.ice], ['1:0']);
    const top = ground.cells.get('0:2');
    assert.ok(top && top.y === 0.8);
    const beside = ground.cells.get('2:0');
    assert.ok(beside);
    const target = winterTargetBeside(ground, beside, 'gift');
    assert.equal(target?.point.x, 3);
    assert.equal(winterTargetBeside(ground, beside, 'pine', 'log'), undefined);
    // A lifted block takes its whole stack out until it lands again.
    const lifted = readWinterGround(stacks, blocks, gift.blocks[1].id);
    assert.equal(winterTargetBeside(lifted, beside, 'gift'), undefined);
    assert.equal(
        readWinterGround(stacks, blocks, '2:0:0').cells.has('2:0'),
        false,
    );
});

test('a turned log moves the cover a stoat peeks over', () => {
    const log = stack(3, 1, 'Block_Snow', 'FallenLog');
    const stacks = field(6, log);
    const covers = () => {
        const ground = readWinterGround(stacks, blocks);
        return ground.targets
            .filter(({ kind }) => kind === 'log')
            .map(({ point }) => winterCellKey(point))
            .sort();
    };
    const along = covers();
    assert.equal(along.length, 2);
    log.blocks[1].rotation = 1;
    const across = covers();
    assert.equal(across.length, 2);
    assert.notDeepEqual(along, across);
});

test('two foxes share a narrow strip without meeting, whenever each of them starts', () => {
    const left = stack(0, 0, 'Block_Snow', 'WinterFox');
    const right = stack(6, 0, 'Block_Snow', 'WinterFox');
    const lane = [
        left,
        ...[1, 2, 3, 4, 5].map((x) => stack(x, 0, 'Block_Snow')),
        right,
    ];
    for (const stagger of [0, 2.8, 7.3]) {
        const claims = createWinterClaims();
        const first = place(lane, 'WinterFox', { claims, home: left });
        const second = place(lane, 'WinterFox', { claims, home: right });
        const visited = new Set<string>();
        play(first, 0, 240, (_, age) => {
            second.sample(Math.max(0, age - stagger));
            visited.add(winterCellKey(first.actor.position));
            assert.ok(
                first.actor.position.distanceTo(second.actor.position) > 0.85,
                `${stagger} at ${age}`,
            );
            return undefined;
        });
        assert.ok(visited.size >= 3, `${visited.size} tiles`);
    }
});

test('a penguin slides the length of the clear ice and stops short of a gap, a step or a figure', () => {
    for (const [obstacle, end] of [
        [stack(3, 0, 'WinterMagicIce'), 4],
        [stack(3, 0, 'Block_Water'), 2],
        [stack(3, 0, 'Block_Grass', 'WinterLakeIce'), 2],
        [stack(3, 0, 'WinterLakeIce', 'WinterSnowHare'), 2],
    ] as const) {
        const stacks = [
            stack(0, 0, 'WinterLakeIce', 'WinterPenguin'),
            stack(1, 0, 'WinterLakeIce'),
            stack(2, 0, 'WinterMagicIce'),
            obstacle,
            stack(4, 0, 'WinterLakeIce'),
        ];
        const penguin = place(stacks, 'WinterPenguin');
        let least = Infinity;
        let most = -Infinity;
        let dive = 0;
        play(
            penguin,
            0,
            20,
            (sample) => {
                if (sample.behavior !== 'slide') return dive > 0;
                const { x, z } = penguin.actor.position;
                assert.ok(Math.abs(z) < 1e-6);
                least = Math.min(least, x);
                most = Math.max(most, x);
                dive = Math.max(dive, sample.dive ?? 0);
                return undefined;
            },
            (age) => ({ command: age === frame ? 'slide' : undefined }),
        );
        assert.equal(dive, 1);
        assert.ok(least >= -0.01 && most <= end + 0.01, `${least} ${most}`);
        assert.ok(most - least > end - 0.1);
    }
    // Without any ice it never slides or spins.
    const inland = place(
        field(5, stack(2, 2, 'Block_Snow', 'WinterPenguin')),
        'WinterPenguin',
    );
    play(inland, 0, 120, ({ behavior }) => {
        assert.ok(behavior !== 'slide' && behavior !== 'spin');
        return undefined;
    });
});

test('a stoat tunnels only through snow and a fox only pounces into it', () => {
    for (const species of ['WinterStoat', 'WinterFox'] as const) {
        const bare = [...Array(25).keys()].map((i) =>
            stack(i % 5, Math.floor(i / 5), 'Block_Grass'),
        );
        bare[12].blocks.push({ id: 'animal', name: species, rotation: 0 });
        const animal = place(bare, species);
        play(animal, 0, 180, (sample) => {
            assert.ok(!sample.hidden);
            assert.ok(!['burrow', 'pounce'].includes(sample.behavior));
            return undefined;
        });
    }
});

test('animals lower their heads over open ground, never into a prop', () => {
    const home = stack(2, 2, 'Block_Snow', 'WinterReindeer');
    const props = [
        [1, 2],
        [2, 1],
        [3, 2],
    ].map(([x, z]) => stack(x, z, 'Block_Snow', 'WinterFrituleStall'));
    const reindeer = place(field(5, home, ...props), 'WinterReindeer');
    let digs = 0;
    play(reindeer, 0, 600, ({ behavior, act }) => {
        if (behavior !== 'dig' || act?.amount !== 1) return undefined;
        digs++;
        const { position, rotation } = reindeer.actor;
        const ahead = winterCellKey({
            x: position.x + Math.sin(rotation.y),
            z: position.z + Math.cos(rotation.y),
        });
        assert.ok(
            !props.some((prop) => winterCellKey(prop.position) === ahead),
            `digs at the stall on ${ahead}`,
        );
        return undefined;
    });
    assert.ok(digs > 0);
});

test('each animal answers a player who comes close in its own way', () => {
    const answers = {
        WinterFox: 'sit',
        WinterPenguin: 'wave',
        WinterReindeer: 'bow',
        WinterRoeDeer: 'bound',
        WinterStoat: 'burrow',
    } satisfies Record<WinterWalker, string>;
    for (const species of walkers) {
        const animal = place(
            field(9, stack(4, 4, 'Block_Snow', species)),
            species,
        );
        const gap = (visitor: { x: number; z: number }) =>
            Math.hypot(
                animal.actor.position.x - visitor.x,
                animal.actor.position.z - visitor.z,
            );
        // The player walks up to it and then stays there.
        let visitor: { x: number; z: number } | undefined;
        const since = 10;
        const answered = play(
            animal,
            0,
            since + 30,
            ({ behavior }) => behavior === answers[species] && !!visitor,
            (age) => {
                if (age >= since && !visitor) {
                    const { x, z } = animal.actor.position;
                    visitor = { x: x + (x > 4 ? -1.2 : 1.2), z };
                }
                return { visitor };
            },
        );
        assert.ok(visitor && answered, `${species} ignores the player`);
        if (species === 'WinterRoeDeer' || species === 'WinterStoat') {
            let farthest = 0;
            play(
                animal,
                answered,
                answered + 5,
                () => {
                    if (visitor) farthest = Math.max(farthest, gap(visitor));
                    return undefined;
                },
                () => ({ visitor }),
            );
            assert.ok(farthest > 2, `${species} got ${farthest} away`);
        }
        // It does not keep answering someone who just stands there.
        const acts = new Set<string>();
        play(
            animal,
            answered,
            answered + 120,
            ({ behavior }) => {
                acts.add(behavior);
                return undefined;
            },
            () => ({ visitor }),
        );
        assert.ok(acts.size >= 4, `${species}: ${[...acts]}`);
    }
});

test('a robin comes to the gardener and a woodpecker keeps its distance', () => {
    for (const [species, near] of [
        ['WinterRobin', true],
        ['WinterWoodpecker', false],
    ] as const) {
        const bird = place(
            field(9, stack(4, 4, 'Block_Snow', species)),
            species,
        );
        let visitor: { x: number; z: number } | undefined;
        let flew = false;
        let distance = 0;
        play(
            bird,
            0,
            24,
            (sample, age) => {
                if (age < 10) return undefined;
                const { x, z } = bird.actor.position;
                if (!visitor) {
                    if (sample.flight) return undefined;
                    const gap = near ? 2.9 : 1;
                    visitor = { x: x + (x > 4 ? -gap : gap), z };
                    return undefined;
                }
                distance = Math.hypot(x - visitor.x, z - visitor.z);
                if (sample.flight) flew = true;
                return flew && !sample.flight;
            },
            () => ({ visitor }),
        );
        assert.ok(flew, species);
        assert.ok(near ? distance < 2 : distance > 1, `${species} ${distance}`);
    }
});

test('an edit elsewhere leaves an animal where it is, and one under its feet sends it home', () => {
    for (const species of [...walkers, 'WinterRobin'] as const) {
        const home = stack(4, 4, 'Block_Snow', species);
        const stacks = field(9, home);
        const animal = place(stacks, species);
        const away = play(
            animal,
            0,
            90,
            (sample) =>
                !sample.moving &&
                !sample.flight &&
                !sample.hidden &&
                animal.actor.position.distanceTo(animal.garden.home) > 1.2,
        );
        assert.ok(away, species);
        const at = animal.actor.position.clone();
        // A tile of its own: nothing it plans leads over the far corner.
        const corner = winterCellKey({
            x: at.x > 4 ? 0 : 8,
            z: at.z > 4 ? 0 : 8,
        });
        const other = stacks.filter(
            ({ position }) => winterCellKey(position) !== corner,
        );
        animal.edit(other);
        animal.sample(away + frame, { now: away + frame });
        assert.ok(
            animal.actor.position.distanceTo(at) < 0.3,
            `${species} left its place`,
        );
        // Turned by the player, it faces that way on the spot.
        const pile = home.blocks[home.blocks.length - 1];
        pile.rotation = 3;
        animal.edit(other);
        const turned = play(
            animal,
            away + frame,
            away + 3,
            () => Math.abs(Math.sin(animal.actor.rotation.y) + 1) < 1e-6,
        );
        assert.ok(turned, `${species} never turns`);
        assert.ok(animal.actor.position.distanceTo(at) < 1.1, species);
        const under = winterCellKey(animal.actor.position);
        animal.edit(
            other.filter(({ position }) => winterCellKey(position) !== under),
        );
        animal.sample(turned + frame, { now: turned + frame });
        assert.ok(
            animal.actor.position.distanceTo(animal.garden.home) < 0.01,
            `${species} floats over the gap`,
        );
        // Moved to another tile it starts over from there.
        const moved = stack(1, 1, 'Block_Snow', species);
        animal.edit(field(9, moved), moved);
        animal.sample(turned + 2 * frame, { now: turned + 2 * frame });
        assert.equal(winterCellKey(animal.actor.position), '1:1', species);
        animal.release();
        assert.equal(animal.sample(turned + 1), undefined);
    }
});

test('an owl sleeps in its hollow by day, peeks at the player and flies out at night', () => {
    const home = stack(4, 4, 'Block_Snow', 'WinterOwl');
    const tree = stack(2, 2, 'Block_Snow', 'WinterHollowTree');
    const stacks = field(7, home, tree);
    const day = place(stacks, 'WinterOwl');
    let peek = 0;
    const asleep = play(day, 0, 30, ({ behavior }) => behavior === 'doze');
    assert.ok(asleep);
    play(
        day,
        asleep,
        asleep + 120,
        (sample) => {
            assert.equal(sample.behavior, 'doze');
            peek = Math.max(peek, sample.peek ?? 0);
            return undefined;
        },
        (age) => ({ visitor: age > asleep + 60 ? { x: 3, z: 3 } : undefined }),
    );
    const { x, z } = day.actor.position;
    assert.ok(Math.hypot(x - 2, z - 2) < 0.5, 'sleeps in the tree');
    assert.ok(peek > 0.7, `${peek}`);
    // Someone drumming on its house wakes the same eye.
    const world = createFaunaWorld({ publishDebugEntries: () => {} });
    const owl = place(stacks, 'WinterOwl', { world });
    const drummer = place(
        field(7, home, tree, stack(5, 3, 'Block_Snow', 'WinterWoodpecker')),
        'WinterWoodpecker',
        { world },
    );
    let drummed = 0;
    peek = 0;
    play(owl, 0, 240, (sample, age) => {
        const other = drummer.sample(age, { now: age });
        assert.ok(other);
        world.reportPresence({
            id: drummer.id,
            species: drummer.species,
            position: drummer.actor.position,
            behavior: other.behavior,
            updatedAt: age,
        });
        if (other.behavior === 'drum') {
            drummed += frame;
            peek = Math.max(peek, sample.peek ?? 0);
            assert.equal(sample.behavior, 'doze');
        }
        return undefined;
    });
    assert.ok(drummed > 5 && peek > 0.7, `${drummed} ${peek}`);
    const acts = new Set<string>();
    play(place(stacks, 'WinterOwl', { night: true }), 0, 180, (sample) => {
        acts.add(sample.behavior);
        return undefined;
    });
    assert.ok(!acts.has('doze'));
    for (const act of winterActs.WinterOwl) assert.ok(acts.has(act), act);
});
