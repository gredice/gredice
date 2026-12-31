import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    type Camera,
    MathUtils,
    OrthographicCamera,
    PerspectiveCamera,
    Vector3,
} from 'three';
import { getFireworkShape } from '../newYear/fireworks/fireworkShapes';
import { createFireworkPlay } from './fireworkPlay';
import {
    type FireworkCue,
    fireworkEffects,
    isGroundFirework,
    resolveFireworkCue,
} from './fireworkProgramme';
import type { FireworkLook } from './fireworkQuads';
import { createFireworkView, readFireworkView } from './fireworkView';

const point = { x: 2, y: 0.6, z: -3 };

/** The garden's overview from one of its four sides. */
function createOverview(turn = 0, zoom = 100) {
    const camera = new OrthographicCamera(-640, 640, 400, -400, 0.01, 10_000);
    const angle = Math.PI / 4 + (turn * Math.PI) / 2;
    // Low enough that nothing has to shrink below the top of the screen.
    const target = new Vector3(point.x, point.y + 2, point.z);
    camera.position.set(
        target.x + Math.sin(angle) * 100,
        target.y + 100,
        target.z + Math.cos(angle) * 100,
    );
    camera.zoom = zoom;
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    return camera;
}

/** Someone who stands four tiles from the box and looks straight ahead. */
function createWalker(angle = 0.7, distance = 4) {
    const camera = new PerspectiveCamera(50, 1.6, 0.05, 10_000);
    camera.position.set(
        point.x + Math.sin(angle) * distance,
        point.y + 1,
        point.z + Math.cos(angle) * distance,
    );
    camera.lookAt(point.x, point.y + 1, point.z);
    return camera;
}

function createPen(capacity = 6_000) {
    return {
        count: 0,
        target: {
            capacity,
            colors: new Float32Array(capacity * 3),
            matrices: new Float32Array(capacity * 16),
        },
    };
}

function prepare(cue: FireworkCue, { calm = false, density = 1 } = {}) {
    const play = createFireworkPlay({
        calm,
        density,
        points: { box: point },
        programme: { cues: [cue] },
    });
    return {
        play,
        /** The middles of everything drawn in this second. */
        look(
            time: number,
            camera: Camera = createOverview(),
            {
                capacity,
                look = 'glow',
            }: { capacity?: number; look?: FireworkLook } = {},
        ) {
            const stars = createPen(capacity);
            const glows = createPen(32);
            const view = readFireworkView(camera, createFireworkView());
            play.draw({ glows, look, stars, time, view });
            const { colors, matrices } = stars.target;
            return {
                colors: colors.slice(0, stars.count * 3),
                glows: glows.count,
                matrices: matrices.slice(0, stars.count * 16),
                places: Array.from({ length: stars.count }, (_, index) =>
                    new Vector3().fromArray(matrices, index * 16 + 12),
                ),
                view,
            };
        },
    };
}

function getMiddle(places: readonly Vector3[]) {
    const sum = new Vector3();
    for (const place of places) sum.add(place);
    return sum.divideScalar(places.length);
}

describe('a firework above its launch point', () => {
    for (const effect of fireworkEffects) {
        const cue = resolveFireworkCue({ at: 3, effect });
        const fromGround = isGroundFirework(cue.kind);

        // Fails too when the engine moves the ground its rockets start from.
        it(`${effect} leaves the box and opens above it`, () => {
            // The show has one picture that appears without a rocket.
            const climb = cue.climb || 1;
            const { look } = prepare({ at: 3, climb, effect });
            const early = look(fromGround ? 3.12 : 3 - climb + 0.12);
            assert.ok(early.places.length > 0);
            for (const { x, y, z } of early.places) {
                assert.ok(Math.hypot(x - point.x, z - point.z) < 0.35);
                assert.ok(y > point.y - 0.12, `${y} is below the box`);
            }
            const lowest = Math.min(...early.places.map(({ y }) => y));
            assert.ok(lowest < point.y + 0.4, `${lowest} is above the box`);
            if (fromGround) return;
            // The stars light up on their way out of the glow.
            const open = getMiddle(look(3.14).places);
            assert.ok(Math.abs(open.x - point.x) < 0.25);
            assert.ok(Math.abs(open.z - point.z) < 0.25);
            assert.ok(open.y > point.y + 1);
        });
    }

    it('opens on the right of the screen from every side of the garden', () => {
        for (const turn of [0, 1, 2, 3]) {
            const { look } = prepare({ at: 1, effect: 'peony', x: 1.5, up: 2 });
            const { places, view } = look(1.08, createOverview(turn));
            const side = getMiddle(places).sub(point).dot(view.right);
            assert.ok(Math.abs(side - 1.5) < 0.25, `${side} from side ${turn}`);
        }
    });

    it('grows with the part of the garden that is shown', () => {
        const { look } = prepare({ at: 1, effect: 'peony', up: 2 });
        const far = getMiddle(look(1.08, createOverview(0, 50)).places);
        const near = getMiddle(look(1.08, createOverview(0, 200)).places);
        assert.ok(far.y - point.y > (near.y - point.y) * 2);
    });

    it('shrinks to stay below the top of the screen', () => {
        const camera = createOverview();
        const { up } = readFireworkView(camera, createFireworkView());
        camera.position.addScaledVector(up, -2);
        const { look } = prepare({ at: 1, effect: 'chrysanthemum', up: 3 });
        const { places } = look(2.4, camera);
        assert.ok(places.length > 0);
        camera.updateMatrixWorld();
        for (const place of places) {
            assert.ok(place.project(camera).y < 1);
        }
    });
});

describe('a picture', () => {
    const cameras: Record<string, Camera> = {
        'from the first side': createOverview(0),
        'from the second side': createOverview(1),
        'from the third side': createOverview(2),
        'from the fourth side': createOverview(3),
        'from the ground': createWalker(),
        'from the ground behind the box': createWalker(3.9),
    };
    for (const [name, camera] of Object.entries(cameras)) {
        it(`stands upright and reads from left to right ${name}`, () => {
            const { look } = prepare({ at: 1, effect: 'shape:year' });
            const { places } = look(2.6, camera);
            const shape = getFireworkShape('year');
            // A star and its short trail for every point, in their order.
            const each = places.length / shape.length;
            assert.equal(each, Math.round(each));
            camera.updateMatrixWorld();
            const shown = shape.map((_, index) =>
                places[index * each].clone().project(camera),
            );
            const middle = getMiddle(shown);
            for (const axis of ['x', 'y'] as const) {
                let same = 0;
                let drawn = 0;
                let wanted = 0;
                const mean =
                    shape.reduce((sum, star) => sum + star[axis], 0) /
                    shape.length;
                for (const [index, star] of shape.entries()) {
                    const from = star[axis] - mean;
                    const to = shown[index][axis] - middle[axis];
                    same += from * to;
                    wanted += from ** 2;
                    drawn += to ** 2;
                }
                const match = same / Math.sqrt(drawn * wanted);
                assert.ok(match > 0.98, `${axis} matches by ${match}`);
            }
        });
    }
});

describe('the size of a picture', () => {
    for (const effect of fireworkEffects) {
        const { kind, shape, size } = resolveFireworkCue({ at: 1, effect });
        if (kind !== 'shape') continue;
        // The engine shrinks one that is too wide for its distance.
        it(`is what the programme asks for: ${shape}`, () => {
            const { look } = prepare({ at: 1, effect });
            const { places, view } = look(3.2);
            const sides = places.map((place) => place.dot(view.right));
            const points = getFireworkShape(shape ?? 'heart').map(({ x }) => x);
            const wanted = Math.max(...points) - Math.min(...points);
            const width = Math.max(...sides) - Math.min(...sides);
            const share = width / ((wanted * size) / 10);
            assert.ok(share > 0.7 && share < 1.1, `${share} of its width`);
        });
    }
});

describe('someone who walks in the garden', () => {
    it('sees a burst without looking up', () => {
        const camera = createWalker();
        const { look } = prepare({ at: 1, effect: 'peony', up: 2.9 });
        const { places } = look(2.2, camera);
        assert.ok(places.length > 50);
        for (const place of places) {
            const away = Math.hypot(
                place.x - camera.position.x,
                place.z - camera.position.z,
            );
            const angle = Math.atan2(place.y - camera.position.y, away);
            assert.ok(MathUtils.radToDeg(angle) < 24);
            assert.ok(angle > 0);
        }
    });

    it('can walk around a burst that stays where it opened', () => {
        const { look } = prepare({ at: 1, effect: 'peony', up: 2.9 });
        const first = getMiddle(look(1.8, createWalker(0.7)).places);
        const second = getMiddle(look(1.8, createWalker(2.8, 2)).places);
        assert.ok(first.distanceTo(second) < 0.2);
    });
});

describe('less motion', () => {
    it('shows no rocket and holds one picture that fades in and out', () => {
        const { look } = prepare(
            { at: 3, effect: 'peony', up: 2 },
            { calm: true },
        );
        assert.equal(look(2.9).places.length, 0);
        const early = look(4.2);
        const late = look(4.8);
        assert.ok(early.places.length > 20);
        assert.deepEqual(early.places, late.places);
    });
});

describe('less motion around a picture', () => {
    it('takes away what would stand behind it', () => {
        const play = createFireworkPlay({
            calm: true,
            density: 1,
            points: { box: point },
            programme: {
                cues: [
                    { at: 1, effect: 'kamuro' },
                    { at: 3.4, effect: 'shape:year' },
                ],
            },
        });
        const view = readFireworkView(createOverview(), createFireworkView());
        function count(time: number) {
            const stars = createPen();
            play.draw({
                glows: createPen(32),
                look: 'glow',
                stars,
                time,
                view,
            });
            return stars.count;
        }
        const { look } = prepare(
            { at: 3.4, effect: 'shape:year' },
            { calm: true },
        );
        assert.ok(count(3.2) > 500);
        assert.equal(count(5), look(5).places.length);
    });
});

describe('the drawing', () => {
    it('never draws more than it has room for', () => {
        const { look } = prepare({ at: 1, effect: 'kamuro' });
        assert.equal(
            look(2.5, undefined, { capacity: 100 }).places.length,
            100,
        );
    });

    it('drops the flash by day, where it would be fog', () => {
        const { look } = prepare({ at: 1, effect: 'peony' });
        assert.equal(look(1.1).glows, 1);
        assert.equal(look(1.1, undefined, { look: 'paint' }).glows, 0);
    });

    it('keeps a light blue apart from the sky by day', () => {
        const { look } = prepare({ at: 1, effect: 'shape:year' });
        const day = look(3, undefined, { look: 'paint' }).colors;
        const night = look(3).colors;
        assert.ok(day.length > 100);
        for (let star = 0; star < day.length; star += 3) {
            assert.ok(day[star + 1] < day[star + 2] * 0.3);
            assert.ok(night[star + 1] > night[star + 2] * 0.6);
        }
    });

    it('draws nothing thinner than a pixel, which would flicker', () => {
        const camera = createOverview();
        const { look } = prepare({ at: 1, effect: 'kamuro' });
        const { matrices, view } = look(3.2, camera);
        assert.ok(matrices.length > 0);
        for (let slot = 0; slot < matrices.length; slot += 16) {
            const width = Math.hypot(
                matrices[slot + 4],
                matrices[slot + 5],
                matrices[slot + 6],
            );
            assert.ok(width > view.pixel * 1.5);
        }
    });

    it('is the same picture whenever the same second is asked for', () => {
        const cue: FireworkCue = { at: 1, effect: 'crossette' };
        const first = prepare(cue);
        first.look(1.2);
        assert.deepEqual(first.look(2.4).places, prepare(cue).look(2.4).places);
    });
});
